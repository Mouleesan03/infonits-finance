import { describe, expect, it } from 'vitest';
import { dueState, peopleSummary, personLoanBalance, type PersonLoan } from '@/lib/person-loans';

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
