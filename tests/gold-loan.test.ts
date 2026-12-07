import { describe, expect, it } from 'vitest';
import {
  addMonths,
  compareWithBank,
  takeFromDeposit,
  allocateSavings,
  undoTakeFromDeposit,
  ticketSchedule,
  clearOrder,
  contributionMonths,
  depositPosition,
  forecast,
  indications,
  loanTotals,
  monthlyNeeded,
  payoffPlan,
  savingsTotals,
  ticketBalance,
  type GoldLoanTicket,
  type SavingsDeposit,
} from '@/lib/gold-loan';

const ticket = (patch: Partial<GoldLoanTicket> = {}): GoldLoanTicket => ({
  id: 't1',
  ticketNumber: 'GL-1',
  bank: 'Commercial Bank',
  principal: 365_000,
  annualRate: 10,
  startDate: '2026-01-01',
  payments: [],
  ...patch,
});

const deposit = (patch: Partial<SavingsDeposit> = {}): SavingsDeposit => ({
  id: 'd1',
  place: 'Commercial Bank',
  amount: 100_000,
  annualRate: 12,
  termLength: 1,
  termUnit: 'months',
  startDate: '2026-01-01',
  autoRenew: false,
  taxRate: 0,
  ...patch,
});

describe('ticketBalance', () => {
  it('adds simple interest per day', () => {
    // 365,000 × 10% ÷ 365 = 100 a day.
    const balance = ticketBalance(ticket(), '2026-01-11');
    expect(balance.dailyInterest).toBe(100);
    expect(balance.interestDue).toBe(1_000);
    expect(balance.payable).toBe(366_000);
  });

  it('owes nothing extra on the start day and before it', () => {
    expect(ticketBalance(ticket(), '2026-01-01').payable).toBe(365_000);
    expect(ticketBalance(ticket(), '2025-12-01').interestDue).toBe(0);
  });

  it('puts a part payment on interest first, then principal', () => {
    const balance = ticketBalance(
      ticket({ payments: [{ id: 'p', date: '2026-01-11', amount: 101_000 }] }),
      '2026-01-21',
    );
    // Day 10: 1,000 interest paid, 100,000 off principal → 265,000 left.
    expect(balance.principal).toBe(265_000);
    expect(balance.interestDue).toBeCloseTo(265_000 * 0.1 * (10 / 365), 2);
    expect(balance.interestToDate).toBeCloseTo(1_000 + 265_000 * 0.1 * (10 / 365), 2);
    expect(balance.paid).toBe(101_000);
  });

  it('a payment smaller than the interest leaves the principal alone', () => {
    const balance = ticketBalance(
      ticket({ payments: [{ id: 'p', date: '2026-01-11', amount: 400 }] }),
      '2026-01-11',
    );
    expect(balance.principal).toBe(365_000);
    expect(balance.interestDue).toBe(600);
  });

  it('is cleared once the payable is paid, and stops accruing', () => {
    const t = ticket({ payments: [{ id: 'p', date: '2026-01-11', amount: 366_000 }] });
    expect(ticketBalance(t, '2026-06-01')).toMatchObject({ payable: 0, cleared: true });
  });

  it('ignores payments after the date asked about', () => {
    const t = ticket({ payments: [{ id: 'p', date: '2026-02-01', amount: 100_000 }] });
    expect(ticketBalance(t, '2026-01-11').payable).toBe(366_000);
  });

  it('totals across tickets', () => {
    const totals = loanTotals(
      [ticket(), ticket({ id: 't2', principal: 730_000, annualRate: 5 })],
      '2026-01-11',
    );
    expect(totals.dailyInterest).toBe(200);
    expect(totals.payable).toBe(365_000 + 730_000 + 2_000);
    expect(totals.open).toBe(2);
  });
});

