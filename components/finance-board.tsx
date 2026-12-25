'use client';

import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  CalendarClock,
  Coins,
  Landmark,
  Lightbulb,
  PiggyBank,
  Plus,
  Search,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { formatCompactMoney, formatDate, formatMoney } from '@/lib/format';

export type FinanceEntryType = 'Income' | 'Expense' | 'Saving' | 'Gold' | 'Loan';

export type FinanceEntry = {
  id: string;
  type: FinanceEntryType;
  category: string;
  note: string;
  /** Amount in its own currency. */
  amount: number;
  currency: string;
  /** Amount in LKR. */
  value: number;
  date: string;
  status: 'Paid' | 'Pending';
  source: 'manual' | 'invoice' | 'expense' | 'work' | 'project';
};

export type UpcomingItem = {
  id: string;
  label: string;
  detail: string;
  value: number;
  date?: string;
};

export const OPENING_BALANCE_CATEGORY = 'Opening balance';
/** Paying workers and suppliers for a project: it comes out of the project value. */
export const PROJECT_COST_CATEGORY = 'Project cost';
/** Money a client paid on a project (advances, or the rest once the project is Paid). */
export const CLIENT_PAYMENT_CATEGORY = 'Client payment';

type Period = 'month' | 'quarter' | 'year' | 'all';

const periodLabels: Record<Period, string> = {
  month: 'This month',
  quarter: 'Last 3 months',
  year: 'This year',
  all: 'All time',
};

const palette = [
  'var(--c-data-1)',
  'var(--c-data-2)',
  'var(--c-data-3)',
  'var(--c-data-4)',
  'var(--c-data-5)',
  'var(--c-none)',
];

function monthKey(date: string) {
  return date.slice(0, 7);
}

function addMonths(month: string, count: number) {
  const [year, value] = month.split('-').map(Number);
  const date = new Date(Date.UTC(year, value - 1 + count, 1));
  return date.toISOString().slice(0, 7);
}

function monthName(month: string) {
  return new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-GB', {
    month: 'short',
    timeZone: 'UTC',
  });
}

/** Inclusive [from, to] month range for a period, plus the range just before it. */
function periodRange(period: Period, today: string) {
  const current = monthKey(today);
  if (period === 'all') return null;
  const length = period === 'month' ? 1 : period === 'quarter' ? 3 : Number(current.slice(5));
  const from = addMonths(current, -(length - 1));
  return {
    from,
    to: current,
    previousFrom: addMonths(from, -length),
    previousTo: addMonths(from, -1),
  };
}

const isFlow = (entry: FinanceEntry) =>
  entry.status === 'Paid' &&
  entry.category !== OPENING_BALANCE_CATEGORY &&
  (entry.type === 'Income' || entry.type === 'Expense');

function sumFlows(entries: FinanceEntry[], from?: string, to?: string) {
  let moneyIn = 0;
  let moneyOut = 0;
  let projectCost = 0;
  for (const entry of entries) {
    if (!isFlow(entry)) continue;
    const month = monthKey(entry.date);
    if (from && (month < from || month > (to ?? from))) continue;
    if (entry.type === 'Income') moneyIn += entry.value;
    else {
      moneyOut += entry.value;
      if (entry.category === PROJECT_COST_CATEGORY) projectCost += entry.value;
    }
  }
  return { moneyIn, moneyOut, projectCost, net: moneyIn - moneyOut };
}

function change(current: number, previous: number) {
  if (!previous) return null;
  return Math.round(((current - previous) / Math.abs(previous)) * 100);
}

