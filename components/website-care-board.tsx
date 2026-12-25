'use client';

import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpCircle,
  Bug,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Globe2,
  Loader2,
  LogIn,
  Lock,
  LockOpen,
  Palette,
  Pencil,
  PlugZap,
  Puzzle,
  RefreshCw,
  Search,
  Server,
  Settings2,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  TrendingDown,
  TrendingUp,
  UserRound,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { FormModal } from './ui/form-modal';

export type CarePlugin = {
  file: string;
  name: string;
  version: string;
  newVersion: string;
  active: boolean;
  autoUpdate: boolean;
};
export type CareTheme = {
  slug: string;
  name: string;
  version: string;
  newVersion: string;
  active: boolean;
};
export type CareCommand = {
  id: string;
  type: string;
  target?: string;
  label?: string;
  status: 'pending' | 'sent' | 'done' | 'failed';
  createdAt: string;
  sentAt?: string;
  finishedAt?: string;
  message?: string;
};
export type CareActivity = { id: string; at: string; type: string; text: string; user: string };
export type CareError = {
  id: string;
  level: string;
  message: string;
  file: string;
  line: number;
  count: number;
  lastAt: string;
};
export type CareShop = {
  currency: string;
  lastOrderAt: string;
  processing: number;
  truncated: boolean;
  daily: { date: string; orders: number; revenue: number }[];
};
export type CareSite = {
  id: string;
  website: string;
  username: string;
  websiteUrl: string;
  domainLogin?: string;
  serverLogin?: string;
  domainProvider?: string;
  hostingProvider?: string;
  hostingPlan?: string;
  siteStatus?: 'Unknown' | 'Online' | 'Issue' | 'Offline' | 'Maintenance';
  lastChecked?: string;
  monitorHttpStatus?: number | null;
  monitorResponseMs?: number | null;
  monitorFinalUrl?: string;
  monitorError?: string;
  agentConnected?: boolean;
  agentTokenVersion?: string;
  agentLastSeen?: string;
  agentSiteUrl?: string;
  agentVersion?: string;
  siteName?: string;
  wordpressVersion?: string;
  coreUpdate?: string;
  phpVersion?: string;
  databaseVersion?: string;
  activeTheme?: string;
  pluginUpdates?: number;
  themeUpdates?: number;
  debugEnabled?: boolean;
  httpsEnabled?: boolean;
  remoteUpdates?: boolean;
  updateLock?: boolean;
  failedLogins?: number;
  errorLogFound?: boolean;
  agentActivity?: CareActivity[];
  agentErrors?: CareError[];
  shop?: CareShop | null;
  agentPlugins?: CarePlugin[];
  agentThemes?: CareTheme[];
  agentCommands?: CareCommand[];
  uptimeLog?: { id: string; status: string; ms: number | null }[];
  sslExpires?: string;
  sslIssuer?: string;
  domainExpires?: string;
  domainRegistrar?: string;
  domainLookupError?: string;
  expiryCheckedAt?: string;
  wordpressDetected?: boolean;
  notes?: string;
  domainDue: string;
  hostingDue: string;
};

type Draft = Pick<
  CareSite,
  | 'website'
  | 'username'
  | 'websiteUrl'
  | 'domainLogin'
  | 'serverLogin'
  | 'domainProvider'
  | 'hostingProvider'
  | 'hostingPlan'
  | 'notes'
  | 'domainDue'
  | 'hostingDue'
>;
const blankDraft: Draft = {
  website: '',
  username: '',
  websiteUrl: '',
  domainLogin: '',
  serverLogin: '',
  domainProvider: '',
  hostingProvider: '',
  hostingPlan: '',
  notes: '',
  domainDue: '',
  hostingDue: '',
};

type Tab = 'overview' | 'plugins' | 'activity' | 'store' | 'renewals' | 'connect' | 'edit';
type Filter = 'all' | 'issues' | 'updates' | 'renewals' | 'unlinked';

const DAY = 86_400_000;
// Whole days from today to the date, both as local calendar days (not UTC midnight).
const daysUntil = (date?: string) => {
  if (!date) return null;
  const [year, month, day] = date.slice(0, 10).split('-').map(Number);
  if (!year || !month || !day) return null;
  const now = new Date();
  return Math.round(
    (Date.UTC(year, month - 1, day) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) /
      DAY,
  );
};
const ago = (iso?: string) => {
  if (!iso) return 'never';
  const minutes = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours} h ago`;
  return `${Math.round(hours / 24)} days ago`;
};
const shortDate = (date?: string) =>
  date
    ? new Date(`${date.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : '—';
const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
};
/** example.com for https://www.example.com/page: used to compare website addresses. */
const hostKey = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/[/?#].*$/, '');
// Dark enough for white initials in light and dark mode.
const avatarColors = ['#1766b3', '#0b766c', '#b8431f', '#7447c2', '#a3325f', '#8a5a10', '#565960'];
const avatarColor = (id: string) =>
  avatarColors[[...id].reduce((sum, char) => sum + char.charCodeAt(0), 0) % avatarColors.length];
// The agent reports every 15 minutes; an hour of silence means it has stopped.
const agentSilent = (site: CareSite) =>
  Boolean(
    site.agentConnected &&
    site.agentLastSeen &&
    Date.now() - Date.parse(site.agentLastSeen) > 60 * 60 * 1000,
  );
const updatesOf = (site: CareSite) =>
  (site.pluginUpdates ?? 0) + (site.themeUpdates ?? 0) + (site.coreUpdate ? 1 : 0);
const uptimeOf = (site: CareSite) => {
  const log = site.uptimeLog ?? [];
  if (!log.length) return null;
  return (
    Math.round((log.filter((entry) => entry.status === 'Online').length / log.length) * 1000) / 10
  );
};
const renewalTone = (days: number | null) =>
  days === null
    ? 'is-none'
    : days < 0
      ? 'is-bad'
      : days <= 14
        ? 'is-bad'
        : days <= 30
          ? 'is-warn'
          : 'is-good';
const renewalText = (days: number | null) =>
  days === null
    ? 'Not set'
    : days < 0
      ? `${Math.abs(days)}d overdue`
      : days === 0
        ? 'Today'
        : `${days}d`;

// Version 2.1 of the agent adds the update lock, change log, PHP errors and store summary.
const agentAtLeast = (site: CareSite, wanted: string) => {
  const have = (site.agentVersion ?? '0').split('.').map(Number);
  const want = wanted.split('.').map(Number);
  for (let index = 0; index < want.length; index += 1) {
    if ((have[index] ?? 0) !== want[index]) return (have[index] ?? 0) > want[index];
  }
  return true;
};
const fatalsToday = (site: CareSite) =>
  (site.agentErrors ?? []).filter(
    (error) => error.level === 'Fatal' && Date.now() - Date.parse(error.lastAt) < DAY,
  ).length;
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
function shopStats(shop: CareShop) {
  const orders = sum(shop.daily.map((day) => day.orders));
  const revenue = sum(shop.daily.map((day) => day.revenue));
  const last7 = sum(shop.daily.slice(-7).map((day) => day.orders));
  const previous7 = sum(shop.daily.slice(-14, -7).map((day) => day.orders));
  const sinceDays = shop.lastOrderAt ? (Date.now() - Date.parse(shop.lastOrderAt)) / DAY : null;
  // Quiet compared with the store's usual pace: worth checking that checkout works.
  const quiet =
    sinceDays !== null && orders > 0 && ((orders / 30 >= 1 && sinceDays >= 2) || sinceDays >= 7);
  return { orders, revenue, last7, previous7, sinceDays, quiet };
}
const money = (value: number, currency: string) => {
  try {
    return new Intl.NumberFormat('en', {
      style: 'currency',
      currency,
      notation: value >= 100_000 ? 'compact' : 'standard',
      maximumFractionDigits: value >= 100_000 ? 1 : 0,
    }).format(value);
  } catch {
    return `${currency} ${Math.round(value).toLocaleString('en')}`;
  }
};
const dayLabel = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });

type Alert = { siteId: string; tone: 'bad' | 'warn'; text: string; tab: Tab };

