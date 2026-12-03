import { describe, expect, it } from 'vitest';
import {
  dueDateIn,
  expenseTotalForMonth,
  monthlyRunRate,
  occurrencesForMonth,
  paidExpenseEntries,
  setPaid,
  setSkipped,
  stopFrom,
  unpaidBills,
  type ExpenseRecord,
} from '@/lib/expenses';

const rent: ExpenseRecord = {
  id: 'rent',
  description: 'Office rent',
  category: 'Rent',
  amount: 60000,
  currency: 'LKR',
  exchangeRate: 1,
  date: '2026-10-31',
  repeat: 'monthly',
};
const laptop: ExpenseRecord = {
  id: 'laptop',
  description: 'Laptop',
  category: 'Equipment',
  amount: 100,
  currency: 'USD',
  exchangeRate: 300,
  date: '2026-12-02',
};

describe('monthly expenses', () => {
  it('repeats on the same day and clamps to short months', () => {
    expect(dueDateIn('2026-11', rent.date)).toBe('2026-11-30');
    expect(dueDateIn('2027-02', rent.date)).toBe('2027-02-28');
  });

  it('builds each month from one-time costs and active bills', () => {
    const items = occurrencesForMonth([rent, laptop], '2026-12', '2026-12-03');
    expect(items.map((item) => [item.expense.id, item.status, item.dueDate])).toEqual([
      ['laptop', 'paid', '2026-12-02'],
      ['rent', 'due', '2026-12-31'],
    ]);
    expect(occurrencesForMonth([rent], '2026-09', '2026-12-03')).toEqual([]);
    expect(occurrencesForMonth([rent], '2026-11', '2026-12-03')[0].status).toBe('overdue');
  });

  it('counts skipped months out and paid months into cash', () => {
    let bill = setPaid(rent, '2026-10', true);
    bill = setSkipped(bill, '2026-11', true);
    expect(expenseTotalForMonth([bill, laptop], '2026-11', '2026-12-03')).toBe(0);
    expect(expenseTotalForMonth([bill, laptop], '2026-12', '2026-12-03')).toBe(90000);
    expect(paidExpenseEntries([bill, laptop]).map((item) => item.date)).toEqual([
      '2026-10-31',
      '2026-12-02',
    ]);
    expect(unpaidBills([bill], '2026-12-03').map((item) => item.month)).toEqual(['2026-12']);
  });

  it('stops a bill from a month onwards', () => {
    const stopped = stopFrom(rent, '2027-01');
    expect(stopped.endMonth).toBe('2026-12');
    expect(monthlyRunRate([stopped], '2026-12')).toBe(60000);
    expect(monthlyRunRate([stopped], '2027-01')).toBe(0);
  });
});
