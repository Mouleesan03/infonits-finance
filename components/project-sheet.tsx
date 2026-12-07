'use client';

import { useId, useState } from 'react';
import {
  BriefcaseBusiness,
  Check,
  CircleDollarSign,
  Globe2,
  Layers3,
  MessagesSquare,
  Plus,
  RefreshCw,
  Repeat2,
  Trash2,
  Wallet,
} from 'lucide-react';
import { DescriptionAssistant } from './ui/description-assistant';
import { formatDate, formatMoney } from '@/lib/format';
import { workspaceToday } from '@/lib/workspace-date';
import {
  entriesTotal,
  isOutsideWork,
  perUnit,
  supplierKinds,
  type KnownSupplier,
  type MoneyEntry,
  type ProjectCost,
  type SupplierKind,
} from '@/lib/project-costs';
import { SupplierPicker } from './supplier-picker';

/** One dated amount while typing (an advance, or a payment to whoever does the work). */
export type EntryDraft = { id: string; date: string; amount: string };

export const newEntryDraft = (date: string, amount = ''): EntryDraft => ({
  id: crypto.randomUUID(),
  date,
  amount,
});

/** Dated amounts to edit; an older single figure comes in as one entry on `fallbackDate`. */
export function entryDraftsFrom(
  entries: MoneyEntry[] | undefined,
  total: number,
  fallbackDate: string,
): EntryDraft[] {
  if (entries?.length)
    return entries.map((entry) => ({
      id: entry.id,
      date: entry.date,
      amount: String(entry.amount),
    }));
  return total > 0 ? [newEntryDraft(fallbackDate, String(total))] : [];
}

/** Checks dated amounts; returns them oldest first, or the first problem. */
function parseEntries(
  drafts: EntryDraft[],
  what: string,
): { entries: MoneyEntry[] } | { error: string } {
  const entries: MoneyEntry[] = [];
  for (const draft of drafts) {
    if (draft.amount.trim() === '') continue;
    const value = Number(draft.amount);
    if (!Number.isFinite(value) || value < 0) return { error: `${what} must be zero or more.` };
    if (value === 0) continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.date))
      return { error: `Add the date of each ${what.toLowerCase()}.` };
    entries.push({ id: draft.id, date: draft.date, amount: Math.round(value * 100) / 100 });
  }
  return { entries: entries.toSorted((left, right) => left.date.localeCompare(right.date)) };
}

/** One priced item while typing; amounts stay as text. */
export type CostDraft = {
  id: string;
  item: string;
  /** A person, printer or company does it for you; else it is your own work. */
  outside: boolean;
  supplier: string;
  kind: SupplierKind;
  /** How many; empty means 1. */
  qty: string;
  /** What you pay them for one unit. */
  cost: string;
  /** Each payment to them with its day; the total is what is paid so far. */
  payments: EntryDraft[];
  /** What the client pays for one unit. */
  charged: string;
};

export const newCostDraft = (outside = false): CostDraft => ({
  id: crypto.randomUUID(),
  item: '',
  outside,
  supplier: '',
  kind: 'Printer',
  qty: '',
  cost: '',
  payments: [],
  charged: '',
});

/**
 * Items to edit. Older projects priced only their outside work, so the rest of the project
 * amount comes in as one item of your own, and the total stays the same.
 */
export function costDraftsFrom(
  costs: ProjectCost[] | undefined,
  project?: { value: number; title: string; start?: string },
): CostDraft[] {
  const text = (value: number | undefined) => (value ? String(value) : '');
  const lines = (costs ?? []).map((line) => ({
    id: line.id,
    item: line.item,
    outside: isOutsideWork(line),
    supplier: line.supplier,
    kind: line.kind,
    qty: line.qty && line.qty !== 1 ? String(line.qty) : '',
    cost: text(perUnit(line.cost, line.qty)),
    payments: entryDraftsFrom(line.payments, line.paid, line.paidOn ?? project?.start ?? ''),
    charged: text(line.charged ? perUnit(line.charged, line.qty) : 0),
  }));
  if (lines.length && project) {
    const priced = (costs ?? []).reduce((sum, line) => sum + (line.charged ?? 0), 0);
    const rest = Math.round((project.value - priced) * 100) / 100;
    if (rest > 0) lines.unshift({ ...newCostDraft(), item: project.title, charged: String(rest) });
  }
  return lines;
}

