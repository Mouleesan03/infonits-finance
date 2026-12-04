'use client';

import { useState } from 'react';
import {
  Archive,
  ArrowUpRight,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  DatabaseBackup,
  Globe2,
  HandCoins,
  ListTodo,
  MessageCircle,
  Receipt,
  RefreshCw,
  Repeat2,
  ShieldCheck,
  UserRound,
  Wallet,
  type LucideIcon,
} from 'lucide-react';

export type AttentionKind =
  | 'invoice'
  | 'bill'
  | 'loan'
  | 'recurring'
  | 'website'
  | 'renewal'
  | 'ssl'
  | 'task'
  | 'event'
  | 'client';

export type AttentionItem = {
  id: string;
  kind: AttentionKind;
  title: string;
  detail: string;
  /** Start of the due day, in ms. */
  date: number;
  dateLabel: string;
  urgent: boolean;
  /** Money still to collect or pay, in the workspace currency. */
  amount?: number;
  section: string;
  /** Optional one-click WhatsApp reminder link (wa.me with the message filled in). */
  remind?: string;
};

export type AttentionHealth = {
  backupOk: boolean;
  backupLabel: string;
  websites: number;
  websiteIssues: number;
  automations: number;
  trash: number;
};

type Group = 'money' | 'work' | 'websites';
const kinds: Record<AttentionKind, { Icon: LucideIcon; group: Group; label: string }> = {
  invoice: { Icon: Receipt, group: 'money', label: 'Invoice' },
  bill: { Icon: Wallet, group: 'money', label: 'Payment' },
  loan: { Icon: HandCoins, group: 'money', label: 'Loan & savings' },
  recurring: { Icon: Repeat2, group: 'money', label: 'Recurring invoice' },
  website: { Icon: Globe2, group: 'websites', label: 'Website' },
  renewal: { Icon: CalendarClock, group: 'websites', label: 'Renewal' },
  ssl: { Icon: ShieldCheck, group: 'websites', label: 'SSL' },
  task: { Icon: ListTodo, group: 'work', label: 'To-do' },
  event: { Icon: CalendarDays, group: 'work', label: 'Calendar' },
  client: { Icon: UserRound, group: 'work', label: 'Client' },
};
const groups: { key: Group; label: string }[] = [
  { key: 'money', label: 'Money' },
  { key: 'work', label: 'Work' },
  { key: 'websites', label: 'Websites' },
];

type When = 'now' | 'today' | 'week' | 'later';
const whenLabels: Record<When, { title: string; hint: string }> = {
  now: { title: 'Act now', hint: 'Overdue or broken' },
  today: { title: 'Today', hint: 'Due today' },
  week: { title: 'Next 7 days', hint: 'Plan for these' },
  later: { title: 'Later', hint: 'On the radar' },
};
const DAY = 86_400_000;

