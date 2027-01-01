import { invoiceTotal } from './local-invoice-status';
import { paidInFullDate, type ReceiptProject } from './project-receipts';

export const paidInvoiceNote = 'Paid in full. No balance is due.';

type PaidInvoiceFields = {
  status: string;
  statusOverride?: string;
  paidDate?: string;
};

/** What the client pays in all: after tax and discount, with any advance still included. */
export function invoiceFullTotal(
  item: Pick<Parameters<typeof invoiceTotal>[0], 'amount' | 'taxRate' | 'discount'>,
) {
  return invoiceTotal({ amount: item.amount, taxRate: item.taxRate, discount: item.discount });
}

/**
 * The status fields to save for the "Already paid in full" choice. Unticking it on a paid
 * invoice puts it back to waiting; any other status is left as it was.
 */
export function paidInvoiceFields<T extends PaidInvoiceFields>(
  current: T,
  paid: boolean,
  paidDate: string,
): T {
  const wasPaid = current.status === 'Paid' || current.statusOverride === 'Paid';
  if (paid) return { ...current, status: 'Paid', statusOverride: undefined, paidDate };
  return wasPaid
    ? { ...current, status: 'Pending', statusOverride: undefined, paidDate: undefined }
    : { ...current, paidDate: undefined };
}

/**
 * The payment date to suggest for a project's paid invoice: the last advance when advances
 * cover everything, the day Finance already counts the money when the project is marked Paid
 * (so past months do not change), otherwise today.
 */
export function suggestedPaidDate(project: ReceiptProject, today: string) {
  const net = Math.max(0, project.value - (project.discount ?? 0));
  const lastAdvance = (project.advances ?? [])
    .filter((entry) => entry.amount > 0 && entry.date && entry.date <= today)
    .reduce((latest, entry) => (entry.date > latest ? entry.date : latest), '');
  if (lastAdvance && project.advance >= net) return lastAdvance;
  return project.status === 'Paid' ? paidInFullDate(project, today) : today;
}
