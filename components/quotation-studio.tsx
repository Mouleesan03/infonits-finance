'use client';

import { useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  FileSignature,
  Loader2,
  Send,
  Sparkles,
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
