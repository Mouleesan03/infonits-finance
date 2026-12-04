import 'server-only';

import { createHmac, timingSafeEqual } from 'node:crypto';
import { connect as netConnect, isIP } from 'node:net';
import { lookup } from 'node:dns/promises';
import { connect as tlsConnect } from 'node:tls';

export type WebsiteCheck = {
  status: 'Online' | 'Issue' | 'Offline';
  checkedAt: string;
  httpStatus: number | null;
  responseMs: number | null;
  finalUrl: string;
  error: string;
};

const blockedHostname = /(^|\.)(localhost|local|internal|home|lan)$/i;

function blockedIpv4(address: string) {
  const octets = address.split('.').map(Number);
  if (octets.length !== 4 || octets.some((part) => !Number.isInteger(part))) return true;
  const [a, b] = octets;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 0 || b === 168)) ||
    (a === 198 && (b === 18 || b === 19 || b === 51)) ||
    (a === 203 && b === 0) ||
    a >= 224
  );
}

/** Expands an IPv6 address (including an embedded dotted IPv4 tail) to eight 16-bit groups. */
function ipv6Groups(address: string): number[] | null {
  let text = address.toLowerCase().split('%')[0];
  const dotted = text.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (dotted) {
    const octets = dotted[1].split('.').map(Number);
    if (octets.some((part) => part > 255)) return null;
    text =
      text.slice(0, -dotted[1].length) +
      `${((octets[0] << 8) | octets[1]).toString(16)}:${((octets[2] << 8) | octets[3]).toString(16)}`;
  }
  const halves = text.split('::');
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(':') : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const missing = 8 - head.length - tail.length;
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null;
  const groups = [...head, ...Array<string>(halves.length === 2 ? missing : 0).fill('0'), ...tail];
  const values = groups.map((group) => (/^[0-9a-f]{1,4}$/.test(group) ? parseInt(group, 16) : NaN));
  return values.some(Number.isNaN) ? null : values;
}

function embeddedIpv4(high: number, low: number) {
  return `${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`;
}

export function isPublicIp(address: string) {
  const version = isIP(address);
  if (version === 4) return !blockedIpv4(address);
  if (version !== 6) return false;
  const g = ipv6Groups(address);
  if (!g) return false;
  const zeroPrefix = (count: number) => g.slice(0, count).every((value) => value === 0);
  // ::, ::1 and IPv4-compatible / IPv4-mapped addresses: judge the IPv4 inside.
  if (zeroPrefix(6)) return g[6] !== 0 && !blockedIpv4(embeddedIpv4(g[6], g[7]));
  if (zeroPrefix(5) && g[5] === 0xffff) return !blockedIpv4(embeddedIpv4(g[6], g[7]));
  // NAT64 (64:ff9b::/96) and 6to4 (2002::/16) also carry an IPv4 address.
  if (g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every((value) => value === 0))
    return !blockedIpv4(embeddedIpv4(g[6], g[7]));
  if (g[0] === 0x2002) return !blockedIpv4(embeddedIpv4(g[1], g[2]));
  if ((g[0] & 0xfe00) === 0xfc00) return false; // unique local fc00::/7
  if ((g[0] & 0xffc0) === 0xfe80) return false; // link local fe80::/10
  if ((g[0] & 0xff00) === 0xff00) return false; // multicast ff00::/8
  if (g[0] === 0x2001 && (g[1] === 0x0db8 || g[1] === 0)) return false; // documentation, Teredo
  if (g[0] === 0x0100 && g[1] === 0 && g[2] === 0 && g[3] === 0) return false; // discard prefix
  return true;
}

export async function validatePublicWebsiteUrl(value: string) {
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol))
    throw new Error('Only HTTP or HTTPS is allowed.');
  if (url.username || url.password) throw new Error('Website URLs cannot contain credentials.');
  const hostname = url.hostname.replace(/^\[|\]$/g, '');
  if (blockedHostname.test(hostname)) throw new Error('Private network addresses are not allowed.');
  const addresses = isIP(hostname)
    ? [{ address: hostname }]
    : await lookup(hostname, { all: true, verbatim: true });
  if (!addresses.length || addresses.some(({ address }) => !isPublicIp(address))) {
    throw new Error('Private or unresolved network addresses are not allowed.');
  }
  url.hash = '';
  return url;
}