/** Form values for adding or editing a project. Numbers stay as text while typing. */
export type ProjectDraft = {
  project: string;
  clientId: string;
  phase: string;
  note: string;
  currency: string;
  exchangeRate: string;
  value: string;
  discount: string;
  advance: string;
  /** Each advance from the client with its day; when present, their total is the advance. */
  advances: EntryDraft[];
  workDue: string;
  workPaid: string;
  /** Priced items. When present they set the project amount, and outside ones the work cost. */
  costs: CostDraft[];
  recurring: boolean;
  /** YYYY-MM-DD; empty means the default start date. */
  startDate: string;
  /** YYYY-MM-DD deadline or planned finish; optional. */
  endDate: string;
};

/** Parsed, validated values ready to save on a project row. */
export type ProjectValues = {
  project: string;
  clientId: string;
  phase?: string;
  note: string;
  currency: string;
  exchangeRate: number;
  value: number;
  discount: number;
  advance: number;
  advances?: MoneyEntry[];
  workDue: number;
  workPaid: number;
  costs?: ProjectCost[];
  recurring: boolean;
  /** Start date (YYYY-MM-DD). */
  createdAt: string;
  startMonth: string;
  endDate?: string;
};

export const emptyProjectDraft: ProjectDraft = {
  project: '',
  clientId: '',
  phase: '',
  note: '',
  currency: 'LKR',
  exchangeRate: '1',
  value: '',
  discount: '',
  advance: '',
  advances: [],
  workDue: '',
  workPaid: '',
  costs: [],
  recurring: false,
  startDate: '',
  endDate: '',
};

type ClientOption = { id: string; name: string; company: string };

const templates = [
  {
    id: 'website',
    label: 'New website',
    icon: Globe2,
    project: 'Website Design & Development',
    note: 'Discovery, UI design, responsive WordPress development, testing and launch support.',
    recurring: false,
  },
  {
    id: 'maintenance',
    label: 'Website care',
    icon: RefreshCw,
    project: 'Website Maintenance & Support',
    note: 'Monthly WordPress updates, backups, uptime checks, security review and content support.',
    recurring: true,
  },
  {
    id: 'social',
    label: 'Social media',
    icon: MessagesSquare,
    project: 'Social Media Marketing',
    note: 'Monthly content planning, design, publishing coordination and performance reporting.',
    recurring: true,
  },
] as const;

const amount = (text: string) => (text.trim() === '' ? 0 : Number(text));

