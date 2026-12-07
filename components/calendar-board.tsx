'use client';

import { useMemo } from 'react';
import {
  AlertTriangle,
  BriefcaseBusiness,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Flag,
  Landmark,
  Globe2,
  Megaphone,
  Plus,
  ReceiptText,
} from 'lucide-react';

/** Kinds of things the calendar shows, also used as filter keys. */
export type CalendarKind =
  'project' | 'payment' | 'invoice' | 'renewal' | 'money' | 'post' | 'event';

/** A single-day entry on the calendar. */
export type CalendarItem = {
  id: string;
  date: string;
  kind: CalendarKind;
  title: string;
  /** Short text for the chip in a day cell; the full title shows on hover and in the day list. */
  label?: string;
  subtitle?: string;
  amount?: string;
  /** Visual state: paid invoice, late invoice, project start or finish, etc. */
  tone?: 'paid' | 'overdue' | 'due' | 'start' | 'end' | 'done';
  color?: string;
  /** Opaque value handed back on click. */
  ref?: unknown;
};

/** A project running across several days, drawn as a bar. */
export type CalendarSpan = {
  id: string;
  title: string;
  subtitle?: string;
  start: string;
  end: string;
  color: string;
  ref?: unknown;
};

export const calendarKinds: Array<{ key: CalendarKind; label: string }> = [
  { key: 'project', label: 'Projects' },
  { key: 'payment', label: 'Payments' },
  { key: 'invoice', label: 'Invoices' },
  { key: 'renewal', label: 'Renewals' },
  { key: 'money', label: 'Loans & savings' },
  { key: 'post', label: 'Posts' },
  { key: 'event', label: 'Events' },
];

const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const maxLanes = 3;

const iso = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

function kindIcon(kind: CalendarKind, tone?: CalendarItem['tone']) {
  if (kind === 'payment') return <CircleDollarSign size={12} />;
  if (kind === 'invoice')
    return tone === 'paid' ? (
      <CheckCircle2 size={12} />
    ) : tone === 'overdue' ? (
      <AlertTriangle size={12} />
    ) : (
      <ReceiptText size={12} />
    );
  if (kind === 'renewal') return <Globe2 size={12} />;
  if (kind === 'money') return <Landmark size={12} />;
  if (kind === 'post') return <Megaphone size={12} />;
  if (kind === 'project')
    return tone === 'end' ? <Flag size={12} /> : <BriefcaseBusiness size={12} />;
  return <CalendarDays size={12} />;
}

/** Splits spans into per-week segments and stacks overlapping ones into lanes. */
function weekSegments(week: string[], spans: CalendarSpan[]) {
  const first = week[0];
  const last = week[6];
  const segments = spans
    .filter((span) => span.start <= last && span.end >= first)
    .map((span) => {
      const startCol = span.start < first ? 0 : week.indexOf(span.start);
      const endCol = span.end > last ? 6 : week.indexOf(span.end);
      return {
        span,
        startCol,
        endCol,
        continuesBefore: span.start < first,
        continuesAfter: span.end > last,
      };
    })
    .filter((segment) => segment.startCol >= 0 && segment.endCol >= 0)
    .sort((a, b) => a.startCol - b.startCol || b.endCol - a.endCol);
  const laneEnds: number[] = [];
  return segments.map((segment) => {
    let lane = laneEnds.findIndex((end) => end < segment.startCol);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(segment.endCol);
    } else laneEnds[lane] = segment.endCol;
    return { ...segment, lane };
  });
}

