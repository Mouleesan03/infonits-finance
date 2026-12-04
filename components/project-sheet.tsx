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
import { perUnit, supplierKinds, type ProjectCost, type SupplierKind } from '@/lib/project-costs';

/** One outside-work line while typing; amounts stay as text. */
export type CostDraft = {
  id: string;
  item: string;
  supplier: string;
  kind: SupplierKind;
  /** How many; empty means 1. */
  qty: string;
  /** What you pay them for one unit. */
  cost: string;
  /** Paid to them so far, for all units. */
  paid: string;
  /** What the client pays for one unit. */
  charged: string;
  /** Day of the latest payment, kept until "paid so far" changes. */
  paidOn: string;
  /** "Paid so far" when the form opened, to spot a new payment. */
  paidBefore: number;
};

export const newCostDraft = (): CostDraft => ({
  id: crypto.randomUUID(),
  item: '',
  supplier: '',
  kind: 'Printer',
  qty: '',
  cost: '',
  paid: '',
  charged: '',
  paidOn: '',
  paidBefore: 0,
});

export function costDraftsFrom(costs: ProjectCost[] | undefined): CostDraft[] {
  const text = (value: number | undefined) => (value ? String(value) : '');
  return (costs ?? []).map((line) => ({
    id: line.id,
    item: line.item,
    supplier: line.supplier,
    kind: line.kind,
    qty: line.qty && line.qty !== 1 ? String(line.qty) : '',
    cost: text(perUnit(line.cost, line.qty)),
    paid: text(line.paid),
    charged: text(line.charged ? perUnit(line.charged, line.qty) : 0),
    paidOn: line.paidOn ?? '',
    paidBefore: line.paid,
  }));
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
  workDue: string;
  workPaid: string;
  /** Outside work by people, printers or companies. When present, it sets the work cost. */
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
  if (draft.value.trim() === '') return { error: 'Add the project amount.' };
  const numbers = {
    value: amount(draft.value),
    discount: amount(draft.discount),
    advance: amount(draft.advance),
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
  const costs: ProjectCost[] = [];
  for (const line of draft.costs) {
    const item = line.item.trim();
    const supplier = line.supplier.trim();
    const qty = line.qty.trim() === '' ? 1 : Number(line.qty);
    const unitCost = amount(line.cost);
    const paid = amount(line.paid);
    const unitCharged = amount(line.charged);
    if (!item && !supplier && !unitCost && !paid && !unitCharged) continue;
    if ([unitCost, paid, unitCharged].some((value) => !Number.isFinite(value) || value < 0))
      return { error: 'Outside work amounts must be zero or more.' };
    if (!Number.isFinite(qty) || qty <= 0) return { error: 'Quantity must be more than zero.' };
    // Prices are typed for one unit and saved as totals, so every other total stays the same.
    const cost = Math.round(unitCost * qty * 100) / 100;
    const charged = Math.round(unitCharged * qty * 100) / 100;
    if (!supplier) return { error: 'Add who does each outside work line.' };
    if (paid > cost) return { error: `Paid to ${supplier} cannot be more than their cost.` };
    costs.push({
      id: line.id,
      item: item || 'Outside work',
      supplier,
      kind: line.kind,
      ...(qty !== 1 ? { qty } : {}),
      cost,
      paid,
      ...(charged ? { charged } : {}),
      // A changed payment is dated today; an unchanged one keeps its day.
      ...(paid > 0 && paid !== line.paidBefore
        ? { paidOn: workspaceToday() }
        : paid > 0 && line.paidOn
          ? { paidOn: line.paidOn }
          : {}),
    });
  }
  if (costs.length) {
    // The lines decide the work cost, so every total in the app stays in step.
    numbers.workPaid = costs.reduce((sum, line) => sum + line.paid, 0);
    numbers.workDue = costs.reduce((sum, line) => sum + line.cost - line.paid, 0);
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
  /** Suppliers used before, suggested while typing. */
  suppliers?: { name: string; kind: SupplierKind }[];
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
  const value = Math.max(0, amount(draft.value) || 0);
  const discount = Math.min(value, Math.max(0, amount(draft.discount) || 0));
  const net = value - discount;
  const advance = Math.max(0, amount(draft.advance) || 0);
  const invoiced = rate > 0 ? invoiceReceivedLkr / rate : 0;
  const received = Math.max(advance, invoiced);
  const toCollect = Math.max(0, net - received);
  const num = (text: string) => Math.max(0, amount(text) || 0);
  const count = (line: CostDraft) => num(line.qty) || 1;
  const totalCost = (line: CostDraft) => num(line.cost) * count(line);
  const totalCharged = (line: CostDraft) => num(line.charged) * count(line);
  const hasLines = draft.costs.length > 0;
  const lineCost = draft.costs.reduce((sum, line) => sum + totalCost(line), 0);
  const linePaid = draft.costs.reduce(
    (sum, line) => sum + Math.min(num(line.paid), totalCost(line)),
    0,
  );
  const commission = draft.costs.reduce(
    (sum, line) => (num(line.charged) ? sum + totalCharged(line) - totalCost(line) : sum),
    0,
  );
  const clientTotal = draft.costs.reduce((sum, line) => sum + totalCharged(line), 0);
  const hasCharged = draft.costs.some((line) => num(line.charged) > 0);
  const workCost = hasLines ? lineCost : num(draft.workDue) + num(draft.workPaid);
  const profit = net - workCost;
  const listId = `${id}-suppliers`;
  const setLine = (lineId: string, patch: Partial<CostDraft>) =>
    set({ costs: draft.costs.map((line) => (line.id === lineId ? { ...line, ...patch } : line)) });
  const pickSupplier = (lineId: string, name: string) => {
    const known = suppliers.find((item) => item.name.toLowerCase() === name.trim().toLowerCase());
    setLine(lineId, known ? { supplier: name, kind: known.kind } : { supplier: name });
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
                <h3 id={`${id}-price`}>Price &amp; payments</h3>
                <p>{draft.recurring ? 'Amount billed each month.' : 'Full value of the job.'}</p>
              </div>
            </header>
            <div className="ps-grid">
              <label className="ps-wide">
                <span>
                  {draft.recurring ? 'Monthly amount' : 'Project amount'} <em>*</em>
                </span>
                <div className="ps-money">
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
                </div>
              </label>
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
              <label>
                <span>Advance received</span>
                <MoneyInput
                  label="Advance received"
                  currency={draft.currency}
                  value={draft.advance}
                  onChange={(advanceText) => set({ advance: advanceText })}
                />
              </label>
              {invoiced > 0 && (
                <p className="ps-note ps-wide">
                  <Check size={14} /> {money(invoiced)} already received through paid invoices.
                </p>
              )}
            </div>
          </section>

          <section className="ps-card" aria-labelledby={`${id}-cost`}>
            <header>
              <span className="ps-card-icon">
                <Wallet size={16} />
              </span>
              <div>
                <h3 id={`${id}-cost`}>
                  Outside work &amp; commission <small>optional</small>
                </h3>
                <p>
                  Work a person, printer or company does for this job. Prices are for one unit. The
                  client price goes on the invoice; what you pay stays private.
                </p>
              </div>
            </header>
            {hasLines ? (
              <div className="ps-costs">
                <datalist id={listId}>
                  {suppliers.map((item) => (
                    <option key={item.name} value={item.name} />
                  ))}
                </datalist>
                {draft.costs.map((line, index) => {
                  const units = count(line);
                  const cost = totalCost(line);
                  const charged = totalCharged(line);
                  const due = Math.max(0, cost - num(line.paid));
                  const times = (unit: string) =>
                    units !== 1 && num(unit) ? `${units} × ${money(num(unit))} = ` : '';
                  return (
                    <div key={line.id} className="ps-cost">
                      <div className="ps-cost-head">
                        <b>{index + 1}</b>
                        <input
                          value={line.item}
                          onChange={(event) => setLine(line.id, { item: event.target.value })}
                          placeholder="What, e.g. Business card printing"
                          aria-label={`Line ${index + 1}: what was done`}
                        />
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
                          className="ps-cost-remove"
                          aria-label={`Remove line ${index + 1}`}
                          title="Remove line"
                          onClick={() =>
                            set({ costs: draft.costs.filter((item) => item.id !== line.id) })
                          }
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                      <div className="ps-grid ps-cost-grid">
                        <label className="ps-cost-who">
                          <span>Who does it</span>
                          <input
                            list={listId}
                            value={line.supplier}
                            onChange={(event) => pickSupplier(line.id, event.target.value)}
                            placeholder="Name of person, printer or company"
                          />
                        </label>
                        <label className="ps-cost-qty">
                          <span>Qty</span>
                          <input
                            inputMode="decimal"
                            value={line.qty}
                            onChange={(event) =>
                              setLine(line.id, { qty: event.target.value.replace(/[^\d.]/g, '') })
                            }
                            placeholder="1"
                            aria-label={`Line ${index + 1}: quantity`}
                          />
                        </label>
                        <label>
                          <span>
                            Client price <small>each</small>
                          </span>
                          <MoneyInput
                            label={`Line ${index + 1}: what the client pays for one`}
                            currency={draft.currency}
                            value={line.charged}
                            onChange={(charged) => setLine(line.id, { charged })}
                          />
                        </label>
                        <label>
                          <span>
                            You pay <small>each</small>
                          </span>
                          <MoneyInput
                            label={`Line ${index + 1}: what you pay them for one`}
                            currency={draft.currency}
                            value={line.cost}
                            onChange={(costText) => setLine(line.id, { cost: costText })}
                          />
                        </label>
                        <label>
                          <span>Paid so far</span>
                          <MoneyInput
                            label={`Line ${index + 1}: paid so far`}
                            currency={draft.currency}
                            value={line.paid}
                            onChange={(paid) => setLine(line.id, { paid })}
                          />
                        </label>
                      </div>
                      {units !== 1 && (charged > 0 || cost > 0) && (
                        <p className="ps-cost-totals">
                          {charged > 0 && (
                            <span>
                              Client: {times(line.charged)}
                              <b>{money(charged)}</b>
                            </span>
                          )}
                          {cost > 0 && (
                            <span>
                              You pay: {times(line.cost)}
                              <b>{money(cost)}</b>
                            </span>
                          )}
                        </p>
                      )}
                      <p className="ps-cost-foot">
                        {charged > 0 && (
                          <span className={charged - cost < 0 ? 'is-minus' : 'is-good'}>
                            Commission {money(charged - cost)}
                            {charged > 0 && cost > 0 && (
                              <small> · {Math.round(((charged - cost) / charged) * 100)}%</small>
                            )}
                          </span>
                        )}
                        <span>
                          {due > 0 ? `${money(due)} still to pay` : cost > 0 ? 'Fully paid' : ''}
                          {cost > 0 && due > 0 && num(line.paid) === 0 && (
                            <button
                              type="button"
                              className="ps-link"
                              onClick={() => setLine(line.id, { paid: String(cost) })}
                            >
                              Mark paid
                            </button>
                          )}
                        </span>
                      </p>
                    </div>
                  );
                })}
                <button
                  type="button"
                  className="ps-cost-add"
                  onClick={() => set({ costs: [...draft.costs, newCostDraft()] })}
                >
                  <Plus size={15} /> Add another line
                </button>
                {clientTotal > 0 && Math.abs(clientTotal - value) > 0.005 && (
                  <p className="ps-cost-match">
                    Client prices add up to <b>{money(clientTotal)}</b>.{' '}
                    <button
                      type="button"
                      className="ps-link"
                      onClick={() => set({ value: String(Math.round(clientTotal * 100) / 100) })}
                    >
                      Use as project amount
                    </button>
                  </p>
                )}
              </div>
            ) : (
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
                  onClick={() => {
                    // Carry an existing single work cost into the first line.
                    const due = num(draft.workDue);
                    const paid = num(draft.workPaid);
                    const first = newCostDraft();
                    if (due + paid > 0) {
                      first.cost = String(due + paid);
                      first.paid = paid ? String(paid) : '';
                    }
                    set({ costs: [first] });
                  }}
                >
                  <Plus size={15} /> Add who does the work (printer, person or company)
                </button>
              </div>
            )}
          </section>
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
                <dt>{hasLines ? 'Outside work' : 'Work cost'}</dt>
                <dd className="is-minus">−{money(workCost)}</dd>
              </div>
            )}
            {hasLines && lineCost - linePaid > 0 && (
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
