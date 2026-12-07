/**
 * Gold loan tickets and savings deposits: interest, payoff plan and indications.
 *
 * All dates are calendar days written YYYY-MM-DD and read as UTC, so a day never
 * shifts with the browser's time zone. Amounts are LKR.
 *
 * Loans use simple interest per day on the principal still owed:
 *   principal × annual rate ÷ 100 ÷ 365 × days.
 * A payment settles unpaid interest first and the rest reduces the principal.
 */

import { formatDate } from './format';

export type LoanPayment = {
  id: string;
  date: string;
  amount: number;
  note?: string;
  /**
   * The bank closed the ticket with this payment. Its figure is final: whatever it took
   * beyond the principal was the interest, even when it differs from the estimate here.
   */
  closes?: boolean;
  /** Money for this payment taken from savings deposits; the rest came from other money. */
  fromSavings?: SavingFunding[];
};

/** How much of a payment came from a deposit, and the deposit that holds what was left. */
export type SavingFunding = { depositId: string; amount: number; restId?: string };

export type GoldLoanTicket = {
  id: string;
  ticketNumber: string;
  bank: string;
  principal: number;
  /** Annual interest rate in percent, e.g. 18 for 18%. */
  annualRate: number;
  startDate: string;
  maturityDate?: string;
  notes?: string;
  payments: LoanPayment[];
};

export type TermUnit = 'months' | 'days';

export type SavingsDeposit = {
  id: string;
  /** Commercial Bank, home bank, a digital app or any free text. */
  place: string;
  amount: number;
  annualRate: number;
  termLength: number;
  termUnit: TermUnit;
  startDate: string;
  autoRenew: boolean;
  /** Account or certificate number from the bank, optional. */
  accountNumber?: string;
  /** Withholding tax taken from interest when it is credited, in percent. Missing means 10. */
  taxRate?: number;
  /** The day the money was taken out; it stops counting from that day. */
  withdrawnDate?: string;
  notes?: string;
};

export type GoldPlan = {
  /** Fresh money put into savings every month, in LKR. */
  monthlySaving: number;
  /** The day the user wants every ticket cleared by. */
  targetDate?: string;
};

export const emptyGoldPlan: GoldPlan = { monthlySaving: 0 };

const DAY_MS = 86_400_000;
const round = (value: number) => Math.round(value * 100) / 100;

function utc(date: string) {
  return Date.parse(`${date}T00:00:00Z`);
}

export function daysBetween(from: string, to: string) {
  return Math.round((utc(to) - utc(from)) / DAY_MS);
}

export function addDays(date: string, days: number) {
  return new Date(utc(date) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Adds calendar months, keeping the day or the month's last day (31 Jan + 1 = 28/29 Feb). */
export function addMonths(date: string, months: number) {
  const [year, month, day] = date.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, month - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + months, Math.min(day, lastDay)))
    .toISOString()
    .slice(0, 10);
}

const dailyRate = (annualRate: number) => annualRate / 100 / 365;

// ---------- Loans ----------

export type TicketBalance = {
  /** Principal still owed. */
  principal: number;
  /** Interest accrued and not yet paid. */
  interestDue: number;
  /** All interest that has built up since the start, paid or not. */
  interestToDate: number;
  /** What it takes to clear the ticket on that day. */
  payable: number;
  /** Interest added per day from that day on. */
  dailyInterest: number;
  paid: number;
  cleared: boolean;
};