describe('depositPosition', () => {
  it('matches the Commercial Bank app: interest credited at maturity, less 10% tax', () => {
    const today = '2026-12-04';
    // 3 months at 9.25% from 27 Jun: 92 days → 2,331.51 gross, 233.15 tax.
    const threeMonth = deposit({
      amount: 100_000,
      annualRate: 9.25,
      termLength: 3,
      startDate: '2026-06-27',
      autoRenew: true,
      taxRate: undefined,
    });
    expect(depositPosition(threeMonth, today).value).toBe(102_098.36);
    // 1 month at 8% from 23 Oct: 31 days → 2,717.81 gross, 271.78 tax.
    const oneMonth = deposit({
      amount: 400_000,
      annualRate: 8,
      startDate: '2026-10-23',
      autoRenew: true,
      taxRate: undefined,
    });
    expect(depositPosition(oneMonth, today).value).toBe(402_446.03);
    // Started 21 Nov, first maturity 21 Dec: nothing credited yet.
    const fresh = deposit({
      amount: 300_000,
      annualRate: 8,
      startDate: '2026-11-21',
      autoRenew: true,
      taxRate: undefined,
    });
    const position = depositPosition(fresh, today);
    expect(position.value).toBe(300_000);
    expect(position.interestEarned).toBe(0);
    expect(position.maturityDate).toBe('2026-12-21');
    // 30 days → 1,972.60 gross, 197.26 tax.
    expect(position.maturityValue).toBe(301_775.34);
    expect(position.accrued).toBe(Math.round(((1_775.34 * 13) / 30) * 100) / 100);
    expect(position.taxRate).toBe(10);
  });

  it('credits a term that does not renew on its maturity day', () => {
    // 31 days at 12%: 1,019.18 with no tax.
    expect(depositPosition(deposit(), '2026-01-31')).toMatchObject({
      value: 100_000,
      matured: false,
    });
    expect(depositPosition(deposit(), '2026-02-01')).toMatchObject({
      maturityDate: '2026-02-01',
      maturityValue: 101_019.18,
      value: 101_019.18,
      accrued: 0,
      matured: true,
    });
    expect(depositPosition(deposit(), '2026-05-01').value).toBe(101_019.18);
  });

  it('builds interest day by day inside the term', () => {
    // 100-day term at 7.3%: 100,000 × 7.3% × 100 ÷ 365 = 2,000, i.e. 20 a day.
    const d = deposit({ termLength: 100, termUnit: 'days', annualRate: 7.3 });
    const position = depositPosition(d, '2026-01-26');
    expect(position.accrued).toBe(500);
    expect(position.value).toBe(100_000);
    expect(position.dailyInterest).toBe(20);
    expect(position.maturityDate).toBe('2026-04-11');
    expect(position.maturityValue).toBe(102_000);
  });

  it('rolls credited interest into the next term when it renews', () => {
    const d = deposit({ autoRenew: true });
    const position = depositPosition(d, '2026-03-01');
    // 31 days on 100,000 then 28 days on 101,019.18 at 12%.
    expect(position.value).toBe(101_949.11);
    expect(position.maturityDate).toBe('2026-04-01');
  });

  it('counts nothing before start or after withdrawal', () => {
    expect(depositPosition(deposit(), '2025-12-31').value).toBe(0);
    expect(depositPosition(deposit({ withdrawnDate: '2026-02-01' }), '2026-02-01').value).toBe(0);
  });

  it('totals by place', () => {
    const totals = savingsTotals(
      [
        deposit(),
        deposit({ id: 'd2', place: 'Home bank', amount: 300_000 }),
        deposit({ id: 'd3', place: 'Commercial Bank', amount: 400_000 }),
      ],
      '2026-02-01',
    );
    expect(totals.principal).toBe(800_000);
    expect(totals.value).toBe(808_153.42);
    expect(totals.byPlace[0]).toEqual({
      place: 'Commercial Bank',
      principal: 500_000,
      value: 505_095.89,
      interest: 5_095.89,
    });
  });
});

