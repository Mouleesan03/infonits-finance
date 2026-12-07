import { describe, expect, it } from 'vitest';
import { invoiceMoneyByProject, projectReceipts } from '@/lib/project-receipts';

const base = {
  id: 'p1',
  value: 5000,
  advance: 0,
  exchangeRate: 200,
  status: 'Waiting',
  createdAt: '2026-10-01T08:00:00Z',
};

describe('projectReceipts', () => {
  it('counts each dated advance on its own day', () => {
    const receipts = projectReceipts(
      {
        ...base,
        advance: 3500,
        advances: [
          { id: 'a', date: '2026-10-05', amount: 2000 },
          { id: 'b', date: '2026-11-02', amount: 1500 },
        ],
      },
      0,
      '2026-12-08',
    );
    expect(receipts.map((r) => [r.date, r.amount])).toEqual([
      ['2026-10-05', 2000],
      ['2026-11-02', 1500],
    ]);
  });

  it('counts an undated advance on the project start', () => {
    const [receipt] = projectReceipts({ ...base, advance: 400 }, 0, '2026-12-08');
    expect(receipt).toMatchObject({ date: '2026-10-01', amount: 400 });
  });

  it('counts the rest of the value once the project is Paid', () => {
    const receipts = projectReceipts(
      { ...base, advance: 1000, discount: 500, status: 'Paid', endDate: '2026-11-20' },
      0,
      '2026-12-08',
    );
    expect(receipts.map((r) => [r.date, r.amount, r.note])).toEqual([
      ['2026-10-01', 1000, 'Advance'],
      ['2026-11-20', 3500, 'Paid in full'],
    ]);
  });

  it('skips money invoices already counted, oldest first', () => {
    const receipts = projectReceipts(
      {
        ...base,
        advance: 3000,
        advances: [
          { id: 'a', date: '2026-10-05', amount: 2000 },
          { id: 'b', date: '2026-11-02', amount: 1000 },
        ],
      },
      2500 * 200,
      '2026-12-08',
    );
    expect(receipts.map((r) => r.amount)).toEqual([500]);
  });

  it('counts only advances for recurring projects', () => {
    const receipts = projectReceipts(
      { ...base, recurring: true, advance: 100, status: 'Paid' },
      0,
      '2026-12-08',
    );
    expect(receipts.map((r) => r.amount)).toEqual([100]);
  });
});

describe('invoiceMoneyByProject', () => {
  it('uses linked payments, or the whole Paid invoice, split by project share', () => {
    const money = invoiceMoneyByProject(
      [
        {
          id: 'i1',
          kind: 'Invoice',
          status: 'Partial',
          amount: 100,
          exchangeRate: 300,
          projectId: 'p1',
        },
        { id: 'i2', kind: 'Invoice', status: 'Paid', amount: 50, exchangeRate: 1, projectId: 'p2' },
        {
          id: 'i3',
          kind: 'Invoice',
          status: 'Pending',
          amount: 70,
          exchangeRate: 1,
          projectId: 'p3',
        },
      ],
      [
        { invoiceId: 'i1', type: 'Income', status: 'Paid', amount: 40, exchangeRate: 300 },
        { projectId: 'p3', type: 'Income', status: 'Paid', amount: 20, exchangeRate: 1 },
      ],
    );
    expect(Object.fromEntries(money)).toEqual({ p1: 12000, p2: 50, p3: 20 });
  });
});
