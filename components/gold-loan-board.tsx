'use client';

import { useImperativeHandle, useMemo, useState } from 'react';
import {
  CalendarClock,
  Check,
  CircleCheck,
  Coins,
  HandCoins,
  Info,
  Landmark,
  Pencil,
  PiggyBank,
  Plus,
  Target,
  Trash2,
  TriangleAlert,
  Undo2,
} from 'lucide-react';
import { formatCompactMoney, formatDate } from '@/lib/format';
import { GoldTicketSchedule } from './gold-ticket-schedule';
import {
  daysBetween,
  DEFAULT_DEPOSIT_TAX,
  depositPosition,
  takeFromDeposit,
  allocateSavings,
  undoTakeFromDeposit,
  forecast,
  indications,
  loanTotals,
  monthlyNeeded,
  payoffPlan,
  savingsTotals,
  compareWithBank,
  ticketBalance,
  type GoldLoanTicket,
  type GoldPlan,
  type SavingFunding,
  type Indication,
  type SavingsDeposit,
  type TermUnit,
} from '@/lib/gold-loan';
import { FormModal } from './ui/form-modal';
import { ConfirmDialog } from './ui/confirm-dialog';

const DEFAULT_BANK = 'Commercial Bank';
const placeOptions = ['Commercial Bank', 'Home bank', 'Digital app'];
const termOptions = [
  { value: '1-months', label: '1 month' },
  { value: '3-months', label: '3 months' },
  { value: '100-days', label: '100 days' },
  { value: '6-months', label: '6 months' },
  { value: '12-months', label: '12 months' },
  { value: 'custom', label: 'Custom days' },
];

const termLabel = (deposit: SavingsDeposit) =>
  deposit.termUnit === 'months'
    ? `${deposit.termLength} month${deposit.termLength === 1 ? '' : 's'}`
    : `${deposit.termLength} days`;

const toneIcon = (tone: Indication['tone']) =>
  tone === 'bad' || tone === 'warn' ? (
    <TriangleAlert size={15} />
  ) : tone === 'good' ? (
    <CircleCheck size={15} />
  ) : (
    <Info size={15} />
  );

type TicketDraft = {
  id?: string;
  ticketNumber: string;
  bank: string;
  principal: string;
  annualRate: string;
  startDate: string;
  maturityDate: string;
  notes: string;
};

type DepositDraft = {
  id?: string;
  place: string;
  placeOther: string;
  amount: string;
  annualRate: string;
  term: string;
  customDays: string;
  startDate: string;
  autoRenew: boolean;
  accountNumber: string;
  taxRate: string;
  notes: string;
};

type PaymentDraft = {
  ticketId: string;
  date: string;
  amount: string;
  closes: boolean;
  /** Loan taken (the ticket's Advance), corrected while closing when it was entered wrong. */
  principal: string;
  /** Savings picked to pay from, in the order picked, with any amount typed for each. */
  sources: Array<{ id: string; typed: string }>;
};

