import { describe, expect, it } from 'vitest';
import {
  costDraftsFrom,
  emptyProjectDraft,
  entryDraftsFrom,
  parseProjectDraft,
} from '@/components/project-sheet';
import {
  chargedInvoiceRows,
  cleanCosts,
  knownSuppliers,
  paidParts,
  supplierMoney,
  supplierMonths,
  supplierSummaries,
} from '@/lib/project-costs';
import { lineQuantity, projectInvoiceRows } from '@/lib/invoice-lines';

const printLine = {
  id: 'p1',
  item: '12 x 18 print',
  supplier: 'ABC Printers',
  kind: 'Printer' as const,
  outside: true,
  qty: '3',
  cost: '350',
  payments: [],
  charged: '500',
};

describe('unit prices on outside work', () => {
  it('saves per-unit prices as totals with the quantity', () => {
    const result = parseProjectDraft(
      { ...emptyProjectDraft, project: 'Posters', value: '1500', costs: [printLine] },
      '2026-12-04',
    );
    if (!('values' in result)) throw new Error(result.error);
    expect(result.values.costs?.[0]).toMatchObject({ qty: 3, cost: 1050, charged: 1500 });
    expect(result.values.workDue).toBe(1050);
  });

  it('shows per-unit prices again when the project is edited', () => {
    const [line] = costDraftsFrom(
      cleanCosts([{ ...printLine, qty: 3, cost: 1050, charged: 1500 }]),
    );
    expect(line).toMatchObject({ qty: '3', cost: '350', charged: '500' });
  });

  it('rejects a quantity of zero', () => {
    expect(
      parseProjectDraft(
        {
          ...emptyProjectDraft,
          project: 'Posters',
          value: '1',
          costs: [{ ...printLine, qty: '0' }],
        },
        '2026-12-04',
      ),
    ).toEqual({ error: 'Quantity must be more than zero.' });
  });
});

describe('projects priced by item', () => {
  const own = (id: string, item: string, charged: string, qty: string) => ({
    ...printLine,
    id,
    item,
    outside: false,
    supplier: '',
    cost: '',
    charged,
    qty,
  });

  it('makes the project amount the total of unit price × qty', () => {
    const result = parseProjectDraft(
      {
        ...emptyProjectDraft,
        project: 'Photo frames',
        value: '',
        costs: [
          own('a', 'Photo Frame Edit', '285', '1026'),
          own('b', 'Photo Frame Print 12x8', '290', '1025'),
          { ...printLine, id: 'c', item: 'Photo Frame Print 12x18', charged: '500', qty: '9' },
        ],
      },
      '2026-12-05',
    );
    if (!('values' in result)) throw new Error(result.error);
    expect(result.values.value).toBe(292410 + 297250 + 4500);
    // Only the printed item has a supplier cost: 9 × 350.
    expect(result.values.workDue).toBe(3150);
    const rows = projectInvoiceRows({ id: 'x', ...result.values });
    expect(rows.map((row) => [row.title, row.unitPrice, row.quantity, row.amount])).toEqual([
      ['Photo Frame Edit', '285', '1026', '292410'],
      ['Photo Frame Print 12x8', '290', '1025', '297250'],
      ['Photo Frame Print 12x18', '500', '9', '4500'],
    ]);
  });

  it('ignores supplier fields on items you do yourself', () => {
    const result = parseProjectDraft(
      {
        ...emptyProjectDraft,
        project: 'Edit',
        costs: [{ ...own('a', 'Edit', '100', '2'), supplier: 'Old', cost: '40' }],
      },
      '2026-12-05',
    );
    if (!('values' in result)) throw new Error(result.error);
    expect(result.values.costs?.[0]).toMatchObject({ supplier: '', cost: 0, charged: 200 });
    expect(result.values.workDue).toBe(0);
  });

  it('keeps the old project amount as an item when editing', () => {
    const lines = costDraftsFrom(
      cleanCosts([{ ...printLine, qty: 3, cost: 1050, charged: 1500 }]),
      { value: 5000, title: 'Launch' },
    );
    expect(lines.map((line) => [line.item, line.charged, line.outside])).toEqual([
      ['Launch', '3500', false],
      ['12 x 18 print', '500', true],
    ]);
  });
});

describe('invoice rows from a project', () => {
  const costs = cleanCosts([
    {
      id: 'p1',
      item: '12 x 18 print',
      supplier: 'ABC',
      kind: 'Printer',
      qty: 3,
      cost: 1050,
      paid: 0,
      charged: 1500,
    },
    { id: 'p2', item: 'Delivery', supplier: 'Kumar', kind: 'Person', cost: 400, paid: 0 },
  ]);

  it('lists only lines with a client price, never the supplier price', () => {
    expect(chargedInvoiceRows(costs)).toEqual([
      { id: 'p1', title: '12 x 18 print', quantity: 3, unitPrice: 500, amount: 1500 },
    ]);
  });

  it('keeps the rest of the project amount as its own row', () => {
    const rows = projectInvoiceRows({
      id: 'x',
      project: 'Launch',
      value: 5000,
      note: 'Design',
      costs,
    });
    expect(rows.map((row) => [row.title, row.amount, row.quantity, row.unitPrice])).toEqual([
      ['', '3500', undefined, undefined],
      ['12 x 18 print', '1500', '3', '500'],
    ]);
    const prices = rows.flatMap((row) => [row.amount, row.unitPrice]);
    expect(prices).not.toContain('350');
    expect(prices).not.toContain('1050');
  });

  it('uses the item row alone when it covers the whole amount', () => {
    const rows = projectInvoiceRows({
      id: 'x',
      project: 'Posters',
      value: 1500,
      note: 'A3',
      costs,
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      title: '12 x 18 print',
      quantity: '3',
      unitPrice: '500',
      description: 'A3',
    });
  });

  it('works out a row amount from quantity and unit price', () => {
    expect(lineQuantity('3', '500')).toEqual({ quantity: 3, unitPrice: 500, amount: 1500 });
    expect(lineQuantity('', '500')).toBeNull();
    expect(lineQuantity('0', '500')).toBeNull();
  });
});

