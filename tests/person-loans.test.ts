import { describe, expect, it } from 'vitest';
import {
  dueState,
  interestPosition,
  monthlyInterestTotals,
  peopleSummary,
  personLoanBalance,
  type PersonLoan,
} from '@/lib/person-loans';

const loan = (patch: Partial<PersonLoan> = {}): PersonLoan => ({
  id: 'l1',
  person: 'Ravi',
  direction: 'borrowed',
  amount: 100_000,
  date: '2026-11-01',
  repayments: [],
  ...patch,
});

describe('personLoanBalance', () => {
  it('takes repayments off the amount', () => {
    expect(
      personLoanBalance(
        loan({
          repayments: [
            { id: 'a', date: '2026-11-10', amount: 30_000 },
            { id: 'b', date: '2026-11-20', amount: 20_000 },
          ],
        }),
      ),
    ).toEqual({ repaid: 50_000, outstanding: 50_000, settled: false });
  });

  it('is settled when paid in full, and never goes below zero', () => {
    expect(
      personLoanBalance(loan({ repayments: [{ id: 'a', date: '2026-11-10', amount: 120_000 }] })),
    ).toEqual({ repaid: 120_000, outstanding: 0, settled: true });
  });
});

describe('peopleSummary', () => {
  it('nets what I owe and what I am owed per person', () => {
    const summary = peopleSummary([
      loan({ id: '1', person: 'Ravi', direction: 'borrowed', amount: 100_000 }),
      loan({ id: '2', person: 'ravi ', direction: 'lent', amount: 30_000 }),
      loan({ id: '3', person: 'Kumar', direction: 'lent', amount: 200_000 }),
      loan({
        id: '4',
        person: 'Nimal',
        direction: 'borrowed',
        amount: 50_000,
        repayments: [{ id: 'r', date: '2026-11-05', amount: 50_000 }],
      }),
    ]);
    expect(summary.iOwe).toBe(100_000);
    expect(summary.owedToMe).toBe(230_000);
    expect(summary.net).toBe(130_000);
    // Settled people drop out; the biggest balance comes first.
    expect(summary.people).toEqual([
      { person: 'Kumar', iOwe: 0, owedToMe: 200_000, net: 200_000, open: 1 },
      { person: 'Ravi', iOwe: 100_000, owedToMe: 30_000, net: -70_000, open: 2 },
    ]);
  });
});

describe('dueState', () => {
  it('flags overdue and due within a week', () => {
    expect(dueState(loan({ dueDate: '2026-12-01' }), '2026-12-04')).toBe('overdue');
    expect(dueState(loan({ dueDate: '2026-12-10' }), '2026-12-04')).toBe('soon');
    expect(dueState(loan({ dueDate: '2026-12-30' }), '2026-12-04')).toBeNull();
    expect(dueState(loan(), '2026-12-04')).toBeNull();
  });

  it('ignores settled records', () => {
    const paid = loan({
      dueDate: '2026-12-01',
      repayments: [{ id: 'r', date: '2026-11-30', amount: 100_000 }],
    });
    expect(dueState(paid, '2026-12-04')).toBeNull();
  });
});

describe('monthly interest', () => {
  const withInterest = (patch: Partial<PersonLoan> = {}) =>
    loan({ date: '2026-09-15', interest: { type: 'percent', value: 2 }, ...patch });

  it('falls due on the loan day each month', () => {
    const position = interestPosition(withInterest(), '2026-12-07');
    // 15 Oct and 15 Nov have passed; 15 Dec has not.
    expect(position).toMatchObject({
      monthly: 2000,
      monthsDue: 2,
      dueToDate: 4000,
      paid: 0,
      owed: 4000,
      nextDate: '2026-10-15',
    });
  });

  it('counts interest payments apart from paying the amount back', () => {
    const record = withInterest({
      repayments: [
        { id: 'i1', date: '2026-10-15', amount: 2000, kind: 'interest' },
        { id: 'i2', date: '2026-11-15', amount: 2000, kind: 'interest' },
      ],
    });
    expect(personLoanBalance(record).outstanding).toBe(100_000);
    expect(interestPosition(record, '2026-12-07')).toMatchObject({
      owed: 0,
      nextDate: '2026-12-15',
    });
  });

  it('takes a smaller amount owed into the next month', () => {
    const record = withInterest({
      repayments: [{ id: 'r', date: '2026-10-20', amount: 50_000 }],
    });
    // Each month uses what was owed at its start: 15 Sep–15 Oct and 15 Oct–15 Nov on
    // 100,000; from 15 Nov on 50,000.
    expect(interestPosition(record, '2026-12-15')?.dueToDate).toBe(5000);
    expect(interestPosition(record, '2026-12-15')?.monthly).toBe(1000);
  });

  it('takes a fixed amount each month and totals what you pay', () => {
    const fixed = withInterest({ interest: { type: 'fixed', value: 5000 } });
    expect(interestPosition(fixed, '2026-12-07')?.dueToDate).toBe(10_000);
    expect(monthlyInterestTotals([fixed, loan()], '2026-12-07')).toMatchObject({
      iPay: 5000,
      iOweNow: 10_000,
    });
  });

  it('has no interest when none is set', () => {
    expect(interestPosition(loan(), '2026-12-07')).toBeNull();
  });
});
