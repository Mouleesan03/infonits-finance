'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  Inbox,
  Mail,
  MessageCircle,
  MessageSquareText,
  Phone,
  RadioTower,
  RefreshCw,
  Search,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { browserClient } from '@/lib/supabase/browser';
import { Input } from './ui/input';
import { PageTitle } from './ui/typography';
import { PAGE_SIZE, Pagination } from './ui/pagination';

type LeadStatus = 'New' | 'Contacted' | 'Qualified' | 'Closed';

type AgentLead = {
  id: string;
  name: string;
  email: string;
  phone: string;
  message: string;
  source: string;
  page_url: string;
  status: LeadStatus;
  created_at: string;
  updated_at: string;
};

const statuses: LeadStatus[] = ['New', 'Contacted', 'Qualified', 'Closed'];

const previewLeads = (): AgentLead[] => {
  const now = Date.now();
  return [
    {
      id: 'preview-lead-1',
      name: 'Ishara Jayasinghe',
      email: 'ishara@lotus.example',
      phone: '+94 77 555 0301',
      message: 'We need a mobile-friendly booking site for our wellness studio.',
      source: 'Website assistant',
      page_url: 'https://infonits.example/services',
      status: 'New',
      created_at: new Date(now - 18 * 60 * 1000).toISOString(),
      updated_at: new Date(now - 18 * 60 * 1000).toISOString(),
    },
    {
      id: 'preview-lead-2',
      name: 'Ethan Brown',
      email: 'ethan@northstar.example',
      phone: '+61 4 5555 0302',
      message: 'Can your team redesign our customer dashboard this quarter?',
      source: 'Pricing page',
      page_url: 'https://infonits.example/pricing',
      status: 'Contacted',
      created_at: new Date(now - 5 * 60 * 60 * 1000).toISOString(),
      updated_at: new Date(now - 2 * 60 * 60 * 1000).toISOString(),
    },
    {
      id: 'preview-lead-3',
      name: 'Sofia Müller',
      email: 'sofia@lumen.example',
      phone: '+41 79 555 0303',
      message: 'Looking for a long-term product design and development partner.',
      source: 'Contact form',
      page_url: 'https://infonits.example/contact',
      status: 'Qualified',
      created_at: new Date(now - 2 * 24 * 60 * 60 * 1000).toISOString(),
      updated_at: new Date(now - 24 * 60 * 60 * 1000).toISOString(),
    },
    {
      id: 'preview-lead-4',
      name: 'Kasun Perera',
      email: 'kasun@tealbay.example',
      phone: '+94 71 555 0304',
      message:
        'Our online store checkout is slow. Can you audit and speed it up before the holiday sale?',
      source: 'Website assistant',
      page_url: 'https://infonits.example/website-care',
      status: 'New',
      created_at: new Date(now - 3 * 60 * 60 * 1000).toISOString(),
      updated_at: new Date(now - 3 * 60 * 60 * 1000).toISOString(),
    },
    {
      id: 'preview-lead-5',
      name: 'Amelia Clarke',
      email: 'amelia@brightpath.example',
      phone: '+44 7700 900305',
      message: 'We would like a quote for a bilingual school website with an events calendar.',
      source: 'Pricing page',
      page_url: 'https://infonits.example/pricing',
      status: 'Contacted',
      created_at: new Date(now - 4 * 24 * 60 * 60 * 1000).toISOString(),
      updated_at: new Date(now - 3 * 24 * 60 * 60 * 1000).toISOString(),
    },
    {
      id: 'preview-lead-6',
      name: 'Daniel Okafor',
      email: 'daniel@kora.example',
      phone: '+234 802 555 0306',
      message: 'Just checking your rates for a small landing page.',
      source: 'Contact form',
      page_url: 'https://infonits.example/contact',
      status: 'Closed',
      created_at: new Date(now - 9 * 24 * 60 * 60 * 1000).toISOString(),
      updated_at: new Date(now - 6 * 24 * 60 * 60 * 1000).toISOString(),
    },
  ];
};

