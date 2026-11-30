export const invoiceStatuses = ['Pending', 'Sent', 'Partial', 'Paid', 'Overdue'] as const;
type InvoiceStatus = (typeof invoiceStatuses)[number];
export const automaticInvoiceStatus = 'automatic';

type InvoiceStatusData = {
  status: string;
  statusOverride?: InvoiceStatus;
  dueDate: string;
  amount: number;
  taxRate?: number;
  discount?: number;
  advance?: number;
};

export function invoiceTotal(
  item: Pick<InvoiceStatusData, 'amount' | 'taxRate' | 'discount' | 'advance'>,
) {
  return Math.max(
    0,
    item.amount +
      item.amount * ((item.taxRate ?? 0) / 100) -
      (item.discount ?? 0) -
      (item.advance ?? 0),
  );
}

export function resolveInvoiceStatus(item: InvoiceStatusData, date: string, paid: number) {
  if (item.statusOverride && invoiceStatuses.includes(item.statusOverride))
    return item.statusOverride;
  if (paid > 0) return paid >= invoiceTotal(item) ? 'Paid' : 'Partial';
  if (item.status === 'Paid') return 'Paid';
  return item.dueDate && item.dueDate < date ? 'Overdue' : item.status;
}

export function invoiceStatusOverride(value: string): InvoiceStatus | undefined {
  return invoiceStatuses.find((status) => status === value);
}

export function invoicePaymentsById(
  payments: ReadonlyArray<{ invoiceId?: string; type: string; status: string; amount: number }>,
) {
  const totals = new Map<string, number>();
  for (const payment of payments) {
    if (payment.invoiceId && payment.type === 'Income' && payment.status === 'Paid') {
      totals.set(payment.invoiceId, (totals.get(payment.invoiceId) ?? 0) + payment.amount);
    }
  }
  return totals;
}
