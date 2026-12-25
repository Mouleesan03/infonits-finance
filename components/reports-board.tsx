'use client';

import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  Download,
  Printer,
  Search,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { formatCompactMoney, formatMoney } from '@/lib/format';

/** One paid movement of money, already converted to LKR. */
export type ReportMoney = {
  date: string;
  type: 'in' | 'out';
  amount: number;
  category: string;
  clientId?: string;
};
export type ReportInvoice = {
  id: string;
  number: string;
  clientId: string;
  issueDate: string;
  dueDate: string;
  total: number;
  paid: number;
};
export type ReportQuote = { clientId: string; issueDate: string; status: string; total: number };
export type ReportProject = { clientId: string; value: number; cost: number };
export type ReportClient = { id: string; label: string };
export type ReportExpected = { date: string; amount: number; source: 'invoice' | 'recurring' };
/** One outside-work line with a client price, in LKR, dated by the project's start. */
export type ReportCommission = {
  date: string;
  supplier: string;
  kind: string;
  charged: number;
  cost: number;
};

type Period = 'month' | 'quarter' | 'year' | '12m';
const periodLabels: Record<Period, string> = {
  month: 'This month',
  quarter: 'Last 3 months',
  year: 'Year to date',
  '12m': 'Last 12 months',
};
// Order is fixed: --c-data-1 is always the first series.
const palette = [
  'var(--c-data-1)',
  'var(--c-data-2)',
  'var(--c-data-3)',
  'var(--c-data-4)',
  'var(--c-data-5)',
  'var(--c-none)',
];

const monthStart = (ym: string) => `${ym}-01`;
const shiftMonth = (ym: string, months: number) => {
  const [year, month] = ym.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1 + months, 1)).toISOString().slice(0, 7);
};
const monthEnd = (ym: string) => {
  const [year, month] = ym.split('-').map(Number);
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
};
const addDays = (date: string, days: number) => {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
};
const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
const monthLabel = (ym: string, withYear = false) =>
  new Date(`${ym}-01T00:00:00Z`).toLocaleDateString('en-GB', {
    month: 'short',
    ...(withYear ? { year: '2-digit' } : {}),
    timeZone: 'UTC',
  });

function ranges(period: Period, today: string) {
  const ym = today.slice(0, 7);
  if (period === 'month') {
    const prev = shiftMonth(ym, -1);
    return {
      start: monthStart(ym),
      end: today,
      prevStart: monthStart(prev),
      prevEnd: monthEnd(prev),
    };
  }
  if (period === 'quarter') {
    return {
      start: monthStart(shiftMonth(ym, -2)),
      end: today,
      prevStart: monthStart(shiftMonth(ym, -5)),
      prevEnd: monthEnd(shiftMonth(ym, -3)),
    };
  }
  if (period === 'year') {
    const year = Number(today.slice(0, 4));
    return {
      start: `${year}-01-01`,
      end: today,
      prevStart: `${year - 1}-01-01`,
      prevEnd: `${year - 1}${today.slice(4)}`,
    };
  }
  return {
    start: monthStart(shiftMonth(ym, -11)),
    end: today,
    prevStart: monthStart(shiftMonth(ym, -23)),
    prevEnd: monthEnd(shiftMonth(ym, -12)),
  };
}

const change = (now: number, before: number) =>
  before > 0 ? Math.round(((now - before) / before) * 1000) / 10 : null;

function Badge({ value, goodWhenUp = true }: { value: number | null; goodWhenUp?: boolean }) {
  if (value === null) return null;
  const good = value === 0 || value > 0 === goodWhenUp;
  return (
    <span className={`rep-badge ${good ? 'is-good' : 'is-bad'}`}>
      {value > 0 ? '+' : ''}
      {value}%
    </span>
  );
}

const sum = (items: { amount: number }[]) => items.reduce((total, item) => total + item.amount, 0);

/** Arc along the top half of a circle, from angle a to b (radians, PI → 2PI). */
function arcPath(cx: number, cy: number, r: number, a: number, b: number) {
  const x1 = cx + r * Math.cos(a);
  const y1 = cy + r * Math.sin(a);
  const x2 = cx + r * Math.cos(b);
  const y2 = cy + r * Math.sin(b);
  return `M ${x1} ${y1} A ${r} ${r} 0 ${b - a > Math.PI ? 1 : 0} 1 ${x2} ${y2}`;
}

