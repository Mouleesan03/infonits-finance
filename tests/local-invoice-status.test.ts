import { describe, expect, it } from 'vitest';
import {
  automaticInvoiceStatus,
  invoicePaymentsById,
  invoiceStatusOverride,
  resolveInvoiceStatus,
} from '@/lib/local-invoice-status';

const date = '2026-11-30';
const invoice = { status: 'Pending', dueDate: '2026-11-20', amount: 100, discount: 20 };

describe('invoice status', () => {
  it('keeps a manually selected status after restoring an overdue invoice from storage', () => {
    const updated = { ...invoice, statusOverride: invoiceStatusOverride('Sent') };
    expect(resolveInvoiceStatus(JSON.parse(JSON.stringify(updated)), date, 0)).toBe('Sent');
    expect(resolveInvoiceStatus(updated, date, 80)).toBe('Sent');
  });

  it('returns to due date and payment calculations in Auto mode', () => {
    const updated = { ...invoice, statusOverride: invoiceStatusOverride(automaticInvoiceStatus) };
    expect(resolveInvoiceStatus(updated, date, 0)).toBe('Overdue');
    expect(resolveInvoiceStatus(updated, date, 40)).toBe('Partial');
    expect(resolveInvoiceStatus(updated, date, 80)).toBe('Paid');
    expect(resolveInvoiceStatus({ ...updated, dueDate: '' }, date, 0)).toBe('Pending');
    expect(resolveInvoiceStatus({ ...updated, status: 'Paid' }, date, 0)).toBe('Paid');
  });

  it('counts only paid income linked to an invoice', () => {
    const payments = [
      { invoiceId: '1', type: 'Income', status: 'Paid', amount: 10 },
      { invoiceId: '1', type: 'Income', status: 'Paid', amount: 20 },
      { invoiceId: '1', type: 'Income', status: 'Pending', amount: 50 },
      { invoiceId: '1', type: 'Expense', status: 'Paid', amount: 60 },
      { type: 'Income', status: 'Paid', amount: 300 },
    ];
    expect([...invoicePaymentsById(payments)]).toEqual([['1', 30]]);
  });
});