/** The ticket's position at the end of `date`, counting payments made up to that day. */
export function ticketBalance(ticket: GoldLoanTicket, date: string): TicketBalance {
  let principal = ticket.principal;
  let interestDue = 0;
  let interestToDate = 0;
  let paid = 0;
  let last = ticket.startDate;
  const accrue = (to: string) => {
    const days = Math.max(0, daysBetween(last, to));
    const interest = principal * dailyRate(ticket.annualRate) * days;
    interestDue += interest;
    interestToDate += interest;
    if (days > 0) last = to;
  };
  const payments = (ticket.payments ?? [])
    .filter((payment) => payment.date <= date && payment.amount > 0)
    .toSorted((left, right) => left.date.localeCompare(right.date));
  for (const payment of payments) {
    accrue(payment.date);
    paid += payment.amount;
    if (payment.closes) {
      interestToDate += Math.max(0, payment.amount - principal) - interestDue;
      principal = 0;
      interestDue = 0;
      continue;
    }
    const toInterest = Math.min(interestDue, payment.amount);
    interestDue -= toInterest;
    principal = Math.max(0, principal - (payment.amount - toInterest));
  }
  if (date >= ticket.startDate) accrue(date);
  const payable = round(principal + interestDue);
  return {
    principal: round(principal),
    interestDue: round(interestDue),
    interestToDate: round(interestToDate),
    payable,
    dailyInterest: round(principal * dailyRate(ticket.annualRate)),
    paid: round(paid),
    cleared: payable < 0.5,
  };
}

export function loanTotals(tickets: GoldLoanTicket[], date: string) {
  return tickets.reduce(
    (sum, ticket) => {
      const balance = ticketBalance(ticket, date);
      return {
        principal: round(sum.principal + balance.principal),
        interestDue: round(sum.interestDue + balance.interestDue),
        interestToDate: round(sum.interestToDate + balance.interestToDate),
        payable: round(sum.payable + balance.payable),
        dailyInterest: round(sum.dailyInterest + balance.dailyInterest),
        open: sum.open + (balance.cleared ? 0 : 1),
      };
    },
    { principal: 0, interestDue: 0, interestToDate: 0, payable: 0, dailyInterest: 0, open: 0 },
  );
}

// ---------- Savings ----------

/** Sri Lanka withholding tax on deposit interest, used when a deposit does not set its own. */
export const DEFAULT_DEPOSIT_TAX = 10;

const taxRateOf = (deposit: SavingsDeposit) =>
  Math.min(100, Math.max(0, deposit.taxRate ?? DEFAULT_DEPOSIT_TAX));

/**
 * Interest a term credits on `amount`, the way banks pay fixed deposits: actual days ÷ 365
 * (also for month terms), rounded to cents, with withholding tax taken off.
 */
function termInterest(deposit: SavingsDeposit, amount: number, days: number) {
  const gross = round(amount * dailyRate(deposit.annualRate) * days);
  return round(gross - round((gross * taxRateOf(deposit)) / 100));
}

function cycleEnd(deposit: SavingsDeposit, cycleStart: string) {
  return deposit.termUnit === 'months'
    ? addMonths(cycleStart, deposit.termLength)
    : addDays(cycleStart, deposit.termLength);
}

export type DepositPosition = {
  /**
   * Balance the bank shows: the amount plus interest already credited at each maturity.
   * 0 before start or after withdrawal.
   */
  value: number;
  /** Interest credited so far, after tax. */
  interestEarned: number;
  /** Interest building up in the running term, after tax; the bank credits it at maturity. */
  accrued: number;
  /** End of the term running on that day (the first maturity for a deposit that does not renew). */
  maturityDate: string;
  /** Balance once that term's interest is credited. */
  maturityValue: number;
  /** Matured and not renewing: the money is sitting there, ready to use. */
  matured: boolean;
  active: boolean;
  /** Interest (after tax) building per day during the running term. */
  dailyInterest: number;
  /** Withholding tax rate used, in percent. */
  taxRate: number;
};

