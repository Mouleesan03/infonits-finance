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
  Wallet,
} from 'lucide-react';
import { DescriptionAssistant } from './ui/description-assistant';
import { formatDate, formatMoney } from '@/lib/format';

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
  return {
    values: {
      project,
      clientId: draft.clientId,
      phase: draft.phase.trim() || undefined,
      note: draft.note.trim(),
      currency: draft.currency,
      exchangeRate,
      ...numbers,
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
  const workCost =
    Math.max(0, amount(draft.workDue) || 0) + Math.max(0, amount(draft.workPaid) || 0);
  const profit = net - workCost;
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
                  Work cost <small>optional</small>
                </h3>
                <p>What you pay others for this job, such as freelancers or printing.</p>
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
            </div>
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
                <dt>Work cost</dt>
                <dd className="is-minus">−{money(workCost)}</dd>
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
