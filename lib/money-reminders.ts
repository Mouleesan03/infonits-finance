/**
 * Dates to remember from gold loan tickets, savings deposits and money with people,
 * so the dashboard, notifications, Attention page and calendar can show them.
 */
import { daysBetween, depositPosition, ticketBalance } from './gold-loan';
import type { GoldLoanTicket, SavingsDeposit } from './gold-loan';
import { interestPosition, personLoanBalance, type PersonLoan } from './person-loans';

export type MoneyReminder = {
  id: string;
  kind: 'loan' | 'deposit' | 'person';
  date: string;
  title: string;
  /** A few words for tight spaces like a calendar cell, e.g. "Gold loan" or "Interest · Ravi". */
  short: string;
  detail: string;
  /** LKR involved on that date: payable, maturity value or what is left. */
  amount: number;
  overdue: boolean;
  /** Something to do: false for a deposit that renews by itself. */
  action: boolean;
  tone: 'urgent' | 'warning' | 'info';
};

export type MoneySources = {
  goldLoans?: GoldLoanTicket[];
  savingsDeposits?: SavingsDeposit[];
  personLoans?: PersonLoan[];
};

/** Every open money date, earliest first. */
export function moneyReminders(sources: MoneySources, today: string): MoneyReminder[] {
  const list: MoneyReminder[] = [];

  for (const ticket of sources.goldLoans ?? []) {
    if (!ticket.maturityDate || ticketBalance(ticket, today).cleared) continue;
    const overdue = ticket.maturityDate < today;
    const days = daysBetween(today, ticket.maturityDate);
    list.push({
      id: `gold-${ticket.id}`,
      kind: 'loan',
      date: ticket.maturityDate,
      title: overdue
        ? `Gold loan #${ticket.ticketNumber} is past maturity`
        : `Gold loan #${ticket.ticketNumber} matures`,
      short: 'Gold loan',
      detail: ticket.bank || 'Gold loan',
      amount: ticketBalance(ticket, overdue ? today : ticket.maturityDate).payable,
      overdue,
      action: true,
      tone: overdue || days <= 7 ? 'urgent' : days <= 30 ? 'warning' : 'info',
    });
  }

  for (const deposit of sources.savingsDeposits ?? []) {
    const position = depositPosition(deposit, today);
    if (!position.active || !(deposit.amount > 0)) continue;
    list.push({
      id: `deposit-${deposit.id}`,
      kind: 'deposit',
      date: position.maturityDate,
      title: position.matured
        ? `${deposit.place} deposit has matured`
        : `${deposit.place} deposit matures`,
      short: 'Deposit',
      detail: deposit.autoRenew ? 'Renews by itself' : 'Money ready to use or reinvest',
      amount: position.matured ? position.value : position.maturityValue,
      overdue: false,
      action: !deposit.autoRenew,
      tone: 'info',
    });
  }

  for (const loan of sources.personLoans ?? []) {
    const position = interestPosition(loan, today);
    if (!position?.nextDate) continue;
    const overdue = position.nextDate <= today && position.owed > 0;
    const days = daysBetween(today, position.nextDate);
    list.push({
      id: `person-interest-${loan.id}`,
      kind: 'person',
      date: position.nextDate,
      title:
        loan.direction === 'borrowed'
          ? `Pay ${loan.person} this month's interest`
          : `${loan.person} to pay you this month's interest`,
      short: `Interest · ${loan.person}`,
      detail: overdue
        ? `${position.owed.toLocaleString('en-US')} LKR interest not paid yet`
        : 'Monthly interest',
      amount: overdue ? position.owed : position.monthly,
      overdue,
      action: true,
      tone: overdue ? 'urgent' : days <= 3 ? 'warning' : 'info',
    });
  }

  for (const loan of sources.personLoans ?? []) {
    const { outstanding, settled } = personLoanBalance(loan);
    if (!loan.dueDate || settled) continue;
    const overdue = loan.dueDate < today;
    const days = daysBetween(today, loan.dueDate);
    list.push({
      id: `person-${loan.id}`,
      kind: 'person',
      date: loan.dueDate,
      title:
        loan.direction === 'borrowed'
          ? `Pay back ${loan.person}`
          : `${loan.person} to pay you back`,
      short: loan.direction === 'borrowed' ? `Pay back ${loan.person}` : `${loan.person} pays back`,
      detail: loan.note || (loan.direction === 'borrowed' ? 'Money you got' : 'Money you gave'),
      amount: outstanding,
      overdue,
      action: true,
      tone: overdue ? 'urgent' : days <= 3 ? 'warning' : 'info',
    });
  }

  return list.toSorted((left, right) => left.date.localeCompare(right.date));
}

/** Things to act on: overdue, matured and waiting, or due within `days`. */
export function moneyDueWithin(reminders: MoneyReminder[], today: string, days: number) {
  return reminders.filter(
    (item) => item.action && (item.date <= today || daysBetween(today, item.date) <= days),
  );
}