export function depositPosition(deposit: SavingsDeposit, date: string): DepositPosition {
  const valid = deposit.amount > 0 && deposit.termLength > 0;
  let cycleStart = deposit.startDate;
  let balance = deposit.amount;
  let end = valid ? cycleEnd(deposit, cycleStart) : deposit.startDate;
  // Each renewal credits the term's interest and rolls it into the next term.
  while (valid && deposit.autoRenew && end <= date) {
    balance = round(balance + termInterest(deposit, balance, daysBetween(cycleStart, end)));
    cycleStart = end;
    end = cycleEnd(deposit, cycleStart);
  }
  const termDays = Math.max(1, daysBetween(cycleStart, end));
  const fullTerm = valid ? termInterest(deposit, balance, termDays) : 0;
  const matured = valid && !deposit.autoRenew && date >= end;
  // A deposit that does not renew gets its interest credited on the maturity day.
  if (matured) balance = round(balance + fullTerm);
  const elapsed = Math.min(termDays, Math.max(0, daysBetween(cycleStart, date)));
  const accrued = matured ? 0 : round((fullTerm * elapsed) / termDays);
  const withdrawn = Boolean(deposit.withdrawnDate && deposit.withdrawnDate <= date);
  const started = date >= deposit.startDate;
  const active = started && !withdrawn;
  return {
    value: active ? round(balance) : 0,
    interestEarned: started ? round(balance - deposit.amount) : 0,
    accrued: active ? accrued : 0,
    maturityDate: end,
    maturityValue: matured ? round(balance) : round(balance + fullTerm),
    matured,
    active,
    dailyInterest: active && !matured ? round(fullTerm / termDays) : 0,
    taxRate: taxRateOf(deposit),
  };
}

export function savingsTotals(deposits: SavingsDeposit[], date: string) {
  const byPlace = new Map<string, { principal: number; value: number; interest: number }>();
  let principal = 0;
  let value = 0;
  let interestEarned = 0;
  let accrued = 0;
  let dailyInterest = 0;
  for (const deposit of deposits) {
    const position = depositPosition(deposit, date);
    if (!position.active) continue;
    principal += deposit.amount;
    value += position.value;
    interestEarned += position.interestEarned;
    accrued += position.accrued;
    dailyInterest += position.dailyInterest;
    const place = deposit.place.trim() || 'Other';
    const current = byPlace.get(place) ?? { principal: 0, value: 0, interest: 0 };
    byPlace.set(place, {
      principal: round(current.principal + deposit.amount),
      value: round(current.value + position.value),
      interest: round(current.interest + position.interestEarned),
    });
  }
  return {
    principal: round(principal),
    value: round(value),
    interestEarned: round(interestEarned),
    accrued: round(accrued),
    dailyInterest: round(dailyInterest),
    byPlace: [...byPlace.entries()]
      .map(([place, total]) => ({ place, ...total }))
      .toSorted((left, right) => right.value - left.value),
  };
}

/**
 * Takes money out of a deposit on a day, as a bank does when part of it is used:
 * the deposit closes on that day and what is left starts again as a new deposit
 * on the same terms. Interest still building in the running term is not paid out.
 */
export function takeFromDeposit(
  deposit: SavingsDeposit,
  date: string,
  amount: number,
  restId: string,
  note?: string,
): { taken: number; closed: SavingsDeposit; rest?: SavingsDeposit } {
  const available = depositPosition(deposit, date).value;
  const taken = round(Math.min(Math.max(0, amount), available));
  const left = round(available - taken);
  const closed = { ...deposit, withdrawnDate: date };
  if (left < 0.5) return { taken, closed };
  const rest: SavingsDeposit = {
    ...deposit,
    id: restId,
    amount: left,
    startDate: date,
    withdrawnDate: undefined,
    notes: note ?? deposit.notes,
  };
  return { taken, closed, rest };
}

/**
 * Splits a payment across the savings picked for it. An amount typed for a saving is
 * used as it is (up to what it holds); savings left blank fill what is still needed,
 * in the order they were picked. Nothing goes beyond the payment.
 */
export function allocateSavings(
  picks: Array<{ id: string; value: number; typed?: number }>,
  payment: number,
): Array<{ id: string; amount: number }> {
  let left = Math.max(0, payment);
  const fixed = new Map<string, number>();
  for (const pick of picks) {
    if (!(pick.typed && pick.typed > 0)) continue;
    const amount = round(Math.min(pick.typed, pick.value, left));
    fixed.set(pick.id, amount);
    left = round(left - amount);
  }
  return picks.map((pick) => {
    if (fixed.has(pick.id)) return { id: pick.id, amount: fixed.get(pick.id)! };
    const amount = round(Math.min(pick.value, left));
    left = round(left - amount);
    return { id: pick.id, amount };
  });
}