function alertsFor(site: CareSite): Alert[] {
  const list: Alert[] = [];
  const name = site.siteName || site.website;
  if (site.siteStatus === 'Offline')
    list.push({ siteId: site.id, tone: 'bad', text: `${name} is down`, tab: 'overview' });
  if (site.siteStatus === 'Issue')
    list.push({
      siteId: site.id,
      tone: 'bad',
      text: `${name} returns HTTP ${site.monitorHttpStatus ?? 'error'}`,
      tab: 'overview',
    });
  const ssl = daysUntil(site.sslExpires);
  if (ssl !== null && ssl <= 14)
    list.push({
      siteId: site.id,
      tone: 'bad',
      text: ssl < 0 ? `${name} SSL has expired` : `${name} SSL expires in ${ssl} days`,
      tab: 'renewals',
    });
  const domain = daysUntil(site.domainDue);
  if (domain !== null && domain <= 30)
    list.push({
      siteId: site.id,
      tone: domain <= 14 ? 'bad' : 'warn',
      text: domain < 0 ? `${name} domain is overdue` : `${name} domain renews in ${domain} days`,
      tab: 'renewals',
    });
  const hosting = daysUntil(site.hostingDue);
  if (hosting !== null && hosting <= 30)
    list.push({
      siteId: site.id,
      tone: hosting <= 14 ? 'bad' : 'warn',
      text:
        hosting < 0 ? `${name} hosting is overdue` : `${name} hosting renews in ${hosting} days`,
      tab: 'renewals',
    });
  if (agentSilent(site))
    list.push({
      siteId: site.id,
      tone: 'warn',
      text: `${name} agent has not reported for ${ago(site.agentLastSeen).replace(' ago', '')}`,
      tab: 'connect',
    });
  const updates = updatesOf(site);
  if (updates)
    list.push({
      siteId: site.id,
      tone: 'warn',
      text: `${name} has ${updates} update${updates === 1 ? '' : 's'} waiting`,
      tab: 'plugins',
    });
  if (site.agentConnected && site.debugEnabled)
    list.push({ siteId: site.id, tone: 'warn', text: `${name} has WP_DEBUG on`, tab: 'overview' });
  const fatals = fatalsToday(site);
  if (fatals)
    list.push({
      siteId: site.id,
      tone: 'bad',
      text: `${name} has ${fatals} PHP fatal error${fatals === 1 ? '' : 's'} today`,
      tab: 'activity',
    });
  if ((site.failedLogins ?? 0) >= 20)
    list.push({
      siteId: site.id,
      tone: 'warn',
      text: `${name} had ${site.failedLogins} failed logins in 24 h`,
      tab: 'activity',
    });
  if (site.shop) {
    const stats = shopStats(site.shop);
    if (stats.quiet && stats.sinceDays !== null)
      list.push({
        siteId: site.id,
        tone: 'warn',
        text: `${name} has had no orders for ${Math.floor(stats.sinceDays)} days`,
        tab: 'store',
      });
  }
  return list;
}

