/**
 * Turns an AI quotation draft (from /api/quotation-draft) into the fields a
 * saved quotation needs: numbered line items, totals and a validity date.
 */

export type QuotationDraftItem = { title: string; description: string; amount: number };

export type QuotationDraft = {
  subject: string;
  summary: string;
  items: QuotationDraftItem[];
  discount: number;
  taxRate: number;
  validDays: number;
  terms: string;
};

export type QuotationFields = {
  subject: string;
  summary: string;
  items: Array<{
    id: string;
    projectId: string;
    title: string;
    description: string;
    amount: number;
  }>;
  amount: number;
  discount: number;
  taxRate: number;
  issueDate: string;
  dueDate: string;
  description: string;
  notes: string;
};

const round = (value: number) => Math.round(value * 100) / 100;

export function addDaysTo(date: string, days: number) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function quotationFromDraft(
  draft: QuotationDraft,
  options: { issueDate: string; projectId?: string; makeId?: () => string },
): QuotationFields {
  const makeId = options.makeId ?? (() => crypto.randomUUID());
  const items = draft.items
    .filter((item) => item.title.trim() && Number.isFinite(item.amount) && item.amount >= 0)
    .map((item, index) => ({
      id: index === 0 ? 'line-1' : makeId(),
      projectId: index === 0 ? (options.projectId ?? '') : '',
      title: item.title.trim(),
      description: item.description.trim(),
      amount: round(item.amount),
    }));
  if (!items.length) throw new Error('The draft has no priced items.');
  const amount = round(items.reduce((sum, item) => sum + item.amount, 0));
  return {
    subject: draft.subject.trim(),
    summary: draft.summary.trim(),
    items,
    amount,
    // A discount can never exceed what is being quoted.
    discount: Math.min(amount, Math.max(0, round(draft.discount || 0))),
    taxRate: Math.min(100, Math.max(0, draft.taxRate || 0)),
    issueDate: options.issueDate,
    dueDate: addDaysTo(options.issueDate, Math.min(90, Math.max(7, draft.validDays || 30))),
    description: items[0].description,
    notes: draft.terms.trim(),
  };
}