/** Puts a deposit back as it was before a payment took money from it. */
export function undoTakeFromDeposit(deposits: SavingsDeposit[], funding: SavingFunding) {
  return deposits
    .filter((deposit) => deposit.id !== funding.restId)
    .map((deposit) =>
      deposit.id === funding.depositId ? { ...deposit, withdrawnDate: undefined } : deposit,
    );
}

// ---------- Plan ----------

/** Whole months of fresh saving put in from `today` up to `date` (one on each month day passed). */
export function contributionMonths(today: string, date: string) {
  if (date <= today) return 0;
  let months = 0;
  while (addMonths(today, months + 1) <= date) months += 1;
  return months;
}

export type ClearStep = {
  ticketId: string;
  ticketNumber: string;
  reason: string;
  /** Estimated day savings cover this ticket, or null if not within the horizon. */
  clearDate: string | null;
  payableThen: number | null;
};

/** Order to clear: overdue or maturing within 30 days first, then highest rate, then biggest daily interest. */
export function clearOrder(tickets: GoldLoanTicket[], today: string) {
  return tickets
    .map((ticket) => ({ ticket, balance: ticketBalance(ticket, today) }))
    .filter(({ balance }) => !balance.cleared)
    .map(({ ticket, balance }) => {
      const daysLeft = ticket.maturityDate ? daysBetween(today, ticket.maturityDate) : null;
      const urgent = daysLeft !== null && daysLeft <= 30;
      const reason =
        daysLeft !== null && daysLeft < 0
          ? `Past maturity by ${-daysLeft} days`
          : urgent
            ? `Matures in ${daysLeft} days`
            : `${ticket.annualRate}% a year, ${balance.dailyInterest.toFixed(2)} a day`;
      return { ticket, balance, urgent, daysLeft, reason };
    })
    .toSorted(
      (left, right) =>
        Number(right.urgent) - Number(left.urgent) ||
        (left.urgent ? (left.daysLeft ?? 0) - (right.daysLeft ?? 0) : 0) ||
        right.ticket.annualRate - left.ticket.annualRate ||
        right.balance.dailyInterest - left.balance.dailyInterest,
    );
}

/**
 * Walks forward day by day: the savings pool (deposits with interest plus the monthly
 * saving) clears tickets in `clearOrder` as soon as it covers the next one. Money taken
 * out still counts its interest, so this is a slightly hopeful estimate.
 */
export function payoffPlan(
  tickets: GoldLoanTicket[],
  deposits: SavingsDeposit[],
  plan: GoldPlan,
  today: string,
  horizonDays = 365 * 5,
) {
  const order = clearOrder(tickets, today);
  const steps: ClearStep[] = order.map(({ ticket, reason }) => ({
    ticketId: ticket.id,
    ticketNumber: ticket.ticketNumber,
    reason,
    clearDate: null,
    payableThen: null,
  }));
  let used = 0;
  let next = 0;
  for (let day = 0; day <= horizonDays && next < steps.length; day += 1) {
    const date = addDays(today, day);
    const pool =
      savingsTotals(deposits, date).value +
      contributionMonths(today, date) * Math.max(0, plan.monthlySaving);
    while (next < steps.length) {
      const payable = ticketBalance(order[next].ticket, date).payable;
      if (pool - used < payable) break;
      steps[next] = { ...steps[next], clearDate: date, payableThen: payable };
      used += payable;
      next += 1;
    }
  }
  const allCleared = steps.length > 0 && steps.every((step) => step.clearDate);
  return {
    steps,
    clearAllDate:
      steps.length === 0 ? today : allCleared ? (steps.at(-1)?.clearDate ?? null) : null,
  };
}