export async function checkWebsite(value: string): Promise<WebsiteCheck> {
  const checkedAt = new Date().toISOString();
  const started = performance.now();
  let current: URL | null = null;
  try {
    current = await validatePublicWebsiteUrl(value);
    for (let redirect = 0; redirect <= 4; redirect += 1) {
      let response = await fetch(current, {
        method: 'HEAD',
        redirect: 'manual',
        cache: 'no-store',
        signal: AbortSignal.timeout(12_000),
        headers: { 'user-agent': 'Infonits-Website-Monitor/1.0' },
      });
      if (response.status === 405 || response.status === 501) {
        response = await fetch(current, {
          method: 'GET',
          redirect: 'manual',
          cache: 'no-store',
          signal: AbortSignal.timeout(12_000),
          headers: { 'user-agent': 'Infonits-Website-Monitor/1.0' },
        });
        await response.body?.cancel();
      }
      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) break;
        if (redirect === 4) throw new Error('Too many redirects.');
        current = await validatePublicWebsiteUrl(new URL(location, current).toString());
        continue;
      }
      return {
        status: response.status < 400 ? 'Online' : 'Issue',
        checkedAt,
        httpStatus: response.status,
        responseMs: Math.max(1, Math.round(performance.now() - started)),
        finalUrl: current.toString(),
        error: response.status < 400 ? '' : `HTTP ${response.status}`,
      };
    }
    throw new Error('Redirect response did not include a destination.');
  } catch (error) {
    return {
      status: 'Offline',
      checkedAt,
      httpStatus: null,
      responseMs: Math.max(1, Math.round(performance.now() - started)),
      finalUrl: current?.toString() ?? value,
      error: error instanceof Error ? error.message : 'Website check failed.',
    };
  }
}

function monitorSecret() {
  const secret = process.env.WEBSITE_MONITOR_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error('Website monitoring is not configured.');
  return secret;
}

function signature(payload: string) {
  return createHmac('sha256', monitorSecret()).update(payload).digest('base64url');
}

export function createAgentToken(userId: string, siteId: string, tokenVersion: string) {
  const payload = Buffer.from(
    JSON.stringify({ userId, siteId, tokenVersion, version: 1 }),
  ).toString('base64url');
  return `${payload}.${signature(payload)}`;
}

export function verifyAgentToken(token: string) {
  const [payload, supplied, extra] = token.split('.');
  if (!payload || !supplied || extra) throw new Error('Invalid agent token.');
  const expected = signature(payload);
  const left = Buffer.from(supplied);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) {
    throw new Error('Invalid agent token.');
  }
  const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
    userId?: unknown;
    siteId?: unknown;
    tokenVersion?: unknown;
    version?: unknown;
  };
  if (
    typeof decoded.userId !== 'string' ||
    typeof decoded.siteId !== 'string' ||
    typeof decoded.tokenVersion !== 'string' ||
    decoded.version !== 1
  ) {
    throw new Error('Invalid agent token.');
  }
  return {
    userId: decoded.userId,
    siteId: decoded.siteId,
    tokenVersion: decoded.tokenVersion,
  };
}

/** Reads the HTTPS certificate expiry date (YYYY-MM-DD), or '' when it cannot be read. */
export async function checkSslExpiry(
  value: string,
): Promise<{ expires: string; issuer: string; error: string }> {
  try {
    const url = await validatePublicWebsiteUrl(value);
    const host = url.hostname.replace(/^\[|\]$/g, '');
    const certificate = await new Promise<{ valid_to?: string; issuer?: Record<string, string> }>(
      (resolve, reject) => {
        const socket = tlsConnect(
          { host, port: 443, servername: isIP(host) ? undefined : host, rejectUnauthorized: false },
          () => {
            const cert = socket.getPeerCertificate();
            socket.end();
            resolve(cert as { valid_to?: string; issuer?: Record<string, string> });
          },
        );
        socket.setTimeout(10_000, () => {
          socket.destroy();
          reject(new Error('SSL check timed out.'));
        });
        socket.on('error', reject);
      },
    );
    const expires = certificate.valid_to ? new Date(certificate.valid_to) : null;
    if (!expires || Number.isNaN(expires.getTime())) throw new Error('No certificate found.');
    return {
      expires: expires.toISOString().slice(0, 10),
      issuer: String(certificate.issuer?.O ?? certificate.issuer?.CN ?? '').slice(0, 80),
      error: '',
    };
  } catch (error) {
    return {
      expires: '',
      issuer: '',
      error: error instanceof Error ? error.message : 'SSL check failed.',
    };
  }
}