function ChangeBadge({ value, goodWhenUp }: { value: number | null; goodWhenUp: boolean }) {
  if (value === null) return <span className="fin-badge is-flat">New</span>;
  const good = value === 0 ? true : value > 0 === goodWhenUp;
  return (
    <span className={`fin-badge ${good ? 'is-good' : 'is-bad'}`}>
      {value >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
      {value > 0 ? '+' : ''}
      {value}%
    </span>
  );
}

function EntryIcon({ entry }: { entry: FinanceEntry }) {
  if (entry.type === 'Income') return <ArrowDownLeft size={16} />;
  if (entry.type === 'Expense') return <ArrowUpRight size={16} />;
  if (entry.type === 'Gold') return <Coins size={16} />;
  if (entry.type === 'Loan') return <Landmark size={16} />;
  return <PiggyBank size={16} />;
}

const sourceLabels: Record<FinanceEntry['source'], string> = {
  manual: 'Added by you',
  invoice: 'From invoices',
  expense: 'From expenses',
  work: 'Paid for project work',
  project: 'From projects',
};

/** Cash in hand from paid records: money in minus money out, plus savings and loans recorded. */
export function cashHolding(entries: FinanceEntry[]) {
  let cash = 0;
  let saved = 0;
  let loans = 0;
  let opening = 0;
  for (const entry of entries) {
    if (entry.status !== 'Paid') continue;
    if (entry.category === OPENING_BALANCE_CATEGORY) opening += entry.value;
    if (entry.type === 'Income') cash += entry.value;
    else if (entry.type === 'Expense') cash -= entry.value;
    else if (entry.type === 'Loan') loans += entry.value;
    else saved += entry.value;
  }
  return { cash, saved, loans, opening };
}

export function FinanceBoard({
  entries,
  today,
  toCollect,
  toPay,
  monthlyBills,
  onAdd,
  onDelete,
  onSetOpening,
  onOpenExpenses,
}: {
  entries: FinanceEntry[];
  today: string;
  toCollect: UpcomingItem[];
  toPay: UpcomingItem[];
  monthlyBills: number;
  onAdd: () => void;
  onDelete: (id: string) => void;
  onSetOpening: (value: number) => void;
  onOpenExpenses?: () => void;
}) {
  const [period, setPeriod] = useState<Period>('month');
  const [view, setView] = useState<'all' | 'in' | 'out' | 'saved'>('all');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(12);
  const [openingDraft, setOpeningDraft] = useState<string | null>(null);

  const range = periodRange(period, today);
  const current = sumFlows(entries, range?.from, range?.to);
  const previous = range ? sumFlows(entries, range.previousFrom, range.previousTo) : null;

  // What the business holds right now, from everything recorded so far.
  const holding = useMemo(() => cashHolding(entries), [entries]);
  const collectTotal = toCollect.reduce((sum, item) => sum + item.value, 0);
  const payTotal = toPay.reduce((sum, item) => sum + item.value, 0);
  const afterDues = holding.cash + collectTotal - payTotal;

  const trend = useMemo(() => {
    const months = Array.from({ length: 6 }, (_, index) => addMonths(monthKey(today), index - 5));
    const rows = months.map((month) => ({ month, ...sumFlows(entries, month, month) }));
    const peak = Math.max(1, ...rows.flatMap((row) => [row.moneyIn, row.moneyOut]));
    return { rows, peak };
  }, [entries, today]);

  const spending = (() => {
    const byCategory = new Map<string, number>();
    for (const entry of entries) {
      // Project cost is paid out of project value, so it is not running spending.
      if (!isFlow(entry) || entry.type !== 'Expense' || entry.category === PROJECT_COST_CATEGORY)
        continue;
      const month = monthKey(entry.date);
      if (range && (month < range.from || month > range.to)) continue;
      byCategory.set(entry.category, (byCategory.get(entry.category) ?? 0) + entry.value);
    }
    const sorted = [...byCategory.entries()].toSorted((a, b) => b[1] - a[1]);
    const top = sorted.slice(0, 5);
    const rest = sorted.slice(5).reduce((sum, [, value]) => sum + value, 0);
    // Fold the small categories into "Other", joining an existing "Other" slice if there is one.
    const slices: [string, number][] = top.map(([label, value]) =>
      label === 'Other' ? [label, value + rest] : [label, value],
    );
    if (rest && !top.some(([label]) => label === 'Other')) slices.push(['Other', rest]);
    const total = slices.reduce((sum, [, value]) => sum + value, 0);
    const ends = slices.reduce<number[]>(
      (list, [, value]) => [...list, (list.at(-1) ?? 0) + (total ? (value / total) * 100 : 0)],
      [],
    );
    const stops = slices.map(
      (_, index) => `${palette[index % palette.length]} ${ends[index - 1] ?? 0}% ${ends[index]}%`,
    );
    return {
      total,
      slices: slices.map(([label, value], index) => ({
        label,
        value,
        share: total ? Math.round((value / total) * 100) : 0,
        color: palette[index % palette.length],
      })),
      gradient: stops.length ? `conic-gradient(${stops.join(', ')})` : undefined,
    };
  })();

  const tips = (() => {
    const list: Array<{ tone: 'bad' | 'warn' | 'info' | 'good'; text: string }> = [];
    if (current.moneyOut > current.moneyIn && current.moneyOut > 0)
      list.push({
        tone: 'bad',
        text: `You spent ${formatCompactMoney(current.moneyOut - current.moneyIn)} more than came in (${periodLabels[period].toLowerCase()}).`,
      });
    const biggest = spending.slices[0];
    if (biggest && biggest.share >= 30 && biggest.label !== 'Other')
      list.push({
        tone: 'warn',
        text: `${biggest.label} is ${biggest.share}% of spending. This is the first place to look for savings.`,
      });
    if (monthlyBills > 0)
      list.push({
        tone: 'info',
        text: `Monthly bills cost ${formatCompactMoney(monthlyBills)} a month, ${formatCompactMoney(monthlyBills * 12)} a year. Cancel subscriptions you no longer use.`,
      });
    if (!list.length)
      list.push({ tone: 'good', text: 'Spending is under control for this period. Keep it up.' });
    return list.slice(0, 3);
  })();

  const needle = query.trim().toLowerCase();
  const rows = entries
    .filter((entry) => {
      if (view === 'in' && entry.type !== 'Income') return false;
      if (view === 'out' && entry.type !== 'Expense') return false;
      if (view === 'saved' && !['Saving', 'Gold', 'Loan'].includes(entry.type)) return false;
      if (range) {
        const month = monthKey(entry.date);
        if (month < range.from || month > range.to) return false;
      }
      return (
        !needle ||
        [entry.note, entry.category, entry.currency].join(' ').toLowerCase().includes(needle)
      );
    })
    .toSorted((a, b) => b.date.localeCompare(a.date));

  function saveOpening(event: React.FormEvent) {
    event.preventDefault();
    const value = Number(openingDraft);
    if (!Number.isFinite(value) || value < 0) return;
    onSetOpening(value);
    setOpeningDraft(null);
  }

  return (
    <div className="fin-board">
      <div className="fin-periods" role="tablist" aria-label="Period">
        {(Object.keys(periodLabels) as Period[]).map((key) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={period === key}
            className={period === key ? 'active' : ''}
            onClick={() => setPeriod(key)}
          >
            {periodLabels[key]}
          </button>
        ))}
      </div>

      <section className="fin-top">
        <article className="fin-holding">
          <header>
            <span className="fin-icon">
              <Wallet size={16} />
            </span>
            <span title="Everything received minus everything paid">Cash in hand</span>
            {openingDraft === null && (
              <button type="button" className="fin-opening" onClick={() => setOpeningDraft('')}>
                <Banknote size={13} />
                {holding.opening
                  ? `Start ${formatCompactMoney(holding.opening)}`
                  : 'Set starting balance'}
              </button>
            )}
          </header>
          <strong
            className={holding.cash < 0 ? 'is-negative' : ''}
            title={formatMoney(holding.cash)}
          >
            {formatMoney(holding.cash)}
          </strong>
          {openingDraft === null ? (
            <dl>
              <div>
                <dt>After dues</dt>
                <dd className={afterDues < 0 ? 'is-negative' : ''}>
                  {formatCompactMoney(afterDues)}
                </dd>
              </div>
              {holding.saved > 0 && (
                <div>
                  <dt>Savings & gold</dt>
                  <dd>{formatCompactMoney(holding.saved)}</dd>
                </div>
              )}
              {holding.loans > 0 && (
                <div>
                  <dt>Loans</dt>
                  <dd>{formatCompactMoney(holding.loans)}</dd>
                </div>
              )}
            </dl>
          ) : (
            <form className="fin-opening-form" onSubmit={saveOpening}>
              <input
                autoFocus
                type="number"
                min="0"
                step="0.01"
                value={openingDraft}
                placeholder="Bank + cash before tracking"
                aria-label="Starting balance in LKR"
                onChange={(event) => setOpeningDraft(event.target.value)}
              />
              <button type="submit" className="button button-primary">
                Save
              </button>
              <button
                type="button"
                className="button button-outline"
                onClick={() => setOpeningDraft(null)}
              >
                Cancel
              </button>
            </form>
          )}
        </article>

        <article className="fin-kpis" aria-label={`${periodLabels[period]} summary`}>
          <div className="fin-kpi is-in">
            <header>
              <span className="fin-icon">
                <ArrowDownLeft size={15} />
              </span>
              <span>Money in</span>
              {previous && (
                <ChangeBadge value={change(current.moneyIn, previous.moneyIn)} goodWhenUp />
              )}
            </header>
            <strong title={formatMoney(current.moneyIn)}>
              {formatCompactMoney(current.moneyIn)}
            </strong>
          </div>
          <div className="fin-kpi is-out">
            <header>
              <span className="fin-icon">
                <ArrowUpRight size={15} />
              </span>
              <span>Money out</span>
              {previous && (
                <ChangeBadge
                  value={change(current.moneyOut, previous.moneyOut)}
                  goodWhenUp={false}
                />
              )}
            </header>
            <strong title={formatMoney(current.moneyOut)}>
              {formatCompactMoney(current.moneyOut)}
            </strong>
          </div>
          <div className={`fin-kpi ${current.net < 0 ? 'is-loss' : 'is-gain'}`}>
            <header>
              <span className="fin-icon">
                {current.net < 0 ? <TrendingDown size={15} /> : <TrendingUp size={15} />}
              </span>
              <span>{current.net < 0 ? 'Net loss' : 'Net profit'}</span>
            </header>
            <strong title={formatMoney(current.net)}>{formatCompactMoney(current.net)}</strong>
          </div>
          <footer className="fin-flow">
            <div className="fin-flow-head">
              <small>{periodLabels[period]} · paid money only</small>
              <span className="fin-flow-legend">
                <span className="is-in">In {formatCompactMoney(current.moneyIn)}</span>
                <span className="is-out">Out {formatCompactMoney(current.moneyOut)}</span>
                {current.projectCost > 0 && (
                  <span title="Workers and suppliers, paid from project value">
                    incl. {formatCompactMoney(current.projectCost)} project cost
                  </span>
                )}
                {current.moneyIn > 0 && (
                  <b>{Math.round((current.moneyOut / current.moneyIn) * 100)}% of income spent</b>
                )}
              </span>
            </div>
            <div
              className="fin-flow-bar"
              role="img"
              aria-label={`Money in ${formatCompactMoney(current.moneyIn)}, money out ${formatCompactMoney(current.moneyOut)}`}
            >
              {current.moneyIn > 0 && <b className="is-in" style={{ flexGrow: current.moneyIn }} />}
              {current.moneyOut > 0 && (
                <b className="is-out" style={{ flexGrow: current.moneyOut }} />
              )}
            </div>
          </footer>
        </article>
      </section>

      <section className="fin-grid">
        <article className="fin-card fin-trend">
          <header>
            <div>
              <h2>Cash flow</h2>
              <p>Last 6 months, paid money only</p>
            </div>
            <div className="fin-legend">
              <span className="is-in">In</span>
              <span className="is-out">Out</span>
            </div>
          </header>
          <div className="fin-bars">
            {trend.rows.map((row) => (
              <div
                key={row.month}
                className={`fin-bar ${row.month === monthKey(today) ? 'is-current' : ''}`}
                title={`${monthName(row.month)}: in ${formatMoney(row.moneyIn)}, out ${formatMoney(row.moneyOut)}`}
              >
                <div className="fin-bar-pair">
                  <i className="is-in" style={{ height: `${(row.moneyIn / trend.peak) * 100}%` }} />
                  <i
                    className="is-out"
                    style={{ height: `${(row.moneyOut / trend.peak) * 100}%` }}
                  />
                </div>
                <span>{monthName(row.month)}</span>
                <small className={row.net < 0 ? 'is-negative' : ''}>
                  {row.moneyIn || row.moneyOut ? formatCompactMoney(row.net) : '—'}
                </small>
              </div>
            ))}
          </div>
        </article>

        <article className="fin-card fin-spend">
          <header>
            <div>
              <h2>Where money goes</h2>
              <p>{periodLabels[period]}</p>
            </div>
            {onOpenExpenses && (
              <button type="button" className="fin-link" onClick={onOpenExpenses}>
                Expenses <ArrowUpRight size={13} />
              </button>
            )}
          </header>
          {spending.total ? (
            <div className="fin-spend-body">
              <div className="fin-donut" style={{ background: spending.gradient }}>
                <div>
                  <strong>{formatCompactMoney(spending.total)}</strong>
                  <small>spent</small>
                </div>
              </div>
              <ul>
                {spending.slices.map((slice) => (
                  <li key={slice.label}>
                    <i style={{ background: slice.color }} />
                    <span>{slice.label}</span>
                    <b>{slice.share}%</b>
                    <small>{formatCompactMoney(slice.value)}</small>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="fin-empty-line">No paid expenses in this period.</p>
          )}
          {current.projectCost > 0 && (
            <p className="fin-project-cost">
              <span>Project cost paid</span>
              <b title={formatMoney(current.projectCost)}>
                {formatCompactMoney(current.projectCost)}
              </b>
              <small>
                Workers and suppliers, paid from project value. Not counted as spending.
              </small>
            </p>
          )}
          <div className="fin-tips">
            <h3>
              <Lightbulb size={14} /> Ways to save
            </h3>
            {tips.map((tip) => (
              <p key={tip.text} className={`is-${tip.tone}`}>
                {tip.text}
              </p>
            ))}
          </div>
        </article>

        <article className="fin-card fin-upcoming">
          <header>
            <div>
              <h2>Coming up</h2>
              <p>Money still to come in and go out</p>
            </div>
          </header>
          <div className="fin-upcoming-cols">
            {[
              { key: 'collect', title: 'To collect', items: toCollect, total: collectTotal },
              { key: 'pay', title: 'To pay', items: toPay, total: payTotal },
            ].map((column) => (
              <div key={column.key} className={`fin-upcoming-col is-${column.key}`}>
                <div className="fin-upcoming-head">
                  <span>{column.title}</span>
                  <strong>{formatCompactMoney(column.total)}</strong>
                </div>
                {column.items.length ? (
                  <ul>
                    {column.items
                      .toSorted((a, b) => (a.date ?? '9').localeCompare(b.date ?? '9'))
                      .slice(0, 5)
                      .map((item) => (
                        <li key={item.id}>
                          <div>
                            <b>{item.label}</b>
                            <small>
                              {item.detail}
                              {item.date ? ` · ${formatDate(item.date)}` : ''}
                            </small>
                          </div>
                          <span>{formatCompactMoney(item.value)}</span>
                        </li>
                      ))}
                  </ul>
                ) : (
                  <p className="fin-empty-line">Nothing waiting.</p>
                )}
                {column.items.length > 5 && (
                  <small className="fin-more">+{column.items.length - 5} more</small>
                )}
              </div>
            ))}
          </div>
        </article>
      </section>

      <section className="fin-card fin-ledger">
        <header className="fin-ledger-head">
          <div>
            <h2>Transactions</h2>
            <p>
              {rows.length} in {periodLabels[period].toLowerCase()}
            </p>
          </div>
          <div className="fin-ledger-tools">
            <div className="fin-tabs" role="tablist" aria-label="Transaction type">
              {(
                [
                  ['all', 'All'],
                  ['in', 'Money in'],
                  ['out', 'Money out'],
                  ['saved', 'Savings & loans'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={view === key}
                  className={view === key ? 'active' : ''}
                  onClick={() => setView(key)}
                >
                  {label}
                </button>
              ))}
            </div>
            <label className="fin-search">
              <Search size={15} aria-hidden="true" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search"
                aria-label="Search transactions"
              />
            </label>
            <button type="button" className="button button-outline fin-add" onClick={onAdd}>
              <Plus size={15} /> Add
            </button>
          </div>
        </header>
        {rows.length ? (
          <ul className="fin-rows">
            {rows.slice(0, limit).map((entry) => (
              <li key={entry.id} className={`fin-row is-${entry.type.toLowerCase()}`}>
                <span className="fin-row-icon" aria-hidden="true">
                  <EntryIcon entry={entry} />
                </span>
                <div className="fin-row-main">
                  <strong>{entry.note || entry.category}</strong>
                  <small>
                    {entry.category} · {sourceLabels[entry.source]}
                  </small>
                </div>
                <time dateTime={entry.date}>{formatDate(entry.date)}</time>
                <span className={`fin-status is-${entry.status.toLowerCase()}`}>
                  {entry.status === 'Paid' ? 'Done' : 'Pending'}
                </span>
                <div className="fin-row-amount">
                  <strong>
                    {entry.type === 'Expense' ? '−' : entry.type === 'Income' ? '+' : ''}
                    {formatMoney(entry.amount, entry.currency)}
                  </strong>
                  {entry.currency !== 'LKR' && <small>{formatMoney(entry.value)}</small>}
                </div>
                {entry.source === 'manual' ? (
                  <button
                    type="button"
                    className="fin-row-delete"
                    aria-label={`Delete ${entry.note || entry.category}`}
                    title="Delete"
                    onClick={() => onDelete(entry.id)}
                  >
                    <Trash2 size={14} />
                  </button>
                ) : (
                  <span className="fin-row-auto" title="Comes from another page automatically">
                    <CalendarClock size={13} />
                  </span>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="fin-empty-line fin-ledger-empty">No transactions match.</p>
        )}
        {rows.length > limit && (
          <button type="button" className="fin-show-more" onClick={() => setLimit(limit + 12)}>
            Show more ({rows.length - limit} left)
          </button>
        )}
      </section>
    </div>
  );
}