describe('supplier orders by month', () => {
  const line = (id: string, cost: number, paid: number, qty = 1) => ({
    id,
    item: 'Print',
    supplier: 'KRS',
    kind: 'Printer' as const,
    qty,
    cost,
    paid,
  });
  const projects = [
    { createdAt: '2026-12-02', exchangeRate: 1, costs: [line('a', 3150, 0, 9)] },
    { createdAt: '2026-12-04', exchangeRate: 1, costs: [line('b', 1000, 1000)] },
    { createdAt: '2026-11-20', exchangeRate: 1, costs: [line('c', 500, 200)] },
    // Your own items never count as supplier orders.
    {
      createdAt: '2026-12-04',
      exchangeRate: 1,
      costs: [
        {
          id: 'd',
          item: 'Edit',
          supplier: '',
          kind: 'Person' as const,
          cost: 0,
          paid: 0,
          charged: 900,
        },
      ],
    },
  ];

  it('counts this month’s orders and what is still owed', () => {
    expect(knownSuppliers(projects, '2026-12')).toEqual([
      { name: 'KRS', kind: 'Printer', orders: 3, monthOrders: 2, monthCost: 4150, due: 3450 },
    ]);
  });

  it('groups one supplier’s orders by month, newest first', () => {
    const [krs] = supplierSummaries(
      projects.map((project, index) => ({
        ...project,
        id: `p${index}`,
        project: 'Job',
        clientId: '',
        currency: 'LKR',
        value: 0,
      })),
    );
    expect(supplierMonths(krs.jobs)).toEqual([
      { month: '2026-12', orders: 2, qty: 10, cost: 4150, paid: 1000, due: 3150 },
      { month: '2026-11', orders: 1, qty: 1, cost: 500, paid: 200, due: 300 },
    ]);
  });
});

describe('advances and payments recorded one by one', () => {
  it('adds up each advance and each payment with its day', () => {
    const result = parseProjectDraft(
      {
        ...emptyProjectDraft,
        project: 'Fleet system',
        value: '5000',
        advances: [
          { id: 'a2', date: '2026-11-20', amount: '1000' },
          { id: 'a1', date: '2026-10-07', amount: '2000' },
          { id: 'a3', date: '2026-12-01', amount: '' },
        ],
        costs: [
          {
            ...printLine,
            qty: '',
            cost: '1800',
            charged: '5000',
            payments: [
              { id: 'p1', date: '2026-10-10', amount: '1000' },
              { id: 'p2', date: '2026-11-25', amount: '360' },
            ],
          },
        ],
      },
      '2026-10-07',
    );
    if (!('values' in result)) throw new Error(result.error);
    expect(result.values.advance).toBe(3000);
    expect(result.values.advances?.map((entry) => entry.date)).toEqual([
      '2026-10-07',
      '2026-11-20',
    ]);
    expect(result.values.costs?.[0]).toMatchObject({ paid: 1360, paidOn: '2026-11-25' });
    expect(result.values.workPaid).toBe(1360);
    expect(result.values.workDue).toBe(440);
  });

  it('needs a date for each amount', () => {
    const result = parseProjectDraft(
      {
        ...emptyProjectDraft,
        project: 'Fleet system',
        value: '5000',
        advances: [{ id: 'a1', date: '', amount: '2000' }],
      },
      '2026-10-07',
    );
    expect(result).toEqual({ error: 'Add the date of each advance.' });
  });

  it('opens an older single figure as one dated entry', () => {
    expect(entryDraftsFrom(undefined, 3000, '2026-10-07')).toMatchObject([
      { date: '2026-10-07', amount: '3000' },
    ]);
    expect(entryDraftsFrom(undefined, 0, '2026-10-07')).toEqual([]);
  });

  it('keeps payments when reading costs and splits them by day', () => {
    const [line] = cleanCosts([
      {
        id: 'c1',
        item: 'Build',
        supplier: 'Jhon',
        kind: 'Worker',
        cost: 1800,
        paid: 5,
        payments: [
          { id: 'b', date: '2026-11-25', amount: 360 },
          { id: 'a', date: '2026-10-10', amount: 1000 },
        ],
      },
    ])!;
    expect(line).toMatchObject({ kind: 'Worker', paid: 1360, paidOn: '2026-11-25' });
    const [money] = supplierMoney(
      [
        {
          id: 'x',
          project: 'Fleet',
          clientId: '',
          currency: 'AUD',
          exchangeRate: 219,
          createdAt: '2026-10-07',
          costs: [line],
          workDue: 440,
          workPaid: 1360,
        },
      ],
      '2026-12-07',
    );
    expect(paidParts(money).map(({ date, amount }) => [date, amount])).toEqual([
      ['2026-10-10', 1000],
      ['2026-11-25', 360],
    ]);
  });
});
