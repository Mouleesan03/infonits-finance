'use client';

import { createElement, useMemo, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  Briefcase,
  Check,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Home,
  Laptop,
  Megaphone,
  Pause,
  Pencil,
  Plane,
  Play,
  Plus,
  ReceiptText,
  Repeat,
  SkipForward,
  Trash2,
  Undo2,
  Users,
  Wifi,
  Zap,
} from 'lucide-react';
import { FormModal } from './ui/form-modal';
import { ConfirmDialog } from './ui/confirm-dialog';
import {
  addMonths,
  dueDateIn,
  isActiveIn,
  isMonthly,
  monthlyRunRate,
  occurrencesForMonth,
  setPaid,
  setSkipped,
  unpaidBills,
  type ExpenseOccurrence,
  type ExpenseRecord,
} from '@/lib/expenses';
import { formatCompactMoney, formatDate, formatMoney, formatShortDate } from '@/lib/format';
import { formatWorkspaceMonth } from '@/lib/workspace-date';
import { PAGE_SIZE, Pagination } from './ui/pagination';

export const expenseCategories = [
  'Rent',
  'Internet',
  'Utilities',
  'Salaries',
  'Software',
  'Subscriptions',
  'Office',
  'Marketing',
  'Travel',
  'Equipment',
  'Other',
];

const categoryIcons: Record<string, LucideIcon> = {
  Rent: Home,
  Internet: Wifi,
  Utilities: Zap,
  Salaries: Users,
  Software: Cloud,
  Subscriptions: Repeat,
  Office: Briefcase,
  Marketing: Megaphone,
  Travel: Plane,
  Equipment: Laptop,
};
function CategoryIcon({ category, size = 16 }: { category: string; size?: number }) {
  return createElement(categoryIcons[category] ?? ReceiptText, { size });
}

const quickBills = [
  { label: 'Home / office rent', category: 'Rent', description: 'Office rent' },
  { label: 'Internet', category: 'Internet', description: 'Internet connection' },
  { label: 'Electricity', category: 'Utilities', description: 'Electricity bill' },
  { label: 'Software', category: 'Software', description: 'Software subscription' },
];

type Draft = {
  description: string;
  category: string;
  amount: string;
  currency: string;
  date: string;
  repeat: 'once' | 'monthly';
  endMonth: string;
  paidFirst: boolean;
  applyFrom: 'month' | 'all';
};

type Props = {
  expenses: ExpenseRecord[];
  month: string;
  today: string;
  rates: Record<string, number>;
  currencies: string[];
  formOpen: boolean;
  onFormOpenChange: (open: boolean) => void;
  onMonthChange: (month: string) => void;
  onChange: (update: (current: ExpenseRecord[]) => ExpenseRecord[]) => void;
  /** Money still owed to suppliers and freelancers on projects, in LKR. */
  supplierDues?: { name: string; amount: number }[];
  onOpenSuppliers?: () => void;
};

type View = 'month' | 'bills' | 'once';

const money = (value: number) => formatMoney(value);
const compact = (value: number) => formatCompactMoney(value);
const dayLabel = (date: string) => {
  const day = Number(date.slice(8, 10));
  const suffix =
    day % 10 === 1 && day !== 11
      ? 'st'
      : day % 10 === 2 && day !== 12
        ? 'nd'
        : day % 10 === 3 && day !== 13
          ? 'rd'
          : 'th';
  return `${day}${suffix}`;
};