/** Month-end points for a chart of loan payable against savings. */
export function forecast(
  tickets: GoldLoanTicket[],
  deposits: SavingsDeposit[],
  plan: GoldPlan,
  today: string,
  months = 12,
) {
  return Array.from({ length: months + 1 }, (_, index) => {
    const date = addMonths(today, index);
    const savings =
      savingsTotals(deposits, date).value +
      contributionMonths(today, date) * Math.max(0, plan.monthlySaving);
    const payable = loanTotals(tickets, date).payable;
    return { date, payable, savings: round(savings), gap: round(payable - savings) };
  });
}

/** Fresh saving needed each month to cover every ticket on `targetDate`. */
export function monthlyNeeded(
  tickets: GoldLoanTicket[],
  deposits: SavingsDeposit[],
  today: string,
  targetDate: string,
) {
  const shortfall =
    loanTotals(tickets, targetDate).payable - savingsTotals(deposits, targetDate).value;
  if (shortfall <= 0) return 0;
  const months = contributionMonths(today, targetDate);
  return months === 0 ? round(shortfall) : round(shortfall / months);
}

export type Indication = {
  id: string;
  tone: 'bad' | 'warn' | 'good' | 'info';
  text: string;
};

export function indications(
  tickets: GoldLoanTicket[],
  deposits: SavingsDeposit[],
  plan: GoldPlan,
  today: string,
): Indication[] {
  const list: Indication[] = [];
  const loans = loanTotals(tickets, today);
  const savings = savingsTotals(deposits, today);
  const fmt = (value: number) => `LKR ${Math.round(value).toLocaleString('en-US')}`;

  for (const ticket of tickets) {
    const balance = ticketBalance(ticket, today);
    if (balance.cleared || !ticket.maturityDate) continue;
    const daysLeft = daysBetween(today, ticket.maturityDate);
    if (daysLeft < 0)
      list.push({
        id: `overdue-${ticket.id}`,
        tone: 'bad',
        text: `Ticket ${ticket.ticketNumber} passed maturity ${-daysLeft} days ago. Pay or renew it with the bank now (${fmt(balance.payable)}).`,
      });
    else if (daysLeft <= 30)
      list.push({
        id: `near-${ticket.id}`,
        tone: 'warn',
        text: `Ticket ${ticket.ticketNumber} matures in ${daysLeft} days (${formatDate(ticket.maturityDate)}). Payable then: ${fmt(ticketBalance(ticket, ticket.maturityDate).payable)}.`,
      });
  }

  if (loans.open > 0 && loans.dailyInterest > savings.dailyInterest)
    list.push({
      id: 'interest-race',
      tone: 'warn',
      text: `Loan interest grows ${fmt((loans.dailyInterest - savings.dailyInterest) * 30)} a month faster than savings interest (${fmt(loans.dailyInterest)} vs ${fmt(savings.dailyInterest)} a day).`,
    });
  else if (loans.open > 0 && savings.dailyInterest > 0)
    list.push({
      id: 'interest-race',
      tone: 'good',
      text: `Savings earn more interest a day than the loans cost (${fmt(savings.dailyInterest)} vs ${fmt(loans.dailyInterest)}).`,
    });

  // A deposit that matures soon (or is sitting matured) and could clear one ticket alone.
  const open = clearOrder(tickets, today);
  for (const deposit of deposits) {
    const position = depositPosition(deposit, today);
    if (!position.active) continue;
    const daysLeft = daysBetween(today, position.maturityDate);
    if (daysLeft > 30 && !position.matured) continue;
    const when = position.matured ? today : position.maturityDate;
    const value = position.matured ? position.value : position.maturityValue;
    const match = open.find(({ ticket }) => ticketBalance(ticket, when).payable <= value);
    if (match)
      list.push({
        id: `deposit-${deposit.id}`,
        tone: 'info',
        text: position.matured
          ? `${deposit.place} deposit has matured (${fmt(value)}) and can clear ticket ${match.ticket.ticketNumber} now.`
          : `${deposit.place} deposit matures on ${formatDate(position.maturityDate)} with ${fmt(value)}: enough to clear ticket ${match.ticket.ticketNumber}.`,
      });
  }

  if (loans.open > 0) {
    const cover = loans.payable > 0 ? savings.value / loans.payable : 1;
    if (cover >= 1)
      list.push({
        id: 'cover',
        tone: 'good',
        text: `Savings (${fmt(savings.value)}) already cover every ticket (${fmt(loans.payable)}). You can clear them all today.`,
      });
    const { clearAllDate } = payoffPlan(tickets, deposits, plan, today);
    if (cover < 1 && clearAllDate)
      list.push({
        id: 'clear-date',
        tone: 'info',
        text: `At this pace every ticket can be cleared by ${formatDate(clearAllDate)}.`,
      });
    if (!clearAllDate)
      list.push({
        id: 'clear-date',
        tone: 'bad',
        text: 'At this pace the savings do not catch up with the loans within 5 years. Add a monthly saving.',
      });
    if (plan.targetDate && plan.targetDate > today) {
      const needed = monthlyNeeded(tickets, deposits, today, plan.targetDate);
      const gap = needed - Math.max(0, plan.monthlySaving);
      list.push(
        gap > 0
          ? {
              id: 'target',
              tone: 'warn',
              text: `To clear everything by ${formatDate(plan.targetDate)}, save ${fmt(needed)} a month: ${fmt(gap)} more than now.`,
            }
          : {
              id: 'target',
              tone: 'good',
              text: `On track to clear everything by ${formatDate(plan.targetDate)}.`,
            },
      );
    }
  }
  return list;
}

