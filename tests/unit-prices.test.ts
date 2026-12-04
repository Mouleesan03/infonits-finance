import { describe, expect, it } from 'vitest';
import { costDraftsFrom, emptyProjectDraft, parseProjectDraft } from '@/components/project-sheet';
import { chargedInvoiceRows, cleanCosts } from '@/lib/project-costs';
import { lineQuantity, projectInvoiceRows } from '@/lib/invoice-lines';

const printLine = {
  id: 'p1',
  item: '12 x 18 print',
  supplier: 'ABC Printers',
  kind: 'Printer' as const,
  qty: '3',
  cost: '350',
  paid: '',
  charged: '500',
  paidOn: '',
  paidBefore: 0,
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
