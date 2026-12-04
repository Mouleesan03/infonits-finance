'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CalendarClock,
  ChevronDown,
  Coins,
  HandCoins,
  PiggyBank,
  Plus,
  ReceiptText,
  UsersRound,
  Wallet,
} from 'lucide-react';
import { formatCompactMoney, formatDate, formatMoney } from '@/lib/format';
import {
  daysBetween,
  loanTotals,
  payoffPlan,
  savingsTotals,
  type GoldLoanTicket,
  type GoldPlan,
  type SavingsDeposit,
} from '@/lib/gold-loan';
import { moneyDueWithin, moneyReminders } from '@/lib/money-reminders';
import { peopleSummary, type PersonLoan } from '@/lib/person-loans';
import { cashHolding, type FinanceEntry, type UpcomingItem } from './finance-board';

export type FinanceTab = 'overview' | 'cash' | 'loans' | 'people';

export const financeTabs: { key: FinanceTab; label: string }[] = [
  { key: 'overview', label: 'Overview' },
  { key: 'cash', label: 'Business cash' },
  { key: 'loans', label: 'Gold loan & savings' },
  { key: 'people', label: 'People' },
];

export function FinanceTabs({
  tab,
  onTab,
  counts,
}: {
  tab: FinanceTab;
  onTab: (tab: FinanceTab) => void;
  counts?: Partial<Record<FinanceTab, number>>;
}) {
  return (
    <nav className="ft-tabs" role="tablist" aria-label="Finance sections">
      {financeTabs.map((item) => (
        <button
          key={item.key}
          type="button"
          role="tab"
          aria-selected={tab === item.key}
          className={tab === item.key ? 'active' : ''}
          onClick={() => onTab(item.key)}
        >
          {item.label}
          {counts?.[item.key] ? <b>{counts[item.key]}</b> : null}
        </button>
      ))}
    </nav>
  );
}

export type AddKind = 'transaction' | 'ticket' | 'deposit' | 'person';

const addOptions: { kind: AddKind; label: string; hint: string; icon: React.ReactNode }[] = [
  {
    kind: 'transaction',
    label: 'Transaction',
    hint: 'Money in or out of the business',
    icon: <ReceiptText size={16} />,
  },
  {
    kind: 'ticket',
    label: 'Gold loan ticket',
    hint: 'A pawned gold ticket from the bank',
    icon: <Coins size={16} />,
  },
  {
    kind: 'deposit',
    label: 'Savings deposit',
    hint: 'A fixed deposit or savings piece',
    icon: <PiggyBank size={16} />,
  },
  {
    kind: 'person',
    label: 'Money with a person',
    hint: 'Borrowed from or lent to someone',
    icon: <HandCoins size={16} />,
  },
];

