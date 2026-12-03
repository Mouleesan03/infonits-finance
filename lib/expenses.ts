/**
 * Operating expenses: one-time costs and monthly bills such as rent or internet.
 *
 * A monthly bill is stored once. Each month it is active in becomes an
 * "occurrence" with its own due date and paid / skipped state, so nothing has
 * to be copied forward by hand and editing the bill updates every open month.
 */

export type ExpenseRecord = {
  id: string;
  description: string;
  category: string;
  amount: number;
  currency: string;
  exchangeRate: number;
  /** One-time: the day it was spent. Monthly: the first due date (its day repeats). */
  date: string;
  repeat?: 'monthly';
  /** Last month (YYYY-MM) a monthly bill applies to. Empty means it keeps going. */
  endMonth?: string;
  /** Months (YYYY-MM) a monthly bill was paid. */
  paidMonths?: string[];
  /** Months (YYYY-MM) a monthly bill does not apply, e.g. rent waived. */
  skippedMonths?: string[];
};

export type OccurrenceStatus = 'paid' | 'due' | 'overdue' | 'skipped';

export type ExpenseOccurrence = {
  key: string;
  expense: ExpenseRecord;
  month: string;
  dueDate: string;
  recurring: boolean;
  status: OccurrenceStatus;
  /** Amount in LKR. */
  value: number;
};

const monthPattern = /^\d{4}-\d{2}$/;

export const isMonthly = (expense: ExpenseRecord) => expense.repeat === 'monthly';

export function addMonths(month: string, count: number) {
  const [year, monthIndex] = month.split('-').map(Number);
  const date = new Date(Date.UTC(year, monthIndex - 1 + count, 1));
  return date.toISOString().slice(0, 7);
}

/** The bill's due day in a given month, moved back to the month's last day when needed. */
export function dueDateIn(month: string, startDate: string) {
  const [year, monthIndex] = month.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, monthIndex, 0)).getUTCDate();
  const day = Math.min(Number(startDate.slice(8, 10)) || 1, lastDay);
  return `${month}-${String(day).padStart(2, '0')}`;
}

export function isActiveIn(expense: ExpenseRecord, month: string) {
  if (!isMonthly(expense)) return expense.date.slice(0, 7) === month;
  if (month < expense.date.slice(0, 7)) return false;
  return !expense.endMonth || month <= expense.endMonth;
}

const lkr = (expense: ExpenseRecord) => expense.amount * (expense.exchangeRate || 1);

/** Every expense that belongs to a month: one-time costs plus that month's bills. */
export function occurrencesForMonth(
  expenses: ExpenseRecord[],
  month: string,
  today: string,
): ExpenseOccurrence[] {
  return expenses
    .filter((expense) => isActiveIn(expense, month))
    .map((expense) => {
      const recurring = isMonthly(expense);
      const dueDate = recurring ? dueDateIn(month, expense.date) : expense.date;
      let status: OccurrenceStatus = 'paid';
      if (recurring) {
        if (expense.skippedMonths?.includes(month)) status = 'skipped';
        else if (expense.paidMonths?.includes(month)) status = 'paid';
        else status = dueDate < today ? 'overdue' : 'due';
      }
      return {
        key: `${expense.id}:${month}`,
        expense,
        month,
        dueDate,
        recurring,
        status,
        value: lkr(expense),
      };
    })
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

/** Cost of a month, paid or not (skipped bills excluded). Used for profit. */
export function expenseTotalForMonth(expenses: ExpenseRecord[], month: string, today: string) {
  return occurrencesForMonth(expenses, month, today)
    .filter((item) => item.status !== 'skipped')
    .reduce((sum, item) => sum + item.value, 0);
}

/** What the active monthly bills cost each month. */
export function monthlyRunRate(expenses: ExpenseRecord[], month: string) {
  return expenses
    .filter((expense) => isMonthly(expense) && isActiveIn(expense, month))
    .reduce((sum, expense) => sum + lkr(expense), 0);
}

/**
 * Money actually spent, one entry per payment, for cash reports: every one-time
 * cost plus each month a bill was marked paid.
 */
export function paidExpenseEntries(expenses: ExpenseRecord[]) {
  return expenses.flatMap((expense) => {
    if (!isMonthly(expense)) return [expense];
    return (expense.paidMonths ?? [])
      .filter((month) => isActiveIn(expense, month) && !expense.skippedMonths?.includes(month))
      .map((month) => ({
        ...expense,
        id: `${expense.id}:${month}`,
        date: dueDateIn(month, expense.date),
      }));
  });
}

/** Unpaid bills from the current month or earlier, oldest first. */
export function unpaidBills(expenses: ExpenseRecord[], today: string, lookbackMonths = 3) {
  const thisMonth = today.slice(0, 7);
  const months = Array.from({ length: lookbackMonths + 1 }, (_, index) =>
    addMonths(thisMonth, index - lookbackMonths),
  );
  return months.flatMap((month) =>
    occurrencesForMonth(expenses.filter(isMonthly), month, today).filter(
      (item) => item.status === 'due' || item.status === 'overdue',
    ),
  );
}

function toggle(list: string[] | undefined, month: string, on: boolean) {
  const rest = (list ?? []).filter((item) => item !== month);
  return on ? [...rest, month].sort() : rest;
}

export const setPaid = (expense: ExpenseRecord, month: string, paid: boolean): ExpenseRecord => ({
  ...expense,
  paidMonths: toggle(expense.paidMonths, month, paid),
  skippedMonths: paid ? toggle(expense.skippedMonths, month, false) : expense.skippedMonths,
});

export const setSkipped = (
  expense: ExpenseRecord,
  month: string,
  skipped: boolean,
): ExpenseRecord => ({
  ...expense,
  skippedMonths: toggle(expense.skippedMonths, month, skipped),
  paidMonths: skipped ? toggle(expense.paidMonths, month, false) : expense.paidMonths,
});

/** Stop a bill after the month before `fromMonth`; it no longer applies from then. */
export const stopFrom = (expense: ExpenseRecord, fromMonth: string): ExpenseRecord => ({
  ...expense,
  endMonth: addMonths(fromMonth, -1),
});

/** Keeps only well-formed months when loading saved data. */
export function cleanExpense(expense: ExpenseRecord): ExpenseRecord {
  const months = (list?: string[]) =>
    Array.isArray(list) ? list.filter((item) => monthPattern.test(item)) : undefined;
  return {
    ...expense,
    repeat: expense.repeat === 'monthly' ? 'monthly' : undefined,
    endMonth:
      expense.endMonth && monthPattern.test(expense.endMonth) ? expense.endMonth : undefined,
    paidMonths: months(expense.paidMonths),
    skippedMonths: months(expense.skippedMonths),
  };
}
