/** One row on an invoice. An invoice with several projects has one line per project. */
export type InvoiceLine = {
  id: string;
  projectId: string;
  /** Shown as the row title; falls back to the project name. */
  title?: string;
  description: string;
  amount: number;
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