function relativeTime(value: string) {
  const then = new Date(value).getTime();
  const seconds = Math.max(0, Math.floor((Date.now() - then) / 1000));
  if (seconds < 60) return 'Just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

const statusHint: Record<LeadStatus, string> = {
  New: 'Awaiting first reply',
  Contacted: 'In conversation',
  Qualified: 'Good fit, ready for a quote',
  Closed: 'No further action',
};

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'WV';
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

function avatarTone(seed: string) {
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return `tone-${hash % 6}`;
}

function fullDate(value: string) {
  return new Date(value).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function hostOf(url: string) {
  try {
    const parsed = new URL(url);
    return parsed.hostname + (parsed.pathname === '/' ? '' : parsed.pathname);
  } catch {
    return url;
  }
}

export function AgentLeads({ preview = false }: { preview?: boolean }) {
  const [leads, setLeads] = useState<AgentLead[]>([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'All' | LeadStatus>('All');
  const [sort, setSort] = useState<'newest' | 'oldest'>('newest');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [page, setPage] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [loadedAt, setLoadedAt] = useState(0);

  const load = useCallback(
    async (quiet = false) => {
      if (!quiet) setRefreshing(true);
      setLoadedAt(Date.now());
      if (preview) {
        setLeads(previewLeads());
        setUnavailable(false);
        setLoading(false);
        setRefreshing(false);
        return;
      }
      const { data, error } = await browserClient()
        .from('agent_leads')
        .select('id,name,email,phone,message,source,page_url,status,created_at,updated_at')
        .order('created_at', { ascending: false })
        .limit(200);
      if (error) {
        setUnavailable(true);
      } else {
        setUnavailable(false);
        setLeads((data ?? []) as AgentLead[]);
      }
      setLoading(false);
      setRefreshing(false);
    },
    [preview],
  );

  useEffect(() => {
    void load(true);
    if (preview) return;
    const timer = window.setInterval(() => void load(true), 30_000);
    const onFocus = () => void load(true);
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [load, preview]);

  useEffect(() => {
    if (!sheetOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSheetOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sheetOpen]);

  const counts = useMemo(() => {
    const result: Record<'All' | LeadStatus, number> = {
      All: leads.length,
      New: 0,
      Contacted: 0,
      Qualified: 0,
      Closed: 0,
    };
    for (const lead of leads) result[lead.status] += 1;
    return result;
  }, [leads]);

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const list = leads.filter((lead) => {
      const matchesStatus = filter === 'All' || lead.status === filter;
      const matchesSearch =
        !needle ||
        [lead.name, lead.email, lead.phone, lead.message, lead.source].some((value) =>
          (value ?? '').toLowerCase().includes(needle),
        );
      return matchesStatus && matchesSearch;
    });
    return list.sort((a, b) => {
      const diff = new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      return sort === 'newest' ? diff : -diff;
    });
  }, [filter, leads, search, sort]);
  const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const pageLeads = visible.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);
  const selected = visible.find((lead) => lead.id === selectedId) ?? pageLeads[0] ?? null;

  const weekAgo = loadedAt - 7 * 24 * 60 * 60 * 1000;
  const thisWeek = leads.filter((lead) => new Date(lead.created_at).getTime() >= weekAgo).length;
  const decided = counts.Qualified + counts.Closed;
  const qualifiedRate = decided ? Math.round((counts.Qualified / decided) * 100) : 0;

  async function changeStatus(id: string, status: LeadStatus) {
    const before = leads;
    const stamp = new Date().toISOString();
    setLeads((current) =>
      current.map((lead) => (lead.id === id ? { ...lead, status, updated_at: stamp } : lead)),
    );
    if (preview) return;
    const { error } = await browserClient().from('agent_leads').update({ status }).eq('id', id);
    if (error) setLeads(before);
  }

  function resetPage() {
    setPage(0);
  }

  function openLead(id: string) {
    setSelectedId(id);
    setSheetOpen(true);
    setCopied(false);
  }

  function markContacted(lead: AgentLead) {
    if (lead.status === 'New') void changeStatus(lead.id, 'Contacted');
  }

  async function copyEmail(email: string) {
    try {
      await navigator.clipboard.writeText(email);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  const metrics = [
    {
      key: 'total',
      label: 'Total leads',
      value: counts.All,
      note: `${thisWeek} this week`,
      icon: <RadioTower size={17} />,
    },
    {
      key: 'new',
      label: 'Awaiting reply',
      value: counts.New,
      note: 'Reply within a day',
      icon: <Inbox size={17} />,
    },
    {
      key: 'contacted',
      label: 'In conversation',
      value: counts.Contacted,
      note: 'Follow up soon',
      icon: <MessageCircle size={17} />,
    },
    {
      key: 'qualified',
      label: 'Qualified',
      value: counts.Qualified,
      note: decided ? `${qualifiedRate}% of decided leads` : 'None decided yet',
      icon: <Sparkles size={17} />,
    },
  ];

  return (
    <>
      <section className="local-titlebar agent-leads-titlebar">
        <div>
          <span className="local-eyebrow">SALES INBOX</span>
          <PageTitle>Agent leads</PageTitle>
          <p>Enquiries captured by the infonits.io site agent.</p>
        </div>
        <div className="local-actions">
          <button
            className="button button-outline"
            onClick={() => void load()}
            disabled={refreshing}
          >
            <RefreshCw size={16} className={refreshing ? 'is-spinning' : ''} /> Refresh
          </button>
        </div>
      </section>

      <section className="lead-kpis" aria-label="Lead totals">
        {metrics.map((metric) => (
          <article key={metric.key} className={`lead-kpi is-${metric.key}`}>
            <header>
              <span>{metric.icon}</span>
              <small>{metric.label}</small>
            </header>
            <strong>{metric.value}</strong>
            <p>{metric.note}</p>
          </article>
        ))}
      </section>

      {unavailable ? (
        <section className="lead-inbox lead-inbox-state">
          <RadioTower size={26} />
          <strong>Lead connection is ready for setup</strong>
          <p>Apply the agent leads migration and add the webhook environment variables.</p>
          <code>POST /api/agent-leads</code>
        </section>
      ) : (
        <section className={`lead-inbox ${sheetOpen ? 'is-sheet-open' : ''}`}>
          <div className="lead-list-pane">
            <div className="lead-list-tools">
              <label className="lead-search">
                <Search size={16} />
                <Input
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    resetPage();
                  }}
                  placeholder="Search leads"
                />
              </label>
              <select
                className="lead-sort"
                aria-label="Sort leads"
                value={sort}
                onChange={(event) => setSort(event.target.value as 'newest' | 'oldest')}
              >
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
              </select>
            </div>
            <div className="lead-tabs" role="tablist" aria-label="Filter by status">
              {(['All', ...statuses] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  role="tab"
                  aria-selected={filter === status}
                  className={`${status.toLowerCase()} ${filter === status ? 'active' : ''}`}
                  onClick={() => {
                    setFilter(status);
                    resetPage();
                  }}
                >
                  {status !== 'All' ? <i aria-hidden="true" /> : null}
                  {status}
                  <b>{counts[status]}</b>
                </button>
              ))}
            </div>

            {loading ? (
              <div className="lead-empty">Loading agent leads…</div>
            ) : !visible.length ? (
              <div className="lead-empty">
                <MessageSquareText size={24} />
                <strong>{leads.length ? 'No matching leads' : 'Waiting for the first lead'}</strong>
                <p>New enquiries from the infonits.io agent appear here automatically.</p>
              </div>
            ) : (
              <ul className="lead-list">
                {pageLeads.map((lead) => (
                  <li key={lead.id}>
                    <button
                      type="button"
                      className={`lead-row ${selected?.id === lead.id ? 'active' : ''} ${
                        lead.status === 'New' ? 'is-unread' : ''
                      }`}
                      onClick={() => openLead(lead.id)}
                    >
                      <span className={`lead-avatar ${avatarTone(lead.email || lead.name)}`}>
                        {initials(lead.name)}
                      </span>
                      <span className="lead-row-main">
                        <span className="lead-row-top">
                          <strong>{lead.name || 'Website visitor'}</strong>
                          <time dateTime={lead.created_at}>{relativeTime(lead.created_at)}</time>
                        </span>
                        <span className="lead-row-message">
                          {lead.message || 'No message left'}
                        </span>
                        <span className="lead-row-meta">
                          <em className={`lead-pill ${lead.status.toLowerCase()}`}>
                            {lead.status}
                          </em>
                          <small>{lead.source || 'infonits.io agent'}</small>
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <Pagination
              page={safePage}
              pageCount={pageCount}
              onPageChange={setPage}
              label="Lead pages"
            />
          </div>

          <div className="lead-detail-scrim" onClick={() => setSheetOpen(false)} />
          <article className="lead-detail" aria-label="Lead details">
            {selected ? (
              <>
                <header className="lead-detail-head">
                  <button
                    type="button"
                    className="lead-back"
                    aria-label="Back to leads"
                    onClick={() => setSheetOpen(false)}
                  >
                    <ArrowLeft size={18} />
                  </button>
                  <span
                    className={`lead-avatar is-large ${avatarTone(selected.email || selected.name)}`}
                  >
                    {initials(selected.name)}
                  </span>
                  <div>
                    <h2>{selected.name || 'Website visitor'}</h2>
                    <p>
                      {selected.source || 'infonits.io agent'} · {relativeTime(selected.created_at)}
                    </p>
                  </div>
                  <em className={`lead-pill ${selected.status.toLowerCase()}`}>
                    {selected.status}
                  </em>
                </header>

                <ol className="lead-stepper" aria-label="Lead stage">
                  {statuses.map((status, index) => {
                    const current = statuses.indexOf(selected.status);
                    const state = index < current ? 'done' : index === current ? 'current' : 'todo';
                    return (
                      <li key={status} className={`is-${state} ${status.toLowerCase()}`}>
                        <button
                          type="button"
                          aria-current={state === 'current' ? 'step' : undefined}
                          onClick={() => void changeStatus(selected.id, status)}
                        >
                          <span>{state === 'done' ? <Check size={12} /> : index + 1}</span>
                          {status}
                        </button>
                      </li>
                    );
                  })}
                </ol>
                <p className="lead-stage-hint">{statusHint[selected.status]}</p>

                <section className="lead-message">
                  <header>
                    <MessageSquareText size={15} /> Enquiry
                    <time dateTime={selected.created_at}>{fullDate(selected.created_at)}</time>
                  </header>
                  <blockquote>
                    {selected.message || 'The visitor did not leave a message.'}
                  </blockquote>
                </section>

                <div className="lead-actions">
                  {selected.email ? (
                    <a
                      className="lead-action is-primary"
                      href={`mailto:${selected.email}?subject=${encodeURIComponent('Your enquiry with Infonits')}`}
                      onClick={() => markContacted(selected)}
                    >
                      <Mail size={16} /> Reply by email
                    </a>
                  ) : null}
                  {selected.phone ? (
                    <a
                      className="lead-action"
                      href={`tel:${selected.phone}`}
                      onClick={() => markContacted(selected)}
                    >
                      <Phone size={16} /> Call
                    </a>
                  ) : null}
                  {selected.phone ? (
                    <a
                      className="lead-action"
                      href={`https://wa.me/${selected.phone.replace(/\D/g, '')}`}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => markContacted(selected)}
                    >
                      <MessageCircle size={16} /> WhatsApp
                    </a>
                  ) : null}
                </div>

                <dl className="lead-facts">
                  <div>
                    <dt>Email</dt>
                    <dd>
                      {selected.email ? (
                        <>
                          <a href={`mailto:${selected.email}`}>{selected.email}</a>
                          <button
                            type="button"
                            className="lead-copy"
                            aria-label="Copy email"
                            title={copied ? 'Copied' : 'Copy email'}
                            onClick={() => void copyEmail(selected.email)}
                          >
                            {copied ? <Check size={14} /> : <Copy size={14} />}
                          </button>
                        </>
                      ) : (
                        '—'
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>Phone</dt>
                    <dd>
                      {selected.phone ? (
                        <a href={`tel:${selected.phone}`}>{selected.phone}</a>
                      ) : (
                        '—'
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>Came from</dt>
                    <dd>
                      {selected.page_url ? (
                        <a href={selected.page_url} target="_blank" rel="noreferrer">
                          {hostOf(selected.page_url)} <ArrowUpRight size={13} />
                        </a>
                      ) : (
                        '—'
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>Received</dt>
                    <dd>{fullDate(selected.created_at)}</dd>
                  </div>
                  <div>
                    <dt>Last updated</dt>
                    <dd>{relativeTime(selected.updated_at)}</dd>
                  </div>
                </dl>

                <footer className="lead-detail-foot">
                  <button
                    type="button"
                    className="lead-action is-danger"
                    disabled={selected.status === 'Closed'}
                    onClick={() => void changeStatus(selected.id, 'Closed')}
                  >
                    <XCircle size={16} /> Close lead
                  </button>
                  <button
                    type="button"
                    className="lead-action is-success"
                    disabled={selected.status === 'Qualified'}
                    onClick={() => void changeStatus(selected.id, 'Qualified')}
                  >
                    <CheckCircle2 size={16} /> Mark qualified
                  </button>
                </footer>
              </>
            ) : (
              <div className="lead-empty is-detail">
                <Inbox size={26} />
                <strong>Select a lead</strong>
                <p>Pick an enquiry on the left to see the message and reply.</p>
              </div>
            )}
          </article>
        </section>
      )}
    </>
  );
}