describe('plan', () => {
  it('adds calendar months and keeps the month end', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-11-15', 2)).toBe('2027-01-15');
  });

  it('counts monthly savings put in', () => {
    expect(contributionMonths('2026-01-10', '2026-02-09')).toBe(0);
    expect(contributionMonths('2026-01-10', '2026-02-10')).toBe(1);
    expect(contributionMonths('2026-01-10', '2026-04-15')).toBe(3);
  });

  it('clears tickets near maturity first, then the highest rate', () => {
    const order = clearOrder(
      [
        ticket({ id: 'low', ticketNumber: 'LOW', annualRate: 8 }),
        ticket({ id: 'high', ticketNumber: 'HIGH', annualRate: 14 }),
        ticket({ id: 'soon', ticketNumber: 'SOON', annualRate: 6, maturityDate: '2026-01-20' }),
      ],
      '2026-01-11',
    );
    expect(order.map((item) => item.ticket.id)).toEqual(['soon', 'high', 'low']);
    expect(order[0].reason).toBe('Matures in 9 days');
  });

  it('finds the day savings and monthly saving clear each ticket', () => {
    const tickets = [
      ticket({ id: 'a', ticketNumber: 'A', principal: 100_000, annualRate: 0 }),
      ticket({ id: 'b', ticketNumber: 'B', principal: 200_000, annualRate: 0 }),
    ];
    const savings = [deposit({ amount: 50_000, annualRate: 0 })];
    const plan = payoffPlan(tickets, savings, { monthlySaving: 50_000 }, '2026-01-01');
    // Pool: 50k now, +50k each month → 100k on 1 Feb clears A, 300k on 1 Jun clears B.
    expect(plan.steps.map((step) => [step.ticketNumber, step.clearDate])).toEqual([
      ['A', '2026-02-01'],
      ['B', '2026-06-01'],
    ]);
    expect(plan.clearAllDate).toBe('2026-06-01');
  });

  it('says when savings never catch up', () => {
    const plan = payoffPlan([ticket()], [], { monthlySaving: 0 }, '2026-01-01', 60);
    expect(plan.clearAllDate).toBeNull();
    expect(plan.steps[0].clearDate).toBeNull();
  });

  it('works out the monthly saving needed for a target date', () => {
    const tickets = [ticket({ principal: 300_000, annualRate: 0 })];
    expect(monthlyNeeded(tickets, [], '2026-01-01', '2026-04-01')).toBe(100_000);
    expect(monthlyNeeded(tickets, [deposit({ amount: 400_000 })], '2026-01-01', '2026-04-01')).toBe(
      0,
    );
  });

  it('forecasts month by month', () => {
    const points = forecast([ticket()], [], { monthlySaving: 10_000 }, '2026-01-01', 2);
    expect(points.map((point) => point.date)).toEqual(['2026-01-01', '2026-02-01', '2026-03-01']);
    expect(points[1].payable).toBe(365_000 + 3_100);
    expect(points[2].savings).toBe(20_000);
  });

  it('warns about maturity, the interest race and deposits that can clear a ticket', () => {
    const list = indications(
      [ticket({ principal: 100_000, maturityDate: '2026-01-20' })],
      [deposit({ amount: 150_000, startDate: '2025-12-20', annualRate: 1 })],
      { monthlySaving: 0 },
      '2026-01-11',
    );
    const ids = list.map((item) => item.id);
    expect(ids).toContain('near-t1');
    expect(ids).toContain('interest-race');
    expect(list.find((item) => item.id === 'interest-race')?.tone).toBe('warn');
    expect(ids).toContain('deposit-d1');
    expect(list.find((item) => item.id === 'cover')?.tone).toBe('good');
  });
});

describe('a ticket the bank closes', () => {
  const ticket = {
    id: 't',
    ticketNumber: '202600250377',
    bank: 'Commercial Bank',
    principal: 2332368.12,
    annualRate: 13,
    startDate: '2026-07-24',
    payments: [{ id: 'p', date: '2026-12-07', amount: 2411433.22, closes: true }],
  };

  it('is cleared at the bank’s amount, even when it is below the estimate', () => {
    const balance = ticketBalance(ticket, '2026-12-07');
    expect(balance).toMatchObject({ payable: 0, cleared: true, paid: 2411433.22 });
    expect(balance.interestToDate).toBe(79065.1);
  });

  it('stays open with the gap owed when the payment does not close it', () => {
    const open = { ...ticket, payments: [{ ...ticket.payments[0], closes: undefined }] };
    expect(ticketBalance(open, '2026-12-07').cleared).toBe(false);
  });
});

