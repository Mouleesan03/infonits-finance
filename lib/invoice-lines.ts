import { chargedInvoiceRows, type ProjectCost } from './project-costs';

/** One row on an invoice. An invoice with several projects has one line per project. */
export type InvoiceLine = {
  id: string;
  projectId: string;
  /** Shown as the row title; falls back to the project name. */
  title?: string;
  description: string;
  amount: number;
  /** Optional: how many, shown with the unit price. amount = quantity × unitPrice. */
  quantity?: number;
  /** Optional: the client's price for one, in the invoice currency. */
  unitPrice?: number;
};

/**
 * How an invoice's money splits across projects, as [projectId, share] pairs whose
 * shares add up to 1. A single-project invoice gives its whole amount to that project.
 */
export function invoiceProjectShares(invoice: {
  projectId: string;
  items?: InvoiceLine[];
}): Array<[string, number]> {
  const lines = (invoice.items ?? []).filter((line) => line.amount > 0);
  const total = lines.reduce((sum, line) => sum + line.amount, 0);
  if (lines.length < 2 || total <= 0) return invoice.projectId ? [[invoice.projectId, 1]] : [];
  const shares = new Map<string, number>();
  for (const line of lines) {
    if (!line.projectId) continue;
    shares.set(line.projectId, (shares.get(line.projectId) ?? 0) + line.amount / total);
  }
  return [...shares];
}

/** Every project an invoice covers, primary first. */
export function invoiceProjectIds(invoice: { projectId: string; items?: InvoiceLine[] }) {
  const ids = [invoice.projectId, ...(invoice.items ?? []).map((line) => line.projectId)];
  return [...new Set(ids.filter(Boolean))];
}

/** An invoice row while typing; numbers stay as text. */
export type InvoiceDraftLine = {
  id: string;
  projectId: string;
  title?: string;
  description: string;
  amount: string;
  quantity?: string;
  unitPrice?: string;
};

const text = (value: number | undefined) => (value ? String(value) : '');

/**
 * The rows a project fills on an invoice. Outside work with a client price gets its own row
 * with quantity and the client's unit price; what is left of the project amount stays as one
 * row for the project. Supplier prices never appear.
 */
export function projectInvoiceRows(project: {
  id: string;
  project: string;
  value: number;
  note?: string;
  costs?: ProjectCost[];
}): InvoiceDraftLine[] {
  const priced = chargedInvoiceRows(project.costs);
  const pricedTotal = priced.reduce((sum, row) => sum + row.amount, 0);
  const rest = Math.round((project.value - pricedTotal) * 100) / 100;
  const rows: InvoiceDraftLine[] = priced.map((row) => ({
    id: crypto.randomUUID(),
    projectId: project.id,
    title: row.title,
    description: '',
    amount: text(row.amount),
    quantity: text(row.quantity),
    unitPrice: text(row.unitPrice),
  }));
  if (!rows.length || rest > 0)
    rows.unshift({
      id: crypto.randomUUID(),
      projectId: project.id,
      title: '',
      description: project.note ?? '',
      amount: text(rows.length ? rest : project.value),
    });
  else rows[0] = { ...rows[0], description: project.note ?? '' };
  return rows;
}

/** Quantity and unit price to save on a row, when both are given. */
export function lineQuantity(quantity: string | undefined, unitPrice: string | undefined) {
  const count = Number(quantity);
  const unit = Number(unitPrice);
  if (!quantity?.trim() || !unitPrice?.trim()) return null;
  if (!Number.isFinite(count) || count <= 0 || !Number.isFinite(unit) || unit < 0) return null;
  return { quantity: count, unitPrice: unit, amount: Math.round(count * unit * 100) / 100 };
}