/** Registered domain for a URL, e.g. shop.example.co.uk -> example.co.uk (common two-part suffixes). */
export function registeredDomain(value: string) {
  const host = new URL(value).hostname.toLowerCase().replace(/^www\./, '');
  const parts = host.split('.');
  const twoPart = /^(co|com|net|org|gov|edu|ac|ltd|plc|sch)\.[a-z]{2}$/;
  const tail = parts.slice(-2).join('.');
  return parts.length > 2 && twoPart.test(tail) ? parts.slice(-3).join('.') : tail;
}

/** Sends one WHOIS query (port 43) and returns the raw answer. */
function whoisQuery(server: string, query: string) {
  return new Promise<string>((resolve, reject) => {
    let answer = '';
    const socket = netConnect(43, server, () => socket.write(`${query}\r\n`));
    socket.setEncoding('utf8');
    socket.setTimeout(8_000, () => {
      socket.destroy();
      reject(new Error('WHOIS lookup timed out.'));
    });
    socket.on('data', (chunk: string) => {
      answer += chunk;
      if (answer.length > 100_000) socket.destroy();
    });
    socket.on('close', () => resolve(answer));
    socket.on('error', reject);
  });
}

/**
 * WHOIS fallback for extensions without RDAP (such as .io): asks IANA for the
 * registry's WHOIS server, then reads the expiry date from the registry's answer.
 */
async function whoisDomainExpiry(domain: string) {
  const tld = domain.split('.').pop() ?? '';
  const iana = await whoisQuery('whois.iana.org', tld);
  const server = iana.match(/^whois:\s*(\S+)/im)?.[1];
  if (!server || !/^[a-z0-9.-]+$/i.test(server)) {
    throw new Error('This domain extension has no public expiry lookup.');
  }
  const answer = await whoisQuery(server, domain);
  const raw = answer.match(
    /^\s*(?:Registry Expiry Date|Registrar Registration Expiration Date|Expiry Date|Expiration Date|Expiration Time|paid-till|expires)\s*:\s*(.+)$/im,
  )?.[1];
  const expires = raw ? new Date(raw.trim()) : null;
  if (!expires || Number.isNaN(expires.getTime())) {
    throw new Error('No expiry date published for this domain.');
  }
  const registrar = answer.match(/^\s*Registrar:\s*(.+)$/im)?.[1]?.trim() ?? '';
  return { expires: expires.toISOString().slice(0, 10), registrar: registrar.slice(0, 80) };
}

/**
 * Looks up the domain expiry date through RDAP, the registries' public lookup service,
 * falling back to WHOIS for extensions without RDAP (like .io). Some country domains
 * (like .lk) publish neither.
 */
export async function checkDomainExpiry(
  value: string,
): Promise<{ domain: string; expires: string; registrar: string; error: string }> {
  let domain = '';
  try {
    domain = registeredDomain(value);
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain)) throw new Error('Not a domain name.');
    const response = await fetch(`https://rdap.org/domain/${domain}`, {
      cache: 'no-store',
      redirect: 'follow',
      signal: AbortSignal.timeout(12_000),
      headers: { accept: 'application/rdap+json', 'user-agent': 'Infonits-Website-Monitor/1.0' },
    });
    if (response.status === 404) {
      return { domain, ...(await whoisDomainExpiry(domain)), error: '' };
    }
    if (!response.ok) throw new Error(`Lookup returned HTTP ${response.status}.`);
    const data = (await response.json()) as {
      events?: { eventAction?: string; eventDate?: string }[];
      entities?: { roles?: string[]; vcardArray?: [string, [string, unknown, string, string][]] }[];
    };
    const event = data.events?.find((item) => item.eventAction === 'expiration');
    const expires = event?.eventDate ? new Date(event.eventDate) : null;
    if (!expires || Number.isNaN(expires.getTime()))
      throw new Error('No expiry date published for this domain.');
    const registrar = data.entities?.find((item) => item.roles?.includes('registrar'));
    const name = registrar?.vcardArray?.[1]?.find((field) => field[0] === 'fn')?.[3] ?? '';
    return {
      domain,
      expires: expires.toISOString().slice(0, 10),
      registrar: String(name).slice(0, 80),
      error: '',
    };
  } catch (error) {
    return {
      domain,
      expires: '',
      registrar: '',
      error: error instanceof Error ? error.message : 'Domain lookup failed.',
    };
  }
}
