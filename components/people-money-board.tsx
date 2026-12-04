'use client';

import { useImperativeHandle, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  HandCoins,
  Pencil,
  Plus,
  Trash2,
  Undo2,
  UsersRound,
} from 'lucide-react';
import { formatCompactMoney, formatDate, formatMoney } from '@/lib/format';
import {
  dueState,
  peopleSummary,
  personLoanBalance,
  type PersonLoan,
  type PersonLoanDirection,
} from '@/lib/person-loans';
import { FormModal } from './ui/form-modal';
import { ConfirmDialog } from './ui/confirm-dialog';

type Filter = 'open' | 'borrowed' | 'lent' | 'settled';

const filterLabels: Record<Filter, string> = {
  open: 'Open',
  borrowed: 'I owe',
  lent: 'Owed to me',
  settled: 'Settled',
};

type LoanDraft = {
  id?: string;
  person: string;
  direction: PersonLoanDirection;
  amount: string;
  date: string;
  dueDate: string;
  note: string;
};

type RepayDraft = { loanId: string; date: string; amount: string };

/** Lets the Finance tracker's Add menu open this board's form. */
export type PeopleMoneyBoardHandle = { add: () => void };

export function PeopleMoneyBoard({
  items,
  today,
  onChange,
  ref,
}: {
  ref?: React.Ref<PeopleMoneyBoardHandle>;
  items: PersonLoan[];
  today: string;
  onChange: (value: PersonLoan[]) => void;
}) {
  const [filter, setFilter] = useState<Filter>('open');
  const [draft, setDraft] = useState<LoanDraft | null>(null);
  const [repay, setRepay] = useState<RepayDraft | null>(null);
  const [removing, setRemoving] = useState<PersonLoan | null>(null);
  const summary = peopleSummary(items);

  function add() {
    setDraft({ person: '', direction: 'borrowed', amount: '', date: today, dueDate: '', note: '' });
  }

  useImperativeHandle(ref, () => ({ add }));
  const people = [...new Set(items.map((item) => item.person.trim()).filter(Boolean))];

  const shown = items
    .filter((item) => {
      const { settled } = personLoanBalance(item);
      if (filter === 'settled') return settled;
      if (settled) return false;
      return filter === 'open' || item.direction === filter;
    })
    .toSorted(
      (left, right) =>
        (left.dueDate || '9999').localeCompare(right.dueDate || '9999') ||
        right.date.localeCompare(left.date),
    );
  const overdue = items.filter((item) => dueState(item, today) === 'overdue');

  function save(event: React.FormEvent) {
    event.preventDefault();
    if (!draft) return;
    const amount = Number(draft.amount);
    if (!draft.person.trim() || !(amount > 0)) return;
    const fields = {
      person: draft.person.trim(),
      direction: draft.direction,
      amount,
      date: draft.date || today,
      dueDate: draft.dueDate || undefined,
      note: draft.note.trim() || undefined,
    };
    onChange(
      draft.id
        ? items.map((item) => (item.id === draft.id ? { ...item, ...fields } : item))
        : [{ id: crypto.randomUUID(), repayments: [], ...fields }, ...items],
    );
    setDraft(null);
  }

  function saveRepayment(event: React.FormEvent) {
    event.preventDefault();
    if (!repay) return;
    const amount = Number(repay.amount);
    if (!(amount > 0)) return;
    onChange(
      items.map((item) =>
        item.id === repay.loanId
          ? {
              ...item,
              repayments: [
                ...(item.repayments ?? []),
                { id: crypto.randomUUID(), date: repay.date || today, amount },
              ],
            }
          : item,
      ),
    );
    setRepay(null);
  }

  const repayLoan = repay ? items.find((item) => item.id === repay.loanId) : undefined;
  const repayLeft = repayLoan ? personLoanBalance(repayLoan).outstanding : 0;

  return (
    <section className="gl-board" aria-labelledby="pm-title">
      <header className="gl-head">
        <div>
          <h2 id="pm-title">Money with people</h2>
          <p>Money you borrowed from someone or lent to someone, and what is still left.</p>
        </div>
        <div className="gl-head-actions">
          <button type="button" className="button button-primary button-sm" onClick={add}>
            <Plus size={15} />
            Add money record
          </button>
        </div>
      </header>

      <div className="gl-kpis pm-kpis">
        <article className="gl-kpi is-interest">
          <span>I owe people</span>
          <strong title={formatMoney(summary.iOwe)}>{formatMoney(summary.iOwe)}</strong>
          <small>Money I got and must give back</small>
        </article>
        <article className="gl-kpi is-saving">
          <span>People owe me</span>
          <strong title={formatMoney(summary.owedToMe)}>{formatMoney(summary.owedToMe)}</strong>
          <small>Money I gave and should get back</small>
        </article>
        <article className="gl-kpi">
          <span>Net</span>
          <strong className={summary.net < 0 ? 'is-negative' : ''}>
            {formatMoney(summary.net)}
          </strong>
          <small>{summary.net < 0 ? 'You owe more than you are owed' : 'You are owed more'}</small>
        </article>
      </div>

      {overdue.length > 0 && (
        <ul className="gl-signals" aria-label="Overdue">
          {overdue.map((item) => (
            <li key={item.id} className="is-bad">
              <HandCoins size={15} />
              <span>
                {item.direction === 'borrowed'
                  ? `You were to pay ${item.person} back by ${formatDate(item.dueDate)}: ${formatMoney(personLoanBalance(item).outstanding)} left.`
                  : `${item.person} was to pay you back by ${formatDate(item.dueDate)}: ${formatMoney(personLoanBalance(item).outstanding)} left.`}
              </span>
            </li>
          ))}
        </ul>
      )}

      <article className="fin-card gl-card">
        <header>
          <div className="gl-card-title">
            <span className="fin-icon">
              <UsersRound size={16} />
            </span>
            <div>
              <h2>By person</h2>
              <p>Each record keeps its own repayments.</p>
            </div>
          </div>
          <div className="fin-periods pm-filter" role="tablist" aria-label="Show">
            {(Object.keys(filterLabels) as Filter[]).map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={filter === key}
                className={filter === key ? 'active' : ''}
                onClick={() => setFilter(key)}
              >
                {filterLabels[key]}
              </button>
            ))}
          </div>
        </header>

        {summary.people.length > 0 && (
          <div className="gl-places">
            {summary.people.map((person) => (
              <span key={person.person} title={`${person.open} open`}>
                {person.person}
                <b className={person.net < 0 ? 'is-negative' : 'pm-positive'}>
                  {person.net < 0 ? 'I owe ' : 'Owes me '}
                  {formatCompactMoney(Math.abs(person.net))}
                </b>
              </span>
            ))}
          </div>
        )}

        {shown.length === 0 ? (
          <p className="gl-empty">
            {items.length === 0
              ? 'Nothing yet. Add money you got from someone or gave to someone.'
              : 'Nothing here.'}
          </p>
        ) : (
          <ul className="gl-list">
            {shown.map((item) => {
              const balance = personLoanBalance(item);
              const due = dueState(item, today);
              const borrowed = item.direction === 'borrowed';
              return (
                <li key={item.id} className={balance.settled ? 'is-cleared' : ''}>
                  <div className="gl-item-head">
                    <div>
                      <strong>{item.person}</strong>
                      <span className={`pm-direction ${borrowed ? 'is-borrowed' : 'is-lent'}`}>
                        {borrowed ? <ArrowDownLeft size={12} /> : <ArrowUpRight size={12} />}
                        {borrowed ? 'I got from them' : 'I gave to them'} · {formatDate(item.date)}
                      </span>
                    </div>
                    {balance.settled ? (
                      <em className="gl-tag is-good">Settled</em>
                    ) : item.dueDate ? (
                      <em
                        className={`gl-tag ${due === 'overdue' ? 'is-bad' : due === 'soon' ? 'is-warn' : ''}`}
                      >
                        {due === 'overdue' ? 'Overdue' : 'Due'} {formatDate(item.dueDate)}
                      </em>
                    ) : null}
                  </div>
                  <dl className="gl-figures">
                    <div>
                      <dt>Amount</dt>
                      <dd>{formatMoney(item.amount)}</dd>
                    </div>
                    <div>
                      <dt>{borrowed ? 'Paid back' : 'Got back'}</dt>
                      <dd>{formatMoney(balance.repaid)}</dd>
                    </div>
                    <div>
                      <dt>Left</dt>
                      <dd className="is-strong">{formatMoney(balance.outstanding)}</dd>
                    </div>
                    {(item.repayments ?? []).length > 0 && (
                      <div>
                        <dt>Last {borrowed ? 'payment' : 'received'}</dt>
                        <dd>{formatDate(item.repayments.at(-1)?.date)}</dd>
                      </div>
                    )}
                  </dl>
                  {item.note && <p className="gl-note">{item.note}</p>}
                  <div className="gl-actions">
                    {!balance.settled && (
                      <button
                        type="button"
                        className="button button-outline button-sm"
                        onClick={() => setRepay({ loanId: item.id, date: today, amount: '' })}
                      >
                        <HandCoins size={14} />
                        {borrowed ? 'Pay back' : 'Got back'}
                      </button>
                    )}
                    {(item.repayments ?? []).length > 0 && (
                      <button
                        type="button"
                        className="button button-ghost button-sm"
                        onClick={() =>
                          onChange(
                            items.map((entry) =>
                              entry.id === item.id
                                ? { ...entry, repayments: entry.repayments.slice(0, -1) }
                                : entry,
                            ),
                          )
                        }
                      >
                        <Undo2 size={14} />
                        Undo last
                      </button>
                    )}
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={`Edit record for ${item.person}`}
                      onClick={() =>
                        setDraft({
                          id: item.id,
                          person: item.person,
                          direction: item.direction,
                          amount: String(item.amount),
                          date: item.date,
                          dueDate: item.dueDate ?? '',
                          note: item.note ?? '',
                        })
                      }
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={`Delete record for ${item.person}`}
                      onClick={() => setRemoving(item)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </article>

      {draft && (
        <FormModal
          title={draft.id ? 'Edit money record' : 'Add money record'}
          subtitle="Money between you and a person, with no interest."
          icon={<UsersRound size={19} />}
          onClose={() => setDraft(null)}
        >
          <form className="office-form gl-form" onSubmit={save}>
            <label>
              <span>Person *</span>
              <input
                required
                list="pm-people"
                value={draft.person}
                onChange={(e) => setDraft({ ...draft, person: e.target.value })}
              />
              <datalist id="pm-people">
                {people.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </label>
            <label>
              <span>Type</span>
              <select
                value={draft.direction}
                onChange={(e) =>
                  setDraft({ ...draft, direction: e.target.value as PersonLoanDirection })
                }
              >
                <option value="borrowed">I got money from them (I owe)</option>
                <option value="lent">I gave money to them (they owe)</option>
              </select>
            </label>
            <label>
              <span>Amount (LKR) *</span>
              <input
                required
                type="number"
                min="1"
                step="0.01"
                inputMode="decimal"
                value={draft.amount}
                onChange={(e) => setDraft({ ...draft, amount: e.target.value })}
              />
            </label>
            <label>
              <span>Date</span>
              <input
                type="date"
                value={draft.date}
                onChange={(e) => setDraft({ ...draft, date: e.target.value })}
              />
            </label>
            <label>
              <span>Pay back by</span>
              <input
                type="date"
                value={draft.dueDate}
                onChange={(e) => setDraft({ ...draft, dueDate: e.target.value })}
              />
            </label>
            <label className="wide">
              <span>Note</span>
              <input
                value={draft.note}
                onChange={(e) => setDraft({ ...draft, note: e.target.value })}
              />
            </label>
            <button className="button button-primary" type="submit">
              <Check size={16} />
              Save record
            </button>
          </form>
        </FormModal>
      )}

      {repay && repayLoan && (
        <FormModal
          title={
            repayLoan.direction === 'borrowed'
              ? `Pay back ${repayLoan.person}`
              : `Money back from ${repayLoan.person}`
          }
          subtitle={`${formatMoney(repayLeft)} left of ${formatMoney(repayLoan.amount)}.`}
          icon={<HandCoins size={19} />}
          onClose={() => setRepay(null)}
        >
          <form className="office-form gl-form" onSubmit={saveRepayment}>
            <label>
              <span>Date</span>
              <input
                type="date"
                value={repay.date}
                onChange={(e) => setRepay({ ...repay, date: e.target.value })}
              />
            </label>
            <label>
              <span>Amount (LKR) *</span>
              <input
                required
                type="number"
                min="1"
                step="0.01"
                inputMode="decimal"
                value={repay.amount}
                onChange={(e) => setRepay({ ...repay, amount: e.target.value })}
              />
            </label>
            <p className="gl-form-hint wide">
              <button
                type="button"
                className="button button-ghost button-sm"
                onClick={() => setRepay({ ...repay, amount: String(repayLeft) })}
              >
                All of it ({formatMoney(repayLeft)})
              </button>
            </p>
            <button className="button button-primary" type="submit">
              <Check size={16} />
              Save
            </button>
          </form>
        </FormModal>
      )}

      {removing && (
        <ConfirmDialog
          title={`Delete the record for ${removing.person}?`}
          description="The record and its repayments are removed."
          confirmLabel="Delete"
          onConfirm={() => {
            onChange(items.filter((item) => item.id !== removing.id));
            setRemoving(null);
          }}
          onCancel={() => setRemoving(null)}
        />
      )}
    </section>
  );
}