export function WebsiteCareBoard({
  items,
  formOpen,
  setFormOpen,
  onChange,
}: {
  items: CareSite[];
  formOpen: boolean;
  setFormOpen: (value: boolean) => void;
  onChange: (items: CareSite[]) => void;
}) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [openId, setOpenId] = useState('');
  const [tab, setTab] = useState<Tab>('overview');
  const [checkingId, setCheckingId] = useState('');
  const [message, setMessage] = useState('');

  const open = items.find((item) => item.id === openId);
  const alerts = items
    .flatMap(alertsFor)
    .toSorted((a, b) => (a.tone === b.tone ? 0 : a.tone === 'bad' ? -1 : 1));
  const online = items.filter((item) => item.siteStatus === 'Online').length;
  const down = items.filter(
    (item) => item.siteStatus === 'Offline' || item.siteStatus === 'Issue',
  ).length;
  const totalUpdates = items.reduce((total, item) => total + updatesOf(item), 0);
  const connected = items.filter((item) => item.agentConnected).length;
  const renewalsSoon = items.filter((item) =>
    [item.domainDue, item.hostingDue, item.sslExpires].some((date) => {
      const days = daysUntil(date);
      return days !== null && days <= 30;
    }),
  ).length;

  const matches = (item: CareSite) => {
    if (filter === 'issues') return alertsFor(item).some((alert) => alert.tone === 'bad');
    if (filter === 'updates') return updatesOf(item) > 0;
    if (filter === 'renewals')
      return [item.domainDue, item.hostingDue, item.sslExpires].some((date) => {
        const days = daysUntil(date);
        return days !== null && days <= 30;
      });
    if (filter === 'unlinked') return !item.agentConnected;
    return true;
  };
  const visible = items
    .filter(matches)
    .filter((item) =>
      `${item.website} ${item.websiteUrl} ${item.hostingProvider ?? ''}`
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
    );
  const filters: { key: Filter; label: string; count: number }[] = [
    { key: 'all', label: 'All', count: items.length },
    {
      key: 'issues',
      label: 'Issues',
      count: items.filter((item) => alertsFor(item).some((alert) => alert.tone === 'bad')).length,
    },
    { key: 'updates', label: 'Updates', count: items.filter((item) => updatesOf(item) > 0).length },
    { key: 'renewals', label: 'Renewing soon', count: renewalsSoon },
    { key: 'unlinked', label: 'No agent', count: items.length - connected },
  ];

  const upcoming = items
    .flatMap((item) => [
      { site: item, kind: 'Domain', date: item.domainDue, Icon: Globe2 },
      { site: item, kind: 'Hosting', date: item.hostingDue, Icon: Server },
      { site: item, kind: 'SSL', date: item.sslExpires ?? '', Icon: ShieldCheck },
    ])
    .filter((row) => row.date && (daysUntil(row.date) ?? 999) <= 90)
    .toSorted((a, b) => a.date.localeCompare(b.date))
    .slice(0, 8);

  // Async callers (Check now, Connect) patch after an await: read the latest list, not
  // the one captured when they started, so edits made meanwhile are kept.
  const latestItems = useRef(items);
  useEffect(() => {
    latestItems.current = items;
  }, [items]);
  function patch(id: string, change: Partial<CareSite>) {
    onChange(latestItems.current.map((item) => (item.id === id ? { ...item, ...change } : item)));
  }
  function openSite(id: string, nextTab: Tab = 'overview') {
    setOpenId(id);
    setTab(nextTab);
  }

  async function checkNow(site: CareSite) {
    if (!site.websiteUrl) {
      setMessage('Add the website URL before checking.');
      return;
    }
    setCheckingId(site.id);
    setMessage('');
    try {
      const response = await fetch('/api/website-care/check', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ siteId: site.id }),
      });
      const result = (await response.json()) as {
        error?: string;
        check?: {
          status: 'Online' | 'Issue' | 'Offline';
          checkedAt: string;
          httpStatus: number | null;
          responseMs: number | null;
          finalUrl: string;
          error: string;
        };
        ssl?: { expires: string; issuer: string; error: string };
        domain?: { expires: string; registrar: string; error: string };
      };
      if (!response.ok || !result.check) throw new Error(result.error || 'Website check failed.');
      const { check, ssl, domain } = result;
      patch(site.id, {
        siteStatus: check.status,
        lastChecked: check.checkedAt,
        monitorHttpStatus: check.httpStatus,
        monitorResponseMs: check.responseMs,
        monitorFinalUrl: check.finalUrl,
        monitorError: check.error,
        uptimeLog: [
          ...(site.uptimeLog ?? []),
          { id: check.checkedAt, status: check.status, ms: check.responseMs },
        ].slice(-96),
        expiryCheckedAt: check.checkedAt,
        ...(ssl?.expires ? { sslExpires: ssl.expires, sslIssuer: ssl.issuer } : {}),
        ...(domain
          ? {
              domainExpires: domain.expires || site.domainExpires,
              domainRegistrar: domain.registrar || site.domainRegistrar,
              domainLookupError: domain.error,
              ...(domain.expires ? { domainDue: domain.expires } : {}),
            }
          : {}),
      });
      setMessage(
        `${site.siteName || site.website}: ${check.status}${check.httpStatus ? ` · HTTP ${check.httpStatus}` : ''}${check.responseMs ? ` · ${check.responseMs} ms` : ''}`,
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Website check failed.');
    } finally {
      setCheckingId('');
    }
  }

  function queue(site: CareSite, type: string, label: string, target?: string) {
    const command: CareCommand = {
      id: crypto.randomUUID(),
      type,
      target,
      label,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    patch(site.id, { agentCommands: [...(site.agentCommands ?? []), command].slice(-40) });
    setMessage(
      `${label} queued for ${site.siteName || site.website}. It runs on the site's next report (within 15 minutes).`,
    );
  }

  function saveDraft(
    value: Draft,
    id?: string,
    extra: Partial<CareSite> = {},
    next: Tab = 'connect',
  ) {
    if (id) {
      patch(id, { ...value, ...extra });
    } else {
      const site: CareSite = {
        id: crypto.randomUUID(),
        siteStatus: 'Unknown',
        ...extra,
        ...value,
      };
      onChange([site, ...items]);
      openSite(site.id, next);
    }
    setFormOpen(false);
  }

  return (
    <div className="care-board">
      <section className="care-kpis" aria-label="Website care summary">
        <div>
          <span className="care-kpi-icon is-blue">
            <Globe2 size={16} />
          </span>
          <small>Websites</small>
          <strong>{items.length}</strong>
          <em>{connected} with agent</em>
        </div>
        <div>
          <span className={`care-kpi-icon ${down ? 'is-red' : 'is-green'}`}>
            {down ? <WifiOff size={16} /> : <Wifi size={16} />}
          </span>
          <small>Online now</small>
          <strong>
            {online}
            <span>/{items.length}</span>
          </strong>
          <em className={down ? 'is-bad' : ''}>
            {down ? `${down} down or erroring` : 'All reachable'}
          </em>
        </div>
        <div>
          <span className="care-kpi-icon is-amber">
            <ArrowUpCircle size={16} />
          </span>
          <small>Updates waiting</small>
          <strong>{totalUpdates}</strong>
          <em>Plugins, themes and core</em>
        </div>
        <div>
          <span className="care-kpi-icon is-violet">
            <CalendarClock size={16} />
          </span>
          <small>Renewals · 30 days</small>
          <strong>{renewalsSoon}</strong>
          <em>Domain, hosting or SSL</em>
        </div>
      </section>

      {message && (
        <p className="care-message" role="status">
          {message}
        </p>
      )}

      <div className="care-layout">
        <div className="care-main">
          <div className="care-toolbar">
            <label className="care-search">
              <Search size={15} />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search websites"
                aria-label="Search websites"
              />
            </label>
            <div className="care-filters" role="tablist" aria-label="Filter websites">
              {filters.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  role="tab"
                  aria-selected={filter === item.key}
                  className={filter === item.key ? 'active' : ''}
                  onClick={() => setFilter(item.key)}
                >
                  {item.label}
                  <b>{item.count}</b>
                </button>
              ))}
            </div>
          </div>

          {visible.length ? (
            <div className="care-grid">
              {visible.map((site) => (
                <SiteCard
                  key={site.id}
                  site={site}
                  checking={checkingId === site.id}
                  onCheck={() => void checkNow(site)}
                  onOpen={(nextTab) => openSite(site.id, nextTab)}
                />
              ))}
            </div>
          ) : (
            <div className="care-empty">
              <Globe2 size={26} />
              <strong>{items.length ? 'No websites match' : 'No websites yet'}</strong>
              <p>
                {items.length
                  ? 'Try another filter.'
                  : 'Add a client website, then install the agent plugin to see its health here.'}
              </p>
              {!items.length && (
                <button
                  type="button"
                  className="button button-primary"
                  onClick={() => setFormOpen(true)}
                >
                  Add website
                </button>
              )}
            </div>
          )}
        </div>

        <aside className="care-side">
          <section className="care-card">
            <header>
              <h2>
                <AlertTriangle size={15} /> Needs attention
              </h2>
              <span>{alerts.length}</span>
            </header>
            {alerts.length ? (
              <ul className="care-alerts">
                {alerts.slice(0, 7).map((alert, index) => (
                  <li key={`${alert.siteId}-${index}`}>
                    <button type="button" onClick={() => openSite(alert.siteId, alert.tab)}>
                      <i className={`is-${alert.tone}`} />
                      <span>{alert.text}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="care-allgood">
                <CheckCircle2 size={16} /> Everything looks healthy.
              </p>
            )}
          </section>
          <section className="care-card">
            <header>
              <h2>
                <CalendarClock size={15} /> Coming renewals
              </h2>
              <span>90 days</span>
            </header>
            {upcoming.length ? (
              <ul className="care-renewals">
                {upcoming.map(({ site, kind, date, Icon }) => {
                  const days = daysUntil(date);
                  return (
                    <li key={`${site.id}-${kind}`}>
                      <button type="button" onClick={() => openSite(site.id, 'renewals')}>
                        <span className={`care-renewal-icon ${renewalTone(days)}`}>
                          <Icon size={14} />
                        </span>
                        <span>
                          <b>{site.website}</b>
                          <small>
                            {kind} · {shortDate(date)}
                          </small>
                        </span>
                        <em className={renewalTone(days)}>{renewalText(days)}</em>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="care-allgood">
                <CheckCircle2 size={16} /> Nothing renews in the next 90 days.
              </p>
            )}
          </section>
        </aside>
      </div>

      {open && (
        <SiteDrawer
          key={open.id}
          site={open}
          tab={tab}
          setTab={setTab}
          checking={checkingId === open.id}
          onCheck={() => void checkNow(open)}
          onQueue={(type, label, target) => queue(open, type, label, target)}
          onPatch={(change) => patch(open.id, change)}
          onSave={(value, extra) => saveDraft(value, open.id, extra)}
          onDelete={() => {
            onChange(items.filter((item) => item.id !== open.id));
            setOpenId('');
          }}
          onMessage={setMessage}
          onClose={() => setOpenId('')}
        />
      )}
      {formOpen && (
        <FormModal
          title="Add website"
          subtitle="Enter the address and the rest fills in. You can connect the agent next."
          icon={<Globe2 size={18} />}
          className="care-form-modal"
          onClose={() => setFormOpen(false)}
        >
          <SiteForm
            initial={blankDraft}
            isNew
            existing={items}
            onSave={(value, extra, next) => saveDraft(value, undefined, extra, next)}
            onCancel={() => setFormOpen(false)}
          />
        </FormModal>
      )}
    </div>
  );
}

function UptimeBars({ site, count = 24 }: { site: CareSite; count?: number }) {
  const log = (site.uptimeLog ?? []).slice(-count);
  const empty = Array.from({ length: Math.max(0, count - log.length) });
  return (
    <div className="care-bars" aria-label="Recent checks">
      {empty.map((_, index) => (
        <i key={`empty-${index}`} className="is-empty" />
      ))}
      {log.map((entry) => (
        <i
          key={entry.id}
          className={
            entry.status === 'Online' ? 'is-up' : entry.status === 'Issue' ? 'is-issue' : 'is-down'
          }
          title={`${new Date(entry.id).toLocaleString('en-GB')}: ${entry.status}${entry.ms ? ` · ${entry.ms} ms` : ''}`}
        />
      ))}
    </div>
  );
}

function SiteCard({
  site,
  checking,
  onCheck,
  onOpen,
}: {
  site: CareSite;
  checking: boolean;
  onCheck: () => void;
  onOpen: (tab: Tab) => void;
}) {
  const status = site.siteStatus ?? 'Unknown';
  const uptime = uptimeOf(site);
  const updates = updatesOf(site);
  const renewals = [
    { label: 'Domain', days: daysUntil(site.domainDue) },
    { label: 'Hosting', days: daysUntil(site.hostingDue) },
    { label: 'SSL', days: daysUntil(site.sslExpires) },
  ];
  return (
    <article className={`care-site is-${status.toLowerCase()}`}>
      <header>
        <span className="care-avatar" style={{ background: avatarColor(site.id) }}>
          {site.website
            .replace(/^www\./, '')
            .slice(0, 1)
            .toUpperCase()}
        </span>
        <div>
          <h3>{site.siteName || site.website}</h3>
          {site.websiteUrl ? (
            <a href={site.websiteUrl} target="_blank" rel="noreferrer">
              {hostOf(site.websiteUrl)} <ExternalLink size={11} />
            </a>
          ) : (
            <small>No address yet</small>
          )}
        </div>
        <span className={`care-status is-${status.toLowerCase()}`}>
          <i />
          {status === 'Issue' ? `HTTP ${site.monitorHttpStatus ?? '!'}` : status}
        </span>
      </header>

      <div className="care-uptime">
        <UptimeBars site={site} />
        <div>
          <span>{uptime === null ? 'No checks yet' : `${uptime}% uptime`}</span>
          <span>{site.monitorResponseMs ? `${site.monitorResponseMs} ms` : ''}</span>
        </div>
      </div>

      <div className="care-facts">
        {site.wordpressVersion || site.phpVersion ? (
          <>
            <span title="WordPress">
              <b>WP</b> {site.wordpressVersion || '—'}
            </span>
            <span title="PHP">
              <b>PHP</b> {site.phpVersion || '—'}
            </span>
          </>
        ) : (
          <span title="Found when the website was added">
            <b>
              {site.wordpressDetected === false
                ? 'Not WordPress'
                : site.wordpressDetected
                  ? 'WordPress'
                  : 'Platform unknown'}
            </b>
          </span>
        )}
        <button
          type="button"
          className={`care-updates ${updates ? 'has-updates' : ''}`}
          onClick={() => onOpen('plugins')}
          disabled={!site.agentConnected}
        >
          <ArrowUpCircle size={13} />
          {site.agentConnected
            ? updates
              ? `${updates} update${updates === 1 ? '' : 's'}`
              : 'Up to date'
            : 'No agent'}
        </button>
        {site.updateLock && (
          <span className="care-lock-chip" title="Updates are locked">
            <Lock size={12} /> Locked
          </span>
        )}
      </div>

      {site.shop && <ShopRow shop={site.shop} onOpen={() => onOpen('store')} />}

      <div className="care-renewal-chips">
        {renewals.map((item) => (
          <span key={item.label} className={renewalTone(item.days)}>
            <small>{item.label}</small>
            <b>{renewalText(item.days)}</b>
          </span>
        ))}
      </div>

      <footer>
        <span
          className={`care-agent ${site.agentConnected ? (agentSilent(site) ? 'is-silent' : 'is-on') : ''}`}
        >
          <PlugZap size={13} />
          {site.agentConnected ? `Agent · ${ago(site.agentLastSeen)}` : 'Agent not connected'}
        </span>
        <div>
          <button
            type="button"
            className="care-icon-button"
            onClick={onCheck}
            disabled={checking}
            aria-label={`Check ${site.website} now`}
          >
            {checking ? <Loader2 size={15} className="care-spin" /> : <RefreshCw size={15} />}
          </button>
          <button
            type="button"
            className="care-manage"
            onClick={() => onOpen(site.agentConnected ? 'overview' : 'connect')}
          >
            {site.agentConnected ? 'Manage' : 'Connect'}
          </button>
        </div>
      </footer>
    </article>
  );
}

function SiteDrawer({
  site,
  tab,
  setTab,
  checking,
  onCheck,
  onQueue,
  onPatch,
  onSave,
  onDelete,
  onMessage,
  onClose,
}: {
  site: CareSite;
  tab: Tab;
  setTab: (tab: Tab) => void;
  checking: boolean;
  onCheck: () => void;
  onQueue: (type: string, label: string, target?: string) => void;
  onPatch: (change: Partial<CareSite>) => void;
  onSave: (value: Draft, extra?: Partial<CareSite>) => void;
  onDelete: () => void;
  onMessage: (message: string) => void;
  onClose: () => void;
}) {
  const [pairing, setPairing] = useState<{ setupCode: string; pluginUrl: string } | null>(null);
  const wpAdmin = (() => {
    try {
      return site.websiteUrl ? new URL('/wp-admin/', site.websiteUrl).toString() : '';
    } catch {
      return '';
    }
  })();
  const [pairError, setPairError] = useState('');
  const [pairBusy, setPairBusy] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const tabsRef = useRef<HTMLDivElement>(null);
  // Keep the chosen tab in view when the tab strip scrolls sideways (phones).
  useEffect(() => {
    // The dialog mounts its content a frame later, so measure on the next frame.
    const frame = requestAnimationFrame(() => {
      const strip = tabsRef.current;
      const active = strip?.querySelector<HTMLElement>('[aria-selected="true"]');
      if (!strip || !active) return;
      const box = strip.getBoundingClientRect();
      const item = active.getBoundingClientRect();
      if (item.left < box.left || item.right > box.right) {
        strip.scrollLeft += item.left - box.left - 16;
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [tab]);
  const plugins = (site.agentPlugins ?? []).toSorted(
    (a, b) =>
      Number(Boolean(b.newVersion)) - Number(Boolean(a.newVersion)) || a.name.localeCompare(b.name),
  );
  const themes = site.agentThemes ?? [];
  const commands = (site.agentCommands ?? []).toReversed();
  const waiting = (target?: string, type?: string) =>
    (site.agentCommands ?? []).find(
      (command) =>
        (command.status === 'pending' || command.status === 'sent') &&
        (target === undefined || command.target === target) &&
        (type === undefined || command.type === type),
    );
  const canControl = Boolean(site.agentConnected && site.remoteUpdates !== false);
  const pluginUpdates = plugins.filter((plugin) => plugin.newVersion).length;
  const lockPending = waiting(undefined, 'lock_updates') ?? waiting(undefined, 'unlock_updates');
  const canLock = canControl && agentAtLeast(site, '2.1.0');
  const tabs: { key: Tab; label: string; short?: string; badge?: number }[] = [
    { key: 'overview', label: 'Overview' },
    {
      key: 'plugins',
      label: 'Plugins & themes',
      short: 'Plugins',
      badge: updatesOf(site) || undefined,
    },
    { key: 'activity', label: 'Activity', badge: site.agentErrors?.length || undefined },
    ...(site.shop ? [{ key: 'store' as const, label: 'Store' }] : []),
    { key: 'renewals', label: 'Renewals' },
    { key: 'connect', label: 'Agent' },
    { key: 'edit', label: 'Details' },
  ];

  async function connect() {
    if (pairBusy) return;
    setPairBusy(true);
    setPairError('');
    try {
      // A website added a moment ago may still be saving to the cloud: retry briefly.
      let response: Response | null = null;
      for (let attempt = 0; attempt < 4; attempt += 1) {
        if (attempt) await new Promise((resolve) => setTimeout(resolve, 1500));
        response = await fetch('/api/website-care/pair', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ siteId: site.id }),
        });
        if (response.status !== 404) break;
      }
      if (!response) throw new Error('Unable to create a connection code.');
      const result = (await response.json()) as {
        error?: string;
        tokenVersion?: string;
        setupCode?: string;
        pluginUrl?: string;
      };
      if (!response.ok || !result.setupCode || !result.pluginUrl || !result.tokenVersion) {
        throw new Error(result.error || 'Unable to create a connection code.');
      }
      onPatch({ agentTokenVersion: result.tokenVersion });
      setPairing({ setupCode: result.setupCode, pluginUrl: result.pluginUrl });
    } catch (error) {
      setPairError(
        error instanceof Error
          ? `${error.message} Connection codes need the cloud workspace to be signed in and online.`
          : 'Unable to create a connection code.',
      );
    } finally {
      setPairBusy(false);
    }
  }

  // A new token version makes every old connection code stop working at once.
  function disconnectAgent() {
    onPatch({ agentTokenVersion: crypto.randomUUID(), agentConnected: false });
    setPairing(null);
    setConfirmDisconnect(false);
    onMessage(
      `${site.siteName || site.website}: agent disconnected. Old connection codes no longer work.`,
    );
  }

  return (
    <FormModal
      title={site.siteName || site.website}
      subtitle={site.websiteUrl ? hostOf(site.websiteUrl) : 'No address yet'}
      icon={<Globe2 size={18} />}
      className="care-drawer"
      onClose={onClose}
    >
      <div className="care-drawer-body">
        <div className="care-drawer-top">
          <span className={`care-status is-${(site.siteStatus ?? 'Unknown').toLowerCase()}`}>
            <i />
            {site.siteStatus ?? 'Unknown'}
          </span>
          <small>Checked {ago(site.lastChecked)}</small>
          <span className="care-spacer" />
          <button
            type="button"
            className="button button-outline"
            onClick={onCheck}
            disabled={checking}
            aria-label="Check now"
          >
            {checking ? <Loader2 size={14} className="care-spin" /> : <RefreshCw size={14} />}
            <span className="care-btn-label">Check now</span>
          </button>
        </div>
        <div className="care-tabs" role="tablist" ref={tabsRef}>
          {tabs.map((item) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={tab === item.key}
              className={tab === item.key ? 'active' : ''}
              onClick={() => setTab(item.key)}
            >
              {item.short ? (
                <>
                  <span className="care-tab-long">{item.label}</span>
                  <span className="care-tab-short">{item.short}</span>
                </>
              ) : (
                item.label
              )}
              {item.badge ? <b>{item.badge}</b> : null}
            </button>
          ))}
        </div>

        {tab === 'overview' && (
          <div className="care-pane">
            <section className="care-block">
              <header>
                <h3>Uptime · last {Math.min(96, site.uptimeLog?.length ?? 0) || 0} checks</h3>
                <b>{uptimeOf(site) === null ? '—' : `${uptimeOf(site)}%`}</b>
              </header>
              <UptimeBars site={site} count={48} />
              <p className="care-hint">
                {site.monitorError
                  ? `Last error: ${site.monitorError}`
                  : site.monitorHttpStatus
                    ? `HTTP ${site.monitorHttpStatus} in ${site.monitorResponseMs ?? '?'} ms${site.monitorFinalUrl ? ` · ${site.monitorFinalUrl}` : ''}`
                    : 'Run a check to start the uptime history.'}
              </p>
            </section>
            {site.agentConnected ? (
              <div className="care-health">
                <HealthItem
                  label="WordPress"
                  value={site.wordpressVersion}
                  note={site.coreUpdate ? `${site.coreUpdate} available` : 'Latest'}
                  tone={site.coreUpdate ? 'warn' : 'good'}
                />
                <HealthItem
                  label="PHP"
                  value={site.phpVersion}
                  tone={phpTone(site.phpVersion)}
                  note={phpNote(site.phpVersion)}
                />
                <HealthItem label="Database" value={site.databaseVersion} />
                <HealthItem label="Theme" value={site.activeTheme} />
                <HealthItem
                  label="HTTPS"
                  value={site.httpsEnabled ? 'On' : 'Off'}
                  tone={site.httpsEnabled ? 'good' : 'bad'}
                  icon={site.httpsEnabled ? <Lock size={13} /> : <LockOpen size={13} />}
                />
                <HealthItem
                  label="Debug mode"
                  value={site.debugEnabled ? 'On' : 'Off'}
                  tone={site.debugEnabled ? 'warn' : 'good'}
                  icon={<Bug size={13} />}
                  note={site.debugEnabled ? 'Turn off on live sites' : undefined}
                />
                <HealthItem
                  label="Agent"
                  value={site.agentVersion ? `v${site.agentVersion}` : '—'}
                  note={`Reported ${ago(site.agentLastSeen)}`}
                  tone={agentSilent(site) ? 'warn' : 'good'}
                />
                <HealthItem
                  label="Remote updates"
                  value={site.remoteUpdates === false ? 'Off' : 'Allowed'}
                  tone={site.remoteUpdates === false ? 'warn' : 'good'}
                />
              </div>
            ) : (
              <ConnectPrompt onConnect={() => setTab('connect')} />
            )}
            {commands.length > 0 && <CommandLog commands={commands} />}
          </div>
        )}

        {tab === 'plugins' && (
          <div className="care-pane">
            {!site.agentConnected ? (
              <ConnectPrompt onConnect={() => setTab('connect')} />
            ) : !plugins.length && !themes.length ? (
              <p className="care-hint">
                The agent has not sent a plugin list yet. Update the plugin on the website to
                version 2.0 or later.
              </p>
            ) : (
              <>
                <div className={`care-lock-card ${site.updateLock ? 'is-on' : ''}`}>
                  <span className="care-lock-icon">
                    {site.updateLock ? <Lock size={18} /> : <LockOpen size={18} />}
                  </span>
                  <div>
                    <b>Update lock {site.updateLock ? 'is on' : 'is off'}</b>
                    <small>
                      {!agentAtLeast(site, '2.1.0')
                        ? 'Update the agent plugin on this website to 2.1 to use the update lock.'
                        : site.updateLock
                          ? 'No automatic updates, and nobody can update, install or delete plugins or themes in wp-admin. Updates you start here still run.'
                          : 'Lock to stop every automatic plugin, theme and WordPress update and block those changes in wp-admin.'}
                    </small>
                  </div>
                  {lockPending ? (
                    <span className="care-queued">
                      <Loader2 size={13} className="care-spin" />{' '}
                      {lockPending.status === 'sent' ? 'Applying' : 'Queued'}
                    </span>
                  ) : (
                    <button
                      type="button"
                      className={
                        site.updateLock ? 'button button-outline' : 'button button-primary'
                      }
                      disabled={!canLock}
                      onClick={() =>
                        onQueue(
                          site.updateLock ? 'unlock_updates' : 'lock_updates',
                          site.updateLock ? 'Unlock updates' : 'Lock all updates',
                        )
                      }
                    >
                      {site.updateLock ? <LockOpen size={14} /> : <Lock size={14} />}
                      {site.updateLock ? 'Unlock' : 'Lock updates'}
                    </button>
                  )}
                </div>
                <div className="care-plugin-head">
                  <div>
                    <strong>{plugins.length} plugins</strong>
                    <small>
                      {pluginUpdates
                        ? `${pluginUpdates} need an update`
                        : 'All plugins are up to date'}{' '}
                      · updates run on the next report, within 15 minutes
                    </small>
                  </div>
                  <div>
                    <button
                      type="button"
                      className="button button-outline"
                      disabled={!canControl || Boolean(waiting(undefined, 'refresh'))}
                      onClick={() => onQueue('refresh', 'Refresh update list')}
                    >
                      <RefreshCw size={14} /> Refresh
                    </button>
                    <button
                      type="button"
                      className="button button-primary"
                      disabled={
                        !canControl ||
                        !pluginUpdates ||
                        Boolean(waiting(undefined, 'update_all_plugins'))
                      }
                      onClick={() =>
                        onQueue('update_all_plugins', `Update all ${pluginUpdates} plugins`)
                      }
                    >
                      <ArrowUpCircle size={14} /> Update all
                    </button>
                  </div>
                </div>
                {site.remoteUpdates === false && (
                  <p className="care-warning">
                    Remote updates are turned off in the plugin settings on this website.
                  </p>
                )}
                <ul className="care-plugins">
                  {plugins.map((plugin) => {
                    const pending = waiting(plugin.file);
                    return (
                      <li key={plugin.file} className={plugin.active ? '' : 'is-inactive'}>
                        <div className="care-plugin-name">
                          <b>{plugin.name}</b>
                          <small>
                            {plugin.version}
                            {plugin.newVersion && (
                              <>
                                {' → '}
                                <em>{plugin.newVersion}</em>
                              </>
                            )}
                            {!plugin.active && ' · inactive'}
                          </small>
                        </div>
                        <label className="care-switch" title="Auto-update">
                          <input
                            type="checkbox"
                            checked={plugin.autoUpdate}
                            disabled={!canControl || Boolean(pending)}
                            onChange={() =>
                              onQueue(
                                plugin.autoUpdate ? 'auto_update_off' : 'auto_update_on',
                                `Auto-updates ${plugin.autoUpdate ? 'off' : 'on'} · ${plugin.name}`,
                                plugin.file,
                              )
                            }
                          />
                          <span />
                          <small>Auto</small>
                        </label>
                        {pending ? (
                          <span className="care-queued">
                            <Loader2 size={13} className="care-spin" />{' '}
                            {pending.status === 'sent' ? 'Running' : 'Queued'}
                          </span>
                        ) : plugin.newVersion ? (
                          <button
                            type="button"
                            className="care-update-button"
                            disabled={!canControl}
                            onClick={() =>
                              onQueue('update_plugin', `Update ${plugin.name}`, plugin.file)
                            }
                          >
                            Update
                          </button>
                        ) : (
                          <span className="care-current">
                            <Check size={13} /> Current
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {themes.length > 0 && (
                  <>
                    <h4 className="care-subhead">Themes</h4>
                    <ul className="care-plugins">
                      {themes.map((theme) => {
                        const pending = waiting(theme.slug);
                        return (
                          <li key={theme.slug} className={theme.active ? '' : 'is-inactive'}>
                            <div className="care-plugin-name">
                              <b>
                                {theme.name}{' '}
                                {theme.active && <span className="care-tag">Active</span>}
                              </b>
                              <small>
                                {theme.version}
                                {theme.newVersion && (
                                  <>
                                    {' → '}
                                    <em>{theme.newVersion}</em>
                                  </>
                                )}
                              </small>
                            </div>
                            <span />
                            {pending ? (
                              <span className="care-queued">
                                <Loader2 size={13} className="care-spin" /> Queued
                              </span>
                            ) : theme.newVersion ? (
                              <button
                                type="button"
                                className="care-update-button"
                                disabled={!canControl}
                                onClick={() =>
                                  onQueue('update_theme', `Update ${theme.name}`, theme.slug)
                                }
                              >
                                Update
                              </button>
                            ) : (
                              <span className="care-current">
                                <Check size={13} /> Current
                              </span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </>
                )}
                {site.coreUpdate && (
                  <p className="care-warning">
                    WordPress {site.coreUpdate} is available. Core updates are best done from the
                    website&apos;s dashboard after a backup.
                  </p>
                )}
              </>
            )}
          </div>
        )}

        {tab === 'activity' && (
          <div className="care-pane">
            {!site.agentConnected ? (
              <ConnectPrompt onConnect={() => setTab('connect')} />
            ) : !agentAtLeast(site, '2.1.0') ? (
              <p className="care-warning">
                Update the agent plugin on this website to 2.1 to see the change log and PHP errors.
              </p>
            ) : (
              <ActivityPane
                site={site}
                canClear={canControl && !waiting(undefined, 'clear_errors')}
                onClear={() => onQueue('clear_errors', 'Clear PHP error list')}
              />
            )}
          </div>
        )}

        {tab === 'store' && site.shop && (
          <div className="care-pane">
            <StorePane shop={site.shop} />
          </div>
        )}

        {tab === 'renewals' && (
          <div className="care-pane">
            <div className="care-renewal-grid">
              <RenewalCard
                icon={<Globe2 size={16} />}
                title="Domain"
                date={site.domainDue}
                lines={[
                  site.domainRegistrar ? `Registrar: ${site.domainRegistrar}` : '',
                  site.domainProvider ? `Provider: ${site.domainProvider}` : '',
                  site.domainExpires
                    ? 'Date read from the domain registry'
                    : site.domainLookupError
                      ? `Auto check: ${site.domainLookupError} Enter the date in Details.`
                      : 'Run a check to read the date from the registry.',
                ]}
              />
              <RenewalCard
                icon={<Server size={16} />}
                title="Hosting"
                date={site.hostingDue}
                lines={[
                  site.hostingProvider ? `Provider: ${site.hostingProvider}` : '',
                  site.hostingPlan ? `Plan: ${site.hostingPlan}` : '',
                  'Hosting companies do not publish renewal dates, so enter it from the invoice.',
                ]}
              />
              <RenewalCard
                icon={<ShieldCheck size={16} />}
                title="SSL certificate"
                date={site.sslExpires ?? ''}
                lines={[
                  site.sslIssuer ? `Issuer: ${site.sslIssuer}` : '',
                  'Read automatically from the website every day. Free certificates renew themselves; a warning means auto-renew failed.',
                ]}
              />
            </div>
            <p className="care-hint">
              Last automatic lookup: {site.expiryCheckedAt ? ago(site.expiryCheckedAt) : 'never'}.
            </p>
          </div>
        )}

        {tab === 'connect' && (
          <div className="care-pane">
            <section className="care-block">
              <header>
                <h3>WordPress agent</h3>
                <span
                  className={`care-agent ${site.agentConnected ? (agentSilent(site) ? 'is-silent' : 'is-on') : ''}`}
                >
                  <PlugZap size={13} />
                  {site.agentConnected
                    ? `Connected · reported ${ago(site.agentLastSeen)}`
                    : 'Not connected'}
                </span>
              </header>
              <ol className="care-steps">
                <li>
                  <b>Download and install the plugin</b>
                  <span>Download the plugin, then upload it in WordPress and click Activate.</span>
                  <div className="care-step-actions">
                    <a
                      className="button button-outline"
                      href="/downloads/infonits-site-agent.zip"
                      download
                    >
                      <Download size={14} /> Infonits Site Agent 2.1
                    </a>
                    {wpAdmin && (
                      <a
                        className="button button-outline"
                        href={`${wpAdmin}plugin-install.php?tab=upload`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <ExternalLink size={14} /> Open plugin upload
                      </a>
                    )}
                  </div>
                </li>
                <li>
                  <b>Create a connection code</b>
                  <span>
                    Each code belongs to this website only. Disconnecting the agent makes old codes
                    stop working.
                  </span>
                  <button
                    type="button"
                    className="button button-primary"
                    disabled={pairBusy}
                    onClick={() => void connect()}
                  >
                    {pairBusy ? <Loader2 size={14} className="spin" /> : <PlugZap size={14} />}{' '}
                    {pairBusy
                      ? 'Creating…'
                      : site.agentConnected
                        ? 'Show connection code'
                        : 'Create connection code'}
                  </button>
                </li>
                <li>
                  <b>Paste it in WordPress</b>
                  <span>
                    Settings → Infonits Site Agent → paste the code → Connect &amp; send test.
                  </span>
                  {wpAdmin && (
                    <a
                      className="button button-outline"
                      href={`${wpAdmin}options-general.php?page=infonits-site-agent`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <ExternalLink size={14} /> Open agent settings
                    </a>
                  )}
                </li>
              </ol>
              {pairError && <p className="care-warning">{pairError}</p>}
              {pairing && (
                <div className="care-code">
                  <textarea
                    readOnly
                    value={pairing.setupCode}
                    rows={3}
                    aria-label="Connection code"
                  />
                  <button
                    type="button"
                    className="button button-outline"
                    onClick={() => {
                      void navigator.clipboard?.writeText(pairing.setupCode);
                      onMessage('Connection code copied.');
                    }}
                  >
                    <Copy size={14} /> Copy code
                  </button>
                </div>
              )}
            </section>
            {(site.agentConnected || site.agentTokenVersion) && (
              <div className="care-danger">
                {confirmDisconnect ? (
                  <>
                    <span>
                      Disconnect the agent? The website stops reporting until a new code is pasted
                      in WordPress.
                    </span>
                    <button
                      type="button"
                      className="button button-outline"
                      onClick={() => setConfirmDisconnect(false)}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="button button-danger"
                      onClick={disconnectAgent}
                    >
                      <WifiOff size={14} /> Disconnect
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="button button-outline"
                    onClick={() => setConfirmDisconnect(true)}
                  >
                    <WifiOff size={14} /> Disconnect agent
                  </button>
                )}
              </div>
            )}
            <p className="care-hint">
              The agent reports every 15 minutes. It sends versions and update information only,
              never posts, users, passwords or database content. Updates only run when you ask for
              them here, and the website owner can switch that off in the plugin settings.
            </p>
          </div>
        )}

        {tab === 'edit' && (
          <div className="care-pane">
            <SiteForm initial={site} onSave={onSave} onCancel={() => setTab('overview')} />
            <div className="care-danger">
              {confirmDelete ? (
                <>
                  <span>Remove {site.website} and its history?</span>
                  <button
                    type="button"
                    className="button button-outline"
                    onClick={() => setConfirmDelete(false)}
                  >
                    Keep
                  </button>
                  <button type="button" className="care-delete" onClick={onDelete}>
                    <Trash2 size={14} /> Remove
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="care-delete-link"
                  onClick={() => setConfirmDelete(true)}
                >
                  <Trash2 size={14} /> Remove website
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </FormModal>
  );
}

function ShopRow({ shop, onOpen }: { shop: CareShop; onOpen: () => void }) {
  const stats = shopStats(shop);
  const peak = Math.max(1, ...shop.daily.map((day) => day.orders));
  return (
    <button
      type="button"
      className={`care-shop-row ${stats.quiet ? 'is-quiet' : ''}`}
      onClick={onOpen}
    >
      <ShoppingBag size={15} />
      <span>
        <b>{shop.lastOrderAt ? `Last order ${ago(shop.lastOrderAt)}` : 'No orders yet'}</b>
        <small>
          {stats.orders} orders · {money(stats.revenue, shop.currency)} · 30 days
        </small>
      </span>
      <span className="care-spark" aria-hidden="true">
        {shop.daily.slice(-14).map((day) => (
          <i key={day.date} style={{ height: `${Math.max(8, (day.orders / peak) * 100)}%` }} />
        ))}
      </span>
    </button>
  );
}

const activityGroups: { key: string; label: string; types: string[] }[] = [
  { key: 'all', label: 'All', types: [] },
  { key: 'updates', label: 'Plugins & themes', types: ['plugin', 'theme', 'core'] },
  { key: 'people', label: 'Users & logins', types: ['user', 'login'] },
  { key: 'content', label: 'Content', types: ['content'] },
  { key: 'settings', label: 'Settings', types: ['setting'] },
];
function activityIcon(type: string) {
  if (type === 'plugin') return <Puzzle size={14} />;
  if (type === 'theme') return <Palette size={14} />;
  if (type === 'core') return <RefreshCw size={14} />;
  if (type === 'user') return <UserRound size={14} />;
  if (type === 'login') return <LogIn size={14} />;
  if (type === 'content') return <FileText size={14} />;
  return <Settings2 size={14} />;
}

function ActivityPane({
  site,
  canClear,
  onClear,
}: {
  site: CareSite;
  canClear: boolean;
  onClear: () => void;
}) {
  const [group, setGroup] = useState('all');
  const errors = site.agentErrors ?? [];
  const fatals = fatalsToday(site);
  const failed = site.failedLogins ?? 0;
  const types = activityGroups.find((item) => item.key === group)?.types ?? [];
  const activity = (site.agentActivity ?? [])
    .toReversed()
    .filter((entry) => !types.length || types.includes(entry.type));
  return (
    <>
      <div className="care-health">
        <HealthItem
          label="PHP errors"
          value={String(errors.length)}
          tone={errors.length ? 'warn' : 'good'}
        />
        <HealthItem label="Fatal today" value={String(fatals)} tone={fatals ? 'bad' : 'good'} />
        <HealthItem
          label="Failed logins · 24 h"
          value={String(failed)}
          tone={failed >= 20 ? 'warn' : 'good'}
          note={failed >= 20 ? 'Possible password guessing' : undefined}
        />
        <HealthItem label="Changes logged" value={String(site.agentActivity?.length ?? 0)} />
      </div>

      <section className="care-block">
        <header>
          <h3>PHP errors</h3>
          {errors.length > 0 && (
            <button
              type="button"
              className="button button-outline"
              disabled={!canClear}
              onClick={onClear}
            >
              <Trash2 size={14} /> Clear list
            </button>
          )}
        </header>
        {errors.length ? (
          <ul className="care-errors">
            {errors.map((error) => (
              <li key={error.id} className={`is-${error.level.toLowerCase()}`}>
                <span className="care-level">{error.level}</span>
                <div>
                  <b>{error.message}</b>
                  {error.file && (
                    <small>
                      {error.file}
                      {error.line ? `:${error.line}` : ''}
                    </small>
                  )}
                </div>
                <div className="care-error-meta">
                  <b>{error.count}×</b>
                  <small>{ago(error.lastAt)}</small>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="care-allgood">
            <CheckCircle2 size={16} /> No PHP errors recorded.
          </p>
        )}
        {!site.errorLogFound && (
          <p className="care-hint">
            The WordPress error log is off on this website, so only fatal errors are caught. To see
            warnings too, add WP_DEBUG_LOG true and WP_DEBUG_DISPLAY false to wp-config.php.
          </p>
        )}
      </section>

      <section className="care-block">
        <header>
          <h3>Change log</h3>
          <div
            className="care-filters care-filters-small"
            role="tablist"
            aria-label="Filter changes"
          >
            {activityGroups.map((item) => (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={group === item.key}
                className={group === item.key ? 'active' : ''}
                onClick={() => setGroup(item.key)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </header>
        {activity.length ? (
          <ul className="care-activity">
            {activity.map((entry) => (
              <li key={entry.id}>
                <span className={`care-activity-icon is-${entry.type}`}>
                  {activityIcon(entry.type)}
                </span>
                <div>
                  <b>{entry.text}</b>
                  <small>
                    {entry.user} ·{' '}
                    {new Date(entry.at).toLocaleString('en-GB', {
                      day: 'numeric',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </small>
                </div>
                <time>{ago(entry.at)}</time>
              </li>
            ))}
          </ul>
        ) : (
          <p className="care-hint">
            {group === 'all'
              ? 'No changes recorded yet. Plugin, theme, user, setting and content changes appear here.'
              : 'No changes of this kind yet.'}
          </p>
        )}
      </section>
    </>
  );
}

function StorePane({ shop }: { shop: CareShop }) {
  const [metric, setMetric] = useState<'orders' | 'revenue'>('orders');
  const stats = shopStats(shop);
  const values = shop.daily.map((day) => (metric === 'orders' ? day.orders : day.revenue));
  const peak = Math.max(1, ...values);
  const change =
    stats.previous7 > 0
      ? Math.round(((stats.last7 - stats.previous7) / stats.previous7) * 100)
      : null;
  const label = (value: number) =>
    metric === 'orders' ? String(value) : money(value, shop.currency);
  return (
    <>
      {stats.quiet && stats.sinceDays !== null && (
        <p className="care-warning">
          No orders for {Math.floor(stats.sinceDays)} days, which is unusual for this store. Check
          that checkout and payments are working.
        </p>
      )}
      <div className="care-health">
        <HealthItem
          label="Last order"
          value={shop.lastOrderAt ? ago(shop.lastOrderAt) : 'None yet'}
          tone={stats.quiet ? 'warn' : shop.lastOrderAt ? 'good' : undefined}
          note={
            shop.lastOrderAt
              ? new Date(shop.lastOrderAt).toLocaleString('en-GB', {
                  day: 'numeric',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : undefined
          }
        />
        <HealthItem
          label="Orders · 30 days"
          value={String(stats.orders)}
          note={`${(stats.orders / 30).toFixed(1)} a day`}
        />
        <HealthItem
          label="Revenue · 30 days"
          value={money(stats.revenue, shop.currency)}
          note="Paid orders, less refunds"
        />
        <HealthItem
          label="Waiting to ship"
          value={String(shop.processing)}
          tone={shop.processing ? 'warn' : 'good'}
          note="Processing orders"
        />
      </div>
      <section className="care-block care-chart-block">
        <header>
          <h3>Last 30 days</h3>
          <div className="care-filters care-filters-small" role="tablist" aria-label="Chart metric">
            {(['orders', 'revenue'] as const).map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={metric === key}
                className={metric === key ? 'active' : ''}
                onClick={() => setMetric(key)}
              >
                {key === 'orders' ? 'Orders' : 'Revenue'}
              </button>
            ))}
          </div>
        </header>
        {change !== null && (
          <p className={`care-trend ${change >= 0 ? 'is-up' : 'is-down'}`}>
            {change >= 0 ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
            {change >= 0 ? '+' : ''}
            {change}% orders this week vs last week
          </p>
        )}
        <div className="care-chart">
          <span className="care-chart-max">{label(peak)}</span>
          <div className="care-chart-bars">
            {shop.daily.map((day, index) => (
              <div
                key={day.date}
                className="care-chart-col"
                title={`${dayLabel(day.date)}: ${day.orders} orders · ${money(day.revenue, shop.currency)}`}
              >
                <i
                  className={index >= shop.daily.length - 7 ? 'is-recent' : ''}
                  style={{
                    height: `${values[index] ? Math.max(4, (values[index] / peak) * 100) : 0}%`,
                  }}
                />
              </div>
            ))}
          </div>
          <div className="care-chart-axis">
            <span>{dayLabel(shop.daily[0]?.date ?? '')}</span>
            <span>{dayLabel(shop.daily[15]?.date ?? '')}</span>
            <span>Today</span>
          </div>
        </div>
        <p className="care-hint">
          Paid orders only (processing, completed, on hold). No customer details are sent.
          {shop.truncated ? ' Busy store: only the latest 500 orders are counted.' : ''}
        </p>
      </section>
    </>
  );
}

function phpTone(version?: string) {
  if (!version) return undefined;
  const [major, minor] = version.split('.').map(Number);
  if (major < 8) return 'bad';
  if (major === 8 && minor < 1) return 'warn';
  return 'good';
}
function phpNote(version?: string) {
  const tone = phpTone(version);
  if (tone === 'bad') return 'No longer supported';
  if (tone === 'warn') return 'Plan an upgrade';
  return undefined;
}

function HealthItem({
  label,
  value,
  note,
  tone,
  icon,
}: {
  label: string;
  value?: string;
  note?: string;
  tone?: 'good' | 'warn' | 'bad';
  icon?: React.ReactNode;
}) {
  return (
    <div className={`care-health-item ${tone ? `is-${tone}` : ''}`}>
      <small>{label}</small>
      <b>
        {icon}
        {value || '—'}
      </b>
      {note && <em>{note}</em>}
    </div>
  );
}

function ConnectPrompt({ onConnect }: { onConnect: () => void }) {
  return (
    <div className="care-connect-prompt">
      <PlugZap size={22} />
      <div>
        <b>Connect the WordPress agent</b>
        <span>
          See versions, plugin updates and security settings, and update plugins from here.
        </span>
      </div>
      <button type="button" className="button button-primary" onClick={onConnect}>
        Set up
      </button>
    </div>
  );
}

function CommandLog({ commands }: { commands: CareCommand[] }) {
  return (
    <section className="care-block">
      <header>
        <h3>Recent actions</h3>
      </header>
      <ul className="care-log">
        {commands.slice(0, 8).map((command) => (
          <li key={command.id} className={`is-${command.status}`}>
            <i />
            <div>
              <b>{command.label || command.type}</b>
              <small>
                {command.status === 'pending'
                  ? 'Waiting for the next report'
                  : command.status === 'sent'
                    ? 'Running on the website'
                    : command.message || command.status}
              </small>
            </div>
            <time>{ago(command.finishedAt ?? command.createdAt)}</time>
          </li>
        ))}
      </ul>
    </section>
  );
}

function RenewalCard({
  icon,
  title,
  date,
  lines,
}: {
  icon: React.ReactNode;
  title: string;
  date: string;
  lines: string[];
}) {
  const days = daysUntil(date);
  return (
    <article className={`care-renewal-card ${renewalTone(days)}`}>
      <header>
        <span>{icon}</span>
        <b>{title}</b>
        <em>{renewalText(days)}</em>
      </header>
      <strong>{date ? shortDate(date) : 'Not set'}</strong>
      {lines.filter(Boolean).map((line) => (
        <small key={line}>{line}</small>
      ))}
    </article>
  );
}

type LookupResult = {
  url: string;
  name: string;
  wordpress: boolean;
  hostingGuess: string;
  check: {
    status: 'Online' | 'Issue' | 'Offline';
    checkedAt: string;
    httpStatus: number | null;
    responseMs: number | null;
    finalUrl: string;
    error: string;
  };
  ssl: { expires: string; issuer: string; error: string };
  domain: { domain: string; expires: string; registrar: string; error: string };
};

/** What a lookup adds to the saved site beyond the form fields. */
const lookupExtras = (found: LookupResult): Partial<CareSite> => ({
  siteStatus: found.check.status,
  lastChecked: found.check.checkedAt,
  monitorHttpStatus: found.check.httpStatus,
  monitorResponseMs: found.check.responseMs,
  monitorFinalUrl: found.check.finalUrl,
  monitorError: found.check.error,
  uptimeLog: [
    { id: found.check.checkedAt, status: found.check.status, ms: found.check.responseMs },
  ],
  expiryCheckedAt: found.check.checkedAt,
  wordpressDetected: found.wordpress,
  ...(found.ssl.expires ? { sslExpires: found.ssl.expires, sslIssuer: found.ssl.issuer } : {}),
  domainExpires: found.domain.expires,
  domainLookupError: found.domain.error,
  ...(found.domain.registrar ? { domainRegistrar: found.domain.registrar } : {}),
});

function SiteForm({
  initial,
  isNew = false,
  existing = [],
  onSave,
  onCancel,
}: {
  initial: Draft;
  isNew?: boolean;
  existing?: CareSite[];
  onSave: (value: Draft, extra: Partial<CareSite>, next: Tab) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState<Draft>({
    website: initial.website,
    username: initial.username,
    websiteUrl: initial.websiteUrl,
    domainLogin: initial.domainLogin ?? '',
    serverLogin: initial.serverLogin ?? '',
    domainProvider: initial.domainProvider ?? '',
    hostingProvider: initial.hostingProvider ?? '',
    hostingPlan: initial.hostingPlan ?? '',
    notes: initial.notes ?? '',
    domainDue: initial.domainDue,
    hostingDue: initial.hostingDue,
  });
  const [error, setError] = useState('');
  const [looking, setLooking] = useState(false);
  const [found, setFound] = useState<LookupResult | null>(null);
  const [lookupError, setLookupError] = useState('');
  const [connectNext, setConnectNext] = useState(true);
  const lookedUp = useRef('');
  const lookupRun = useRef(0);
  const latestUrl = useRef(draft.websiteUrl);
  useEffect(() => {
    latestUrl.current = draft.websiteUrl;
  }, [draft.websiteUrl]);
  const set = (patch: Partial<Draft>) => setDraft((current) => ({ ...current, ...patch }));

  async function lookUp(force = false) {
    const address = draft.websiteUrl.trim();
    if (!/[a-z0-9-]\.[a-z]{2,}/i.test(address)) {
      if (force) setLookupError('Enter the website address first, like example.com.');
      return;
    }
    // Compare by host, so the lookup's own tidy-up (https://, trailing /) is not a new address.
    const key = hostKey(address);
    if (!force && lookedUp.current === key) return;
    lookedUp.current = key;
    const run = ++lookupRun.current;
    setLooking(true);
    setLookupError('');
    setFound(null);
    try {
      const response = await fetch('/api/website-care/lookup', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ url: address }),
      });
      const result = (await response.json()) as LookupResult & { error?: string };
      if (!response.ok) throw new Error(result.error || 'Could not look up this website.');
      // A newer lookup started, or the address was changed: this answer is stale.
      if (run !== lookupRun.current || hostKey(latestUrl.current) !== key) return;
      setFound(result);
      setConnectNext(result.wordpress);
      // Fill only what is still empty, so nothing typed by hand is overwritten.
      setDraft((current) => ({
        ...current,
        websiteUrl: result.url || current.websiteUrl,
        website: current.website.trim() || result.name,
        domainProvider: current.domainProvider?.trim() || result.domain.registrar,
        domainDue: current.domainDue || result.domain.expires,
        hostingProvider: current.hostingProvider?.trim() || result.hostingGuess,
      }));
    } catch (lookupFailure) {
      if (run !== lookupRun.current) return;
      setLookupError(
        lookupFailure instanceof Error ? lookupFailure.message : 'Could not look up this website.',
      );
    } finally {
      if (run === lookupRun.current) setLooking(false);
    }
  }

  const field = (
    key: keyof Draft,
    label: string,
    props: React.InputHTMLAttributes<HTMLInputElement> = {},
  ) => (
    <label>
      <span>{label}</span>
      <input
        value={(draft[key] as string) ?? ''}
        onChange={(event) => set({ [key]: event.target.value })}
        {...props}
      />
    </label>
  );
  const domainDays = found?.domain.expires ? daysUntil(found.domain.expires) : null;
  const duplicate =
    isNew && draft.websiteUrl.trim()
      ? existing.find(
          (site) => site.websiteUrl && hostKey(site.websiteUrl) === hostKey(draft.websiteUrl),
        )
      : undefined;
  return (
    <form
      className="care-form"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (duplicate) return setError(`This website is already added as ${duplicate.website}.`);
        if (!draft.website.trim()) return setError('Give the website a name.');
        let url = draft.websiteUrl.trim();
        if (url && !/^https?:\/\//i.test(url)) url = `https://${url}`;
        try {
          if (url) new URL(url);
        } catch {
          return setError('Enter a valid website address.');
        }
        onSave(
          { ...draft, website: draft.website.trim(), websiteUrl: url },
          isNew && found && hostKey(found.url) === hostKey(url) ? lookupExtras(found) : {},
          connectNext ? 'connect' : 'overview',
        );
      }}
    >
      <div className="care-lookup">
        <label>
          <span>Website address</span>
          <input
            value={draft.websiteUrl}
            placeholder="example.com"
            inputMode="url"
            autoFocus={isNew}
            onChange={(event) => {
              set({ websiteUrl: event.target.value });
              if (found && hostKey(found.url) !== hostKey(event.target.value)) setFound(null);
            }}
            onBlur={(event) => {
              const next = event.relatedTarget as HTMLElement | null;
              if (isNew && !next?.closest('button')) void lookUp();
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                void lookUp(true);
              }
            }}
          />
        </label>
        <button type="button" className="button button-outline" onClick={() => void lookUp(true)}>
          {looking ? <Loader2 size={14} className="spin" /> : <Search size={14} />}
          {looking ? 'Looking up…' : 'Fill in'}
        </button>
      </div>
      {duplicate && (
        <p className="care-warning">
          Already added as {duplicate.website}. Open it from the list instead.
        </p>
      )}
      {lookupError && <p className="care-warning">{lookupError}</p>}
      {found && !looking && (
        <ul className="care-found" aria-label="Found for this website">
          <li className={found.check.status === 'Online' ? 'is-good' : 'is-bad'}>
            {found.check.status === 'Online' ? <Wifi size={13} /> : <WifiOff size={13} />}
            {found.check.status}
            {found.check.responseMs ? ` · ${found.check.responseMs} ms` : ''}
          </li>
          <li className={found.wordpress ? 'is-good' : ''}>
            <Puzzle size={13} /> {found.wordpress ? 'WordPress' : 'Not WordPress'}
          </li>
          <li className={found.ssl.expires ? 'is-good' : 'is-bad'}>
            <ShieldCheck size={13} />
            {found.ssl.expires ? `SSL until ${shortDate(found.ssl.expires)}` : 'No SSL found'}
          </li>
          <li
            className={
              domainDays !== null && domainDays <= 30
                ? 'is-bad'
                : found.domain.expires
                  ? 'is-good'
                  : ''
            }
          >
            <CalendarClock size={13} />
            {found.domain.expires
              ? `Domain until ${shortDate(found.domain.expires)}${domainDays !== null && domainDays <= 30 ? ` (${renewalText(domainDays)})` : ''}`
              : 'Domain date not public'}
          </li>
        </ul>
      )}
      <div className="care-form-grid">
        {field('website', 'Name *', { placeholder: 'e.g. Nexplate Studio' })}
        {field('domainProvider', 'Domain provider', { placeholder: 'e.g. Namecheap' })}
        {field('domainDue', 'Domain renews', { type: 'date' })}
        {field('hostingProvider', 'Hosting provider', { placeholder: 'e.g. Hostinger' })}
        {field('hostingDue', 'Hosting renews', { type: 'date' })}
        {field('hostingPlan', 'Hosting plan', { placeholder: 'e.g. Business, 50 GB' })}
        {field('username', 'WordPress admin user')}
        {field('domainLogin', 'Domain account (email / user)')}
        {field('serverLogin', 'Hosting account (email / user)')}
      </div>
      {found && !found.hostingGuess && !draft.hostingDue && (
        <p className="care-hint">
          The hosting company and its renewal date are not public. Copy them from the hosting
          account.
        </p>
      )}
      <label>
        <span>Notes</span>
        <textarea
          rows={3}
          value={draft.notes ?? ''}
          onChange={(event) => set({ notes: event.target.value })}
        />
      </label>
      {isNew && (
        <label className="care-check">
          <input
            type="checkbox"
            checked={connectNext}
            onChange={(event) => setConnectNext(event.target.checked)}
          />
          <span>
            Install the WordPress agent next: plugin download, connection code and direct links to
            the site&apos;s plugin upload page
          </span>
        </label>
      )}
      <p className="care-hint">Do not store passwords here. Keep them in a password manager.</p>
      {error && (
        <p className="quo-error" role="alert">
          {error}
        </p>
      )}
      <footer className="care-form-foot">
        <button type="button" className="button button-outline" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="button button-primary">
          {isNew && connectNext ? <PlugZap size={14} /> : <Pencil size={14} />}
          {isNew && connectNext ? 'Save & install agent' : 'Save'}
        </button>
      </footer>
    </form>
  );
}