export function AttentionBoard({
  items,
  today,
  health,
  formatAmount,
  onSection,
  onSync,
}: {
  items: AttentionItem[];
  /** Start of today, in ms. */
  today: number;
  health: AttentionHealth;
  formatAmount: (value: number) => string;
  onSection: (section: string) => void;
  onSync: () => void;
}) {
  const [filter, setFilter] = useState<'all' | Group>('all');
  const [expanded, setExpanded] = useState<When[]>([]);

  const whenOf = (item: AttentionItem): When =>
    item.urgent
      ? 'now'
      : item.date <= today
        ? 'today'
        : item.date - today <= 7 * DAY
          ? 'week'
          : 'later';
  const counts = items.reduce(
    (total, item) => ({ ...total, [whenOf(item)]: total[whenOf(item)] + 1 }),
    { now: 0, today: 0, week: 0, later: 0 } as Record<When, number>,
  );
  const byGroup = groups.map((group) => ({
    ...group,
    count: items.filter((item) => kinds[item.kind].group === group.key).length,
  }));
  const toCollect = items
    .filter((item) => item.kind === 'invoice')
    .reduce((total, item) => total + (item.amount ?? 0), 0);
  const overdueMoney = items
    .filter((item) => item.kind === 'invoice' && item.urgent)
    .reduce((total, item) => total + (item.amount ?? 0), 0);
  const visible = items.filter((item) => filter === 'all' || kinds[item.kind].group === filter);
  const sections = (['now', 'today', 'week', 'later'] as When[])
    .map((when) => ({ when, rows: visible.filter((item) => whenOf(item) === when) }))
    .filter((section) => section.rows.length);

  // Fourteen-day outlook: how many things fall on each day.
  const outlook = Array.from({ length: 14 }, (_, index) => {
    const start = today + index * DAY;
    const dayItems = items.filter(
      (item) => !item.urgent && item.date >= start && item.date < start + DAY,
    );
    return { start, count: dayItems.length, first: dayItems[0]?.title ?? '' };
  });
  const busiest = Math.max(1, ...outlook.map((day) => day.count));

  return (
    <div className="att-board">
      <section className="att-summary" aria-label="Attention summary">
        <div className="att-stats">
          <div className={counts.now ? 'is-bad' : ''}>
            <small>Act now</small>
            <strong>{counts.now}</strong>
            <em>{counts.now ? 'Overdue or broken' : 'Nothing overdue'}</em>
          </div>
          <div>
            <small>Today</small>
            <strong>{counts.today}</strong>
            <em>Due today</em>
          </div>
          <div>
            <small>Next 7 days</small>
            <strong>{counts.week}</strong>
            <em>{counts.later ? `${counts.later} more later` : 'Coming up'}</em>
          </div>
          <div>
            <small>To collect</small>
            <strong>{formatAmount(toCollect)}</strong>
            <em className={overdueMoney ? 'is-bad' : ''}>
              {overdueMoney ? `${formatAmount(overdueMoney)} overdue` : 'Nothing overdue'}
            </em>
          </div>
        </div>
        {items.length > 0 && (
          <div className="att-split">
            <div className="att-split-bar" aria-hidden="true">
              {byGroup
                .filter((group) => group.count)
                .map((group) => (
                  <i
                    key={group.key}
                    className={`is-${group.key}`}
                    style={{ flexGrow: group.count }}
                  />
                ))}
            </div>
            <ul>
              {byGroup.map((group) => (
                <li key={group.key}>
                  <i className={`is-${group.key}`} />
                  {group.label} <b>{group.count}</b>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <div className="att-layout">
        <section className="att-card att-queue">
          <header>
            <div>
              <h2>Priority queue</h2>
              <small>
                {items.length} item{items.length === 1 ? '' : 's'}, most urgent first
              </small>
            </div>
            <div className="att-filters" role="tablist" aria-label="Filter by type">
              <button
                type="button"
                role="tab"
                aria-selected={filter === 'all'}
                className={filter === 'all' ? 'active' : ''}
                onClick={() => setFilter('all')}
              >
                All <b>{items.length}</b>
              </button>
              {byGroup.map((group) => (
                <button
                  key={group.key}
                  type="button"
                  role="tab"
                  aria-selected={filter === group.key}
                  className={filter === group.key ? 'active' : ''}
                  onClick={() => setFilter(group.key)}
                >
                  {group.label} <b>{group.count}</b>
                </button>
              ))}
            </div>
          </header>

          {sections.length ? (
            sections.map(({ when, rows }) => {
              const open = expanded.includes(when);
              const shown = open ? rows : rows.slice(0, 6);
              return (
                <div key={when} className={`att-group is-${when}`}>
                  <h3>
                    <span>{whenLabels[when].title}</span>
                    <b>{rows.length}</b>
                    <small>{whenLabels[when].hint}</small>
                  </h3>
                  <ul>
                    {shown.map((item) => {
                      const { Icon, label } = kinds[item.kind];
                      return (
                        <li key={item.id} className={item.remind ? 'has-remind' : undefined}>
                          <button type="button" onClick={() => onSection(item.section)}>
                            <span className={`att-icon is-${kinds[item.kind].group}`}>
                              <Icon size={16} />
                            </span>
                            <span className="att-text">
                              <b>{item.title}</b>
                              <small>
                                {label} · {item.detail}
                              </small>
                            </span>
                            <span className={`att-due is-${when}`}>{item.dateLabel}</span>
                            <ArrowUpRight size={15} className="att-go" />
                          </button>
                          {item.remind && (
                            <a
                              className="att-remind"
                              href={item.remind}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Send a payment reminder on WhatsApp"
                            >
                              <MessageCircle size={14} /> Remind
                            </a>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                  {rows.length > 6 && (
                    <button
                      type="button"
                      className="att-more"
                      onClick={() =>
                        setExpanded((current) =>
                          open ? current.filter((item) => item !== when) : [...current, when],
                        )
                      }
                    >
                      {open ? 'Show less' : `Show ${rows.length - 6} more`}
                    </button>
                  )}
                </div>
              );
            })
          ) : (
            <div className="att-empty">
              <CheckCircle2 size={28} />
              <strong>All clear</strong>
              <p>
                {filter === 'all'
                  ? 'Nothing is overdue or coming up. Enjoy the quiet.'
                  : 'Nothing of this type needs attention.'}
              </p>
            </div>
          )}
        </section>

        <aside className="att-side">
          <section className="att-card">
            <header>
              <div>
                <h2>Next 14 days</h2>
                <small>Deadlines per day</small>
              </div>
            </header>
            <div className="att-outlook">
              {outlook.map((day, index) => {
                const date = new Date(day.start);
                return (
                  <div
                    key={day.start}
                    className={`att-day ${index === 0 ? 'is-today' : ''}`}
                    title={
                      day.count
                        ? `${date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}: ${day.count} · ${day.first}`
                        : undefined
                    }
                  >
                    <small>{date.toLocaleDateString('en-GB', { weekday: 'narrow' })}</small>
                    <span
                      className={day.count ? 'has-items' : ''}
                      style={
                        day.count ? { opacity: 0.35 + (day.count / busiest) * 0.65 } : undefined
                      }
                    >
                      {day.count || ''}
                    </span>
                    <small>{date.getDate()}</small>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="att-card">
            <header>
              <div>
                <h2>Workspace health</h2>
                <small>Backups, websites and automation</small>
              </div>
            </header>
            <ul className="att-health">
              <li>
                <button type="button" onClick={onSync}>
                  <span className={`att-health-icon ${health.backupOk ? 'is-ok' : 'is-warn'}`}>
                    <DatabaseBackup size={16} />
                  </span>
                  <span className="att-text">
                    <b>{health.backupOk ? 'Cloud backup is current' : 'Back up now'}</b>
                    <small>{health.backupLabel}</small>
                  </span>
                  <RefreshCw size={14} className="att-go" />
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onSection('renewals')}>
                  <span className={`att-health-icon ${health.websiteIssues ? 'is-bad' : 'is-ok'}`}>
                    <Globe2 size={16} />
                  </span>
                  <span className="att-text">
                    <b>
                      {health.websiteIssues
                        ? `${health.websiteIssues} website${health.websiteIssues === 1 ? ' needs' : 's need'} attention`
                        : 'Websites healthy'}
                    </b>
                    <small>{health.websites} tracked in Website care</small>
                  </span>
                  <ArrowUpRight size={14} className="att-go" />
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onSection('invoices')}>
                  <span className="att-health-icon is-info">
                    <Repeat2 size={16} />
                  </span>
                  <span className="att-text">
                    <b>
                      {health.automations} recurring invoice
                      {health.automations === 1 ? '' : 's'}
                    </b>
                    <small>Created automatically on schedule</small>
                  </span>
                  <ArrowUpRight size={14} className="att-go" />
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onSection('invoices')}>
                  <span className="att-health-icon">
                    <Archive size={16} />
                  </span>
                  <span className="att-text">
                    <b>{health.trash} in trash</b>
                    <small>Restorable for 30 days</small>
                  </span>
                  <ArrowUpRight size={14} className="att-go" />
                </button>
              </li>
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
