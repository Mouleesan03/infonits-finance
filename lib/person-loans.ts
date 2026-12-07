/**
 * Money with people: what the user borrowed from someone or lent to someone, with no
 * interest. Each record keeps its own repayments so the balance is always derived.
 */

export type PersonLoanDirection = 'borrowed' | 'lent';

import { addMonths } from './gold-loan';

export type PersonRepayment = {
  id: string;
  date: string;
  amount: number;
  note?: string;
  /** "interest" pays that month's interest; anything else pays back the amount. */
  kind?: 'interest';
};

/**
 * Interest paid every month on money from (or to) a person: a percent of what is still
 * owed, or a fixed amount. It falls due on the same day each month as the loan date.
 */
export type MonthlyInterest = { type: 'percent' | 'fixed'; value: number };

export type PersonLoan = {
  id: string;
  person: string;
  /** borrowed: I got the money and must pay it back. lent: I gave it and should get it back. */
  direction: PersonLoanDirection;
  amount: number;
  date: string;
  dueDate?: string;
  note?: string;
  repayments: PersonRepayment[];
  interest?: MonthlyInterest;
};

const round = (value: number) => Math.round(value * 100) / 100;

export function personLoanBalance(loan: PersonLoan) {
  const repaid = round(
    (loan.repayments ?? [])
      .filter((item) => item.kind !== 'interest')
      .reduce((sum, item) => sum + Math.max(0, item.amount), 0),
  );
  const outstanding = round(Math.max(0, loan.amount - repaid));
  return { repaid, outstanding, settled: outstanding < 0.5 };
}

export type PersonSummary = {
  person: string;
  /** What I still owe this person. */
  iOwe: number;
  /** What this person still owes me. */
  owedToMe: number;
  /** Positive: they owe me. Negative: I owe them. */
  net: number;
  open: number;
};

export function peopleSummary(loans: PersonLoan[]) {
  const byPerson = new Map<string, PersonSummary>();
  let iOwe = 0;
  let owedToMe = 0;
  for (const loan of loans) {
    const { outstanding, settled } = personLoanBalance(loan);
    const name = loan.person.trim() || 'Someone';
    // Names are matched without case, so "Ravi" and "ravi " are one person.
    const key = name.toLowerCase();
    const current = byPerson.get(key) ?? {
      person: name,
      iOwe: 0,
      owedToMe: 0,
      net: 0,
      open: 0,
    };
    if (loan.direction === 'borrowed') {
      current.iOwe = round(current.iOwe + outstanding);
      iOwe += outstanding;
    } else {
      current.owedToMe = round(current.owedToMe + outstanding);
      owedToMe += outstanding;
    }
    current.net = round(current.owedToMe - current.iOwe);
    if (!settled) current.open += 1;
    byPerson.set(key, current);
  }
  return {
    iOwe: round(iOwe),
    owedToMe: round(owedToMe),
    net: round(owedToMe - iOwe),
    people: [...byPerson.values()]
      .filter((person) => person.open > 0)
      .toSorted((left, right) => Math.abs(right.net) - Math.abs(left.net)),
  };
}

export type DueState = 'overdue' | 'soon' | null;

/** Overdue once the due date has passed; "soon" within `soonDays`. Settled records are never due. */
export function dueState(loan: PersonLoan, today: string, soonDays = 7): DueState {
  if (!loan.dueDate || personLoanBalance(loan).settled) return null;
  if (loan.dueDate < today) return 'overdue';
  const days = Math.round(
    (Date.parse(`${loan.dueDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000,
  );
  return days <= soonDays ? 'soon' : null;
}

/** What is still owed on `date`, counting only repayments of the amount made before it. */
function owedOn(loan: PersonLoan, date: string) {
  const repaid = (loan.repayments ?? [])
    .filter((item) => item.kind !== 'interest' && item.date < date)
    .reduce((sum, item) => sum + Math.max(0, item.amount), 0);
  return Math.max(0, loan.amount - repaid);
}

/** One month's interest on what is owed that month. */
function monthInterest(interest: MonthlyInterest, owed: number) {
  if (owed < 0.5) return 0;
  return round(interest.type === 'fixed' ? interest.value : (owed * interest.value) / 100);
}

export type InterestPosition = {
  /** Interest for one month on what is owed today. */
  monthly: number;
  /** Months whose interest has fallen due by today. */
  monthsDue: number;
  /** Interest fallen due so far, paid or not. */
  dueToDate: number;
  paid: number;
  /** Interest fallen due and not paid yet. */
  owed: number;
  /** The month day the oldest unpaid interest fell due, or the next one when all is paid. */
  nextDate: string | null;
  /** Each month whose interest has fallen due, with its amount. */
  months: { date: string; amount: number }[];
};

/**
 * Monthly interest on a record: due on the loan's day each month (1 Dec loan → 1 Jan,
 * 1 Feb …) until the amount is paid back. Each month's interest counts what was still
 * owed at the start of that month.
 */
export function interestPosition(loan: PersonLoan, today: string): InterestPosition | null {
  const interest = loan.interest;
  if (!interest || !(interest.value > 0)) return null;
  const months: { date: string; amount: number }[] = [];
  for (let index = 1; index <= 600; index += 1) {
    const date = addMonths(loan.date, index);
    if (date > today) break;
    const amount = monthInterest(interest, owedOn(loan, addMonths(loan.date, index - 1)));
    if (amount === 0) break;
    months.push({ date, amount });
  }
  const dueToDate = round(months.reduce((sum, month) => sum + month.amount, 0));
  const paid = round(
    (loan.repayments ?? [])
      .filter((item) => item.kind === 'interest')
      .reduce((sum, item) => sum + Math.max(0, item.amount), 0),
  );
  const owed = round(Math.max(0, dueToDate - paid));
  const settled = personLoanBalance(loan).settled;
  // Oldest month not covered by what was paid, else the next month day.
  let covered = paid;
  let nextDate: string | null = null;
  for (const month of months) {
    if (covered + 0.5 >= month.amount) covered -= month.amount;
    else {
      nextDate = month.date;
      break;
    }
  }
  if (!nextDate && !settled) nextDate = addMonths(loan.date, months.length + 1);
  return {
    monthly: monthInterest(interest, owedOn(loan, today)),
    monthsDue: months.length,
    dueToDate,
    paid,
    owed,
    nextDate,
    months,
  };
}

/** Interest paid or received per month on open records, in LKR. */
export function monthlyInterestTotals(loans: PersonLoan[], today: string) {
  let iPay = 0;
  let iGet = 0;
  let iOweNow = 0;
  let owedToMeNow = 0;
  for (const loan of loans) {
    const position = interestPosition(loan, today);
    if (!position) continue;
    if (loan.direction === 'borrowed') {
      iPay += position.monthly;
      iOweNow += position.owed;
    } else {
      iGet += position.monthly;
      owedToMeNow += position.owed;
    }
  }
  return {
    iPay: round(iPay),
    iGet: round(iGet),
    iOweNow: round(iOweNow),
    owedToMeNow: round(owedToMeNow),
  };
}