/** Bank-style LKR amount, always with two decimals: LKR 2,445,344.20. */
const money = (value: number) =>
  `${value < 0 ? '-' : ''}LKR ${Math.abs(value).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const newId = () => crypto.randomUUID();

/** Lets the Finance tracker's Add menu open this board's forms. */
export type GoldLoanBoardHandle = { addTicket: () => void; addDeposit: () => void };

export function GoldLoanBoard({
  tickets,
  deposits,
  plan,
  today,
  onTicketsChange,
  onDepositsChange,
  onPlanChange,
  ref,
}: {
  ref?: React.Ref<GoldLoanBoardHandle>;
  tickets: GoldLoanTicket[];
  deposits: SavingsDeposit[];
  plan: GoldPlan;
  today: string;
  onTicketsChange: (value: GoldLoanTicket[]) => void;
  onDepositsChange: (value: SavingsDeposit[]) => void;
  onPlanChange: (value: GoldPlan) => void;
}) {
  const [onDate, setOnDate] = useState(today);
  const [ticketDraft, setTicketDraft] = useState<TicketDraft | null>(null);
  const [depositDraft, setDepositDraft] = useState<DepositDraft | null>(null);
  const [paymentDraft, setPaymentDraft] = useState<PaymentDraft | null>(null);
  /** Ticket whose day-by-day amounts are open. */
  const [scheduleId, setScheduleId] = useState<string | null>(null);
  const [removing, setRemoving] = useState<{ kind: 'ticket' | 'deposit'; id: string } | null>(null);
  const date = onDate || today;

  function addDeposit() {
    setDepositDraft({
      place: DEFAULT_BANK,
      placeOther: '',
      amount: '',
      annualRate: '',
      term: '1-months',
      customDays: '',
      startDate: today,
      autoRenew: true,
      accountNumber: '',
      taxRate: String(DEFAULT_DEPOSIT_TAX),
      notes: '',
    });
  }

  function addTicket() {
    setTicketDraft({
      ticketNumber: '',
      bank: DEFAULT_BANK,
      principal: '',
      annualRate: '',
      startDate: today,
      maturityDate: '',
      notes: '',
    });
  }

  useImperativeHandle(ref, () => ({ addTicket, addDeposit }));

  const loans = loanTotals(tickets, today);
  const loansOn = loanTotals(tickets, date);
  const savings = savingsTotals(deposits, today);
  const savingsOn = savingsTotals(deposits, date);
  const cover = loans.payable > 0 ? Math.min(1, savings.value / loans.payable) : 1;

  const { steps, clearAllDate, points, signals, needed } = useMemo(() => {
    const result = payoffPlan(tickets, deposits, plan, today);
    return {
      ...result,
      points: forecast(tickets, deposits, plan, today, 12),
      signals: indications(tickets, deposits, plan, today),
      needed:
        plan.targetDate && plan.targetDate > today
          ? monthlyNeeded(tickets, deposits, today, plan.targetDate)
          : null,
    };
  }, [tickets, deposits, plan, today]);
  const chartMax = Math.max(1, ...points.flatMap((point) => [point.payable, point.savings]));
  const monthlyGap =
    needed !== null
      ? needed - Math.max(0, plan.monthlySaving)
      : (loans.dailyInterest - savings.dailyInterest) * 30;
  const ticketById = new Map(tickets.map((ticket) => [ticket.id, ticket]));

  function saveTicket(event: React.FormEvent) {
    event.preventDefault();
    if (!ticketDraft) return;
    const principal = Number(ticketDraft.principal);
    const annualRate = Number(ticketDraft.annualRate);
    if (!ticketDraft.ticketNumber.trim() || !(principal > 0) || !(annualRate >= 0)) return;
    const fields = {
      ticketNumber: ticketDraft.ticketNumber.trim(),
      bank: ticketDraft.bank.trim() || DEFAULT_BANK,
      principal,
      annualRate,
      startDate: ticketDraft.startDate || today,
      maturityDate: ticketDraft.maturityDate || undefined,
      notes: ticketDraft.notes.trim() || undefined,
    };
    onTicketsChange(
      ticketDraft.id
        ? tickets.map((ticket) =>
            ticket.id === ticketDraft.id ? { ...ticket, ...fields } : ticket,
          )
        : [...tickets, { id: newId(), payments: [], ...fields }],
    );
    setTicketDraft(null);
  }

  function saveDeposit(event: React.FormEvent) {
    event.preventDefault();
    if (!depositDraft) return;
    const amount = Number(depositDraft.amount);
    const annualRate = Number(depositDraft.annualRate);
    const [length, unit] =
      depositDraft.term === 'custom'
        ? [Number(depositDraft.customDays), 'days']
        : depositDraft.term.split('-');
    const termLength = Number(length);
    const taxRate = depositDraft.taxRate.trim() === '' ? undefined : Number(depositDraft.taxRate);
    if (!(amount > 0) || !(annualRate >= 0) || !(termLength > 0)) return;
    if (taxRate !== undefined && !(taxRate >= 0 && taxRate <= 100)) return;
    const place =
      depositDraft.place === 'Other' ? depositDraft.placeOther.trim() : depositDraft.place;
    const fields = {
      place: place || 'Other',
      amount,
      annualRate,
      termLength,
      termUnit: unit as TermUnit,
      startDate: depositDraft.startDate || today,
      autoRenew: depositDraft.autoRenew,
      accountNumber: depositDraft.accountNumber.trim() || undefined,
      taxRate,
      notes: depositDraft.notes.trim() || undefined,
    };
    onDepositsChange(
      depositDraft.id
        ? deposits.map((item) => (item.id === depositDraft.id ? { ...item, ...fields } : item))
        : [...deposits, { id: newId(), ...fields }],
    );
    setDepositDraft(null);
  }

  function savePayment(event: React.FormEvent) {
    event.preventDefault();
    if (!paymentDraft) return;
    const amount = Number(paymentDraft.amount);
    if (!(amount > 0)) return;
    const loan = Number(paymentDraft.principal);
    const date = paymentDraft.date || today;
    const ticket = ticketById.get(paymentDraft.ticketId);
    const fromSavings: SavingFunding[] = [];
    let nextDeposits = deposits;
    for (const { id, amount: wanted } of savingsSplit(paymentDraft)) {
      const source = nextDeposits.find((deposit) => deposit.id === id);
      if (!source || wanted <= 0) continue;
      const restId = newId();
      const { taken, closed, rest } = takeFromDeposit(
        source,
        date,
        wanted,
        restId,
        `Left after paying ticket #${ticket?.ticketNumber ?? ''}`,
      );
      if (taken <= 0) continue;
      fromSavings.push({ depositId: id, amount: taken, ...(rest ? { restId } : {}) });
      nextDeposits = [
        ...nextDeposits.map((deposit) => (deposit.id === id ? closed : deposit)),
        ...(rest ? [rest] : []),
      ];
    }
    if (fromSavings.length > 0) onDepositsChange(nextDeposits);
    onTicketsChange(
      tickets.map((ticket) =>
        ticket.id === paymentDraft.ticketId
          ? {
              ...ticket,
              ...(paymentDraft.closes && loan > 0 ? { principal: loan } : {}),
              payments: [
                ...(ticket.payments ?? []),
                {
                  id: newId(),
                  date,
                  amount,
                  ...(paymentDraft.closes ? { closes: true } : {}),
                  ...(fromSavings.length > 0 ? { fromSavings } : {}),
                },
              ],
            }
          : ticket,
      ),
    );
    setPaymentDraft(null);
  }

  function editDeposit(deposit: SavingsDeposit) {
    const preset = `${deposit.termLength}-${deposit.termUnit}`;
    const known = termOptions.some((option) => option.value === preset);
    setDepositDraft({
      id: deposit.id,
      place: placeOptions.includes(deposit.place) ? deposit.place : 'Other',
      placeOther: placeOptions.includes(deposit.place) ? '' : deposit.place,
      amount: String(deposit.amount),
      annualRate: String(deposit.annualRate),
      term: known ? preset : 'custom',
      customDays: known
        ? ''
        : String(
            deposit.termUnit === 'days'
              ? deposit.termLength
              : daysBetween(
                  deposit.startDate,
                  depositPosition(deposit, deposit.startDate).maturityDate,
                ),
          ),
      startDate: deposit.startDate,
      autoRenew: deposit.autoRenew,
      accountNumber: deposit.accountNumber ?? '',
      taxRate: String(deposit.taxRate ?? DEFAULT_DEPOSIT_TAX),
      notes: deposit.notes ?? '',
    });
  }

  const savedTicket = paymentDraft ? ticketById.get(paymentDraft.ticketId) : undefined;
  const draftLoan = Number(paymentDraft?.principal);
  /** The ticket as it would be with the loan amount typed in the Pay dialog. */
  const paymentTicket =
    savedTicket && paymentDraft?.closes && draftLoan > 0
      ? { ...savedTicket, principal: draftLoan }
      : savedTicket;
  const paymentBalance = paymentTicket
    ? ticketBalance(paymentTicket, paymentDraft?.date || today)
    : undefined;
  const paymentPayable = paymentBalance?.payable ?? 0;
  const paymentAmount = Number(paymentDraft?.amount) || 0;
  /** Interest the bank took when it closes the ticket at the amount typed. */
  const closingInterest = paymentBalance
    ? Math.max(0, paymentAmount - paymentBalance.principal)
    : 0;
  const paymentDate = paymentDraft?.date || today;
  /** Deposits holding money on the payment day, to pay from. */
  const usableDeposits = deposits
    .map((deposit) => ({ deposit, value: depositPosition(deposit, paymentDate).value }))
    .filter(({ value }) => value > 0);
  /** How the payment is split across the savings picked, in LKR per deposit. */
  function savingsSplit(draft: PaymentDraft) {
    const day = draft.date || today;
    return allocateSavings(
      draft.sources.flatMap(({ id, typed }) => {
        const deposit = deposits.find((item) => item.id === id);
        return deposit
          ? [{ id, value: depositPosition(deposit, day).value, typed: Number(typed) || undefined }]
          : [];
      }),
      Number(draft.amount) || 0,
    );
  }
  const split = paymentDraft ? savingsSplit(paymentDraft) : [];
  const fromSavingsTotal = split.reduce((sum, part) => sum + part.amount, 0);
  const toggleSource = (id: string) =>
    paymentDraft &&
    setPaymentDraft({
      ...paymentDraft,
      sources: paymentDraft.sources.some((source) => source.id === id)
        ? paymentDraft.sources.filter((source) => source.id !== id)
        : [...paymentDraft.sources, { id, typed: '' }],
    });
  const closingCheck =
    paymentTicket && paymentDraft?.closes && paymentAmount > 0
      ? compareWithBank(paymentTicket, paymentDraft.date || today, paymentAmount)
      : null;

  return (
    <section className="gl-board" aria-labelledby="gl-title">
      <header className="gl-head">
        <div>
          <h2 id="gl-title">Gold loan & savings</h2>
          <p>Loan tickets, savings deposits and the plan to clear the tickets.</p>
        </div>
        <div className="gl-head-actions">
          <button type="button" className="button button-outline button-sm" onClick={addDeposit}>
            <PiggyBank size={15} />
            Add deposit
          </button>
          <button type="button" className="button button-primary button-sm" onClick={addTicket}>
            <Plus size={15} />
            Add ticket
          </button>
        </div>
      </header>

      <div className="gl-kpis">
        <article className="gl-kpi is-loan">
          <span>Loan payable today</span>
          <strong title={money(loans.payable)}>{money(loans.payable)}</strong>
          <small>
            {formatCompactMoney(loans.principal)} principal +{' '}
            {formatCompactMoney(loans.interestDue)} interest
          </small>
        </article>
        <article className="gl-kpi is-interest">
          <span>Interest per day</span>
          <strong>{money(loans.dailyInterest)}</strong>
          <small>About {formatCompactMoney(loans.dailyInterest * 30)} a month</small>
        </article>
        <article className="gl-kpi is-saving">
          <span>Savings today</span>
          <strong title={money(savings.value)}>{money(savings.value)}</strong>
          <small>
            {formatCompactMoney(savings.interestEarned)} credited ·{' '}
            {formatCompactMoney(savings.accrued)} building, after tax
          </small>
        </article>
        <article className="gl-kpi is-cover">
          <span>Savings cover the loans</span>
          <strong>{Math.round(cover * 100)}%</strong>
          <div className="gl-meter" aria-hidden="true">
            <i style={{ width: `${cover * 100}%` }} />
          </div>
          <small>
            {loans.open === 0
              ? 'No open tickets'
              : clearAllDate
                ? `All clear by ${formatDate(clearAllDate)}`
                : 'Not within 5 years at this pace'}
          </small>
        </article>
      </div>

      {signals.length > 0 && (
        <ul className="gl-signals" aria-label="Indications">
          {signals.map((signal) => (
            <li key={signal.id} className={`is-${signal.tone}`}>
              {toneIcon(signal.tone)}
              <span>{signal.text}</span>
            </li>
          ))}
        </ul>
      )}

      <article className="fin-card gl-card">
        <header>
          <div className="gl-card-title">
            <span className="fin-icon">
              <Coins size={16} />
            </span>
            <div>
              <h2>Loan tickets</h2>
              <p>Simple interest per day: principal × rate ÷ 365 × days.</p>
            </div>
          </div>
          <label className="gl-date">
            <span>Payable on</span>
            <input
              type="date"
              value={onDate}
              min={today}
              onChange={(event) => setOnDate(event.target.value)}
            />
          </label>
        </header>
        {tickets.length === 0 ? (
          <p className="gl-empty">No tickets yet. Add each gold loan ticket from the bank.</p>
        ) : (
          <ul className="gl-list">
            {tickets
              .toSorted(
                (left, right) =>
                  Number(ticketBalance(left, today).cleared) -
                  Number(ticketBalance(right, today).cleared),
              )
              .map((ticket) => {
                const now = ticketBalance(ticket, today);
                const then = ticketBalance(ticket, date);
                const daysLeft = ticket.maturityDate
                  ? daysBetween(today, ticket.maturityDate)
                  : null;
                // Days of interest not paid yet: since the last payment, or since the start.
                const lastPaid = (ticket.payments ?? [])
                  .filter((payment) => payment.date <= today)
                  .reduce((latest, payment) => (payment.date > latest ? payment.date : latest), '');
                const interestDays = Math.max(0, daysBetween(lastPaid || ticket.startDate, today));
                const fromSavings = (ticket.payments ?? []).reduce(
                  (sum, payment) =>
                    sum +
                    (payment.fromSavings ?? []).reduce((total, part) => total + part.amount, 0),
                  0,
                );
                const atMaturity =
                  ticket.maturityDate && ticket.maturityDate > today
                    ? ticketBalance(ticket, ticket.maturityDate)
                    : null;
                // How far through the loan term today is, for the progress bar.
                const termDays = ticket.maturityDate
                  ? Math.max(1, daysBetween(ticket.startDate, ticket.maturityDate))
                  : 0;
                const daysIn = Math.max(0, daysBetween(ticket.startDate, today));
                const progress = termDays ? Math.min(100, (daysIn / termDays) * 100) : 0;
                return (
                  <li key={ticket.id} className={`gl-ticket${now.cleared ? ' is-cleared' : ''}`}>
                    <div className="gl-item-head">
                      <div>
                        <strong>
                          #{ticket.ticketNumber}
                          {ticket.notes && <i className="gl-owner">{ticket.notes}</i>}
                        </strong>
                        <span>
                          {ticket.bank} · {ticket.annualRate}% a year
                        </span>
                      </div>
                      {now.cleared ? (
                        <em className="gl-tag is-good">Cleared</em>
                      ) : daysLeft !== null ? (
                        <em
                          className={`gl-tag ${daysLeft < 0 ? 'is-bad' : daysLeft <= 30 ? 'is-warn' : ''}`}
                        >
                          {daysLeft < 0 ? `${-daysLeft}d overdue` : `Matures in ${daysLeft}d`}
                        </em>
                      ) : null}
                    </div>

                    {now.cleared ? (
                      <div className="gl-hero is-cleared">
                        <span>Closed{lastPaid ? ` on ${formatDate(lastPaid)}` : ''}</span>
                        <strong>{money(now.paid)}</strong>
                        <small>
                          Principal {money(ticket.principal)} + interest{' '}
                          <b>{money(now.interestToDate)}</b>
                        </small>
                        {fromSavings > 0 && (
                          <small>
                            {money(fromSavings)} from savings
                            {now.paid - fromSavings >= 0.5
                              ? ` · ${money(now.paid - fromSavings)} from other money`
                              : ''}
                          </small>
                        )}
                      </div>
                    ) : (
                      <div className="gl-hero">
                        <span>Payable today</span>
                        <strong>{money(now.payable)}</strong>
                        <small>
                          Principal {money(now.principal)} + interest{' '}
                          <b>{money(now.interestDue)}</b> · {interestDays} days
                        </small>
                      </div>
                    )}

                    {!now.cleared && ticket.maturityDate && (
                      <div className="gl-term">
                        <div
                          className="gl-term-bar"
                          role="progressbar"
                          aria-label="Loan term used"
                          aria-valuenow={Math.round(progress)}
                          aria-valuemin={0}
                          aria-valuemax={100}
                        >
                          <i style={{ width: `${progress}%` }} />
                        </div>
                        <div className="gl-term-dates">
                          <span>{formatDate(ticket.startDate)}</span>
                          <span>
                            Day {Math.min(daysIn, termDays)} of {termDays}
                          </span>
                          <span>{formatDate(ticket.maturityDate)}</span>
                        </div>
                      </div>
                    )}

                    {!now.cleared && (
                      <dl className="gl-mini">
                        <div>
                          <dt>Per day</dt>
                          <dd>{money(now.dailyInterest)}</dd>
                        </div>
                        {atMaturity && (
                          <div>
                            <dt>At maturity</dt>
                            <dd>{money(atMaturity.payable)}</dd>
                            <small>interest {money(atMaturity.interestDue)}</small>
                          </div>
                        )}
                        {date !== today && (
                          <div>
                            <dt>On {formatDate(date)}</dt>
                            <dd>{money(then.payable)}</dd>
                          </div>
                        )}
                        {now.paid > 0 && (
                          <div>
                            <dt>Paid so far</dt>
                            <dd>{money(now.paid)}</dd>
                            {now.interestToDate - now.interestDue >= 0.5 && (
                              <small>total interest {money(now.interestToDate)}</small>
                            )}
                          </div>
                        )}
                      </dl>
                    )}
                    <div className="gl-actions">
                      {!now.cleared && (
                        <button
                          type="button"
                          className="button button-outline button-sm"
                          onClick={() =>
                            setPaymentDraft({
                              ticketId: ticket.id,
                              date: today,
                              amount: '',
                              closes: false,
                              principal: String(ticket.principal),
                              sources: [],
                            })
                          }
                        >
                          <HandCoins size={14} />
                          Pay
                        </button>
                      )}
                      {!now.cleared && (
                        <button
                          type="button"
                          className="button button-ghost button-sm"
                          onClick={() => setScheduleId(ticket.id)}
                        >
                          <CalendarClock size={14} />
                          Day by day
                        </button>
                      )}
                      {(ticket.payments ?? []).length > 0 && (
                        <button
                          type="button"
                          className="button button-ghost button-sm"
                          title="Undo the last payment"
                          onClick={() => {
                            const last = ticket.payments.at(-1);
                            if (last?.fromSavings?.length)
                              onDepositsChange(
                                last.fromSavings.toReversed().reduce(undoTakeFromDeposit, deposits),
                              );
                            onTicketsChange(
                              tickets.map((item) =>
                                item.id === ticket.id
                                  ? { ...item, payments: item.payments.slice(0, -1) }
                                  : item,
                              ),
                            );
                          }}
                        >
                          <Undo2 size={14} />
                          Undo payment
                        </button>
                      )}
                      <button
                        type="button"
                        className="icon-button"
                        aria-label={`Edit ticket ${ticket.ticketNumber}`}
                        onClick={() =>
                          setTicketDraft({
                            id: ticket.id,
                            ticketNumber: ticket.ticketNumber,
                            bank: ticket.bank,
                            principal: String(ticket.principal),
                            annualRate: String(ticket.annualRate),
                            startDate: ticket.startDate,
                            maturityDate: ticket.maturityDate ?? '',
                            notes: ticket.notes ?? '',
                          })
                        }
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        type="button"
                        className="icon-button"
                        aria-label={`Delete ticket ${ticket.ticketNumber}`}
                        onClick={() => setRemoving({ kind: 'ticket', id: ticket.id })}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </li>
                );
              })}
          </ul>
        )}
        {tickets.length > 0 && (
          <footer className="gl-total">
            <span>
              {loans.open} open · {money(loans.dailyInterest)} a day
            </span>
            <strong>
              {date === today
                ? `Total payable ${money(loans.payable)}`
                : `Total on ${formatDate(date)}: ${money(loansOn.payable)}`}
            </strong>
          </footer>
        )}
      </article>

      <article className="fin-card gl-card">
        <header>
          <div className="gl-card-title">
            <span className="fin-icon">
              <PiggyBank size={16} />
            </span>
            <div>
              <h2>Savings deposits</h2>
              <p>Money put aside to clear the tickets.</p>
            </div>
          </div>
        </header>
        {savings.byPlace.length > 0 && (
          <div className="gl-places">
            {savings.byPlace.map((place) => (
              <span key={place.place}>
                <Landmark size={13} />
                {place.place}
                <b title={money(place.value)}>{formatCompactMoney(place.value)}</b>
              </span>
            ))}
          </div>
        )}
        {deposits.length === 0 ? (
          <p className="gl-empty">No deposits yet. Add each piece, like 1 lakh or 3 lakhs.</p>
        ) : (
          <ul className="gl-list">
            {deposits.map((deposit) => {
              const position = depositPosition(deposit, today);
              const withdrawn = Boolean(deposit.withdrawnDate);
              return (
                <li key={deposit.id} className={withdrawn ? 'is-cleared' : ''}>
                  <div className="gl-item-head">
                    <div>
                      <strong>{money(deposit.amount)}</strong>
                      <span>
                        {deposit.accountNumber ? `#${deposit.accountNumber} · ` : ''}
                        {deposit.place} · {deposit.annualRate}% · {termLabel(deposit)}
                        {deposit.autoRenew ? ' · renews' : ''}
                      </span>
                    </div>
                    {withdrawn ? (
                      <em className="gl-tag">Withdrawn {formatDate(deposit.withdrawnDate)}</em>
                    ) : position.matured ? (
                      <em className="gl-tag is-good">Matured</em>
                    ) : (
                      <em className="gl-tag">
                        <CalendarClock size={12} />
                        {formatDate(position.maturityDate)}
                      </em>
                    )}
                  </div>
                  <dl className="gl-figures">
                    <div>
                      <dt>Balance today</dt>
                      <dd>{money(withdrawn ? 0 : position.value)}</dd>
                    </div>
                    <div>
                      <dt>Interest credited</dt>
                      <dd>{money(position.interestEarned)}</dd>
                    </div>
                    <div>
                      <dt title="Builds day by day; the bank adds it on the maturity date">
                        Building this term
                      </dt>
                      <dd>{money(withdrawn ? 0 : position.accrued)}</dd>
                    </div>
                    <div>
                      <dt>At maturity</dt>
                      <dd className="is-strong">{money(position.maturityValue)}</dd>
                    </div>
                    <div>
                      <dt>Started</dt>
                      <dd>{formatDate(deposit.startDate)}</dd>
                    </div>
                  </dl>
                  {deposit.notes && <p className="gl-note">{deposit.notes}</p>}
                  <div className="gl-actions">
                    <button
                      type="button"
                      className="button button-ghost button-sm"
                      onClick={() =>
                        onDepositsChange(
                          deposits.map((item) =>
                            item.id === deposit.id
                              ? { ...item, withdrawnDate: withdrawn ? undefined : today }
                              : item,
                          ),
                        )
                      }
                    >
                      {withdrawn ? <Undo2 size={14} /> : <Check size={14} />}
                      {withdrawn ? 'Undo withdraw' : 'Withdrawn'}
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={`Edit deposit at ${deposit.place}`}
                      onClick={() => editDeposit(deposit)}
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={`Delete deposit at ${deposit.place}`}
                      onClick={() => setRemoving({ kind: 'deposit', id: deposit.id })}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {deposits.length > 0 && (
          <footer className="gl-total">
            <span>
              {formatCompactMoney(savings.principal)} put in · bank pays interest at each maturity,
              after tax
            </span>
            <strong>
              {date === today
                ? `Total ${money(savings.value)}`
                : `On ${formatDate(date)}: ${money(savingsOn.value)}`}
            </strong>
          </footer>
        )}
      </article>

      <article className="fin-card gl-card">
        <header>
          <div className="gl-card-title">
            <span className="fin-icon">
              <Target size={16} />
            </span>
            <div>
              <h2>Payoff plan</h2>
              <p>Estimate: savings with interest plus the monthly saving, against the tickets.</p>
            </div>
          </div>
        </header>
        <div className="gl-plan-inputs">
          <label>
            <span>Monthly saving (LKR)</span>
            <input
              type="number"
              min="0"
              step="1000"
              inputMode="decimal"
              value={plan.monthlySaving || ''}
              placeholder="0"
              onChange={(event) =>
                onPlanChange({ ...plan, monthlySaving: Math.max(0, Number(event.target.value)) })
              }
            />
          </label>
          <label>
            <span>Clear everything by</span>
            <input
              type="date"
              min={today}
              value={plan.targetDate ?? ''}
              onChange={(event) =>
                onPlanChange({ ...plan, targetDate: event.target.value || undefined })
              }
            />
          </label>
          <div className={`gl-gap ${monthlyGap > 0 ? 'is-bad' : 'is-good'}`}>
            <span>{needed !== null ? 'Monthly gap to target' : 'Monthly interest gap'}</span>
            <strong>{monthlyGap > 0 ? money(monthlyGap) : 'None'}</strong>
            <small>
              {needed !== null
                ? `Need ${formatCompactMoney(needed)} a month`
                : 'Loan interest minus savings interest'}
            </small>
          </div>
        </div>

        {steps.length > 0 && (
          <ol className="gl-steps">
            {steps.map((step, index) => (
              <li key={step.ticketId}>
                <b>{index + 1}</b>
                <div>
                  <strong>Ticket #{step.ticketNumber}</strong>
                  <span>{step.reason}</span>
                </div>
                <em>
                  {step.clearDate
                    ? `${formatDate(step.clearDate)} · ${formatCompactMoney(step.payableThen ?? 0)}`
                    : 'Not yet in reach'}
                </em>
              </li>
            ))}
          </ol>
        )}

        {(tickets.length > 0 || deposits.length > 0) && (
          <figure className="gl-chart">
            <figcaption>
              <span>
                <i className="is-loan" /> Loan payable (if not paid)
              </span>
              <span>
                <i className="is-saving" /> Savings + monthly saving
              </span>
            </figcaption>
            <div
              className="gl-bars"
              role="img"
              aria-label="Loan payable against savings, next 12 months"
            >
              {points.map((point) => (
                <div
                  key={point.date}
                  className="gl-bar"
                  title={`${formatDate(point.date)}: loan ${money(point.payable)}, savings ${money(point.savings)}`}
                >
                  <div className="gl-bar-pair">
                    <i
                      className="is-loan"
                      style={{ height: `${(point.payable / chartMax) * 100}%` }}
                    />
                    <i
                      className="is-saving"
                      style={{ height: `${(point.savings / chartMax) * 100}%` }}
                    />
                  </div>
                  <span>
                    {new Date(`${point.date}T00:00:00Z`).toLocaleDateString('en-GB', {
                      month: 'short',
                      timeZone: 'UTC',
                    })}
                  </span>
                </div>
              ))}
            </div>
          </figure>
        )}
      </article>

      {ticketDraft && (
        <FormModal
          title={ticketDraft.id ? 'Edit loan ticket' : 'Add loan ticket'}
          subtitle="Interest is worked out every day from the start date."
          icon={<Coins size={19} />}
          onClose={() => setTicketDraft(null)}
        >
          <form className="office-form gl-form" onSubmit={saveTicket}>
            <label>
              <span>Ticket number *</span>
              <input
                required
                value={ticketDraft.ticketNumber}
                onChange={(e) => setTicketDraft({ ...ticketDraft, ticketNumber: e.target.value })}
              />
            </label>
            <label>
              <span>Bank</span>
              <input
                value={ticketDraft.bank}
                onChange={(e) => setTicketDraft({ ...ticketDraft, bank: e.target.value })}
              />
            </label>
            <label>
              <span>Loan taken · Advance (LKR) *</span>
              <input
                required
                type="number"
                min="1"
                step="0.01"
                inputMode="decimal"
                value={ticketDraft.principal}
                onChange={(e) => setTicketDraft({ ...ticketDraft, principal: e.target.value })}
              />
            </label>
            <p className="gl-form-hint wide">
              <span>
                Use the <b>Advance / Overdraft</b> line on the ticket, not the &quot;Amount
                Payable&quot; total. That total is only the most the bank would lend.
              </span>
            </p>
            <label>
              <span>Interest rate % a year *</span>
              <input
                required
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={ticketDraft.annualRate}
                onChange={(e) => setTicketDraft({ ...ticketDraft, annualRate: e.target.value })}
              />
            </label>
            <label>
              <span>Start date</span>
              <input
                type="date"
                value={ticketDraft.startDate}
                onChange={(e) => setTicketDraft({ ...ticketDraft, startDate: e.target.value })}
              />
            </label>
            <label>
              <span>Maturity date</span>
              <input
                type="date"
                value={ticketDraft.maturityDate}
                onChange={(e) => setTicketDraft({ ...ticketDraft, maturityDate: e.target.value })}
              />
            </label>
            <label className="wide">
              <span>Notes</span>
              <input
                value={ticketDraft.notes}
                onChange={(e) => setTicketDraft({ ...ticketDraft, notes: e.target.value })}
              />
            </label>
            <button className="button button-primary" type="submit">
              <Check size={16} />
              Save ticket
            </button>
          </form>
        </FormModal>
      )}

      {depositDraft && (
        <FormModal
          title={depositDraft.id ? 'Edit savings deposit' : 'Add savings deposit'}
          subtitle="Each piece of savings, with its rate and term."
          icon={<PiggyBank size={19} />}
          onClose={() => setDepositDraft(null)}
        >
          <form className="office-form gl-form" onSubmit={saveDeposit}>
            <label>
              <span>Held at</span>
              <select
                value={depositDraft.place}
                onChange={(e) => setDepositDraft({ ...depositDraft, place: e.target.value })}
              >
                {[...placeOptions, 'Other'].map((option) => (
                  <option key={option}>{option}</option>
                ))}
              </select>
            </label>
            {depositDraft.place === 'Other' && (
              <label>
                <span>Name of place *</span>
                <input
                  required
                  value={depositDraft.placeOther}
                  onChange={(e) => setDepositDraft({ ...depositDraft, placeOther: e.target.value })}
                />
              </label>
            )}
            <label>
              <span>Amount (LKR) *</span>
              <input
                required
                type="number"
                min="1"
                step="0.01"
                inputMode="decimal"
                value={depositDraft.amount}
                onChange={(e) => setDepositDraft({ ...depositDraft, amount: e.target.value })}
              />
            </label>
            <label>
              <span>Interest rate % a year *</span>
              <input
                required
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={depositDraft.annualRate}
                onChange={(e) => setDepositDraft({ ...depositDraft, annualRate: e.target.value })}
              />
            </label>
            <label>
              <span>Term</span>
              <select
                value={depositDraft.term}
                onChange={(e) => setDepositDraft({ ...depositDraft, term: e.target.value })}
              >
                {termOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            {depositDraft.term === 'custom' && (
              <label>
                <span>Days *</span>
                <input
                  required
                  type="number"
                  min="1"
                  step="1"
                  value={depositDraft.customDays}
                  onChange={(e) => setDepositDraft({ ...depositDraft, customDays: e.target.value })}
                />
              </label>
            )}
            <label>
              <span>Start date</span>
              <input
                type="date"
                value={depositDraft.startDate}
                onChange={(e) => setDepositDraft({ ...depositDraft, startDate: e.target.value })}
              />
            </label>
            <label>
              <span>Account number</span>
              <input
                inputMode="numeric"
                placeholder="Optional, e.g. 3030907318"
                value={depositDraft.accountNumber}
                onChange={(e) =>
                  setDepositDraft({ ...depositDraft, accountNumber: e.target.value })
                }
              />
            </label>
            <label>
              <span>Tax on interest %</span>
              <input
                type="number"
                min="0"
                max="100"
                step="0.01"
                inputMode="decimal"
                value={depositDraft.taxRate}
                onChange={(e) => setDepositDraft({ ...depositDraft, taxRate: e.target.value })}
              />
            </label>
            <label className="gl-check">
              <input
                type="checkbox"
                checked={depositDraft.autoRenew}
                onChange={(e) => setDepositDraft({ ...depositDraft, autoRenew: e.target.checked })}
              />
              <span>Renews automatically with the interest</span>
            </label>
            <label className="wide">
              <span>Notes</span>
              <input
                value={depositDraft.notes}
                onChange={(e) => setDepositDraft({ ...depositDraft, notes: e.target.value })}
              />
            </label>
            <button className="button button-primary" type="submit">
              <Check size={16} />
              Save deposit
            </button>
          </form>
        </FormModal>
      )}

      {paymentDraft && paymentTicket && (
        <FormModal
          title={`Pay ticket #${paymentTicket.ticketNumber}`}
          subtitle="A payment settles interest first, then the principal."
          icon={<HandCoins size={19} />}
          onClose={() => setPaymentDraft(null)}
        >
          <form className="office-form gl-form" onSubmit={savePayment}>
            <label>
              <span>Date</span>
              <input
                type="date"
                value={paymentDraft.date}
                onChange={(e) => setPaymentDraft({ ...paymentDraft, date: e.target.value })}
              />
            </label>
            <label>
              <span>Amount (LKR) *</span>
              <input
                required
                type="number"
                min="1"
                step="0.01"
                inputMode="decimal"
                value={paymentDraft.amount}
                onChange={(e) => setPaymentDraft({ ...paymentDraft, amount: e.target.value })}
              />
            </label>
            <p className="gl-form-hint wide">
              Payable on {formatDate(paymentDraft.date || today)}: <b>{money(paymentPayable)}</b>{' '}
              <button
                type="button"
                className="button button-ghost button-sm"
                onClick={() =>
                  setPaymentDraft({ ...paymentDraft, amount: String(paymentPayable), closes: true })
                }
              >
                Pay in full
              </button>
            </p>
            <label className="gl-check wide">
              <input
                type="checkbox"
                checked={paymentDraft.closes}
                onChange={(e) => setPaymentDraft({ ...paymentDraft, closes: e.target.checked })}
              />
              <span>
                <b>The bank closed the ticket with this payment</b>
                <small>
                  Use the bank&apos;s final amount. The ticket is cleared even if it differs from
                  the estimate.
                </small>
              </span>
            </label>
            {paymentDraft.closes && (
              <label className="wide">
                <span>Loan taken · Advance (LKR)</span>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  inputMode="decimal"
                  value={paymentDraft.principal}
                  onChange={(e) => setPaymentDraft({ ...paymentDraft, principal: e.target.value })}
                />
              </label>
            )}
            {closingCheck && !closingCheck.matches && (
              <p className="gl-warn wide" role="alert">
                <TriangleAlert size={16} aria-hidden="true" />
                <span>
                  The bank&apos;s amount is <b>{money(Math.abs(closingCheck.difference))}</b>{' '}
                  {closingCheck.difference < 0 ? 'less' : 'more'} than {closingCheck.days} days at{' '}
                  {paymentTicket?.annualRate}%. Check the loan amount above: it is the{' '}
                  <b>Advance / Overdraft</b> line on the ticket, not the &quot;Amount Payable&quot;
                  total. The bank&apos;s amount fits a loan of about{' '}
                  <b>{money(closingCheck.loanFits)}</b>.
                </span>
              </p>
            )}
            {paymentDraft.closes && paymentAmount > 0 && paymentBalance && (
              <p className="gl-form-hint wide">
                <span>
                  Principal {money(paymentBalance.principal)} + interest charged by the bank{' '}
                  <b>{money(closingInterest)}</b>
                  {Math.abs(paymentAmount - paymentPayable) >= 0.5 && (
                    <>
                      {' '}
                      ({money(Math.abs(paymentPayable - paymentAmount))}{' '}
                      {paymentAmount < paymentPayable ? 'less' : 'more'} than the estimate here)
                    </>
                  )}
                  .
                </span>
              </p>
            )}
            <fieldset className="gl-sources wide">
              <legend>Paid from</legend>
              {usableDeposits.length === 0 ? (
                <p className="gl-form-hint">
                  Other money (cash, bank account). Add savings deposits to pay from them.
                </p>
              ) : (
                <>
                  <small>Tick the savings used. Leave an amount blank to fill what is left.</small>
                  <ul>
                    {usableDeposits.map(({ deposit, value }) => {
                      const picked = paymentDraft.sources.find(
                        (source) => source.id === deposit.id,
                      );
                      const part = split.find((item) => item.id === deposit.id);
                      return (
                        <li key={deposit.id} className={picked ? 'is-picked' : ''}>
                          <label className="gl-source-pick">
                            <input
                              type="checkbox"
                              checked={Boolean(picked)}
                              onChange={() => toggleSource(deposit.id)}
                            />
                            <span>
                              <b>{deposit.place}</b>
                              <small>
                                {deposit.accountNumber ? `${deposit.accountNumber} · ` : ''}
                                {money(value)}
                                {picked && part
                                  ? part.amount >= value - 0.5
                                    ? ' · all used'
                                    : ` · ${money(value - part.amount)} left`
                                  : ''}
                              </small>
                            </span>
                          </label>
                          {picked && (
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              inputMode="decimal"
                              aria-label={`Amount from ${deposit.place}`}
                              placeholder={(part?.amount ?? 0).toFixed(2)}
                              value={picked.typed}
                              onChange={(e) =>
                                setPaymentDraft({
                                  ...paymentDraft,
                                  sources: paymentDraft.sources.map((source) =>
                                    source.id === deposit.id
                                      ? { ...source, typed: e.target.value }
                                      : source,
                                  ),
                                })
                              }
                            />
                          )}
                        </li>
                      );
                    })}
                  </ul>
                  <p className="gl-form-hint">
                    <span>
                      From savings <b>{money(fromSavingsTotal)}</b> · other money{' '}
                      <b>{money(Math.max(0, paymentAmount - fromSavingsTotal))}</b>
                      {split.length > 0 && (
                        <>
                          . A saving that is partly used starts a new term with what is left on{' '}
                          {formatDate(paymentDate)}.
                        </>
                      )}
                    </span>
                  </p>
                </>
              )}
            </fieldset>
            <button className="button button-primary" type="submit">
              <Check size={16} />
              Save payment
            </button>
          </form>
        </FormModal>
      )}

      {scheduleId && ticketById.get(scheduleId) && (
        <GoldTicketSchedule
          ticket={ticketById.get(scheduleId)!}
          today={today}
          onClose={() => setScheduleId(null)}
        />
      )}

      {removing && (
        <ConfirmDialog
          title={removing.kind === 'ticket' ? 'Delete this loan ticket?' : 'Delete this deposit?'}
          description={
            removing.kind === 'ticket'
              ? 'The ticket and its payments are removed from the plan.'
              : 'The deposit is removed from savings and the plan.'
          }
          confirmLabel="Delete"
          onConfirm={() => {
            if (removing.kind === 'ticket')
              onTicketsChange(tickets.filter((item) => item.id !== removing.id));
            else onDepositsChange(deposits.filter((item) => item.id !== removing.id));
            setRemoving(null);
          }}
          onCancel={() => setRemoving(null)}
        />
      )}
    </section>
  );
}
