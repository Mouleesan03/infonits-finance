/**
 * Money with people: what the user borrowed from someone or lent to someone, with no
 * interest. Each record keeps its own repayments so the balance is always derived.
 */

export type PersonLoanDirection = 'borrowed' | 'lent';

export type PersonRepayment = { id: string; date: string; amount: number; note?: string };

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
};

const round = (value: number) => Math.round(value * 100) / 100;

export function personLoanBalance(loan: PersonLoan) {
  const repaid = round(
    (loan.repayments ?? []).reduce((sum, item) => sum + Math.max(0, item.amount), 0),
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