export function ExpenseBoard({
  expenses,
  month,
  today,
  rates,
  currencies,
  formOpen,
  onFormOpenChange,
  onMonthChange,
  onChange,
  supplierDues = [],
  onOpenSuppliers,
}: Props) {
  const [view, setView] = useState<View>('month');
  const [editing, setEditing] = useState<ExpenseRecord | null>(null);
  const [deleting, setDeleting] = useState<ExpenseRecord | null>(null);
  const [oncePage, setOncePage] = useState(0);
  const thisMonth = today.slice(0, 7);

  const occurrences = useMemo(
    () => occurrencesForMonth(expenses, month, today),
    [expenses, month, today],
  );
  const bills = occurrences.filter((item) => item.recurring);
  const oneTime = occurrences.filter((item) => !item.recurring);
  const counted = occurrences.filter((item) => item.status !== 'skipped');
  const total = counted.reduce((sum, item) => sum + item.value, 0);
  const paid = counted
    .filter((item) => item.status === 'paid')
    .reduce((sum, item) => sum + item.value, 0);
  const unpaid = counted.filter((item) => item.status === 'due' || item.status === 'overdue');
  const overdue = unpaid.filter((item) => item.status === 'overdue');
  const runRate = monthlyRunRate(expenses, month);
  // Bills from earlier months that were never marked paid or skipped.
  const earlierUnpaid = unpaidBills(expenses, today).filter((item) => item.month < month);
  const monthlyRecords = expenses.filter(isMonthly);
  const activeBills = monthlyRecords.filter((expense) => isActiveIn(expense, month));
  const onceRecords = expenses
    .filter((expense) => !isMonthly(expense))
    .sort((a, b) => b.date.localeCompare(a.date));

  const update = (id: string, change: (expense: ExpenseRecord) => ExpenseRecord) =>
    onChange((current) =>
      current.map((expense) => (expense.id === id ? change(expense) : expense)),
    );

  const closeForm = () => {
    setEditing(null);
    onFormOpenChange(false);
  };

  const rateFor = (currency: string) => (currency === 'LKR' ? 1 : (rates[currency] ?? 1));

  function save(draft: Draft) {
    const amount = Number(draft.amount);
    const base = editing;
    const record: ExpenseRecord = {
      id: base?.id ?? crypto.randomUUID(),
      description: draft.description.trim(),
      category: draft.category,
      amount,
      currency: draft.currency,
      exchangeRate:
        base && base.currency === draft.currency ? base.exchangeRate : rateFor(draft.currency),
      date: draft.date,
      repeat: draft.repeat === 'monthly' ? 'monthly' : undefined,
      endMonth: draft.repeat === 'monthly' && draft.endMonth ? draft.endMonth : undefined,
      paidMonths: draft.repeat === 'monthly' ? (base?.paidMonths ?? []) : undefined,
      skippedMonths: draft.repeat === 'monthly' ? (base?.skippedMonths ?? []) : undefined,
    };
    if (!base) {
      const created =
        record.repeat && draft.paidFirst ? setPaid(record, draft.date.slice(0, 7), true) : record;
      onChange((current) => [created, ...current]);
      closeForm();
      return;
    }
    const priceChanged = base.amount !== record.amount || base.currency !== record.currency;
    const splitMonth = month;
    // A new rent or bill price from this month on: keep earlier months at the old price.
    if (
      isMonthly(base) &&
      record.repeat &&
      priceChanged &&
      draft.applyFrom === 'month' &&
      base.date.slice(0, 7) < splitMonth
    ) {
      const before: ExpenseRecord = {
        ...base,
        endMonth: addMonths(splitMonth, -1),
        paidMonths: (base.paidMonths ?? []).filter((item) => item < splitMonth),
        skippedMonths: (base.skippedMonths ?? []).filter((item) => item < splitMonth),
      };
      const after: ExpenseRecord = {
        ...record,
        id: crypto.randomUUID(),
        date: dueDateIn(splitMonth, record.date),
        paidMonths: (base.paidMonths ?? []).filter((item) => item >= splitMonth),
        skippedMonths: (base.skippedMonths ?? []).filter((item) => item >= splitMonth),
      };
      onChange((current) =>
        current.flatMap((expense) => (expense.id === base.id ? [after, before] : [expense])),
      );
    } else {
      onChange((current) => current.map((expense) => (expense.id === base.id ? record : expense)));
    }
    closeForm();
  }

  const monthLabel = formatWorkspaceMonth(month);
  const pageSize = PAGE_SIZE;
  const oncePages = Math.max(1, Math.ceil(onceRecords.length / pageSize));
  const safeOncePage = Math.min(oncePage, oncePages - 1);

  return (
    <section className="exp">
      <div className="exp-toolbar">
        <div className="exp-month" role="group" aria-label="Month">
          <button
            type="button"
            aria-label="Previous month"
            onClick={() => onMonthChange(addMonths(month, -1))}
          >
            <ChevronLeft size={16} />
          </button>
          <strong>{monthLabel}</strong>
          <button
            type="button"
            aria-label="Next month"
            onClick={() => onMonthChange(addMonths(month, 1))}
          >
            <ChevronRight size={16} />
          </button>
          {month !== thisMonth && (
            <button type="button" className="exp-today" onClick={() => onMonthChange(thisMonth)}>
              This month
            </button>
          )}
        </div>
        <div className="exp-tabs" role="tablist" aria-label="Expense views">
          {(
            [
              ['month', monthLabel.split(' ')[0], occurrences.length],
              ['bills', 'Monthly bills', monthlyRecords.length],
              ['once', 'One-time', onceRecords.length],
            ] as const
          ).map(([id, label, count]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={view === id}
              className={view === id ? 'active' : ''}
              onClick={() => setView(id)}
            >
              {label}
              <b>{count}</b>
            </button>
          ))}
        </div>
      </div>

      <div className="exp-stats">
        <div className="exp-stat">
          <span>Total for {monthLabel}</span>
          <strong title={money(total)}>{compact(total)}</strong>
          <small>
            {bills.filter((item) => item.status !== 'skipped').length} bills · {oneTime.length}{' '}
            one-time
          </small>
        </div>
        <div className="exp-stat is-good">
          <span>Paid</span>
          <strong title={money(paid)}>{compact(paid)}</strong>
          <div className="exp-meter" aria-hidden="true">
            <i style={{ width: `${total ? Math.round((paid / total) * 100) : 0}%` }} />
          </div>
        </div>
        <div className={`exp-stat ${overdue.length ? 'is-bad' : unpaid.length ? 'is-warn' : ''}`}>
          <span>Still to pay</span>
          <strong title={money(unpaid.reduce((sum, item) => sum + item.value, 0))}>
            {compact(unpaid.reduce((sum, item) => sum + item.value, 0))}
          </strong>
          <small>
            {unpaid.length
              ? `${unpaid.length} bill${unpaid.length === 1 ? '' : 's'}${overdue.length ? ` · ${overdue.length} overdue` : ''}`
              : 'All bills paid'}
          </small>
        </div>
        <div className="exp-stat">
          <span>Fixed monthly cost</span>
          <strong title={money(runRate)}>{compact(runRate)}</strong>
          <small>
            {activeBills.length} active bill{activeBills.length === 1 ? '' : 's'} every month
          </small>
        </div>
      </div>

      {view === 'month' && earlierUnpaid.length > 0 && (
        <div className="exp-notice" role="status">
          <strong>
            {earlierUnpaid.length} bill{earlierUnpaid.length === 1 ? '' : 's'} from earlier months{' '}
            {earlierUnpaid.length === 1 ? 'is' : 'are'} not paid
          </strong>
          <span>
            {earlierUnpaid
              .slice(0, 3)
              .map((item) => `${item.expense.description} · ${formatWorkspaceMonth(item.month)}`)
              .join(', ')}
            {earlierUnpaid.length > 3 ? ` and ${earlierUnpaid.length - 3} more` : ''}
          </span>
          <button
            type="button"
            className="button button-outline"
            onClick={() => onMonthChange(earlierUnpaid[0].month)}
          >
            Open {formatWorkspaceMonth(earlierUnpaid[0].month)}
          </button>
        </div>
      )}

      {view === 'month' && supplierDues.length > 0 && (
        <div className="exp-notice is-suppliers" role="status">
          <strong>
            {compact(supplierDues.reduce((sum, item) => sum + item.amount, 0))} still to pay{' '}
            {supplierDues.length === 1 ? 'a supplier' : `${supplierDues.length} suppliers`}
          </strong>
          <span>
            {supplierDues
              .slice(0, 3)
              .map((item) => `${item.name} · ${compact(item.amount)}`)
              .join(', ')}
            {supplierDues.length > 3 ? ` and ${supplierDues.length - 3} more` : ''}
          </span>
          {onOpenSuppliers && (
            <button type="button" className="button button-outline" onClick={onOpenSuppliers}>
              Open suppliers
            </button>
          )}
        </div>
      )}

      {view === 'month' && (
        <div className="exp-columns">
          <ExpenseGroup
            title="Monthly bills"
            hint="Repeat every month until you stop them"
            empty="No monthly bills yet. Add rent, internet or other costs that repeat."
            emptyAction={() => onFormOpenChange(true)}
          >
            {bills.map((item) => (
              <OccurrenceRow
                key={item.key}
                item={item}
                onTogglePaid={() =>
                  update(item.expense.id, (expense) =>
                    setPaid(expense, month, item.status !== 'paid'),
                  )
                }
                onToggleSkip={() =>
                  update(item.expense.id, (expense) =>
                    setSkipped(expense, month, item.status !== 'skipped'),
                  )
                }
                onEdit={() => setEditing(item.expense)}
              />
            ))}
          </ExpenseGroup>
          <ExpenseGroup
            title="One-time"
            hint={`Spent once in ${monthLabel}`}
            empty={`Nothing one-time in ${monthLabel}.`}
          >
            {oneTime.map((item) => (
              <OccurrenceRow
                key={item.key}
                item={item}
                onEdit={() => setEditing(item.expense)}
                onDelete={() => setDeleting(item.expense)}
              />
            ))}
          </ExpenseGroup>
        </div>
      )}

      {view === 'bills' && (
        <ExpenseGroup
          title="Monthly bills"
          hint="Edit a price from a chosen month, or stop a bill you no longer pay"
          empty="No monthly bills yet. Add rent, internet or other costs that repeat."
          emptyAction={() => onFormOpenChange(true)}
        >
          {monthlyRecords
            .slice()
            .sort(
              (a, b) =>
                Number(Boolean(a.endMonth && a.endMonth < thisMonth)) -
                  Number(Boolean(b.endMonth && b.endMonth < thisMonth)) ||
                a.description.localeCompare(b.description),
            )
            .map((expense) => {
              const ended = Boolean(expense.endMonth && expense.endMonth < thisMonth);
              const startMonth = expense.date.slice(0, 7);
              const upcoming = startMonth > thisMonth;
              const short = (value: string) =>
                new Date(`${value}-01T00:00:00Z`).toLocaleString('en-GB', {
                  month: 'short',
                  year: value.slice(0, 4) === thisMonth.slice(0, 4) ? undefined : 'numeric',
                  timeZone: 'UTC',
                });
              const pill = ended
                ? { tone: 'is-skipped', text: 'Stopped' }
                : upcoming
                  ? { tone: 'is-due', text: `Starts ${short(startMonth)}` }
                  : expense.endMonth
                    ? { tone: 'is-due', text: `Ends ${short(expense.endMonth)}` }
                    : { tone: 'is-paid', text: 'Active' };
              return (
                <article key={expense.id} className={`exp-row ${ended ? 'is-muted' : ''}`}>
                  <span className="exp-icon" aria-hidden="true">
                    <CategoryIcon category={expense.category} />
                  </span>
                  <div className="exp-copy">
                    <strong>{expense.description}</strong>
                    <small>
                      {expense.category} · due the {dayLabel(expense.date)} · since{' '}
                      {formatWorkspaceMonth(expense.date.slice(0, 7))}
                      {expense.endMonth
                        ? ` · ${ended ? 'ended' : 'ends'} ${formatWorkspaceMonth(expense.endMonth)}`
                        : ''}
                    </small>
                  </div>
                  <span className={`exp-pill ${pill.tone}`}>{pill.text}</span>
                  <Amount expense={expense} />
                  <div className="exp-actions">
                    <button
                      type="button"
                      title={ended ? 'Start again from this month' : 'Stop after this month'}
                      aria-label={
                        ended ? `Resume ${expense.description}` : `Stop ${expense.description}`
                      }
                      onClick={() =>
                        update(expense.id, (current) => ({
                          ...current,
                          endMonth: ended ? undefined : thisMonth,
                        }))
                      }
                    >
                      {ended ? <Play size={15} /> : <Pause size={15} />}
                    </button>
                    <button
                      type="button"
                      title="Edit bill"
                      aria-label={`Edit ${expense.description}`}
                      onClick={() => setEditing(expense)}
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      type="button"
                      className="is-danger"
                      title="Delete bill"
                      aria-label={`Delete ${expense.description}`}
                      onClick={() => setDeleting(expense)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </article>
              );
            })}
        </ExpenseGroup>
      )}

      {view === 'once' && (
        <ExpenseGroup
          title="One-time expenses"
          hint="Every cost you paid once, newest first"
          empty="No one-time expenses yet."
          emptyAction={() => onFormOpenChange(true)}
        >
          {onceRecords
            .slice(safeOncePage * pageSize, safeOncePage * pageSize + pageSize)
            .map((expense) => {
              return (
                <article key={expense.id} className="exp-row">
                  <span className="exp-icon" aria-hidden="true">
                    <CategoryIcon category={expense.category} />
                  </span>
                  <div className="exp-copy">
                    <strong>{expense.description}</strong>
                    <small>
                      {expense.category} · {formatDate(expense.date)}
                    </small>
                  </div>
                  <span />
                  <Amount expense={expense} />
                  <div className="exp-actions">
                    <button
                      type="button"
                      title="Edit expense"
                      aria-label={`Edit ${expense.description}`}
                      onClick={() => setEditing(expense)}
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      type="button"
                      className="is-danger"
                      title="Delete expense"
                      aria-label={`Delete ${expense.description}`}
                      onClick={() => setDeleting(expense)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </article>
              );
            })}
          <Pagination
            page={safeOncePage}
            pageCount={oncePages}
            onPageChange={setOncePage}
            label="Expense pages"
          />
        </ExpenseGroup>
      )}

      {(formOpen || editing) && (
        <ExpenseSheet
          key={editing?.id ?? 'new'}
          expense={editing}
          month={month}
          today={today}
          currencies={currencies}
          rateFor={rateFor}
          onClose={closeForm}
          onSave={save}
        />
      )}

      {deleting && (
        <ConfirmDialog
          title={`Delete ${deleting.description}?`}
          description={
            isMonthly(deleting)
              ? 'This removes the bill from every month, including months already marked paid. To keep the history, stop the bill instead.'
              : 'This expense will be removed from your records and reports.'
          }
          confirmLabel="Delete"
          onCancel={() => setDeleting(null)}
          onConfirm={() => {
            const id = deleting.id;
            onChange((current) => current.filter((expense) => expense.id !== id));
            setDeleting(null);
          }}
        />
      )}
    </section>
  );
}

function ExpenseGroup({
  title,
  hint,
  empty,
  emptyAction,
  children,
}: {
  title: string;
  hint: string;
  empty: string;
  emptyAction?: () => void;
  children: React.ReactNode;
}) {
  const items = Array.isArray(children) ? children.filter(Boolean) : children ? [children] : [];
  return (
    <section className="exp-group">
      <header>
        <h2>{title}</h2>
        <p>{hint}</p>
      </header>
      {items.length ? (
        <div className="exp-rows">{children}</div>
      ) : (
        <div className="exp-empty">
          <p>{empty}</p>
          {emptyAction && (
            <button type="button" className="button button-outline" onClick={emptyAction}>
              <Plus size={15} /> Add expense
            </button>
          )}
        </div>
      )}
    </section>
  );
}

function Amount({ expense }: { expense: ExpenseRecord }) {
  const value = expense.amount * (expense.exchangeRate || 1);
  return (
    <div className="exp-amount">
      <strong title={formatMoney(value)}>{formatCompactMoney(value)}</strong>
      {expense.currency !== 'LKR' && <small>{formatMoney(expense.amount, expense.currency)}</small>}
    </div>
  );
}

const statusText: Record<ExpenseOccurrence['status'], string> = {
  paid: 'Paid',
  due: 'Due',
  overdue: 'Overdue',
  skipped: 'Skipped',
};

function OccurrenceRow({
  item,
  onTogglePaid,
  onToggleSkip,
  onEdit,
  onDelete,
}: {
  item: ExpenseOccurrence;
  onTogglePaid?: () => void;
  onToggleSkip?: () => void;
  onEdit: () => void;
  onDelete?: () => void;
}) {
  const { expense } = item;
  return (
    <article className={`exp-row is-${item.status}`}>
      <span className="exp-icon" aria-hidden="true">
        <CategoryIcon category={expense.category} />
      </span>
      <div className="exp-copy">
        <strong>
          {expense.description}
          {item.recurring && (
            <span className="exp-repeat" title="Repeats every month">
              <Repeat size={11} /> Monthly
            </span>
          )}
        </strong>
        <small>
          {expense.category} · {item.recurring ? 'due' : 'paid'} {formatShortDate(item.dueDate)}
        </small>
      </div>
      {item.recurring && item.status !== 'paid' ? (
        <span className={`exp-pill is-${item.status}`}>{statusText[item.status]}</span>
      ) : (
        <span />
      )}
      <Amount expense={expense} />
      <div className="exp-actions">
        {onTogglePaid && item.status !== 'skipped' && (
          <button
            type="button"
            className={item.status === 'paid' ? 'is-on' : 'is-primary'}
            title={item.status === 'paid' ? 'Mark as not paid' : 'Mark as paid'}
            aria-label={
              item.status === 'paid'
                ? `Mark ${expense.description} as not paid`
                : `Mark ${expense.description} as paid`
            }
            aria-pressed={item.status === 'paid'}
            onClick={onTogglePaid}
          >
            <Check size={15} />
            <span>{item.status === 'paid' ? 'Paid' : 'Mark paid'}</span>
          </button>
        )}
        {onToggleSkip && item.status !== 'paid' && (
          <button
            type="button"
            title={item.status === 'skipped' ? 'Count this month again' : 'Skip this month only'}
            aria-label={
              item.status === 'skipped'
                ? `Count ${expense.description} this month again`
                : `Skip ${expense.description} this month`
            }
            onClick={onToggleSkip}
          >
            {item.status === 'skipped' ? <Undo2 size={15} /> : <SkipForward size={15} />}
          </button>
        )}
        <button
          type="button"
          title="Edit"
          aria-label={`Edit ${expense.description}`}
          onClick={onEdit}
        >
          <Pencil size={15} />
        </button>
        {onDelete && (
          <button
            type="button"
            className="is-danger"
            title="Delete"
            aria-label={`Delete ${expense.description}`}
            onClick={onDelete}
          >
            <Trash2 size={15} />
          </button>
        )}
      </div>
    </article>
  );
}

function ExpenseSheet({
  expense,
  month,
  today,
  currencies,
  rateFor,
  onClose,
  onSave,
}: {
  expense: ExpenseRecord | null;
  month: string;
  today: string;
  currencies: string[];
  rateFor: (currency: string) => number;
  onClose: () => void;
  onSave: (draft: Draft) => void;
}) {
  const defaultDate = month === today.slice(0, 7) ? today : `${month}-01`;
  const [draft, setDraft] = useState<Draft>(() =>
    expense
      ? {
          description: expense.description,
          category: expense.category,
          amount: String(expense.amount),
          currency: expense.currency,
          date: expense.date,
          repeat: isMonthly(expense) ? 'monthly' : 'once',
          endMonth: expense.endMonth ?? '',
          paidFirst: false,
          applyFrom: 'month',
        }
      : {
          description: '',
          category: 'Office',
          amount: '',
          currency: 'LKR',
          date: defaultDate,
          repeat: 'once',
          endMonth: '',
          paidFirst: true,
          applyFrom: 'month',
        },
  );
  const [error, setError] = useState('');
  const set = (patch: Partial<Draft>) => setDraft((current) => ({ ...current, ...patch }));
  const monthly = draft.repeat === 'monthly';
  const rate =
    expense && expense.currency === draft.currency ? expense.exchangeRate : rateFor(draft.currency);
  const lkrValue = (Number(draft.amount) || 0) * rate;
  const priceChanged =
    expense &&
    isMonthly(expense) &&
    monthly &&
    (String(expense.amount) !== draft.amount || expense.currency !== draft.currency) &&
    expense.date.slice(0, 7) < month;
  const categories = expenseCategories.includes(draft.category)
    ? expenseCategories
    : [draft.category, ...expenseCategories];

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const amount = Number(draft.amount);
    if (!draft.description.trim()) return setError('Add a short description.');
    if (!Number.isFinite(amount) || amount <= 0) return setError('Enter an amount above zero.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.date)) return setError('Choose a date.');
    if (monthly && draft.endMonth && draft.endMonth < draft.date.slice(0, 7))
      return setError('The last month cannot be before the first due date.');
    onSave(draft);
  }

  return (
    <FormModal
      title={expense ? (monthly ? 'Edit monthly bill' : 'Edit expense') : 'Add expense'}
      subtitle={
        monthly
          ? 'A cost that repeats every month, like rent or internet.'
          : 'A cost paid once, recorded in its original currency.'
      }
      icon={monthly ? <Repeat size={19} /> : <ReceiptText size={19} />}
      className="exp-sheet"
      onClose={onClose}
    >
      <form className="exp-form" onSubmit={submit} noValidate>
        <div className="exp-type" role="radiogroup" aria-label="How often">
          {(
            [
              ['once', 'One-time', 'Paid once, this month only', ReceiptText],
              ['monthly', 'Every month', 'Rent, internet, salaries…', Repeat],
            ] as const
          ).map(([value, label, hint, Icon]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={draft.repeat === value}
              className={draft.repeat === value ? 'active' : ''}
              onClick={() => set({ repeat: value })}
            >
              <Icon size={17} />
              <span>
                <strong>{label}</strong>
                <small>{hint}</small>
              </span>
            </button>
          ))}
        </div>

        {!expense && monthly && (
          <div className="exp-quick" aria-label="Quick start">
            {quickBills.map((bill) => (
              <button
                key={bill.label}
                type="button"
                className={draft.category === bill.category ? 'active' : ''}
                onClick={() =>
                  set({
                    category: bill.category,
                    description:
                      !draft.description ||
                      quickBills.some((item) => item.description === draft.description)
                        ? bill.description
                        : draft.description,
                  })
                }
              >
                <CategoryIcon category={bill.category} size={14} />
                {bill.label}
              </button>
            ))}
          </div>
        )}

        <div className="exp-grid">
          <label className="wide">
            <span>Description</span>
            <input
              autoFocus
              value={draft.description}
              onChange={(event) => set({ description: event.target.value })}
              placeholder={monthly ? 'Office rent' : 'Client workshop travel'}
            />
          </label>
          <label>
            <span>Category</span>
            <select
              value={draft.category}
              onChange={(event) => set({ category: event.target.value })}
            >
              {categories.map((category) => (
                <option key={category}>{category}</option>
              ))}
            </select>
          </label>
          <div className="exp-money">
            <label>
              <span>Amount</span>
              <input
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={draft.amount}
                onChange={(event) => set({ amount: event.target.value })}
                placeholder="0.00"
              />
            </label>
            <label>
              <span className="sr-only">Currency</span>
              <select
                aria-label="Currency"
                value={draft.currency}
                onChange={(event) => set({ currency: event.target.value })}
              >
                {currencies.map((currency) => (
                  <option key={currency}>{currency}</option>
                ))}
              </select>
            </label>
          </div>
          <label>
            <span>{monthly ? 'First due date' : 'Date paid'}</span>
            <input
              type="date"
              value={draft.date}
              onChange={(event) => set({ date: event.target.value })}
            />
          </label>
          {monthly ? (
            <label>
              <span>
                Last month <em>optional</em>
              </span>
              <input
                type="month"
                value={draft.endMonth}
                min={draft.date.slice(0, 7)}
                onChange={(event) => set({ endMonth: event.target.value })}
              />
            </label>
          ) : (
            <div />
          )}
        </div>

        {monthly && !expense && draft.date.slice(0, 7) <= today.slice(0, 7) && (
          <label className="exp-check">
            <input
              type="checkbox"
              checked={draft.paidFirst}
              onChange={(event) => set({ paidFirst: event.target.checked })}
            />
            <span>{formatWorkspaceMonth(draft.date.slice(0, 7))} is already paid</span>
          </label>
        )}

        {priceChanged && (
          <div className="exp-apply" role="radiogroup" aria-label="Apply the new amount">
            <span>New amount applies to</span>
            {(
              [
                [
                  'month',
                  `${formatWorkspaceMonth(month)} onwards`,
                  'Earlier months keep the old amount',
                ],
                ['all', 'Every month', 'Correct a typo in all past months'],
              ] as const
            ).map(([value, label, hint]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={draft.applyFrom === value}
                className={draft.applyFrom === value ? 'active' : ''}
                onClick={() => set({ applyFrom: value })}
              >
                <strong>{label}</strong>
                <small>{hint}</small>
              </button>
            ))}
          </div>
        )}

        <div className="exp-summary" aria-live="polite">
          <div>
            <small>{monthly ? 'Every month' : 'Total'}</small>
            <strong>{formatMoney(lkrValue)}</strong>
            {draft.currency !== 'LKR' && (
              <span>
                1 {draft.currency} = {rate.toFixed(2)} LKR
              </span>
            )}
          </div>
          {monthly && (
            <p>
              Due on the {dayLabel(draft.date)} of each month from{' '}
              {formatWorkspaceMonth(draft.date.slice(0, 7))}
              {draft.endMonth
                ? ` to ${formatWorkspaceMonth(draft.endMonth)}`
                : ', until you stop it'}
              . That is {formatCompactMoney(lkrValue * 12)} a year.
            </p>
          )}
        </div>

        {error && (
          <p className="exp-error" role="alert">
            {error}
          </p>
        )}

        <footer className="exp-foot">
          <button type="button" className="button button-outline" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button button-primary">
            {expense ? <Check size={16} /> : <Plus size={16} />}
            {expense ? 'Save changes' : monthly ? 'Add monthly bill' : 'Save expense'}
          </button>
        </footer>
      </form>
    </FormModal>
  );
}
