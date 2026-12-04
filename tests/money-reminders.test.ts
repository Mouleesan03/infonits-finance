import { describe, expect, it } from 'vitest';
import { moneyDueWithin, moneyReminders } from '@/lib/money-reminders';
import type { GoldLoanTicket, SavingsDeposit } from '@/lib/gold-loan';
import type { PersonLoan } from '@/lib/person-loans';

const ticket = (patch: Partial<GoldLoanTicket> = {}): GoldLoanTicket => ({
  id: 't1',
  ticketNumber: 'GL-1',
  bank: 'Commercial Bank',
  principal: 365_000,
  annualRate: 10,
  startDate: '2026-11-01',
  maturityDate: '2026-12-10',
  payments: [],
  ...patch,
});
const deposit = (patch: Partial<SavingsDeposit> = {}): SavingsDeposit => ({
  id: 'd1',
  place: 'Home bank',
  amount: 100_000,
  annualRate: 12,
  termLength: 1,
  termUnit: 'months',
  startDate: '2026-11-20',
  autoRenew: false,
  ...patch,
});
const person = (patch: Partial<PersonLoan> = {}): PersonLoan => ({
  id: 'p1',
  person: 'Ravi',
  direction: 'borrowed',
  amount: 50_000,
  date: '2026-11-01',
  dueDate: '2026-12-01',
  repayments: [{ id: 'r', date: '2026-11-15', amount: 20_000 }],
  ...patch,
});

const today = '2026-12-04';

describe('moneyReminders', () => {
  it('lists ticket maturity with the payable on that day', () => {
    const [item] = moneyReminders({ goldLoans: [ticket()] }, today);
    // 39 days at 100 a day.
    expect(item).toMatchObject({
      id: 'gold-t1',
      date: '2026-12-10',
      amount: 368_900,
      overdue: false,
      tone: 'urgent',
    });
  });

  it('skips cleared tickets and tickets with no maturity date', () => {
    const cleared = ticket({ payments: [{ id: 'x', date: '2026-11-02', amount: 365_100 }] });
    expect(
      moneyReminders(
        { goldLoans: [cleared, ticket({ id: 't2', maturityDate: undefined })] },
        today,
      ),
    ).toEqual([]);
  });

  it('marks renewing deposits as nothing to do', () => {
    const list = moneyReminders(
      { savingsDeposits: [deposit(), deposit({ id: 'd2', autoRenew: true })] },
      today,
    );
    expect(list.map((item) => [item.id, item.date, item.action])).toEqual([
      ['deposit-d1', '2026-12-20', true],
      ['deposit-d2', '2026-12-20', false],
    ]);
    // 30 days at 12% = 986.30, less 10% tax.
    expect(list[0].amount).toBe(100_887.67);
  });

  it('shows what is left with a person, overdue first', () => {
    const list = moneyReminders(
      {
        personLoans: [
          person(),
          person({ id: 'p2', person: 'Kumar', direction: 'lent', dueDate: '2026-12-30' }),
        ],
      },
      today,
    );
    expect(list[0]).toMatchObject({
      title: 'Pay back Ravi',
      amount: 30_000,
      overdue: true,
      tone: 'urgent',
    });
    expect(list[1].title).toBe('Kumar to pay you back');
  });

  it('keeps only actionable items inside the window', () => {
    const list = moneyReminders(
      {
        goldLoans: [ticket(), ticket({ id: 'far', maturityDate: '2027-06-01' })],
        savingsDeposits: [deposit({ autoRenew: true })],
        personLoans: [person()],
      },
      today,
    );
    expect(moneyDueWithin(list, today, 14).map((item) => item.id)).toEqual([
      'person-p1',
      'gold-t1',
    ]);
  });
});
