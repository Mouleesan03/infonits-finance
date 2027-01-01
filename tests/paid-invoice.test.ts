import { describe, expect, it } from 'vitest';
import { invoiceFullTotal, paidInvoiceFields, suggestedPaidDate } from '@/lib/paid-invoice';
import { invoiceMoneyByProject, projectReceipts } from '@/lib/project-receipts';
import { resolveInvoiceStatus } from '@/lib/local-invoice-status';

const today = '2027-01-02';
const project = {
  id: 'p1',
  value: 100000,
  discount: 10000,
  advance: 40000,
  exchangeRate: 1,
  status: 'Paid',
  startMonth: '2026-11',
  endDate: '2026-12-20',
};
const invoice = {
  id: 'i1',
  kind: 'Invoice',
  projectId: 'p1',
  amount: 100000,
  discount: 10000,
  advance: 40000,
  exchangeRate: 1,
  status: 'Pending',
  statusOverride: undefined,
  paidDate: undefined as string | undefined,
  dueDate: '2026-12-01',
};

describe('paid invoice', () => {
  it('prints everything the client paid, advance included', () => {
    expect(invoiceFullTotal(invoice)).toBe(90000);
  });

  it('marks an overdue invoice paid, and back to waiting when unticked', () => {
    const paid = paidInvoiceFields(invoice, true, '2026-12-20');
    expect(resolveInvoiceStatus(paid, today, 0)).toBe('Paid');
    expect(paid.paidDate).toBe('2026-12-20');
    const undone = paidInvoiceFields(paid, false, '2026-12-20');
    expect(undone).toMatchObject({ status: 'Pending', paidDate: undefined });
  });

  it('keeps a status chosen by hand when the invoice was never paid', () => {
    const sent = { ...invoice, statusOverride: 'Sent' };
    expect(paidInvoiceFields(sent, false, today).statusOverride).toBe('Sent');
  });

  it('never counts the project money twice', () => {
    const paid = paidInvoiceFields(invoice, true, '2026-12-20');
    const money = invoiceMoneyByProject([paid], []).get('p1');
    const onProject = projectReceipts(project, money, today).reduce((sum, r) => sum + r.amount, 0);
    expect((money?.invoices ?? 0) + onProject).toBe(90000);
  });

  it('suggests the day the money is already counted on', () => {
    expect(suggestedPaidDate(project, today)).toBe('2026-12-20');
    expect(suggestedPaidDate({ ...project, status: 'Pending' }, today)).toBe(today);
    const advances = [
      { id: 'a', date: '2026-11-05', amount: 40000 },
      { id: 'b', date: '2026-12-11', amount: 50000 },
    ];
    expect(suggestedPaidDate({ ...project, advance: 90000, advances }, today)).toBe('2026-12-11');
  });
});
