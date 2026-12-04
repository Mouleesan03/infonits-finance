import { timingSafeEqual } from 'node:crypto';
import { checkDomainExpiry, checkSslExpiry, checkWebsite } from '@/lib/website-monitor';
import { serviceDatabase, websitesFromWorkspace, withUptime } from '@/lib/website-workspace';

// Uptime is checked on every run (call this route every 5–15 minutes from a scheduler);
// SSL and domain expiry are looked up once a day.
const UPTIME_EVERY_MS = 4 * 60 * 1000;
const EXPIRY_EVERY_MS = 20 * 60 * 60 * 1000;

export const runtime = 'nodejs';
export const maxDuration = 300;

function authorized(value: string | null, expected: string) {
  const supplied = value?.replace(/^Bearer\s+/i, '') ?? '';
  const left = Buffer.from(supplied);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function GET(request: Request) {
  // Vercel sends CRON_SECRET as a Bearer token. Without the secret the job never runs,
  // because a User-Agent header can be faked by anyone.
  const secret = process.env.CRON_SECRET;
  if (!secret || !authorized(request.headers.get('authorization'), secret)) {
    return Response.json({ error: 'Unauthorized.' }, { status: 401 });
  }
  try {
    const db = serviceDatabase();
    const { data: rows, error } = await db
      .from('local_workspaces')
      .select('user_id,data,updated_at')
      .limit(100);
    if (error) throw error;
    let checked = 0;
    let saved = 0;
    for (const row of rows ?? []) {
      const workspace = row.data as Record<string, unknown>;
      const office = (workspace.office ?? {}) as Record<string, unknown>;
      const allSites = websitesFromWorkspace(workspace);
      const sites = allSites.slice(0, 100);
      const nextSites = [...allSites];
      for (let start = 0; start < sites.length; start += 5) {
        const batch = sites.slice(start, start + 5);
        const results = await Promise.all(
          batch.map(async (site) => {
            if (typeof site.websiteUrl !== 'string' || !site.websiteUrl.trim()) return site;
            const lastChecked =
              typeof site.lastChecked === 'string' ? Date.parse(site.lastChecked) : Number.NaN;
            if (Number.isFinite(lastChecked) && Date.now() - lastChecked < UPTIME_EVERY_MS) {
              return site;
            }
            checked += 1;
            const url = site.websiteUrl.trim();
            const result = await checkWebsite(url);
            const lastExpiry =
              typeof site.expiryCheckedAt === 'string'
                ? Date.parse(site.expiryCheckedAt)
                : Number.NaN;
            const expiryDue =
              !Number.isFinite(lastExpiry) || Date.now() - lastExpiry > EXPIRY_EVERY_MS;
            const [ssl, domain] = expiryDue
              ? await Promise.all([checkSslExpiry(url), checkDomainExpiry(url)])
              : [null, null];
            return {
              ...site,
              siteStatus: result.status,
              lastChecked: result.checkedAt,
              monitorHttpStatus: result.httpStatus,
              monitorResponseMs: result.responseMs,
              monitorFinalUrl: result.finalUrl,
              monitorError: result.error,
              uptimeLog: withUptime(site, {
                id: result.checkedAt,
                status: result.status,
                ms: result.responseMs,
              }),
              ...(result.status === 'Online' ? {} : { lastDownAt: result.checkedAt }),
              ...(ssl && domain
                ? {
                    expiryCheckedAt: result.checkedAt,
                    sslExpires: ssl.expires || site.sslExpires,
                    sslIssuer: ssl.issuer || site.sslIssuer,
                    domainExpires: domain.expires || site.domainExpires,
                    domainRegistrar: domain.registrar || site.domainRegistrar,
                    domainLookupError: domain.error,
                    // A published registry date is more reliable than a typed one.
                    ...(domain.expires ? { domainDue: domain.expires } : {}),
                  }
                : {}),
            };
          }),
        );
        nextSites.splice(start, results.length, ...results);
      }
      if (!sites.length) continue;
      const nextData = { ...workspace, office: { ...office, renewals: nextSites } };
      const { data: updated, error: updateError } = await db
        .from('local_workspaces')
        .update({ data: nextData })
        .eq('user_id', row.user_id)
        .eq('updated_at', row.updated_at)
        .select('user_id')
        .maybeSingle();
      if (updateError) throw updateError;
      if (updated) saved += 1;
    }
    return Response.json({ ok: true, checked, workspacesUpdated: saved });
  } catch (error) {
    console.error('Scheduled website monitoring failed', error);
    return Response.json({ error: 'Scheduled monitoring failed.' }, { status: 500 });
  }
}