/** Checks the draft and returns the values to save, or the first problem to show. */
export function parseProjectDraft(
  draft: ProjectDraft,
  defaultStartDate: string,
): { values: ProjectValues } | { error: string } {
  const project = draft.project.trim();
  if (!project) return { error: 'Add a project name.' };
  const costs: ProjectCost[] = [];
  for (const line of draft.costs) {
    const item = line.item.trim();
    // Supplier fields only count while the item is marked as outside work.
    const supplier = line.outside ? line.supplier.trim() : '';
    const qty = line.qty.trim() === '' ? 1 : Number(line.qty);
    const unitCost = line.outside ? amount(line.cost) : 0;
    const parsedPayments = line.outside ? parseEntries(line.payments, 'Payment') : { entries: [] };
    if ('error' in parsedPayments) return parsedPayments;
    const payments = parsedPayments.entries;
    const paid = entriesTotal(payments);
    const unitCharged = amount(line.charged);
    if (!item && !supplier && !unitCost && !paid && !unitCharged) continue;
    if ([unitCost, paid, unitCharged].some((value) => !Number.isFinite(value) || value < 0))
      return { error: 'Item prices must be zero or more.' };
    if (!Number.isFinite(qty) || qty <= 0) return { error: 'Quantity must be more than zero.' };
    if (!item) return { error: 'Add what each item is.' };
    // Prices are typed for one unit and saved as totals, so every other total stays the same.
    const cost = Math.round(unitCost * qty * 100) / 100;
    const charged = Math.round(unitCharged * qty * 100) / 100;
    if (line.outside && !supplier) return { error: `Add who does "${item}".` };
    if (paid > cost) return { error: `Paid to ${supplier} cannot be more than their cost.` };
    costs.push({
      id: line.id,
      item,
      supplier,
      kind: line.kind,
      ...(qty !== 1 ? { qty } : {}),
      cost,
      paid,
      ...(charged ? { charged } : {}),
      ...(payments.length ? { paidOn: payments.at(-1)!.date, payments } : {}),
    });
  }
  // With items, the project amount is their total, so the invoice and the project agree.
  const itemsTotal =
    Math.round(costs.reduce((sum, line) => sum + (line.charged ?? 0), 0) * 100) / 100;
  if (costs.length && itemsTotal <= 0) return { error: 'Add the unit price for each item.' };
  if (!costs.length && draft.value.trim() === '') return { error: 'Add the project amount.' };
  const parsedAdvances = parseEntries(draft.advances, 'Advance');
  if ('error' in parsedAdvances) return parsedAdvances;
  const advances = parsedAdvances.entries;
  const numbers = {
    value: costs.length ? itemsTotal : amount(draft.value),
    discount: amount(draft.discount),
    advance: draft.advances.length ? entriesTotal(advances) : amount(draft.advance),
    workDue: amount(draft.workDue),
    workPaid: amount(draft.workPaid),
  };
  if (Object.values(numbers).some((value) => !Number.isFinite(value) || value < 0))
    return { error: 'Amounts must be zero or more.' };
  if (numbers.discount > numbers.value)
    return { error: 'The discount cannot be more than the project amount.' };
  const exchangeRate = draft.currency === 'LKR' ? 1 : Number(draft.exchangeRate);
  if (!Number.isFinite(exchangeRate) || exchangeRate <= 0)
    return { error: 'Add the exchange rate to LKR.' };
  const startDate = draft.startDate || defaultStartDate;
  if (draft.endDate && draft.endDate < startDate)
    return { error: 'The end date cannot be before the start date.' };
  const outside = costs.filter(isOutsideWork);
  if (outside.length) {
    // Outside work decides the work cost, so every total in the app stays in step.
    numbers.workPaid = outside.reduce((sum, line) => sum + line.paid, 0);
    numbers.workDue = outside.reduce((sum, line) => sum + line.cost - line.paid, 0);
  }
  return {
    values: {
      project,
      clientId: draft.clientId,
      phase: draft.phase.trim() || undefined,
      note: draft.note.trim(),
      currency: draft.currency,
      exchangeRate,
      ...numbers,
      costs: costs.length ? costs : undefined,
      advances: advances.length ? advances : undefined,
      recurring: draft.recurring,
      createdAt: startDate,
      startMonth: startDate.slice(0, 7),
      endDate: draft.endDate || undefined,
    },
  };
}