export function CalendarBoard({
  month,
  today,
  items,
  spans,
  hidden,
  selected,
  onMonthChange,
  onToggleKind,
  onSelect,
  onItemClick,
  onAdd,
  summary,
}: {
  month: string;
  today: string;
  items: CalendarItem[];
  spans: CalendarSpan[];
  hidden: Set<CalendarKind>;
  selected: string;
  onMonthChange: (month: string) => void;
  onToggleKind: (kind: CalendarKind) => void;
  onSelect: (date: string) => void;
  onItemClick: (item: CalendarItem) => void;
  onAdd: (date: string) => void;
  summary: Array<{ label: string; value: string; tone?: 'good' | 'warn' | 'bad' }>;
}) {
  const [year, monthNumber] = month.split('-').map(Number);
  const weeks = useMemo(() => {
    const start = new Date(year, monthNumber - 1, 1);
    start.setDate(start.getDate() - start.getDay());
    const end = new Date(year, monthNumber, 0);
    end.setDate(end.getDate() + (6 - end.getDay()));
    const days: string[] = [];
    for (const cursor = new Date(start); cursor <= end; cursor.setDate(cursor.getDate() + 1))
      days.push(iso(cursor));
    return Array.from({ length: days.length / 7 }, (_, index) =>
      days.slice(index * 7, index * 7 + 7),
    );
  }, [year, monthNumber]);

  const visibleItems = items.filter((item) => !hidden.has(item.kind));
  const visibleSpans = hidden.has('project') ? [] : spans;
  const byDate = new Map<string, CalendarItem[]>();
  for (const item of visibleItems) {
    const list = byDate.get(item.date) ?? [];
    list.push(item);
    byDate.set(item.date, list);
  }
  const counts = new Map<CalendarKind, number>();
  for (const item of items) counts.set(item.kind, (counts.get(item.kind) ?? 0) + 1);
  counts.set('project', (counts.get('project') ?? 0) + spans.length);

  const shift = (delta: number) => {
    const next = new Date(year, monthNumber - 1 + delta, 1);
    onMonthChange(iso(next).slice(0, 7));
  };
  const monthTitle = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' }).format(
    new Date(year, monthNumber - 1, 1),
  );
  const selectedItems = byDate.get(selected) ?? [];
  const selectedSpans = visibleSpans.filter(
    (span) => span.start <= selected && span.end >= selected,
  );
  const selectedTitle = new Intl.DateTimeFormat('en', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date(`${selected}T00:00:00`));

  return (
    <section className="cal">
      <div className="cal-toolbar">
        <div className="cal-nav">
          <button type="button" aria-label="Previous month" onClick={() => shift(-1)}>
            <ChevronLeft size={17} />
          </button>
          <h2>{monthTitle}</h2>
          <button type="button" aria-label="Next month" onClick={() => shift(1)}>
            <ChevronRight size={17} />
          </button>
          {month !== today.slice(0, 7) && (
            <button
              type="button"
              className="cal-today"
              onClick={() => {
                onMonthChange(today.slice(0, 7));
                onSelect(today);
              }}
            >
              Today
            </button>
          )}
        </div>
        <div className="cal-filters" role="group" aria-label="Show on calendar">
          {calendarKinds.map(({ key, label }) => (
            <button
              type="button"
              key={key}
              className={`cal-filter is-${key} ${hidden.has(key) ? 'is-off' : ''}`}
              aria-pressed={!hidden.has(key)}
              onClick={() => onToggleKind(key)}
            >
              <i aria-hidden="true" />
              {label}
              <b>{counts.get(key) ?? 0}</b>
            </button>
          ))}
        </div>
      </div>

      <div className="cal-layout">
        <div className="cal-board">
          <div className="cal-weekdays" aria-hidden="true">
            {weekdays.map((day) => (
              <span key={day}>{day}</span>
            ))}
          </div>
          {weeks.map((week) => {
            const segments = weekSegments(week, visibleSpans);
            const lanes = Math.min(
              maxLanes,
              segments.reduce((max, s) => Math.max(max, s.lane + 1), 0),
            );
            const hiddenBars = segments.filter((segment) => segment.lane >= maxLanes);
            return (
              <div
                className="cal-week"
                key={week[0]}
                style={{ '--cal-lanes': lanes } as React.CSSProperties}
              >
                {week.map((date, col) => {
                  const dayItems = byDate.get(date) ?? [];
                  const outside = !date.startsWith(month);
                  const extraBars = hiddenBars.filter(
                    (segment) => segment.startCol <= col && segment.endCol >= col,
                  ).length;
                  return (
                    <div
                      key={date}
                      role="button"
                      tabIndex={0}
                      aria-label={`${date}${dayItems.length ? `, ${dayItems.length} items` : ''}`}
                      aria-pressed={date === selected}
                      className={[
                        'cal-day',
                        outside ? 'is-outside' : '',
                        date === today ? 'is-today' : '',
                        date === selected ? 'is-selected' : '',
                        col === 0 || col === 6 ? 'is-weekend' : '',
                      ].join(' ')}
                      onClick={() => onSelect(date)}
                      onDoubleClick={() => onAdd(date)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          onSelect(date);
                        }
                      }}
                    >
                      <span className="cal-date">{Number(date.slice(8))}</span>
                      <div className="cal-chips">
                        {dayItems.slice(0, 3).map((item) => (
                          <button
                            type="button"
                            key={item.id}
                            className={`cal-chip is-${item.kind} ${item.tone ? `tone-${item.tone}` : ''}`}
                            style={
                              item.color
                                ? ({ '--chip': item.color } as React.CSSProperties)
                                : undefined
                            }
                            title={[item.title, item.subtitle, item.amount]
                              .filter(Boolean)
                              .join(' · ')}
                            onClick={(event) => {
                              event.stopPropagation();
                              onItemClick(item);
                            }}
                          >
                            {kindIcon(item.kind, item.tone)}
                            <span>
                              {item.label ??
                                (item.amount && item.kind === 'payment' ? item.amount : item.title)}
                            </span>
                          </button>
                        ))}
                        {dayItems.length + extraBars > 3 && (
                          <small className="cal-more">
                            +{Math.max(0, dayItems.length - 3) + extraBars} more
                          </small>
                        )}
                      </div>
                    </div>
                  );
                })}
                {segments
                  .filter((segment) => segment.lane < maxLanes)
                  .map((segment) => (
                    <button
                      type="button"
                      key={`${segment.span.id}-${week[0]}`}
                      className={[
                        'cal-bar',
                        segment.continuesBefore ? 'cont-before' : '',
                        segment.continuesAfter ? 'cont-after' : '',
                      ].join(' ')}
                      style={
                        {
                          '--bar': segment.span.color,
                          '--col': segment.startCol,
                          '--span': segment.endCol - segment.startCol + 1,
                          '--lane': segment.lane,
                        } as React.CSSProperties
                      }
                      title={`${segment.span.title}${segment.span.subtitle ? ` · ${segment.span.subtitle}` : ''}`}
                      onClick={() => onSelect(week[segment.startCol])}
                    >
                      <span>{segment.span.title}</span>
                    </button>
                  ))}
              </div>
            );
          })}
        </div>

        <aside className="cal-side" aria-label="Day details">
          <div className="cal-glance">
            <span className="cal-side-label">This month</span>
            <dl>
              {summary.map((row) => (
                <div key={row.label} className={row.tone ? `is-${row.tone}` : ''}>
                  <dt>{row.label}</dt>
                  <dd>{row.value}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="cal-agenda">
            <header>
              <div>
                <span className="cal-side-label">
                  {selected === today ? 'Today' : 'Selected day'}
                </span>
                <h3>{selectedTitle}</h3>
              </div>
              <button type="button" className="cal-add" onClick={() => onAdd(selected)}>
                <Plus size={15} /> Event
              </button>
            </header>
            {selectedSpans.length === 0 && selectedItems.length === 0 ? (
              <p className="cal-empty">Nothing on this day. Double-click a date to add an event.</p>
            ) : (
              <ul>
                {selectedSpans.map((span) => (
                  <li key={span.id} className="is-project">
                    <i style={{ background: span.color }} aria-hidden="true" />
                    <div>
                      <strong>{span.title}</strong>
                      <small>
                        {span.start === selected
                          ? 'Starts today'
                          : span.end === selected
                            ? 'Deadline today'
                            : 'In progress'}
                        {span.subtitle ? ` · ${span.subtitle}` : ''}
                      </small>
                    </div>
                  </li>
                ))}
                {selectedItems.map((item) => (
                  <li key={item.id}>
                    <button type="button" onClick={() => onItemClick(item)}>
                      <span
                        className={`cal-agenda-icon is-${item.kind} ${item.tone ? `tone-${item.tone}` : ''}`}
                        style={
                          item.color ? ({ '--chip': item.color } as React.CSSProperties) : undefined
                        }
                      >
                        {kindIcon(item.kind, item.tone)}
                      </span>
                      <div>
                        <strong>{item.title}</strong>
                        {item.subtitle ? <small>{item.subtitle}</small> : null}
                      </div>
                      {item.amount ? <b>{item.amount}</b> : null}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </section>
  );
}
