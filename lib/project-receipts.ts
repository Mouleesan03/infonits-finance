import { invoiceProjectShares, type InvoiceLine } from './invoice-lines';
import { invoiceTotal } from './local-invoice-status';
import type { MoneyEntry } from './project-costs';

/** One payment from a client that reached the business, in the project's own currency. */
export type ProjectReceipt = {
  id: string;
  projectId: string;
  date: string;
  amount: number;
  note: string;
};

export type ReceiptProject = {
  id: string;
  value: number;
  discount?: number;
  advance: number;
  advances?: MoneyEntry[];
  exchangeRate: number;
  recurring?: boolean;
  status: string;
  startMonth?: string;
  createdAt?: string;
  endDate?: string;
  completedMonth?: string;
};

type ReceiptInvoice = {
  id: string;
  kind: string;
  status: string;
  amount: number;
  taxRate?: number;
  discount?: number;
  advance?: number;
  exchangeRate: number;
  projectId: string;
  items?: InvoiceLine[];
};

type ReceiptPayment = {
  invoiceId?: string;
  projectId?: string;
  type: string;
  status: string;
  amount: number;
  exchangeRate: number;
};

const round = (value: number) => Math.round(value * 100) / 100;

/** Money (LKR) a project already got that the finance tracker counts on its own. */
export type CountedMoney = {
  /** Through invoices: linked payments, or a Paid invoice's total. */
  invoices: number;
  /** Paid income recorded by hand against the project, such as an advance. */
  manual: number;
};

/**
 * Money each project already got through invoices or hand-recorded income.
 * Invoices must carry the status the page shows (a Paid override included).
 */
export function invoiceMoneyByProject(
  documents: readonly ReceiptInvoice[],
  payments: readonly ReceiptPayment[],
) {
  const byProject = new Map<string, CountedMoney>();
  const add = (projectId: string, key: keyof CountedMoney, value: number) => {
    const counted = byProject.get(projectId) ?? { invoices: 0, manual: 0 };
    counted[key] += value;
    byProject.set(projectId, counted);
  };
  const linked = new Map<string, number>();
  for (const payment of payments) {
    if (payment.type !== 'Income' || payment.status !== 'Paid') continue;
    const value = payment.amount * (payment.exchangeRate || 1);
    if (payment.invoiceId)
      linked.set(payment.invoiceId, (linked.get(payment.invoiceId) ?? 0) + value);
    else if (payment.projectId) add(payment.projectId, 'manual', value);
  }
  for (const invoice of documents) {
    if (invoice.kind !== 'Invoice') continue;
    const received =
      linked.get(invoice.id) ??
      (invoice.status === 'Paid' ? invoiceTotal(invoice) * (invoice.exchangeRate || 1) : 0);
    if (!received) continue;
    for (const [projectId, share] of invoiceProjectShares(invoice)) {
      add(projectId, 'invoices', received * share);
    }
  }
  return byProject;
}

/** The day a fully paid project's last money is counted. */
export function paidInFullDate(project: ReceiptProject, today: string) {
  if (project.endDate && project.endDate <= today) return project.endDate;
  if (project.completedMonth) return `${project.completedMonth}-01`;
  return today;
}

/**
 * Client money a project brought in that the tracker does not already count.
 * Advances count on the day they were recorded. Invoices bill what is left after the advance,
 * so a project marked Paid also counts the value its advances and paid invoices do not cover,
 * on the day it was completed. Income recorded by hand against the project is taken off the
 * advances first. Recurring projects only count their advances; their monthly money comes
 * through invoices.
 */
export function projectReceipts(
  project: ReceiptProject,
  counted: CountedMoney | undefined,
  today: string,
): ProjectReceipt[] {
  const rate = project.exchangeRate || 1;
  const start = project.createdAt?.slice(0, 10) || `${project.startMonth ?? today.slice(0, 7)}-01`;
  const advances: { id: string; date: string; amount: number; note: string }[] = project.advances
    ?.length
    ? project.advances
        .filter((entry) => entry.amount > 0)
        .map((entry) => ({
          id: entry.id,
          date: entry.date || start,
          amount: entry.amount,
          note: entry.note || 'Advance',
        }))
        .toSorted((a, b) => a.date.localeCompare(b.date))
    : project.advance > 0
      ? [{ id: 'advance', date: start, amount: project.advance, note: 'Advance' }]
      : [];
  const advanceTotal = advances.reduce((sum, entry) => sum + entry.amount, 0);
  const net = Math.max(0, project.value - (project.discount ?? 0));
  const invoiced = (counted?.invoices ?? 0) / rate;
  const list = [...advances];
  const rest = net - advanceTotal - invoiced;
  if (!project.recurring && project.status === 'Paid' && rest > 0.005) {
    list.push({
      id: 'paid-in-full',
      date: paidInFullDate(project, today),
      amount: rest,
      note: 'Paid in full',
    });
  }
  // Income already recorded by hand comes off the oldest receipts first.
  let manual = (counted?.manual ?? 0) / rate;
  const receipts: ProjectReceipt[] = [];
  for (const entry of list) {
    const taken = Math.min(entry.amount, Math.max(0, manual));
    manual -= taken;
    const amount = round(entry.amount - taken);
    if (amount <= 0) continue;
    receipts.push({
      id: `${project.id}-${entry.id}`,
      projectId: project.id,
      date: entry.date,
      amount,
      note: entry.note,
    });
  }
  return receipts;
}