describe('day by day and the bank check', () => {
  const ticket = {
    id: 't',
    ticketNumber: '202600250377',
    bank: 'Commercial Bank',
    principal: 2332368.12,
    annualRate: 13,
    startDate: '2026-07-24',
    payments: [],
  };

  it('lists what it takes to clear the ticket each day', () => {
    const rows = ticketSchedule(ticket, '2026-12-06', '2026-12-08');
    expect(rows).toEqual([
      { date: '2026-12-06', days: 135, interest: 112145.37, payable: 2444513.49 },
      { date: '2026-12-07', days: 136, interest: 112976.08, payable: 2445344.2 },
      { date: '2026-12-08', days: 137, interest: 113806.78, payable: 2446174.9 },
    ]);
  });

  it('reads the bank’s amount as days and as a yearly rate', () => {
    expect(compareWithBank(ticket, '2026-12-07', 2411433.22)).toMatchObject({
      estimate: 2445344.2,
      bankInterest: 79065.1,
      difference: -33910.98,
      days: 136,
      bankDays: 95.2,
      bankRate: 9.1,
      matches: false,
      loanFits: 2300023.85,
    });
  });

  it('matches the bank once the loan is the Advance, not the Amount Payable total', () => {
    const advance = { ...ticket, principal: 2300000 };
    expect(ticketBalance(advance, '2026-12-07').payable).toBe(2411408.22);
    expect(compareWithBank(advance, '2026-12-07', 2411433.22)).toMatchObject({
      difference: 25,
      matches: true,
    });
  });
});

describe('paying a ticket from savings', () => {
  const deposit = {
    id: 'd',
    place: 'Commercial Bank',
    amount: 1000000,
    annualRate: 8,
    termLength: 12,
    termUnit: 'months' as const,
    startDate: '2026-12-01',
    autoRenew: false,
  };

  it('closes the deposit and keeps what is left as a new one', () => {
    const { taken, closed, rest } = takeFromDeposit(deposit, '2026-12-07', 400000, 'r');
    expect(taken).toBe(400000);
    expect(closed.withdrawnDate).toBe('2026-12-07');
    expect(rest).toMatchObject({ id: 'r', amount: 600000, startDate: '2026-12-07' });
    expect(rest?.withdrawnDate).toBeUndefined();
  });

  it('takes no more than the deposit holds', () => {
    const { taken, rest } = takeFromDeposit(deposit, '2026-12-07', 1500000, 'r');
    expect(taken).toBe(1000000);
    expect(rest).toBeUndefined();
  });

  it('puts the deposit back on undo', () => {
    const { closed, rest } = takeFromDeposit(deposit, '2026-12-07', 400000, 'r');
    expect(
      undoTakeFromDeposit([closed, rest!], { depositId: 'd', amount: 400000, restId: 'r' }),
    ).toEqual([{ ...deposit, withdrawnDate: undefined }]);
  });

  it('splits a payment across several savings', () => {
    const picks = [
      { id: 'a', value: 1000000 },
      { id: 'b', value: 3000000 },
    ];
    expect(allocateSavings(picks, 2411433.22)).toEqual([
      { id: 'a', amount: 1000000 },
      { id: 'b', amount: 1411433.22 },
    ]);
    expect(allocateSavings([{ ...picks[0], typed: 500000 }, picks[1]], 2411433.22)).toEqual([
      { id: 'a', amount: 500000 },
      { id: 'b', amount: 1911433.22 },
    ]);
    expect(allocateSavings([{ id: 'a', value: 100, typed: 500 }], 50)).toEqual([
      { id: 'a', amount: 50 },
    ]);
  });
});
