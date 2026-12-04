import 'server-only';

import { createHmac, timingSafeEqual } from 'node:crypto';
import { connect as netConnect, isIP } from 'node:net';
import { lookup, reverse } from 'node:dns/promises';
import { lookup as lookupCallback, type LookupAddress } from 'node:dns';
import { request as httpRequest, type IncomingMessage } from 'node:http';
import { request as httpsRequest } from 'node:https';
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
  const [a, b, c] = octets;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    // 192.0.0.0/24 (IETF) and 192.0.2.0/24 (documentation) only: the rest of 192.0.x.x is
    // public, e.g. IANA's own WHOIS server at 192.0.47.59.
    (a === 192 && b === 0 && (c === 0 || c === 2)) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 198 && b === 51 && c === 100) ||
    (a === 203 && b === 0 && c === 113) ||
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

/**
 * DNS lookup for sockets that refuses private addresses. Used as the connection's own
 * resolver, so a name cannot answer with a public address when checked and a private
 * one when connected (DNS rebinding).
 */
function publicOnlyLookup(
  hostname: string,
  options: object,
  callback: (
    error: NodeJS.ErrnoException | null,
    address: string | LookupAddress[],
    family?: number,
  ) => void,
) {
  lookupCallback(hostname, { all: true }, (error, addresses) => {
    if (error) return callback(error, '', 0);
    if (!addresses.length || addresses.some(({ address }) => !isPublicIp(address))) {
      return callback(new Error('Private or unresolved network addresses are not allowed.'), '', 0);
    }
    if ((options as { all?: boolean }).all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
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

// Free subdomains on these platforms belong to the platform: their expiry is not the site's.
const platformDomains = new Set([
  'github.io',
  'vercel.app',
  'netlify.app',
  'pages.dev',
  'wordpress.com',
  'wpengine.com',
  'wpcomstaging.com',
  'blogspot.com',
  'wixsite.com',
  'webflow.io',
  'herokuapp.com',
  'firebaseapp.com',
  'web.app',
  'onrender.com',
  'fly.dev',
]);

/** Sends one WHOIS query (port 43) and returns the raw answer. */
function whoisQuery(server: string, query: string) {
  return new Promise<string>((resolve, reject) => {
    let answer = '';
    const socket = netConnect({ host: server, port: 43, lookup: publicOnlyLookup }, () =>
      socket.write(`${query}\r\n`),
    );
    socket.setEncoding('utf8');
    // A hard deadline, so a server that drips bytes cannot hold the socket open.
    const deadline = setTimeout(() => {
      socket.destroy();
      reject(new Error('WHOIS lookup timed out.'));
    }, 10_000);
    socket.on('close', () => clearTimeout(deadline));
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
  const server = iana.match(/^whois:[ \t]*(\S+)/im)?.[1];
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
  // Some registries add an internal number ("Sav.com, LLC - 26").
  const registrar = (answer.match(/^\s*Registrar:[ \t]*(.+)$/im)?.[1] ?? '')
    .replace(/\s+-\s+\d+\s*$/, '')
    .trim();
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
    if (platformDomains.has(domain)) {
      throw new Error(
        'This address is a subdomain of a hosting platform, with no domain to renew.',
      );
    }
    const response = await fetch(`https://rdap.org/domain/${domain}`, {
      cache: 'no-store',
      redirect: 'follow',
      signal: AbortSignal.timeout(12_000),
      headers: { accept: 'application/rdap+json', 'user-agent': 'Infonits-Website-Monitor/1.0' },
    });
    if (response.status === 404) {
      return { domain, ...(await whoisDomainExpiry(domain)), error: '' };
    }
    if (response.status >= 400) await response.body?.cancel();
    if (!response.ok) throw new Error(`Lookup returned HTTP ${response.status}.`);
    const data = (await response.json()) as {
      events?: { eventAction?: string; eventDate?: string; eventActor?: string }[];
      entities?: { roles?: string[]; vcardArray?: [string, [string, unknown, string, string][]] }[];
    };
    const event = data.events?.find((item) => item.eventAction === 'expiration');
    const expires = event?.eventDate ? new Date(event.eventDate) : null;
    if (!expires || Number.isNaN(expires.getTime()))
      throw new Error('No expiry date published for this domain.');
    const registrar = data.entities?.find((item) => item.roles?.includes('registrar'));
    // Some registries (like Nominet for .uk) name the registrar only on the registration event.
    const name =
      registrar?.vcardArray?.[1]?.find((field) => field[0] === 'fn')?.[3] ??
      data.events?.find((item) => item.eventAction === 'registration')?.eventActor ??
      '';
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

export type WebsiteLookup = {
  url: string;
  name: string;
  wordpress: boolean;
  hostingGuess: string;
  check: WebsiteCheck;
  ssl: { expires: string; issuer: string; error: string };
  domain: { domain: string; expires: string; registrar: string; error: string };
};

function decodeEntities(text: string) {
  return text
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ');
}

/** The site's own name: og:site_name, else the shortest part of the page title. */
export function siteNameFromHtml(html: string) {
  const og =
    html.match(/<meta[^>]+property=["']og:site_name["'][^>]*content=["']([^"']+)/i)?.[1] ??
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]*property=["']og:site_name["']/i)?.[1];
  if (og) return decodeEntities(og).trim().slice(0, 120);
  const title = html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1];
  if (!title) return '';
  const parts = decodeEntities(title)
    .split(/\s+[|–—·•-]\s+/)
    .map((part) => part.trim())
    .filter(Boolean);
  return (parts.toSorted((a, b) => a.length - b.length)[0] ?? '').slice(0, 120);
}

const hostingByReverseDns: [RegExp, string][] = [
  [/web-hosting\.com$|namecheap/i, 'Namecheap'],
  [/hostinger|hstgr\.(io|cloud)$/i, 'Hostinger'],
  [/your-server\.de$|hetzner/i, 'Hetzner'],
  [/bluehost/i, 'Bluehost'],
  [/hostgator/i, 'HostGator'],
  [/secureserver\.net$|godaddy/i, 'GoDaddy'],
  [/siteground/i, 'SiteGround'],
  [/a2hosting/i, 'A2 Hosting'],
  [/dreamhost/i, 'DreamHost'],
  [/amazonaws\.com$/i, 'Amazon Web Services'],
  [/googleusercontent\.com$/i, 'Google Cloud'],
  [/linodeusercontent\.com$|linode/i, 'Linode'],
  [/vultr/i, 'Vultr'],
  [/contabo/i, 'Contabo'],
  [/ovh/i, 'OVHcloud'],
];

async function guessHosting(hostname: string) {
  try {
    const [address] = await lookup(hostname, { all: true });
    if (!address) return '';
    const names = await reverse(address.address);
    for (const name of names) {
      const match = hostingByReverseDns.find(([pattern]) => pattern.test(name));
      if (match) return match[1];
    }
  } catch {
    // Behind Cloudflare or without reverse DNS the host cannot be told.
  }
  return '';
}

/** One GET through the public-only resolver: status, redirect target and up to 512 KB of body. */
function getPinned(url: URL) {
  return new Promise<{ status: number; location: string; html: string }>((resolve, reject) => {
    const send = url.protocol === 'https:' ? httpsRequest : httpRequest;
    const req = send(
      url,
      {
        method: 'GET',
        lookup: publicOnlyLookup,
        timeout: 12_000,
        headers: { 'user-agent': 'Infonits-Website-Monitor/1.0', accept: 'text/html' },
      },
      (res: IncomingMessage) => {
        const status = res.statusCode ?? 0;
        const location = res.headers.location ?? '';
        if (status >= 300 && status < 400) {
          res.destroy();
          return resolve({ status, location, html: '' });
        }
        let html = '';
        res.setEncoding('utf8');
        res.on('data', (chunk: string) => {
          html += chunk;
          if (html.length >= 512_000) res.destroy();
        });
        res.on('close', () => resolve({ status, location, html }));
        res.on('error', reject);
      },
    );
    req.on('timeout', () => req.destroy(new Error('The website took too long to answer.')));
    req.on('error', reject);
    req.end();
  });
}

/** Reads the home page (at most 512 KB) through the same public-address checks as monitoring. */
async function readHomePage(value: string) {
  let current = await validatePublicWebsiteUrl(value);
  for (let redirect = 0; redirect <= 4; redirect += 1) {
    const page = await getPinned(current);
    if (page.status >= 300 && page.status < 400) {
      if (!page.location) break;
      current = await validatePublicWebsiteUrl(new URL(page.location, current).toString());
      continue;
    }
    return { url: current.toString(), html: page.html };
  }
  return { url: current.toString(), html: '' };
}

/** Everything that can be learned from a website address, for filling in a new site. */
export async function lookupWebsite(value: string): Promise<WebsiteLookup> {
  let address = value.trim();
  if (!/^https?:\/\//i.test(address)) address = `https://${address}`;
  const start = await validatePublicWebsiteUrl(address);
  const [page, check, ssl, domain, hostingGuess] = await Promise.all([
    readHomePage(start.toString()).catch(() => ({ url: start.toString(), html: '' })),
    checkWebsite(start.toString()),
    checkSslExpiry(start.toString()),
    checkDomainExpiry(start.toString()),
    guessHosting(start.hostname),
  ]);
  const final = new URL(page.url);
  final.pathname = '/';
  final.search = '';
  return {
    url: final.toString(),
    name: siteNameFromHtml(page.html),
    wordpress: /\/wp-content\/|\/wp-includes\/|wp-json|<meta[^>]+generator[^>]+WordPress/i.test(
      page.html,
    ),
    hostingGuess,
    check,
    ssl,
    domain,
  };
}