function initials(label: string) {
  return (
    label
      .replace(/[^\p{L}\p{N}\s]/gu, '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('') || '?'
  );
}

type SortKey = 'label' | 'billed' | 'received' | 'outstanding' | 'profit' | 'margin';

export function ReportsBoard({
  today,
  money,
  invoices,
  quotes,
  projects,
  clients,
  expected,
  commission = [],
}: {
  commission?: ReportCommission[];
  today: string;
  money: ReportMoney[];
  invoices: ReportInvoice[];
  quotes: ReportQuote[];
  projects: ReportProject[];
  clients: ReportClient[];
  expected: ReportExpected[];
}) {
  const [period, setPeriod] = useState<Period>('month');
  const [heat, setHeat] = useState<'in' | 'out'>('in');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'profit', desc: true });

  const range = ranges(period, today);
  const inRange = (date: string, start: string, end: string) => date >= start && date <= end;
  const now = money.filter((item) => inRange(item.date, range.start, range.end));
  const before = money.filter((item) => inRange(item.date, range.prevStart, range.prevEnd));
  const revenue = sum(now.filter((item) => item.type === 'in'));
  const spending = sum(now.filter((item) => item.type === 'out'));
  const net = revenue - spending;
  const prevRevenue = sum(before.filter((item) => item.type === 'in'));
  const prevSpending = sum(before.filter((item) => item.type === 'out'));
  const margin = revenue > 0 ? Math.round((net / revenue) * 100) : null;
  const clientName = new Map(clients.map((client) => [client.id, client.label]));

  // Money still owed on invoices, whatever the period.
  const open = invoices
    .map((invoice) => ({ ...invoice, due: Math.max(0, invoice.total - invoice.paid) }))
    .filter((invoice) => invoice.due > 0.5);
  const outstanding = open.reduce((total, invoice) => total + invoice.due, 0);
  const overdue = open.filter((invoice) => invoice.dueDate < today);

  const periodQuotes = quotes.filter((quote) => inRange(quote.issueDate, range.start, range.end));
  const decided = periodQuotes.filter((quote) => quote.status !== 'Draft');
  const won = periodQuotes.filter((quote) => quote.status === 'Accepted');
  const winRate = decided.length ? Math.round((won.length / decided.length) * 100) : null;

  // Revenue by client: top four plus everyone else.
  const byClient = [
    ...now
      .filter((item) => item.type === 'in')
      .reduce((map, item) => {
        const key = item.clientId && clientName.has(item.clientId) ? item.clientId : 'other';
        return map.set(key, (map.get(key) ?? 0) + item.amount);
      }, new Map<string, number>()),
  ]
    .map(([id, amount]) => ({ id, label: clientName.get(id) ?? 'Other income', amount }))
    .toSorted((a, b) => b.amount - a.amount);
  const clientSlices = [
    ...byClient.slice(0, 4),
    ...(byClient.length > 4
      ? [{ id: 'rest', label: 'Others', amount: sum(byClient.slice(4)) }]
      : []),
  ];

  // Spending by category, biggest first.
  const byCategory = [
    ...now
      .filter((item) => item.type === 'out')
      .reduce(
        (map, item) => map.set(item.category, (map.get(item.category) ?? 0) + item.amount),
        new Map<string, number>(),
      ),
  ]
    .map(([label, amount]) => ({ label, amount }))
    .toSorted((a, b) => b.amount - a.amount);
  const rings = [
    ...byCategory.slice(0, 4),
    ...(byCategory.length > 4 ? [{ label: 'Other', amount: sum(byCategory.slice(4)) }] : []),
  ];

  // Heatmap: 12 weeks, Monday first.
  const weekStart = addDays(today, -((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7));
  const heatStart = addDays(weekStart, -77);
  const heatEnd = addDays(weekStart, 6);
  const daily = money
    .filter((item) => item.type === heat && inRange(item.date, heatStart, heatEnd))
    .reduce(
      (map, item) => map.set(item.date, (map.get(item.date) ?? 0) + item.amount),
      new Map<string, number>(),
    );
  const heatTotal = [...daily.values()].reduce((total, value) => total + value, 0);
  const heatPrev = sum(
    money.filter(
      (item) =>
        item.type === heat && inRange(item.date, addDays(heatStart, -84), addDays(heatStart, -1)),
    ),
  );
  const heatMax = Math.max(1, ...daily.values());
  const heatLevel = (value: number) =>
    value <= 0 ? 0 : Math.min(4, Math.ceil((value / heatMax) * 4));

  const weekdayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const weekdayTotals = weekdayNames.map((_, row) =>
    Array.from(
      { length: 12 },
      (_, column) => daily.get(addDays(heatStart, column * 7 + row)) ?? 0,
    ).reduce((total, value) => total + value, 0),
  );
  const busiestDay = weekdayTotals.indexOf(Math.max(...weekdayTotals));
  const weekTotals = Array.from({ length: 12 }, (_, column) =>
    Array.from(
      { length: 7 },
      (_, row) => daily.get(addDays(heatStart, column * 7 + row)) ?? 0,
    ).reduce((total, value) => total + value, 0),
  );
  const bestWeek = weekTotals.indexOf(Math.max(...weekTotals));
  const activeDays = [...daily.values()].filter((value) => value > 0).length;

  // Twelve-month trend.
  const months = Array.from({ length: 12 }, (_, index) =>
    shiftMonth(today.slice(0, 7), index - 11),
  );
  const trend = months.map((month) => {
    const rows = money.filter((item) => item.date.startsWith(month));
    const income = sum(rows.filter((item) => item.type === 'in'));
    const out = sum(rows.filter((item) => item.type === 'out'));
    return { month, income, out, net: income - out };
  });
  const trendMax = Math.max(1, ...trend.flatMap((row) => [row.income, row.out]));
  const bestMonth = trend.toSorted((a, b) => b.net - a.net)[0];
  const yearNet = trend.reduce((total, row) => total + row.net, 0);

  // Ageing of unpaid invoices.
  const buckets = [
    { label: 'Not due yet', tone: 'var(--c-data-1)', test: (days: number) => days <= 0 },
    {
      label: '1–30 days late',
      tone: 'var(--c-data-5)',
      test: (days: number) => days > 0 && days <= 30,
    },
    {
      label: '31–60 days late',
      tone: 'var(--c-data-2)',
      test: (days: number) => days > 30 && days <= 60,
    },
    { label: '60+ days late', tone: 'var(--c-bad)', test: (days: number) => days > 60 },
  ].map((bucket) => {
    const items = open.filter((invoice) => bucket.test(daysBetween(invoice.dueDate, today)));
    return {
      ...bucket,
      count: items.length,
      amount: items.reduce((total, item) => total + item.due, 0),
    };
  });
  const oldest = overdue.toSorted((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 3);

  // Next three months of expected money.
  const forecast = [0, 1, 2].map((offset) => {
    const month = shiftMonth(today.slice(0, 7), offset);
    const rows = expected.filter((item) =>
      offset === 0 ? item.date <= monthEnd(month) : item.date.startsWith(month),
    );
    return {
      month,
      invoices: sum(rows.filter((item) => item.source === 'invoice')),
      recurring: sum(rows.filter((item) => item.source === 'recurring')),
    };
  });
  const forecastMax = Math.max(1, ...forecast.map((row) => row.invoices + row.recurring));
  const forecastTotal = forecast.reduce((total, row) => total + row.invoices + row.recurring, 0);

  // Commission: what clients pay for outside work minus what suppliers charge.
  const commissionNow = commission.filter((item) => inRange(item.date, range.start, range.end));
  const commissionPrev = commission.filter((item) =>
    inRange(item.date, range.prevStart, range.prevEnd),
  );
  const earned = (items: ReportCommission[]) =>
    items.reduce((total, item) => total + item.charged - item.cost, 0);
  const commissionTotal = earned(commissionNow);
  const commissionCharged = commissionNow.reduce((total, item) => total + item.charged, 0);
  const commissionMargin = commissionCharged
    ? Math.round((commissionTotal / commissionCharged) * 100)
    : null;
  const commissionChange = commissionTotal - earned(commissionPrev);
  const commissionTrend = months.map((month) => ({
    month,
    amount: earned(commission.filter((item) => item.date.startsWith(month))),
  }));
  const commissionMax = Math.max(1, ...commissionTrend.map((row) => Math.abs(row.amount)));
  const bySupplier = [
    ...commissionNow
      .reduce((map, item) => {
        const key = item.supplier.toLowerCase();
        const entry = map.get(key) ?? {
          name: item.supplier,
          kind: item.kind,
          jobs: 0,
          charged: 0,
          amount: 0,
        };
        entry.jobs += 1;
        entry.charged += item.charged;
        entry.amount += item.charged - item.cost;
        return map.set(key, entry);
      }, new Map<string, { name: string; kind: string; jobs: number; charged: number; amount: number }>())
      .values(),
  ].toSorted((a, b) => b.amount - a.amount);
  const supplierMax = Math.max(1, ...bySupplier.map((item) => Math.abs(item.amount)));

  // Client table (all time).
  const clientRows = clients
    .map((client) => {
      const clientProjects = projects.filter((project) => project.clientId === client.id);
      const billed = clientProjects.reduce((total, project) => total + project.value, 0);
      const cost = clientProjects.reduce((total, project) => total + project.cost, 0);
      const received = sum(
        money.filter((item) => item.type === 'in' && item.clientId === client.id),
      );
      const owed = open
        .filter((invoice) => invoice.clientId === client.id)
        .reduce((total, invoice) => total + invoice.due, 0);
      const profit = billed - cost;
      return {
        ...client,
        projects: clientProjects.length,
        billed,
        received,
        outstanding: owed,
        profit,
        margin: billed > 0 ? Math.round((profit / billed) * 100) : 0,
      };
    })
    .filter((row) => row.billed > 0 || row.received > 0 || row.outstanding > 0)
    .filter((row) => row.label.toLowerCase().includes(query.trim().toLowerCase()))
    .toSorted((a, b) => {
      const result =
        sort.key === 'label' ? a.label.localeCompare(b.label) : a[sort.key] - b[sort.key];
      return sort.desc ? -result : result;
    });

  function sortBy(key: SortKey) {
    setSort((current) => ({ key, desc: current.key === key ? !current.desc : key !== 'label' }));
  }
  const sortHead = (id: SortKey, label: string) => {
    const active = sort.key === id;
    return (
      <th aria-sort={active ? (sort.desc ? 'descending' : 'ascending') : 'none'}>
        <button type="button" className={active ? 'active' : ''} onClick={() => sortBy(id)}>
          {label}
          {active && (sort.desc ? <ArrowDown size={12} /> : <ArrowUp size={12} />)}
        </button>
      </th>
    );
  };

  function download() {
    const lines = [
      ['Report', periodLabels[period], `${range.start} to ${range.end}`],
      [],
      ['Revenue', revenue],
      ['Spending', spending],
      ['Net profit', net],
      ['To collect', outstanding],
      ['Quote win rate %', winRate ?? ''],
      [],
      ['Spending category', 'Amount'],
      ...byCategory.map((row) => [row.label, row.amount]),
      [],
      ['Client', 'Projects', 'Billed', 'Received', 'Outstanding', 'Profit', 'Margin %'],
      ...clientRows.map((row) => [
        row.label,
        row.projects,
        row.billed,
        row.received,
        row.outstanding,
        row.profit,
        row.margin,
      ]),
    ];
    const csv = lines
      .map((line) => line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const url = URL.createObjectURL(new Blob(['﻿', csv], { type: 'text/csv' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `infonits-report-${period}-${today}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  // Gauge geometry.
  const gauge = { cx: 150, cy: 150, r: 112, stroke: 30 };
  const gaugeTotal = Math.max(1, sum(clientSlices));
  const capAngle = (gauge.stroke / 2 + 4) / gauge.r;
  const gaugeArcs = clientSlices.reduce<
    { id: string; label: string; amount: number; d: string; color: string; end: number }[]
  >((arcs, slice, index) => {
    const start = arcs.at(-1)?.end ?? Math.PI;
    const span = (slice.amount / gaugeTotal) * Math.PI;
    const a = start + capAngle;
    const b = Math.max(a + 0.001, start + span - capAngle);
    return [
      ...arcs,
      {
        ...slice,
        d: arcPath(gauge.cx, gauge.cy, gauge.r, a, b),
        color: palette[index],
        end: start + span,
      },
    ];
  }, []);
  const top = clientSlices[0];

  return (
    <div className="rep-board">
      <div className="rep-toolbar">
        <div className="rep-periods" role="tablist" aria-label="Report period">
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
        <div className="rep-actions">
          <button type="button" className="rep-ghost" onClick={download}>
            <Download size={15} /> CSV
          </button>
          <button type="button" className="rep-ghost" onClick={() => window.print()}>
            <Printer size={15} /> Print
          </button>
        </div>
      </div>

      <section className="rep-kpis" aria-label="Key numbers">
        <div>
          <span>Revenue</span>
          <strong>{formatCompactMoney(revenue)}</strong>
          <Badge value={change(revenue, prevRevenue)} />
        </div>
        <div>
          <span>Spending</span>
          <strong>{formatCompactMoney(spending)}</strong>
          <Badge value={change(spending, prevSpending)} goodWhenUp={false} />
        </div>
        <div>
          <span>{net < 0 ? 'Net loss' : 'Net profit'}</span>
          <strong className={net < 0 ? 'is-bad' : 'is-good'}>{formatCompactMoney(net)}</strong>
          {margin !== null && <em>{margin}% margin</em>}
        </div>
        <div>
          <span>To collect</span>
          <strong>{formatCompactMoney(outstanding)}</strong>
          <em className={overdue.length ? 'is-bad' : ''}>
            {overdue.length ? `${overdue.length} overdue` : `${open.length} open`}
          </em>
        </div>
        <div>
          <span>Quote win rate</span>
          <strong>{winRate === null ? '—' : `${winRate}%`}</strong>
          <em>
            {won.length} of {decided.length} won
          </em>
        </div>
      </section>

      <section className="rep-row rep-row-3">
        <article className="rep-card">
          <header>
            <div>
              <span className="rep-label">Revenue by client</span>
              <div className="rep-value">
                <strong>{formatCompactMoney(revenue)}</strong>
                <Badge value={change(revenue, prevRevenue)} />
              </div>
            </div>
            <span className="rep-chip">
              <CalendarDays size={13} /> {periodLabels[period]}
            </span>
          </header>
          {clientSlices.length ? (
            <>
              <div className="rep-gauge">
                <svg viewBox="0 0 300 170" role="img" aria-label="Revenue share by client">
                  <path
                    d={arcPath(gauge.cx, gauge.cy, gauge.r, Math.PI, 2 * Math.PI)}
                    className="rep-gauge-track"
                    strokeWidth={gauge.stroke}
                  />
                  {gaugeArcs.map((arc) => (
                    <path
                      key={arc.id}
                      d={arc.d}
                      stroke={arc.color}
                      strokeWidth={gauge.stroke}
                      strokeLinecap="round"
                      fill="none"
                    >
                      <title>
                        {arc.label}: {formatMoney(arc.amount)}
                      </title>
                    </path>
                  ))}
                </svg>
                <div className="rep-gauge-center">
                  <strong>{Math.round((top.amount / gaugeTotal) * 100)}%</strong>
                  <small>{top.label}</small>
                </div>
              </div>
              <ul className="rep-legend">
                {clientSlices.map((slice, index) => (
                  <li key={slice.id}>
                    <i style={{ background: palette[index] }} />
                    <span>{slice.label}</span>
                    <b>{formatCompactMoney(slice.amount)}</b>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="rep-empty">No money received in this period.</p>
          )}
        </article>

        <article className="rep-card">
          <header>
            <div>
              <span className="rep-label">Spending by category</span>
              <div className="rep-value">
                <strong>{formatCompactMoney(spending)}</strong>
                <Badge value={change(spending, prevSpending)} goodWhenUp={false} />
              </div>
            </div>
            <span className="rep-chip">
              <CalendarDays size={13} /> {periodLabels[period]}
            </span>
          </header>
          {rings.length ? (
            <div className="rep-rings-body">
              <svg
                viewBox="0 0 200 200"
                className="rep-rings"
                role="img"
                aria-label="Spending share by category"
              >
                {rings.map((ring, index) => {
                  const r = 88 - index * 15;
                  const length = 2 * Math.PI * r;
                  const share = spending > 0 ? ring.amount / spending : 0;
                  return (
                    <g key={ring.label}>
                      <circle cx="100" cy="100" r={r} className="rep-ring-track" />
                      <circle
                        cx="100"
                        cy="100"
                        r={r}
                        stroke={palette[index % palette.length]}
                        strokeDasharray={`${Math.max(0.02, share) * length} ${length}`}
                        className="rep-ring"
                      >
                        <title>
                          {ring.label}: {formatMoney(ring.amount)}
                        </title>
                      </circle>
                    </g>
                  );
                })}
              </svg>
              <ul className="rep-legend is-stacked">
                {rings.map((ring, index) => (
                  <li key={ring.label}>
                    <i style={{ background: palette[index % palette.length] }} />
                    <span>{ring.label}</span>
                    <b>{spending > 0 ? Math.round((ring.amount / spending) * 100) : 0}%</b>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="rep-empty">No spending recorded in this period.</p>
          )}
        </article>

        <article className="rep-card">
          <header>
            <div>
              <span className="rep-label">Daily money {heat === 'in' ? 'in' : 'out'}</span>
              <div className="rep-value">
                <strong>{formatCompactMoney(heatTotal)}</strong>
                <Badge value={change(heatTotal, heatPrev)} goodWhenUp={heat === 'in'} />
              </div>
            </div>
            <div className="rep-toggle" role="tablist" aria-label="Money direction">
              {(['in', 'out'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={heat === value}
                  className={heat === value ? 'active' : ''}
                  onClick={() => setHeat(value)}
                >
                  {value === 'in' ? 'In' : 'Out'}
                </button>
              ))}
            </div>
          </header>
          <div className="rep-heat-body">
            <div className={`rep-heat is-${heat}`}>
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day, row) => (
                <div key={day} className="rep-heat-row">
                  <span>{day}</span>
                  {Array.from({ length: 12 }, (_, column) => {
                    const date = addDays(heatStart, column * 7 + row);
                    const value = daily.get(date) ?? 0;
                    return (
                      <i
                        key={date}
                        className={`l${heatLevel(value)} ${date > today ? 'is-future' : ''}`}
                        title={`${date}: ${formatMoney(value)}`}
                      />
                    );
                  })}
                </div>
              ))}
              <div className="rep-heat-row rep-heat-weeks">
                <span />
                {Array.from({ length: 12 }, (_, column) => (
                  <small key={column}>{column % 2 === 0 ? `W${column + 1}` : ''}</small>
                ))}
              </div>
            </div>
            <dl className="rep-heat-stats">
              <div>
                <dt>Busiest day</dt>
                <dd>{heatTotal ? weekdayNames[busiestDay] : '—'}</dd>
              </div>
              <div>
                <dt>Best week</dt>
                <dd>
                  {heatTotal
                    ? `W${bestWeek + 1} · ${formatCompactMoney(weekTotals[bestWeek])}`
                    : '—'}
                </dd>
              </div>
              <div>
                <dt>Active days</dt>
                <dd>
                  {activeDays} <small>of 84</small>
                </dd>
              </div>
            </dl>
          </div>
          <div className="rep-heat-scale">
            <span>Last 12 weeks</span>
            <span className={`rep-heat-key is-${heat}`}>
              Less <i className="l0" /> <i className="l1" /> <i className="l2" />{' '}
              <i className="l3" />
              <i className="l4" /> More
            </span>
          </div>
        </article>
      </section>

      <section className="rep-row rep-row-trend">
        <article className="rep-card rep-trend">
          <header>
            <div>
              <span className="rep-label">Profit trend · 12 months</span>
              <div className="rep-value">
                <strong className={yearNet < 0 ? 'is-bad' : ''}>
                  {formatCompactMoney(yearNet)}
                </strong>
                {bestMonth && bestMonth.net > 0 && (
                  <span className="rep-note">
                    Best month {monthLabel(bestMonth.month, true)} ·{' '}
                    {formatCompactMoney(bestMonth.net)}
                  </span>
                )}
              </div>
            </div>
            <div className="rep-key">
              <span className="is-in">In</span>
              <span className="is-out">Out</span>
            </div>
          </header>
          <div className="rep-bars">
            {trend.map((row) => (
              <div key={row.month} className={row.month === today.slice(0, 7) ? 'is-now' : ''}>
                <div className="rep-bar-pair">
                  <i
                    className="is-in"
                    style={{
                      height: `${Math.max(row.income ? 3 : 0, (row.income / trendMax) * 100)}%`,
                    }}
                    title={`${monthLabel(row.month, true)} in: ${formatMoney(row.income)}`}
                  />
                  <i
                    className="is-out"
                    style={{ height: `${Math.max(row.out ? 3 : 0, (row.out / trendMax) * 100)}%` }}
                    title={`${monthLabel(row.month, true)} out: ${formatMoney(row.out)}`}
                  />
                </div>
                <span>{monthLabel(row.month)}</span>
                <small className={row.net < 0 ? 'is-bad' : row.net > 0 ? 'is-good' : ''}>
                  {row.net ? formatCompactMoney(row.net).replace('LKR ', '') : '—'}
                </small>
              </div>
            ))}
          </div>
        </article>

        <article className="rep-card rep-aging">
          <header>
            <div>
              <span className="rep-label">Unpaid invoices</span>
              <div className="rep-value">
                <strong>{formatCompactMoney(outstanding)}</strong>
                <span className="rep-note">{open.length} open</span>
              </div>
            </div>
          </header>
          <div className="rep-stack" role="img" aria-label="Unpaid invoices by how late they are">
            {buckets
              .filter((bucket) => bucket.amount > 0)
              .map((bucket) => (
                <b
                  key={bucket.label}
                  style={{ flexGrow: bucket.amount, background: bucket.tone }}
                />
              ))}
          </div>
          <ul className="rep-buckets">
            {buckets.map((bucket) => (
              <li key={bucket.label}>
                <i style={{ background: bucket.tone }} />
                <span>{bucket.label}</span>
                <small>{bucket.count}</small>
                <b>{formatCompactMoney(bucket.amount)}</b>
              </li>
            ))}
          </ul>
          {oldest.length > 0 && (
            <div className="rep-chase">
              <span>Chase first</span>
              {oldest.map((invoice) => (
                <div key={invoice.id}>
                  <b>{clientName.get(invoice.clientId) ?? invoice.number}</b>
                  <small>
                    {invoice.number} · {daysBetween(invoice.dueDate, today)} days late
                  </small>
                  <strong>{formatCompactMoney(invoice.due)}</strong>
                </div>
              ))}
            </div>
          )}
        </article>

        <article className="rep-card rep-forecast">
          <header>
            <div>
              <span className="rep-label">Expected next 90 days</span>
              <div className="rep-value">
                <strong>{formatCompactMoney(forecastTotal)}</strong>
              </div>
            </div>
          </header>
          <ul>
            {forecast.map((row) => {
              const total = row.invoices + row.recurring;
              return (
                <li key={row.month}>
                  <div>
                    <span>{monthLabel(row.month, true)}</span>
                    <b>{formatCompactMoney(total)}</b>
                  </div>
                  <i>
                    <b
                      className="is-invoice"
                      style={{ width: `${(row.invoices / forecastMax) * 100}%` }}
                    />
                    <b
                      className="is-recurring"
                      style={{ width: `${(row.recurring / forecastMax) * 100}%` }}
                    />
                  </i>
                </li>
              );
            })}
          </ul>
          <div className="rep-key">
            <span className="is-invoice">Open invoices</span>
            <span className="is-recurring">Recurring</span>
          </div>
        </article>
      </section>

      <section className="rep-row rep-row-commission">
        <article className="rep-card rep-trend">
          <header>
            <div>
              <span className="rep-label">Commission · {periodLabels[period].toLowerCase()}</span>
              <div className="rep-value">
                <strong className={commissionTotal < 0 ? 'is-bad' : ''}>
                  {formatCompactMoney(commissionTotal)}
                </strong>
                {commissionMargin !== null && (
                  <span className="rep-note">
                    {commissionMargin}% of {formatCompactMoney(commissionCharged)} charged
                  </span>
                )}
              </div>
            </div>
            {commissionPrev.length > 0 && (
              <span className={`rep-chip ${commissionChange < 0 ? 'is-bad' : 'is-good'}`}>
                {commissionChange >= 0 ? '+' : '−'}
                {formatCompactMoney(Math.abs(commissionChange))} vs before
              </span>
            )}
          </header>
          {commission.length ? (
            <div className="rep-bars">
              {commissionTrend.map((row) => (
                <div key={row.month} className={row.month === today.slice(0, 7) ? 'is-now' : ''}>
                  <div className="rep-bar-pair">
                    <i
                      className={row.amount < 0 ? 'is-out' : 'is-in'}
                      style={{
                        height: `${Math.max(row.amount ? 3 : 0, (Math.abs(row.amount) / commissionMax) * 100)}%`,
                      }}
                      title={`${monthLabel(row.month, true)}: ${formatMoney(row.amount)}`}
                    />
                  </div>
                  <span>{monthLabel(row.month)}</span>
                  <small className={row.amount < 0 ? 'is-bad' : row.amount > 0 ? 'is-good' : ''}>
                    {row.amount ? formatCompactMoney(row.amount).replace('LKR ', '') : '—'}
                  </small>
                </div>
              ))}
            </div>
          ) : (
            <p className="rep-empty">
              No commission yet. On a project, add &quot;Client pays&quot; to an outside work line.
            </p>
          )}
        </article>

        <article className="rep-card rep-suppliers">
          <header>
            <div>
              <span className="rep-label">Commission by supplier</span>
              <div className="rep-value">
                <strong>{bySupplier.length}</strong>
                <span className="rep-note">
                  {bySupplier.length === 1 ? 'supplier' : 'suppliers'} in this period
                </span>
              </div>
            </div>
          </header>
          {bySupplier.length ? (
            <ul>
              {bySupplier.slice(0, 6).map((item) => (
                <li key={item.name}>
                  <div>
                    <span>
                      <b>{item.name}</b>
                      <small>
                        {item.kind} · {item.jobs} job{item.jobs === 1 ? '' : 's'}
                        {item.charged
                          ? ` · ${Math.round((item.amount / item.charged) * 100)}%`
                          : ''}
                      </small>
                    </span>
                    <strong className={item.amount < 0 ? 'is-bad' : 'is-good'}>
                      {formatCompactMoney(item.amount)}
                    </strong>
                  </div>
                  <i>
                    <b
                      className={item.amount < 0 ? 'is-bad' : ''}
                      style={{ width: `${(Math.abs(item.amount) / supplierMax) * 100}%` }}
                    />
                  </i>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rep-empty">No outside work with a client price in this period.</p>
          )}
        </article>
      </section>

      <section className="rep-card rep-table-card">
        <header className="rep-table-head">
          <div>
            <span className="rep-label">Clients · all time</span>
            <strong>{clientRows.length} clients</strong>
          </div>
          <label className="rep-search">
            <Search size={15} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search"
              aria-label="Search clients"
            />
          </label>
        </header>
        <div className="rep-table-wrap">
          <table className="rep-table">
            <thead>
              <tr>
                {sortHead('label', 'Client')}
                {sortHead('billed', 'Billed')}
                {sortHead('received', 'Received')}
                {sortHead('outstanding', 'To collect')}
                {sortHead('profit', 'Profit')}
                {sortHead('margin', 'Margin')}
              </tr>
            </thead>
            <tbody>
              {clientRows.map((row, index) => (
                <tr key={row.id}>
                  <td>
                    <div className="rep-client">
                      <span
                        style={{
                          background: `color-mix(in srgb, ${palette[index % palette.length]} 22%, var(--c-surface))`,
                        }}
                      >
                        {initials(row.label)}
                      </span>
                      <div>
                        <b>{row.label}</b>
                        <small>
                          {row.projects} project{row.projects === 1 ? '' : 's'}
                        </small>
                      </div>
                    </div>
                  </td>
                  <td>{formatCompactMoney(row.billed)}</td>
                  <td>
                    {row.received > 0 ? (
                      <span className="rep-pill is-in">{formatCompactMoney(row.received)}</span>
                    ) : (
                      <span className="rep-muted">Nothing yet</span>
                    )}
                  </td>
                  <td>
                    {row.outstanding > 0 ? (
                      <span className="rep-pill is-warn">
                        {formatCompactMoney(row.outstanding)}
                      </span>
                    ) : (
                      <span className="rep-muted">Settled</span>
                    )}
                  </td>
                  <td className={row.profit < 0 ? 'is-bad' : ''}>
                    {formatCompactMoney(row.profit)}
                  </td>
                  <td>
                    <div className="rep-margin">
                      <i>
                        <b
                          className={row.margin < 0 ? 'is-bad' : row.margin < 30 ? 'is-warn' : ''}
                          style={{ width: `${Math.min(100, Math.max(0, row.margin))}%` }}
                        />
                      </i>
                      <span>{row.margin}%</span>
                    </div>
                  </td>
                </tr>
              ))}
              {!clientRows.length && (
                <tr>
                  <td colSpan={6} className="rep-empty">
                    No clients match.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <p className="rep-foot">
        {net >= 0 ? <TrendingUp size={13} /> : <TrendingDown size={13} />} Paid money only,
        converted to LKR. Work cost counts what was paid to the team.
      </p>
    </div>
  );
}
