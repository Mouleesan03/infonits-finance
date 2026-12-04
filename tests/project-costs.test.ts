import { describe, expect, it } from 'vitest';
import {
  cleanCosts,
  costTotals,
  knownSuppliers,
  supplierMoney,
  supplierSummaries,
} from '../lib/project-costs';
import { invoiceReminderMessage } from '../lib/invoice-reminder';

const base = {
  clientId: 'c1',
  currency: 'LKR',
  exchangeRate: 1,
  value: 0,
  discount: 0,
  createdAt: '2026-12-01',
};

describe('project costs', () => {
  it('works out the commission on a printing job', () => {
    const totals = costTotals([
      {
        id: 'a',
        item: 'Printing',
        supplier: 'ABC Printers',
        kind: 'Printer',
        cost: 100,
        paid: 40,
        charged: 150,
      },
    ]);
    expect(totals).toEqual({ cost: 100, paid: 40, due: 60, charged: 150, commission: 50 });
  });

  it('cleans stored lines and drops empty ones', () => {
    expect(
      cleanCosts([
        { id: 'a', item: ' Printing ', supplier: 'ABC', kind: 'Printer', cost: '100', paid: 500 },
        { id: 'b', item: '', supplier: '', cost: 0 },
        { item: 'Design', supplier: 'Nimal', kind: 'Alien', cost: 20, charged: 0 },
      ]),
    ).toEqual([
      { id: 'a', item: 'Printing', supplier: 'ABC', kind: 'Printer', cost: 100, paid: 100 },
      { id: 'cost-2', item: 'Design', supplier: 'Nimal', kind: 'Company', cost: 20, paid: 0 },
    ]);
    expect(cleanCosts(undefined)).toBeUndefined();
    expect(cleanCosts([])).toBeUndefined();
  });

  it('groups jobs by supplier in LKR', () => {
    const summaries = supplierSummaries([
      {
        ...base,
        id: 'p1',
        project: 'Cards',
        costs: [
          {
            id: 'a',
            item: 'Printing',
            supplier: 'ABC Printers',
            kind: 'Printer',
            cost: 100,
            paid: 100,
            charged: 150,
          },
        ],
      },
      {
        ...base,
        id: 'p2',
        project: 'Banner',
        currency: 'USD',
        exchangeRate: 300,
        createdAt: '2026-12-03',
        costs: [
          {
            id: 'b',
            item: 'Banner print',
            supplier: 'abc printers',
            kind: 'Printer',
            cost: 2,
            paid: 0,
          },
          {
            id: 'c',
            item: 'Design',
            supplier: 'Nimal',
            kind: 'Person',
            cost: 1,
            paid: 0,
            charged: 3,
          },
        ],
      },
    ]);
    expect(summaries.map((item) => item.name)).toEqual(['ABC Printers', 'Nimal']);
    expect(summaries[0]).toMatchObject({
      cost: 700,
      paid: 100,
      due: 600,
      charged: 150,
      commission: 50,
    });
    expect(summaries[0].jobs.map((job) => job.projectId)).toEqual(['p2', 'p1']);
    expect(summaries[1]).toMatchObject({ cost: 300, due: 300, charged: 900, commission: 600 });
    expect(knownSuppliers([{ costs: summaries.length ? undefined : [] }])).toEqual([]);
  });
});

describe('supplierMoney', () => {
  const project = {
    id: 'p1',
    project: 'Brochure',
    clientId: 'c1',
    currency: 'LKR',
    exchangeRate: 1,
    createdAt: '2026-11-03',
    workDue: 0,
    workPaid: 0,
  };

  it('gives one entry per line, dated the day it was paid', () => {
    const lines = supplierMoney(
      [
        {
          ...project,
          costs: [
            {
              id: 'a',
              item: 'Print',
              supplier: 'ABC',
              kind: 'Printer',
              cost: 100,
              paid: 40,
              charged: 150,
              paidOn: '2026-12-01',
            },
            { id: 'b', item: 'Design', supplier: 'Nimal', kind: 'Person', cost: 50, paid: 0 },
          ],
        },
      ],
      '2026-12-04',
    );
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({ supplier: 'ABC', paid: 40, due: 60, paidOn: '2026-12-01' });
    // Never paid: falls back to the project's start.
    expect(lines[1]).toMatchObject({ supplier: 'Nimal', paid: 0, due: 50, paidOn: '2026-11-03' });
  });

  it('keeps a single work figure when a project has no lines', () => {
    const lines = supplierMoney([{ ...project, workDue: 30, workPaid: 20 }], '2026-12-04');
    expect(lines).toEqual([
      expect.objectContaining({ kind: 'Team', paid: 20, due: 30, paidOn: '2026-11-03' }),
    ]);
    expect(supplierMoney([project], '2026-12-04')).toEqual([]);
  });
});

describe('invoiceReminderMessage', () => {
  it('says how late an invoice is', () => {
    const text = invoiceReminderMessage({
      name: 'Kasun',
      number: 'INV-7',
      currency: 'LKR',
      balance: 25000,
      dueDate: '2026-12-01',
      today: '2026-12-04',
    });
    expect(text).toContain('Hello Kasun');
    expect(text).toContain('INV-7');
    expect(text).toContain('3 days ago');
  });
});