/** One Add button for every kind of finance record. */
export function FinanceAddMenu({ onPick }: { onPick: (kind: AddKind) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (
        event instanceof KeyboardEvent
          ? event.key === 'Escape'
          : !box.current?.contains(event.target as Node)
      )
        setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  return (
    <div className="ft-add" ref={box}>
      <button
        type="button"
        className="button button-primary"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Plus size={16} /> Add
        <ChevronDown size={14} />
      </button>
      {open && (
        <div className="ft-add-menu" role="menu">
          {addOptions.map((option) => (
            <button
              key={option.kind}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onPick(option.kind);
              }}
            >
              <span className="ft-add-icon">{option.icon}</span>
              <span>
                <b>{option.label}</b>
                <small>{option.hint}</small>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

type AttentionItem = {
  id: string;
  date?: string;
  title: string;
  detail: string;
  amount: number;
  tone: 'urgent' | 'warning' | 'info';
  tab: FinanceTab;
};

const dueLabel = (date: string | undefined, today: string) => {
  if (!date) return '';
  const days = daysBetween(today, date);
  if (days < 0) return `${-days} day${days === -1 ? '' : 's'} late`;
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  return `In ${days} days`;
};

/** Everything at a glance: what you have, what you owe, and what needs doing soon. */
export function FinanceOverview({
  entries,
  toCollect,
  toPay,
  tickets,
  deposits,
  plan,
  personLoans,
  today,
  onOpen,
}: {
  entries: FinanceEntry[];
  toCollect: UpcomingItem[];
  toPay: UpcomingItem[];
  tickets: GoldLoanTicket[];
  deposits: SavingsDeposit[];
  plan: GoldPlan;
  personLoans: PersonLoan[];
  today: string;
  onOpen: (tab: FinanceTab) => void;
}) {
  const { cash, opening } = cashHolding(entries);
  const loans = loanTotals(tickets, today);
  const savings = savingsTotals(deposits, today);
  const people = peopleSummary(personLoans);
  const collect = toCollect.reduce((sum, item) => sum + item.value, 0);
  const pay = toPay.reduce((sum, item) => sum + item.value, 0);
  const clearAllDate = useMemo(
    () => (loans.open ? payoffPlan(tickets, deposits, plan, today).clearAllDate : null),
    [loans.open, tickets, deposits, plan, today],
  );

  const have = [
    { label: 'Cash in hand', value: cash, tab: 'cash' as const },
    { label: 'Savings', value: savings.value, tab: 'loans' as const },
    { label: 'People owe me', value: people.owedToMe, tab: 'people' as const },
  ];
  const owe = [
    { label: 'Gold loans to pay', value: loans.payable, tab: 'loans' as const },
    { label: 'I owe people', value: people.iOwe, tab: 'people' as const },
    { label: 'Bills and dues', value: pay, tab: 'cash' as const },
  ];
  const haveTotal = have.reduce((sum, row) => sum + row.value, 0);
  const oweTotal = owe.reduce((sum, row) => sum + row.value, 0);
  const net = haveTotal - oweTotal;
  // Invoice money is not in hand yet; once collected it goes into savings.
  const savingsAfterCollect = savings.value + collect;
  const netAfterCollect = net + collect;

  const attention: AttentionItem[] = [
    ...moneyDueWithin(
      moneyReminders({ goldLoans: tickets, savingsDeposits: deposits, personLoans }, today),
      today,
      30,
    ).map((item) => ({
      id: item.id,
      date: item.date,
      title: item.title,
      detail: item.detail,
      amount: item.amount,
      tone: item.tone,
      tab: item.kind === 'person' ? ('people' as const) : ('loans' as const),
    })),
    // Deposits that renew by themselves still deserve a heads-up close to maturity.
    ...moneyReminders({ savingsDeposits: deposits }, today)
      .filter((item) => !item.action && daysBetween(today, item.date) <= 14)
      .map((item) => ({
        id: item.id,
        date: item.date,
        title: item.title,
        detail: `${item.detail} · becomes ${formatCompactMoney(item.amount)}`,
        amount: item.amount,
        tone: 'info' as const,
        tab: 'loans' as const,
      })),
    // Invoices that are late or due within a week.
    ...toCollect
      .filter((item) => item.date && daysBetween(today, item.date) <= 7)
      .map((item) => ({
        id: item.id,
        date: item.date,
        title: `Collect from ${item.label}`,
        detail: item.detail,
        amount: item.value,
        tone: item.date! < today ? ('urgent' as const) : ('warning' as const),
        tab: 'cash' as const,
      })),
    ...toPay
      .filter((item) => !item.date || daysBetween(today, item.date) <= 14)
      .map((item) => ({
        id: item.id,
        date: item.date,
        title: `Pay ${item.label}`,
        detail: item.detail,
        amount: item.value,
        tone: item.date && item.date < today ? ('urgent' as const) : ('warning' as const),
        tab: 'cash' as const,
      })),
  ].toSorted((left, right) => (left.date ?? '9999').localeCompare(right.date ?? '9999'));
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? attention : attention.slice(0, 6);

  return (
    <div className="ft-overview">
      <section className="ft-position" aria-labelledby="ft-position-title">
        <header>
          <span id="ft-position-title">Where I stand today</span>
          <strong className={net < 0 ? 'is-bad' : 'is-good'} title={formatMoney(net)}>
            {formatMoney(net)}
          </strong>
          <small>
            {net < 0
              ? 'You owe more than you have. The gap is shown below.'
              : 'You have more than you owe.'}
          </small>
          {collect > 0 && (
            <small>
              After invoices are collected:{' '}
              <b className={netAfterCollect < 0 ? 'is-bad' : 'is-good'}>
                {formatCompactMoney(netAfterCollect)}
              </b>
            </small>
          )}
        </header>
        <div className="ft-balance">
          {[
            { title: 'I have', rows: have, total: haveTotal, tone: 'is-good' },
            { title: 'I owe', rows: owe, total: oweTotal, tone: 'is-bad' },
          ].map((side) => (
            <div key={side.title} className={`ft-side ${side.tone}`}>
              <div className="ft-side-head">
                <span>{side.title}</span>
                <b title={formatMoney(side.total)}>{formatCompactMoney(side.total)}</b>
              </div>
              <ul>
                {side.rows.map((row) => (
                  <li key={row.label}>
                    <button type="button" onClick={() => onOpen(row.tab)}>
                      <span>{row.label}</span>
                      <b
                        className={row.value < 0 ? 'is-negative' : ''}
                        title={formatMoney(row.value)}
                      >
                        {formatCompactMoney(row.value)}
                      </b>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        {collect > 0 && (
          <button type="button" className="ft-coming" onClick={() => onOpen('cash')}>
            <span className="ft-coming-label">
              <b>Coming in</b>
              <small>Invoices to collect, then into savings</small>
            </span>
            <span className="ft-coming-flow">
              <span>
                <small>Invoices</small>
                <b title={formatMoney(collect)}>+{formatCompactMoney(collect)}</b>
              </span>
              <ArrowRight size={15} aria-hidden="true" />
              <span>
                <small>Savings after collecting</small>
                <b className="is-good" title={formatMoney(savingsAfterCollect)}>
                  {formatCompactMoney(savingsAfterCollect)}
                </b>
              </span>
            </span>
          </button>
        )}
      </section>

      <section className="ft-tiles" aria-label="Sections">
        <button type="button" className="ft-tile" onClick={() => onOpen('cash')}>
          <span className="ft-tile-icon is-cash">
            <Wallet size={17} />
          </span>
          <span className="ft-tile-label">Business cash</span>
          <strong className={cash < 0 ? 'is-bad' : ''} title={formatMoney(cash)}>
            {formatCompactMoney(cash)}
          </strong>
          <small>
            {opening === 0 && cash < 0
              ? 'No starting balance set, so this only counts recorded money'
              : `${formatCompactMoney(collect)} to collect · ${formatCompactMoney(pay)} to pay`}
          </small>
          <ArrowRight size={15} className="ft-tile-go" />
        </button>
        <button type="button" className="ft-tile" onClick={() => onOpen('loans')}>
          <span className="ft-tile-icon is-gold">
            <Coins size={17} />
          </span>
          <span className="ft-tile-label">Gold loans</span>
          <strong className={loans.payable ? 'is-bad' : ''} title={formatMoney(loans.payable)}>
            {formatCompactMoney(loans.payable)}
          </strong>
          <small>
            {loans.open
              ? `${loans.open} open · grows ${formatCompactMoney(loans.dailyInterest)} a day`
              : 'No open tickets'}
          </small>
          <ArrowRight size={15} className="ft-tile-go" />
        </button>
        <button type="button" className="ft-tile" onClick={() => onOpen('loans')}>
          <span className="ft-tile-icon is-save">
            <PiggyBank size={17} />
          </span>
          <span className="ft-tile-label">Savings</span>
          <strong title={formatMoney(savings.value)}>{formatCompactMoney(savings.value)}</strong>
          <small>
            {loans.open
              ? clearAllDate
                ? `Tickets clear by ${formatDate(clearAllDate)}`
                : `Covers ${Math.round((savings.value / Math.max(1, loans.payable)) * 100)}% of the loans`
              : `${formatCompactMoney(savings.accrued)} interest building`}
          </small>
          <ArrowRight size={15} className="ft-tile-go" />
        </button>
        <button type="button" className="ft-tile" onClick={() => onOpen('people')}>
          <span className="ft-tile-icon is-people">
            <UsersRound size={17} />
          </span>
          <span className="ft-tile-label">People</span>
          <strong className={people.net < 0 ? 'is-bad' : people.net > 0 ? 'is-good' : ''}>
            {formatCompactMoney(people.net)}
          </strong>
          <small>
            Owe {formatCompactMoney(people.iOwe)} · owed {formatCompactMoney(people.owedToMe)}
          </small>
          <ArrowRight size={15} className="ft-tile-go" />
        </button>
      </section>

      <section className="fin-card ft-attention" aria-labelledby="ft-attention-title">
        <header>
          <div>
            <h2 id="ft-attention-title">
              Needs attention {attention.length > 0 && <b>{attention.length}</b>}
            </h2>
            <p>Late, due in the next weeks, or maturing soon</p>
          </div>
        </header>
        {attention.length === 0 ? (
          <p className="ft-empty">Nothing due soon. You are on top of it.</p>
        ) : (
          <ul>
            {shown.map((item) => (
              <li key={item.id} className={`is-${item.tone}`}>
                <button type="button" onClick={() => onOpen(item.tab)}>
                  <span className="ft-dot" aria-hidden="true">
                    <CalendarClock size={15} />
                  </span>
                  <span className="ft-att-text">
                    <b>{item.title}</b>
                    <small>
                      {item.detail}
                      {item.date ? ` · ${formatDate(item.date)}` : ''}
                    </small>
                  </span>
                  <span className="ft-att-side">
                    <b title={formatMoney(item.amount)}>{formatCompactMoney(item.amount)}</b>
                    <small>{dueLabel(item.date, today)}</small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {attention.length > 6 && (
          <button type="button" className="ft-more" onClick={() => setShowAll(!showAll)}>
            {showAll ? 'Show less' : `Show ${attention.length - 6} more`}
          </button>
        )}
      </section>
    </div>
  );
}