export type ScheduleRow = {
  date: string;
  /** Days of interest counted by the end of that day, since the start or the last payment. */
  days: number;
  /** Interest not paid yet on that day. */
  interest: number;
  /** What it takes to clear the ticket on that day. */
  payable: number;
};

/** What clearing the ticket costs on every day from `from` to `to`, inclusive. */
export function ticketSchedule(ticket: GoldLoanTicket, from: string, to: string): ScheduleRow[] {
  const rows: ScheduleRow[] = [];
  const start = from < ticket.startDate ? ticket.startDate : from;
  for (let date = start; date <= to; date = addDays(date, 1)) {
    const balance = ticketBalance(ticket, date);
    if (balance.cleared) break;
    const lastPaid = (ticket.payments ?? [])
      .filter((payment) => payment.date <= date)
      .reduce((latest, payment) => (payment.date > latest ? payment.date : latest), '');
    rows.push({
      date,
      days: daysBetween(lastPaid || ticket.startDate, date),
      interest: balance.interestDue,
      payable: balance.payable,
    });
  }
  return rows;
}

/**
 * Compares the bank's figure for a day with the estimate here. The interest the bank took
 * is read as days at the ticket's rate, and as the rate for the days counted here.
 */
export function compareWithBank(ticket: GoldLoanTicket, date: string, bankAmount: number) {
  const balance = ticketBalance(ticket, date);
  const lastPaid = (ticket.payments ?? [])
    .filter((payment) => payment.date <= date)
    .reduce((latest, payment) => (payment.date > latest ? payment.date : latest), '');
  const days = Math.max(0, daysBetween(lastPaid || ticket.startDate, date));
  const bankInterest = round(bankAmount - balance.principal);
  const perDay = balance.principal * dailyRate(ticket.annualRate);
  const difference = round(bankAmount - balance.payable);
  return {
    estimate: balance.payable,
    estimateInterest: balance.interestDue,
    bankInterest,
    difference,
    days,
    /** True when the bank's figure is within one day's interest of the estimate. */
    matches: Math.abs(difference) <= Math.max(1, perDay),
    /** Loan amount that the bank's figure fits at the ticket's rate over the days counted here. */
    loanFits: round(bankAmount / (1 + dailyRate(ticket.annualRate) * days)),
    /** Days of interest the bank's figure covers at the ticket's rate. */
    bankDays: perDay > 0 ? Math.round((bankInterest / perDay) * 10) / 10 : 0,
    /** Yearly rate the bank's figure works out to over the days counted here. */
    bankRate:
      days > 0 && balance.principal > 0
        ? Math.round(((bankInterest * 365 * 100) / (balance.principal * days)) * 100) / 100
        : 0,
  };
}
