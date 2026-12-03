'use client';

import { useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  FileSignature,
  Loader2,
  Plus,
  Send,
  Sparkles,
  Trash2,
  TrendingUp,
  Wand2,
  XCircle,
} from 'lucide-react';
import { FormModal } from './ui/form-modal';
import type { QuotationDraft } from '@/lib/quotation-draft';
import { formatCompactMoney, formatDate, formatMoney } from '@/lib/format';

const examples = [
  'Five-page company website with a blog and contact form, delivered in 3 weeks',
  'Mobile app MVP for food delivery: customer app, rider app and admin panel',
  'Monthly social media management: 12 posts, 4 reels and a monthly report',
  'E-commerce store with 50 products, payment gateway and 3 months of support',
];

type ClientOption = { id: string; label: string };

/** Type what the client needs; Claude drafts the whole quotation. */
export function QuotationComposer({
  clients,
  currencies,
  recentWork,
  onCreate,
  onClose,
}: {
  clients: ClientOption[];
  currencies: string[];
  recentWork: Array<{ title: string; amount: number; currency: string }>;
  onCreate: (draft: QuotationDraft, options: { clientId: string; currency: string }) => void;
  onClose: () => void;
}) {
  const [brief, setBrief] = useState('');
  const [clientId, setClientId] = useState('');
  const [currency, setCurrency] = useState('LKR');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function generate(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!clientId) return setError('Choose who the quotation is for.');
    if (brief.trim().length < 8) return setError('Describe the work in a sentence or two.');
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/quotation-draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brief: brief.trim(),
          currency,
          clientName: clients.find((client) => client.id === clientId)?.label,
          recentWork: recentWork.slice(0, 12),
        }),
      });
      const result = (await response.json().catch(() => ({}))) as {
        draft?: QuotationDraft;
        error?: string;
      };
      if (!response.ok || !result.draft)
        throw new Error(result.error || 'AI quotations are temporarily unavailable.');
      onCreate(result.draft, { clientId, currency });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'AI quotations are unavailable.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <FormModal
      title="Write a quotation with AI"
      subtitle="Describe the work. Claude drafts the items, prices and terms, ready to send."
      icon={<Sparkles size={19} />}
      className="quo-composer"
      onClose={onClose}
    >
      <form className="quo-compose" onSubmit={generate} noValidate>
        <div className="quo-compose-row">
          <label>
            <span>Client</span>
            <select value={clientId} onChange={(event) => setClientId(event.target.value)}>
              <option value="">Choose client</option>
              {clients.map((client) => (
                <option key={client.id} value={client.id}>
                  {client.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Currency</span>
            <select value={currency} onChange={(event) => setCurrency(event.target.value)}>
              {currencies.map((code) => (
                <option key={code}>{code}</option>
              ))}
            </select>
          </label>
        </div>
        <label className="quo-brief">
          <span>What does the client need?</span>
          <textarea
            autoFocus
            rows={6}
            value={brief}
            maxLength={3000}
            onChange={(event) => setBrief(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && (event.metaKey || event.ctrlKey))
                void generate(event as unknown as React.FormEvent);
            }}
            placeholder="e.g. Company website with 6 pages, blog, WhatsApp chat button and basic SEO. Budget around LKR 250,000. 50% advance, delivery in 4 weeks."
          />
          <small>
            Include pages, features, deadline, budget or payment terms if you know them. Amounts you
            type are kept exactly.
          </small>
        </label>
        <div className="quo-examples" aria-label="Examples">
          {examples.map((example) => (
            <button key={example} type="button" onClick={() => setBrief(example)}>
              <Wand2 size={13} />
              {example}
            </button>
          ))}
        </div>
        {error && (
          <p className="quo-error" role="alert">
            {error}
          </p>
        )}
        <footer className="quo-compose-foot">
          <small>You can edit everything before sending.</small>
          <button type="button" className="button button-outline" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button button-primary" disabled={busy}>
            {busy ? <Loader2 size={16} className="quo-spin" /> : <Sparkles size={16} />}
            {busy ? 'Writing quotation…' : 'Create quotation'}
          </button>
        </footer>
      </form>
    </FormModal>
  );
}

export type QuotationStatsInput = Array<{
  status: string;
  value: number;
  dueDate: string;
}>;

/** Pipeline numbers across all quotations, in LKR. */
export function QuotationStats({ items, today }: { items: QuotationStatsInput; today: string }) {
  const sum = (list: QuotationStatsInput) => list.reduce((total, item) => total + item.value, 0);
  const open = items.filter((item) => item.status === 'Draft' || item.status === 'Sent');
  const accepted = items.filter((item) => item.status === 'Accepted');
  const decided = items.filter((item) => item.status === 'Accepted' || item.status === 'Declined');
  const expiring = open.filter(
    (item) => item.dueDate >= today && item.dueDate <= addDays(today, 7),
  );
  const winRate = decided.length ? Math.round((accepted.length / decided.length) * 100) : 0;
  const cards = [
    {
      icon: FileSignature,
      label: 'Total quoted',
      value: formatCompactMoney(sum(items)),
      hint: `${items.length} quotation${items.length === 1 ? '' : 's'}`,
      tone: '',
    },
    {
      icon: Send,
      label: 'Waiting on client',
      value: formatCompactMoney(sum(open)),
      hint: expiring.length ? `${expiring.length} expire this week` : `${open.length} open`,
      tone: expiring.length ? 'is-warn' : '',
    },
    {
      icon: CheckCircle2,
      label: 'Accepted',
      value: formatCompactMoney(sum(accepted)),
      hint: `${accepted.length} won`,
      tone: 'is-good',
    },
    {
      icon: TrendingUp,
      label: 'Win rate',
      value: decided.length ? `${winRate}%` : '—',
      hint: decided.length ? `${accepted.length} of ${decided.length} decided` : 'No decisions yet',
      tone: '',
    },
  ];
  return (
    <div className="quo-stats">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div key={card.label} className={`quo-stat ${card.tone}`}>
            <span className="quo-stat-icon" aria-hidden="true">
              <Icon size={16} />
            </span>
            <div>
              <span>{card.label}</span>
              <strong>{card.value}</strong>
              <small>{card.hint}</small>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function addDays(date: string, days: number) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function validity(dueDate: string, status: string, today: string) {
  if (status === 'Accepted') return { text: 'Accepted', tone: 'is-good' };
  if (status === 'Declined') return { text: 'Declined', tone: 'is-muted' };
  if (!dueDate) return { text: 'No expiry', tone: '' };
  const days = Math.round(
    (new Date(`${dueDate}T00:00:00Z`).getTime() - new Date(`${today}T00:00:00Z`).getTime()) /
      86_400_000,
  );
  if (days < 0)
    return { text: `Expired ${-days} day${days === -1 ? '' : 's'} ago`, tone: 'is-bad' };
  if (days === 0) return { text: 'Expires today', tone: 'is-warn' };
  if (days <= 7) return { text: `Expires in ${days} day${days === 1 ? '' : 's'}`, tone: 'is-warn' };
  return { text: `Valid until ${formatDate(dueDate)}`, tone: '' };
}

const statusIcons: Record<string, typeof Send> = {
  Draft: FileSignature,
  Sent: Send,
  Accepted: CheckCircle2,
  Declined: XCircle,
};

/** One quotation in the list: what, who, how much, how long it is valid, and actions. */
export function QuotationRow({
  number,
  subject,
  client,
  issueDate,
  dueDate,
  status,
  total,
  currency,
  lkrTotal,
  lineCount,
  converted,
  today,
  statusControl,
  actions,
  onOpen,
}: {
  number: string;
  subject: string;
  client: string;
  issueDate: string;
  dueDate: string;
  status: string;
  total: number;
  currency: string;
  lkrTotal?: number;
  lineCount: number;
  converted: boolean;
  today: string;
  statusControl: React.ReactNode;
  actions: React.ReactNode;
  onOpen: () => void;
}) {
  const Icon = statusIcons[status] ?? FileSignature;
  const valid = validity(dueDate, status, today);
  return (
    <article className={`quo-row is-${status.toLowerCase()}`}>
      <button type="button" className="quo-row-main" onClick={onOpen}>
        <span className="quo-row-icon" aria-hidden="true">
          <Icon size={17} />
        </span>
        <span className="quo-row-copy">
          <strong>{subject}</strong>
          <small>
            <b>{number}</b> · {client} · {lineCount} item{lineCount === 1 ? '' : 's'} · issued{' '}
            {formatDate(issueDate)}
          </small>
        </span>
      </button>
      <span className={`quo-valid ${valid.tone}`}>
        <CalendarClock size={13} aria-hidden="true" />
        {converted ? 'Invoiced' : valid.text}
      </span>
      <div className="quo-row-status">{statusControl}</div>
      <div className="quo-row-total">
        <strong>{formatMoney(total, currency)}</strong>
        {lkrTotal !== undefined && <small>{formatMoney(lkrTotal)}</small>}
      </div>
      <div className="quo-row-actions">{actions}</div>
    </article>
  );
}

export type QuotationSheetItem = {
  id: string;
  title: string;
  description: string;
  amount: string;
};

export type QuotationSheetValue = {
  clientId: string;
  projectId: string;
  issueDate: string;
  dueDate: string;
  currency: string;
  status: string;
  subject: string;
  summary: string;
  items: QuotationSheetItem[];
  discount: string;
  taxRate: string;
  notes: string;
};

const validityOptions = [7, 14, 30, 60];

const termSnippets = [
  '50% advance to start, balance on delivery.',
  'Prices exclude third-party costs such as hosting and domains.',
  'Includes two rounds of revisions.',
  'Delivery timeline starts once the advance is received.',
];

function daysBetween(from: string, to: string) {
  return Math.round(
    (new Date(`${to}T00:00:00Z`).getTime() - new Date(`${from}T00:00:00Z`).getTime()) / 86_400_000,
  );
}

const toNumber = (value: string) => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 0;
};

/** Document-style quotation editor with a live total, used for new and edited quotations. */
export function QuotationSheet({
  initial,
  number,
  editing,
  clients,
  projects,
  currencies,
  onSave,
  onClose,
  onUseAi,
}: {
  initial: QuotationSheetValue;
  number: string;
  editing: boolean;
  clients: ClientOption[];
  projects: Array<{ id: string; label: string; clientId: string }>;
  currencies: string[];
  onSave: (value: QuotationSheetValue, options: { preview: boolean }) => void;
  onClose: () => void;
  onUseAi?: () => void;
}) {
  const [value, setValue] = useState<QuotationSheetValue>(initial);
  const [error, setError] = useState('');
  const set = (patch: Partial<QuotationSheetValue>) =>
    setValue((current) => ({ ...current, ...patch }));
  const setItem = (id: string, patch: Partial<QuotationSheetItem>) =>
    set({ items: value.items.map((item) => (item.id === id ? { ...item, ...patch } : item)) });

  const subtotal = value.items.reduce((sum, item) => sum + toNumber(item.amount), 0);
  const discount = Math.min(subtotal, toNumber(value.discount));
  const tax = subtotal * (toNumber(value.taxRate) / 100);
  const total = Math.max(0, subtotal + tax - discount);
  const validDays =
    value.issueDate && value.dueDate ? daysBetween(value.issueDate, value.dueDate) : 0;
  const clientProjects = projects.filter(
    (project) => !value.clientId || project.clientId === value.clientId,
  );
  const money = (amount: number) => formatMoney(amount, value.currency);

  function save(preview: boolean) {
    if (!value.clientId) return setError('Choose who the quotation is for.');
    const priced = value.items.filter((item) => item.title.trim() && toNumber(item.amount) > 0);
    if (!priced.length) return setError('Add at least one item with a title and price.');
    if (value.items.some((item) => item.title.trim() && !toNumber(item.amount)))
      return setError('Every item needs a price.');
    setError('');
    onSave({ ...value, items: priced }, { preview });
  }

  return (
    <FormModal
      title={editing ? `Edit ${number}` : 'New quotation'}
      subtitle="Build it like the document your client will read. The total updates as you type."
      icon={<FileSignature size={19} />}
      className="qs-modal"
      onClose={onClose}
    >
      <form
        className="qs-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          save(false);
        }}
      >
        <div className="qs-body">
          <div className="qs-main">
            {!editing && onUseAi && (
              <button type="button" className="qs-ai" onClick={onUseAi}>
                <Sparkles size={16} />
                <span>
                  <b>Let AI write it</b>
                  <small>Describe the job in a sentence and get items, prices and terms.</small>
                </span>
              </button>
            )}

            <section className="qs-card">
              <h3>
                <span>1</span> Client and dates
              </h3>
              <div className="qs-grid">
                <label>
                  <span>Client *</span>
                  <select
                    value={value.clientId}
                    onChange={(event) => {
                      const clientId = event.target.value;
                      const keep = projects.some(
                        (project) =>
                          project.id === value.projectId && project.clientId === clientId,
                      );
                      set({ clientId, projectId: keep ? value.projectId : '' });
                    }}
                  >
                    <option value="">Choose client</option>
                    {clients.map((client) => (
                      <option key={client.id} value={client.id}>
                        {client.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>Project (optional)</span>
                  <select
                    value={value.projectId}
                    onChange={(event) => set({ projectId: event.target.value })}
                  >
                    <option value="">Not linked</option>
                    {clientProjects.map((project) => (
                      <option key={project.id} value={project.id}>
                        {project.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>Issue date</span>
                  <input
                    type="date"
                    value={value.issueDate}
                    onChange={(event) => {
                      const issueDate = event.target.value;
                      set({
                        issueDate,
                        dueDate:
                          issueDate && validDays > 0
                            ? addDays(issueDate, validDays)
                            : value.dueDate,
                      });
                    }}
                  />
                </label>
                <div className="qs-validity">
                  <span>Valid for</span>
                  <div role="radiogroup" aria-label="Valid for">
                    {validityOptions.map((days) => (
                      <button
                        key={days}
                        type="button"
                        role="radio"
                        aria-checked={validDays === days}
                        className={validDays === days ? 'active' : ''}
                        onClick={() => set({ dueDate: addDays(value.issueDate, days) })}
                      >
                        {days} days
                      </button>
                    ))}
                    <input
                      type="date"
                      aria-label="Valid until"
                      value={value.dueDate}
                      onChange={(event) => set({ dueDate: event.target.value })}
                    />
                  </div>
                </div>
              </div>
            </section>

            <section className="qs-card">
              <h3>
                <span>2</span> What you are quoting
              </h3>
              <label className="qs-subject">
                <span>Title</span>
                <input
                  value={value.subject}
                  maxLength={120}
                  onChange={(event) => set({ subject: event.target.value })}
                  placeholder="e.g. Company website redesign"
                />
              </label>
              <label>
                <span>Scope summary (optional)</span>
                <textarea
                  rows={3}
                  value={value.summary}
                  maxLength={900}
                  onChange={(event) => set({ summary: event.target.value })}
                  placeholder="One short paragraph the client reads first: what you will deliver and by when."
                />
              </label>
            </section>

            <section className="qs-card">
              <h3>
                <span>3</span> Items
                <small>
                  {value.items.length} item{value.items.length === 1 ? '' : 's'}
                </small>
              </h3>
              <div className="qs-items">
                <div className="qs-items-head" aria-hidden="true">
                  <span>#</span>
                  <span>Item</span>
                  <span>Price ({value.currency})</span>
                  <span />
                </div>
                {value.items.map((item, index) => (
                  <div key={item.id} className="qs-item">
                    <span className="qs-item-index">{String(index + 1).padStart(2, '0')}</span>
                    <div className="qs-item-text">
                      <input
                        value={item.title}
                        aria-label={`Item ${index + 1} title`}
                        placeholder="Item title, e.g. UI/UX design"
                        onChange={(event) => setItem(item.id, { title: event.target.value })}
                      />
                      <textarea
                        rows={1}
                        value={item.description}
                        aria-label={`Item ${index + 1} description`}
                        placeholder="What is included (optional)"
                        onChange={(event) => setItem(item.id, { description: event.target.value })}
                      />
                    </div>
                    <input
                      className="qs-item-amount"
                      type="number"
                      min="0"
                      step="0.01"
                      inputMode="decimal"
                      value={item.amount}
                      aria-label={`Item ${index + 1} price`}
                      placeholder="0"
                      onChange={(event) => setItem(item.id, { amount: event.target.value })}
                    />
                    <button
                      type="button"
                      className="qs-item-remove"
                      aria-label={`Remove item ${index + 1}`}
                      disabled={value.items.length === 1}
                      onClick={() =>
                        set({ items: value.items.filter((line) => line.id !== item.id) })
                      }
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  className="qs-add-item"
                  onClick={() =>
                    set({
                      items: [
                        ...value.items,
                        { id: crypto.randomUUID(), title: '', description: '', amount: '' },
                      ],
                    })
                  }
                >
                  <Plus size={15} /> Add item
                </button>
              </div>
            </section>

            <section className="qs-card">
              <h3>
                <span>4</span> Price and terms
              </h3>
              <div className="qs-grid">
                <label>
                  <span>Discount ({value.currency})</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={value.discount}
                    onChange={(event) => set({ discount: event.target.value })}
                    placeholder="0"
                  />
                </label>
                <label>
                  <span>Tax %</span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={value.taxRate}
                    onChange={(event) => set({ taxRate: event.target.value })}
                    placeholder="0"
                  />
                </label>
              </div>
              <label>
                <span>Terms</span>
                <textarea
                  rows={3}
                  value={value.notes}
                  maxLength={600}
                  onChange={(event) => set({ notes: event.target.value })}
                  placeholder="Payment and delivery terms"
                />
              </label>
              <div className="qs-snippets" aria-label="Add a common term">
                {termSnippets.map((snippet) => (
                  <button
                    key={snippet}
                    type="button"
                    disabled={value.notes.includes(snippet)}
                    onClick={() =>
                      set({ notes: [value.notes.trim(), snippet].filter(Boolean).join(' ') })
                    }
                  >
                    <Plus size={12} /> {snippet}
                  </button>
                ))}
              </div>
            </section>
          </div>

          <aside className="qs-summary" aria-label="Quotation summary">
            <div className="qs-paper">
              <div className="qs-paper-top">
                <span>QUOTATION</span>
                <b>{number}</b>
              </div>
              <strong className="qs-paper-subject">
                {value.subject.trim() || 'Untitled quotation'}
              </strong>
              <small>
                {clients.find((client) => client.id === value.clientId)?.label ?? 'No client yet'}
              </small>
              <ul>
                {value.items
                  .filter((item) => item.title.trim() || toNumber(item.amount))
                  .map((item) => (
                    <li key={item.id}>
                      <span>{item.title.trim() || 'Untitled item'}</span>
                      <b>{money(toNumber(item.amount))}</b>
                    </li>
                  ))}
              </ul>
              <dl>
                <div>
                  <dt>Subtotal</dt>
                  <dd>{money(subtotal)}</dd>
                </div>
                {discount > 0 && (
                  <div>
                    <dt>Discount</dt>
                    <dd>− {money(discount)}</dd>
                  </div>
                )}
                {tax > 0 && (
                  <div>
                    <dt>Tax {toNumber(value.taxRate)}%</dt>
                    <dd>{money(tax)}</dd>
                  </div>
                )}
              </dl>
              <div className="qs-paper-total">
                <span>Quoted total</span>
                <strong>{money(total)}</strong>
              </div>
              <p className="qs-paper-valid">
                <CalendarClock size={13} />
                {value.dueDate
                  ? `Valid until ${formatDate(value.dueDate)}${validDays > 0 ? ` · ${validDays} days` : ''}`
                  : 'No expiry date'}
              </p>
            </div>
            <div className="qs-side-fields">
              <label>
                <span>Currency</span>
                <select
                  value={value.currency}
                  onChange={(event) => set({ currency: event.target.value })}
                >
                  {currencies.map((code) => (
                    <option key={code}>{code}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>Status</span>
                <select
                  value={value.status}
                  onChange={(event) => set({ status: event.target.value })}
                >
                  {['Draft', 'Sent', 'Accepted', 'Declined'].map((status) => (
                    <option key={status}>{status}</option>
                  ))}
                </select>
              </label>
            </div>
            {error && (
              <p className="quo-error" role="alert">
                {error}
              </p>
            )}
            <div className="qs-actions">
              <button type="button" className="button button-primary" onClick={() => save(true)}>
                <FileSignature size={16} /> Save and preview
              </button>
              <button type="submit" className="button button-outline">
                {editing ? 'Save changes' : 'Save as draft'}
              </button>
            </div>
          </aside>
        </div>
      </form>
    </FormModal>
  );
}