export function ProjectSheet({
  mode,
  draft,
  setDraft,
  clients,
  currencies,
  rates,
  defaultStartDate,
  invoiceReceivedLkr = 0,
  suppliers = [],
  onSubmit,
  onCancel,
}: {
  mode: 'add' | 'edit';
  draft: ProjectDraft;
  setDraft: (draft: ProjectDraft) => void;
  clients: ClientOption[];
  currencies: string[];
  rates: Record<string, number>;
  /** Start date used when the field is left empty (YYYY-MM-DD). */
  defaultStartDate: string;
  /** Edit only: money already received through paid invoices, in LKR. */
  invoiceReceivedLkr?: number;
  /** Suppliers used before, to pick from, with this month's orders. */
  suppliers?: KnownSupplier[];
  onSubmit: (values: ProjectValues) => void;
  onCancel: () => void;
}) {
  const id = useId();
  const [error, setError] = useState('');
  const set = (patch: Partial<ProjectDraft>) => {
    setError('');
    setDraft({ ...draft, ...patch });
  };
  const todayRate = (currency: string) => (currency === 'LKR' ? 1 : (rates[currency] ?? 1));
  const isForeign = draft.currency !== 'LKR';
  const rate = isForeign ? Number(draft.exchangeRate) || 0 : 1;
  const liveRate = todayRate(draft.currency);

  // Live summary, in the project's currency.
  const num = (text: string) => Math.max(0, amount(text) || 0);
  const count = (line: CostDraft) => num(line.qty) || 1;
  const sumEntries = (entries: EntryDraft[]) =>
    Math.round(entries.reduce((sum, entry) => sum + num(entry.amount), 0) * 100) / 100;
  const paidOf = (line: CostDraft) => sumEntries(line.payments);
  const todayIso = workspaceToday();
  const totalCost = (line: CostDraft) => (line.outside ? num(line.cost) * count(line) : 0);
  const totalCharged = (line: CostDraft) => num(line.charged) * count(line);
  const hasLines = draft.costs.length > 0;
  const itemsTotal =
    Math.round(draft.costs.reduce((sum, line) => sum + totalCharged(line), 0) * 100) / 100;
  const value = hasLines ? itemsTotal : num(draft.value);
  const discount = Math.min(value, Math.max(0, amount(draft.discount) || 0));
  const net = value - discount;
  const advance = draft.advances.length
    ? sumEntries(draft.advances)
    : Math.max(0, amount(draft.advance) || 0);
  const invoiced = rate > 0 ? invoiceReceivedLkr / rate : 0;
  const received = Math.max(advance, invoiced);
  const toCollect = Math.max(0, net - received);
  const outsideLines = draft.costs.filter((line) => line.outside);
  const hasOutside = outsideLines.length > 0;
  const lineCost = outsideLines.reduce((sum, line) => sum + totalCost(line), 0);
  const linePaid = outsideLines.reduce(
    (sum, line) => sum + Math.min(paidOf(line), totalCost(line)),
    0,
  );
  const commission = outsideLines.reduce(
    (sum, line) => (num(line.charged) ? sum + totalCharged(line) - totalCost(line) : sum),
    0,
  );
  const hasCharged = outsideLines.some((line) => num(line.charged) > 0);
  const workCost = hasOutside ? lineCost : num(draft.workDue) + num(draft.workPaid);
  const profit = net - workCost;
  const setLine = (lineId: string, patch: Partial<CostDraft>) =>
    set({ costs: draft.costs.map((line) => (line.id === lineId ? { ...line, ...patch } : line)) });
  const pickSupplier = (lineId: string, name: string, kind?: SupplierKind) =>
    setLine(lineId, kind ? { supplier: name, kind } : { supplier: name });
  const removeLine = (lineId: string) => {
    const rest = draft.costs.filter((line) => line.id !== lineId);
    // Without items the amount is typed again, so keep the total they made.
    set(rest.length ? { costs: rest } : { costs: [], value: itemsTotal ? String(itemsTotal) : '' });
  };
  /** Switches a project priced as one amount to items, keeping that amount as the first. */
  const startItems = (outside: boolean) => {
    const first = newCostDraft();
    first.item = draft.project.trim();
    first.charged = num(draft.value) ? draft.value : '';
    set({ costs: outside ? [first, newCostDraft(true)] : [first] });
  };
  const collected = net > 0 ? Math.min(100, Math.round((received / net) * 100)) : 0;
  const money = (n: number) => formatMoney(n, draft.currency);
  const lkr = (n: number) => formatMoney(n * rate);
  const client = clients.find((item) => item.id === draft.clientId);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const result = parseProjectDraft(draft, defaultStartDate);
    if ('error' in result) setError(result.error);
    else onSubmit(result.values);
  }

  return (
    <form className="ps-form" onSubmit={submit} noValidate>
      <div className="ps-body">
        <div className="ps-main">
          {mode === 'add' && (
            <div className="ps-quick" role="group" aria-label="Start from a template">
              <span>Quick start</span>
              {templates.map((template) => {
                const Icon = template.icon;
                const active = draft.project === template.project;
                return (
                  <button
                    type="button"
                    key={template.id}
                    className={active ? 'is-active' : ''}
                    aria-pressed={active}
                    onClick={() =>
                      set({
                        project: template.project,
                        note: template.note,
                        recurring: template.recurring,
                      })
                    }
                  >
                    <Icon size={14} /> {template.label}
                  </button>
                );
              })}
            </div>
          )}

          <section className="ps-card" aria-labelledby={`${id}-details`}>
            <header>
              <span className="ps-card-icon">
                <BriefcaseBusiness size={16} />
              </span>
              <div>
                <h3 id={`${id}-details`}>Project</h3>
                <p>Who it is for and what it covers.</p>
              </div>
            </header>
            <div className="ps-grid">
              <label className="ps-wide">
                <span>
                  Project name <em>*</em>
                </span>
                <input
                  autoFocus={mode === 'add'}
                  value={draft.project}
                  onChange={(event) => set({ project: event.target.value })}
                  placeholder="e.g. Website redesign"
                  aria-invalid={error === 'Add a project name.'}
                />
              </label>
              <label>
                <span>Client</span>
                <select
                  value={draft.clientId}
                  onChange={(event) => set({ clientId: event.target.value })}
                >
                  <option value="">No client</option>
                  {clients.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.company.trim() || item.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>
                  Phase <small>optional</small>
                </span>
                <div className="ps-input-icon">
                  <Layers3 size={15} aria-hidden="true" />
                  <input
                    value={draft.phase}
                    maxLength={40}
                    onChange={(event) => set({ phase: event.target.value })}
                    placeholder="e.g. Phase 1"
                  />
                </div>
              </label>

              <div className="ps-wide" role="radiogroup" aria-label="Billing type">
                <span className="ps-label">Billing</span>
                <div className="ps-segment">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={!draft.recurring}
                    className={!draft.recurring ? 'is-active' : ''}
                    onClick={() => set({ recurring: false })}
                  >
                    <CircleDollarSign size={16} />
                    <span>
                      <strong>One-time project</strong>
                      <small>Stays listed each month until fully paid</small>
                    </span>
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={draft.recurring}
                    className={draft.recurring ? 'is-active' : ''}
                    onClick={() => set({ recurring: true })}
                  >
                    <Repeat2 size={16} />
                    <span>
                      <strong>Monthly retainer</strong>
                      <small>Same amount is billed every month</small>
                    </span>
                  </button>
                </div>
              </div>

              <label>
                <span>Start date</span>
                <input
                  type="date"
                  value={draft.startDate || defaultStartDate}
                  onChange={(event) => set({ startDate: event.target.value })}
                />
              </label>
              <label>
                <span>
                  {draft.recurring ? 'End date' : 'Deadline'} <small>optional</small>
                </span>
                <input
                  type="date"
                  value={draft.endDate}
                  min={draft.startDate || defaultStartDate}
                  onChange={(event) => set({ endDate: event.target.value })}
                  aria-invalid={error === 'The end date cannot be before the start date.'}
                />
              </label>
              <p className="ps-hint-cell ps-wide">
                {draft.phase.trim()
                  ? 'Each phase is its own project with its own value, invoices and payments. Start and deadline show on the calendar.'
                  : 'Start and deadline show on the calendar. Big job in stages? Add each stage as a phase with the same project name.'}
              </p>

              <label className="ps-wide">
                <span>Description</span>
                <textarea
                  rows={3}
                  value={draft.note}
                  onChange={(event) => set({ note: event.target.value })}
                  placeholder="Scope, deliverables and anything the invoice should mention"
                />
                <DescriptionAssistant
                  value={draft.note}
                  context="project description for an invoice"
                  onChange={(note) => set({ note })}
                />
              </label>
            </div>
          </section>

          <section className="ps-card" aria-labelledby={`${id}-price`}>
            <header>
              <span className="ps-card-icon">
                <CircleDollarSign size={16} />
              </span>
              <div>
                <h3 id={`${id}-price`}>Items &amp; price</h3>
                <p>
                  {hasLines
                    ? 'Unit price × qty for each item. The project amount is their total, and the invoice lists the same items.'
                    : draft.recurring
                      ? 'Amount billed each month, or price it item by item.'
                      : 'Full value of the job, or price it item by item.'}
                </p>
              </div>
            </header>
            {hasLines && (
              <div className="ps-items">
                <div className="ps-item-labels" aria-hidden="true">
                  <span>Item</span>
                  <span>Unit price</span>
                  <span>Qty</span>
                  <span>Amount</span>
                  <span />
                </div>
                {draft.costs.map((line, index) => {
                  const n = index + 1;
                  const units = count(line);
                  const cost = totalCost(line);
                  const charged = totalCharged(line);
                  const paid = paidOf(line);
                  const due = Math.max(0, cost - paid);
                  return (
                    <div key={line.id} className={`ps-item${line.outside ? ' is-outside' : ''}`}>
                      <div className="ps-item-row">
                        <input
                          className="ps-item-name"
                          value={line.item}
                          onChange={(event) => setLine(line.id, { item: event.target.value })}
                          placeholder="e.g. Photo frame print 12x18"
                          aria-label={`Item ${n}`}
                        />
                        <MoneyInput
                          label={`Item ${n}: unit price`}
                          currency={draft.currency}
                          value={line.charged}
                          onChange={(charged) => setLine(line.id, { charged })}
                        />
                        <input
                          className="ps-item-qty"
                          inputMode="decimal"
                          value={line.qty}
                          onChange={(event) =>
                            setLine(line.id, { qty: event.target.value.replace(/[^\d.]/g, '') })
                          }
                          placeholder="Qty"
                          aria-label={`Item ${n}: quantity`}
                        />
                        <output className="ps-item-amount" aria-label={`Item ${n}: amount`}>
                          {money(charged)}
                        </output>
                        <button
                          type="button"
                          className="ps-cost-remove"
                          aria-label={`Remove item ${n}`}
                          title="Remove item"
                          onClick={() => removeLine(line.id)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                      {line.outside ? (
                        <div className="ps-item-outside">
                          <div className="ps-item-outside-head">
                            <span>
                              <Wallet size={13} /> Done by
                            </span>
                            <div className="ps-cost-kind" role="radiogroup" aria-label="Type">
                              {supplierKinds.map((kind) => (
                                <button
                                  key={kind}
                                  type="button"
                                  role="radio"
                                  aria-checked={line.kind === kind}
                                  className={line.kind === kind ? 'is-active' : ''}
                                  onClick={() => setLine(line.id, { kind })}
                                >
                                  {kind}
                                </button>
                              ))}
                            </div>
                            <button
                              type="button"
                              className="ps-link"
                              onClick={() => setLine(line.id, { outside: false })}
                            >
                              We do it
                            </button>
                          </div>
                          <div className="ps-grid ps-cost-grid">
                            <label className="ps-cost-who">
                              <span>Who does it</span>
                              <SupplierPicker
                                value={line.supplier}
                                suppliers={suppliers.filter(
                                  (supplier) =>
                                    (supplier.kind === 'Worker') === (line.kind === 'Worker'),
                                )}
                                placeholder={
                                  line.kind === 'Worker'
                                    ? 'Pick a team member or type a name'
                                    : undefined
                                }
                                onChange={(name, kind) => pickSupplier(line.id, name, kind)}
                              />
                            </label>
                            <label>
                              <span>
                                You pay <small>each, private</small>
                              </span>
                              <MoneyInput
                                label={`Item ${n}: what you pay them for one`}
                                currency={draft.currency}
                                value={line.cost}
                                onChange={(costText) => setLine(line.id, { cost: costText })}
                              />
                            </label>
                            <div className="ps-paid-total">
                              <span>Paid so far</span>
                              <output>{money(paid)}</output>
                            </div>
                          </div>
                          <EntryList
                            title="Payments to them"
                            addLabel="Add payment"
                            label={`Item ${n} payment`}
                            currency={draft.currency}
                            entries={line.payments}
                            today={todayIso}
                            suggest={due}
                            onChange={(payments) => setLine(line.id, { payments })}
                          />
                          <p className="ps-cost-foot">
                            {cost > 0 && (
                              <span>
                                You pay {units !== 1 && `${units} × ${money(num(line.cost))} = `}
                                <b>{money(cost)}</b>
                              </span>
                            )}
                            {charged > 0 && cost > 0 && (
                              <span className={charged - cost < 0 ? 'is-minus' : 'is-good'}>
                                Commission {money(charged - cost)}
                                <small> · {Math.round(((charged - cost) / charged) * 100)}%</small>
                              </span>
                            )}
                            <span>
                              {due > 0
                                ? `${money(due)} still to pay`
                                : cost > 0
                                  ? 'Fully paid'
                                  : ''}
                              {cost > 0 && due > 0 && (
                                <button
                                  type="button"
                                  className="ps-link"
                                  onClick={() =>
                                    setLine(line.id, {
                                      payments: [
                                        ...line.payments,
                                        newEntryDraft(
                                          todayIso,
                                          String(Math.round(due * 100) / 100),
                                        ),
                                      ],
                                    })
                                  }
                                >
                                  {paid > 0 ? 'Pay the rest today' : 'Mark paid today'}
                                </button>
                              )}
                            </span>
                          </p>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="ps-item-toggle"
                          onClick={() => setLine(line.id, { outside: true })}
                        >
                          <Plus size={13} /> Printer, person or company does this
                        </button>
                      )}
                    </div>
                  );
                })}
                <button
                  type="button"
                  className="ps-cost-add"
                  onClick={() => set({ costs: [...draft.costs, newCostDraft()] })}
                >
                  <Plus size={15} /> Add item
                </button>
              </div>
            )}
            <div className="ps-grid">
              <label className="ps-wide">
                <span>
                  {draft.recurring ? 'Monthly amount' : 'Project amount'} <em>*</em>
                  {hasLines && <small>total of the items</small>}
                </span>
                <div className={`ps-money${hasLines ? ' is-total' : ''}`}>
                  <select
                    aria-label="Currency"
                    value={draft.currency}
                    onChange={(event) =>
                      set({
                        currency: event.target.value,
                        exchangeRate: String(todayRate(event.target.value)),
                      })
                    }
                  >
                    {currencies.map((currency) => (
                      <option key={currency}>{currency}</option>
                    ))}
                  </select>
                  {hasLines ? (
                    <output aria-label={draft.recurring ? 'Monthly amount' : 'Project amount'}>
                      {itemsTotal.toLocaleString('en-US', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </output>
                  ) : (
                    <input
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="0.01"
                      value={draft.value}
                      onChange={(event) => set({ value: event.target.value })}
                      placeholder="0.00"
                      aria-label={draft.recurring ? 'Monthly amount' : 'Project amount'}
                      aria-invalid={error === 'Add the project amount.'}
                    />
                  )}
                </div>
              </label>
              {!hasLines && (
                <button
                  type="button"
                  className="ps-cost-add ps-wide"
                  onClick={() => startItems(false)}
                >
                  <Plus size={15} /> Price by item (unit price × qty)
                </button>
              )}
              {isForeign && (
                <label className="ps-wide">
                  <span>Exchange rate</span>
                  <div className="ps-rate">
                    <span>1 {draft.currency} =</span>
                    <input
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="0.0001"
                      value={draft.exchangeRate}
                      onChange={(event) => set({ exchangeRate: event.target.value })}
                      aria-label={`LKR for 1 ${draft.currency}`}
                    />
                    <span>LKR</span>
                    {Math.abs(liveRate - rate) > 0.00005 && (
                      <button
                        type="button"
                        className="ps-link"
                        onClick={() => set({ exchangeRate: String(liveRate) })}
                      >
                        Use today&apos;s rate ({liveRate.toFixed(2)})
                      </button>
                    )}
                  </div>
                </label>
              )}
              <label>
                <span>Discount</span>
                <MoneyInput
                  label="Discount"
                  currency={draft.currency}
                  value={draft.discount}
                  onChange={(discountText) => set({ discount: discountText })}
                />
              </label>
              <div className="ps-wide">
                <EntryList
                  title="Advance received"
                  addLabel={draft.advances.length ? 'Add another advance' : 'Add advance'}
                  label="Advance"
                  currency={draft.currency}
                  entries={draft.advances}
                  today={todayIso}
                  total={advance}
                  onChange={(advances) => set({ advances, advance: String(sumEntries(advances)) })}
                />
              </div>
              {invoiced > 0 && (
                <p className="ps-note ps-wide">
                  <Check size={14} /> {money(invoiced)} already received through paid invoices.
                </p>
              )}
            </div>
          </section>

          {!hasOutside && (
            <section className="ps-card" aria-labelledby={`${id}-cost`}>
              <header>
                <span className="ps-card-icon">
                  <Wallet size={16} />
                </span>
                <div>
                  <h3 id={`${id}-cost`}>
                    Work cost <small>optional</small>
                  </h3>
                  <p>
                    What you pay your team or freelancers for this job. For printing or other
                    outside work, add it as an item so the commission shows.
                  </p>
                </div>
              </header>
              <div className="ps-grid">
                <label>
                  <span>Still to pay</span>
                  <MoneyInput
                    label="Work cost still to pay"
                    currency={draft.currency}
                    value={draft.workDue}
                    onChange={(workDue) => set({ workDue })}
                  />
                </label>
                <label>
                  <span>Already paid</span>
                  <MoneyInput
                    label="Work cost already paid"
                    currency={draft.currency}
                    value={draft.workPaid}
                    onChange={(workPaid) => set({ workPaid })}
                  />
                </label>
                <button
                  type="button"
                  className="ps-cost-add ps-wide"
                  onClick={() =>
                    hasLines
                      ? set({ costs: [...draft.costs, newCostDraft(true)] })
                      : startItems(true)
                  }
                >
                  <Plus size={15} /> Add printing or outside work
                </button>
              </div>
            </section>
          )}
        </div>

        <aside className="ps-summary" aria-label="Project summary">
          <div className="ps-summary-head">
            <span>Summary</span>
            <strong>{draft.project.trim() || 'Untitled project'}</strong>
            <small>
              {[
                client ? client.company.trim() || client.name : 'No client',
                draft.phase.trim(),
                draft.recurring ? 'Monthly' : 'One-time',
                formatDate(draft.startDate || defaultStartDate) +
                  (draft.endDate ? ` → ${formatDate(draft.endDate)}` : ''),
              ]
                .filter(Boolean)
                .join(' · ')}
            </small>
          </div>
          <div className="ps-collect">
            <span>To collect</span>
            <strong>{money(toCollect)}</strong>
            {isForeign && <small>{lkr(toCollect)}</small>}
            <div
              className="ps-progress"
              role="progressbar"
              aria-valuenow={collected}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Collected"
            >
              <i style={{ width: `${collected}%` }} />
            </div>
            <small>{collected}% collected</small>
          </div>
          <dl className="ps-lines">
            <div>
              <dt>{draft.recurring ? 'Monthly amount' : 'Project amount'}</dt>
              <dd>{money(value)}</dd>
            </div>
            {discount > 0 && (
              <div>
                <dt>Discount</dt>
                <dd className="is-minus">−{money(discount)}</dd>
              </div>
            )}
            <div className="is-total">
              <dt>Value after discount</dt>
              <dd>{money(net)}</dd>
            </div>
            <div>
              <dt>Received</dt>
              <dd className="is-good">{money(received)}</dd>
            </div>
            {workCost > 0 && (
              <div>
                <dt>{hasOutside ? 'Outside work' : 'Work cost'}</dt>
                <dd className="is-minus">−{money(workCost)}</dd>
              </div>
            )}
            {hasOutside && lineCost - linePaid > 0 && (
              <div>
                <dt>Still to pay them</dt>
                <dd>{money(lineCost - linePaid)}</dd>
              </div>
            )}
            {hasCharged && (
              <div>
                <dt>Commission</dt>
                <dd className={commission < 0 ? 'is-minus' : 'is-good'}>{money(commission)}</dd>
              </div>
            )}
            <div className="is-total">
              <dt>Profit</dt>
              <dd className={profit < 0 ? 'is-minus' : ''}>{money(profit)}</dd>
            </div>
          </dl>
          {isForeign && (
            <p className="ps-summary-foot">
              1 {draft.currency} = {rate ? rate.toFixed(2) : '—'} LKR · value {lkr(net)}
            </p>
          )}
        </aside>
      </div>

      <footer className="ps-actions">
        <p className="ps-error" role="alert">
          {error}
        </p>
        <button className="button button-outline" type="button" onClick={onCancel}>
          Cancel
        </button>
        <button className="button button-primary" type="submit">
          {mode === 'add' ? (
            <>
              <Plus size={16} /> Add project
            </>
          ) : (
            <>
              <Check size={16} /> Save changes
            </>
          )}
        </button>
      </footer>
    </form>
  );
}

/** Dated amounts (advances, or payments to whoever does the work), each on its own row. */
function EntryList({
  title,
  addLabel,
  label,
  currency,
  entries,
  today,
  total,
  suggest = 0,
  onChange,
}: {
  title: string;
  addLabel: string;
  label: string;
  currency: string;
  entries: EntryDraft[];
  today: string;
  /** Shown next to the title when given. */
  total?: number;
  /** Amount to fill in a new row, e.g. what is still owed. */
  suggest?: number;
  onChange: (entries: EntryDraft[]) => void;
}) {
  const update = (id: string, patch: Partial<EntryDraft>) =>
    onChange(entries.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)));
  return (
    <div className="ps-entries">
      <div className="ps-entries-head">
        <span>{title}</span>
        {total !== undefined && entries.length > 1 && <b>Total {formatMoney(total, currency)}</b>}
      </div>
      {entries.map((entry, index) => (
        <div key={entry.id} className="ps-entry">
          <input
            type="date"
            aria-label={`${label} ${index + 1}: date`}
            value={entry.date}
            max={today}
            onChange={(event) => update(entry.id, { date: event.target.value })}
          />
          <MoneyInput
            label={`${label} ${index + 1}: amount`}
            currency={currency}
            value={entry.amount}
            onChange={(value) => update(entry.id, { amount: value })}
          />
          <button
            type="button"
            className="ps-entry-remove"
            aria-label={`Remove ${label.toLowerCase()} ${index + 1}`}
            onClick={() => onChange(entries.filter((item) => item.id !== entry.id))}
          >
            <Trash2 size={14} />
          </button>
        </div>
      ))}
      <button
        type="button"
        className="ps-link ps-entry-add"
        onClick={() =>
          onChange([
            ...entries,
            newEntryDraft(today, suggest > 0 ? String(Math.round(suggest * 100) / 100) : ''),
          ])
        }
      >
        <Plus size={13} /> {addLabel}
      </button>
    </div>
  );
}

function MoneyInput({
  label,
  currency,
  value,
  onChange,
}: {
  label: string;
  currency: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="ps-affix">
      <span aria-hidden="true">{currency}</span>
      <input
        type="number"
        inputMode="decimal"
        min="0"
        step="0.01"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="0.00"
        aria-label={label}
      />
    </div>
  );
}
