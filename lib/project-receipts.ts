import { invoiceProjectShares, type InvoiceLine } from './invoice-lines';
import type { MoneyEntry } from './project-costs';

/** One payment from a client that reached the business, in the project's own currency. */
export type ProjectReceipt = {
  id: string;
  projectId: string;
  date: string;
  amount: number;
  note: string;
};

type ReceiptProject = {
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

/**
 * Money (LKR) each project already got that the finance tracker counts on its own: paid income
 * linked to an invoice, a Paid invoice with no linked payment, or paid income recorded by hand
 * against the project.
 */
export function invoiceMoneyByProject(
  documents: readonly ReceiptInvoice[],
  payments: readonly ReceiptPayment[],
) {
  const linked = new Map<string, number>();
  const byProject = new Map<string, number>();
  for (const payment of payments) {
    if (payment.type !== 'Income' || payment.status !== 'Paid') continue;
    if (!payment.invoiceId) {
      if (payment.projectId)
        byProject.set(
          payment.projectId,
          (byProject.get(payment.projectId) ?? 0) + payment.amount * (payment.exchangeRate || 1),
        );
      continue;
    }
    linked.set(
      payment.invoiceId,
      (linked.get(payment.invoiceId) ?? 0) + payment.amount * (payment.exchangeRate || 1),
    );
  }
  for (const invoice of documents) {
    if (invoice.kind !== 'Invoice') continue;
    const received =
      linked.get(invoice.id) ??
      (invoice.status === 'Paid' ? invoice.amount * (invoice.exchangeRate || 1) : 0);
    if (!received) continue;
    for (const [projectId, share] of invoiceProjectShares(invoice)) {
      byProject.set(projectId, (byProject.get(projectId) ?? 0) + received * share);
    }
  }
  return byProject;
}

/** The day a fully paid project's last money is counted. */
function paidInFullDate(project: ReceiptProject, today: string) {
  if (project.endDate && project.endDate <= today) return project.endDate;
  if (project.completedMonth) return `${project.completedMonth}-01`;
  return today;
}

/**
 * Client money a project brought in that invoices have not already counted.
 * Advances count on the day they were recorded. A project marked Paid has received its whole
 * value, so whatever is left after the advances counts on the day it was completed.
 * Recurring projects only count their advances; their monthly money comes through invoices.
 */
export function projectReceipts(
  project: ReceiptProject,
  invoiceMoneyLkr: number,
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
  const list = [...advances];
  if (!project.recurring && project.status === 'Paid' && net > advanceTotal + 0.005) {
    list.push({
      id: 'paid-in-full',
      date: paidInFullDate(project, today),
      amount: net - advanceTotal,
      note: 'Paid in full',
    });
  }
  // Invoice money is already counted elsewhere, so take it off the oldest receipts first.
  let counted = invoiceMoneyLkr / rate;
  const receipts: ProjectReceipt[] = [];
  for (const entry of list) {
    const taken = Math.min(entry.amount, Math.max(0, counted));
    counted -= taken;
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
