'use client';

import { useState } from 'react';
import { CalendarClock, ChevronLeft, ChevronRight } from 'lucide-react';
import { formatDate } from '@/lib/format';
import {
  addDays,
  addMonths,
  compareWithBank,
  ticketBalance,
  ticketSchedule,
  type GoldLoanTicket,
} from '@/lib/gold-loan';
import { FormModal } from './ui/form-modal';

const money = (value: number) =>
  `${value < 0 ? '-' : ''}LKR ${Math.abs(value).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const monthLabel = (month: string) =>
  new Date(`${month}-01T00:00:00`).toLocaleDateString('en-GB', {
    month: 'long',
    year: 'numeric',
  });

/**
 * Day-by-day amounts to clear one ticket, a month at a time, with a check of the bank's
 * figure against the estimate.
 */
export function GoldTicketSchedule({
  ticket,
  today,
  onClose,
}: {
  ticket: GoldLoanTicket;
  today: string;
  onClose: () => void;
}) {
  const firstMonth = ticket.startDate.slice(0, 7);
  const lastMonth = (ticket.maturityDate ?? addMonths(today, 12)).slice(0, 7);
  const [month, setMonth] = useState(() =>
    today.slice(0, 7) < firstMonth ? firstMonth : today.slice(0, 7),
  );
  const [checkDate, setCheckDate] = useState(today);
  const [bankAmount, setBankAmount] = useState('');

  const monthEnd = addDays(addMonths(`${month}-01`, 1), -1);
  const rows = ticketSchedule(ticket, `${month}-01`, monthEnd);
  const perDay = ticketBalance(ticket, today).dailyInterest;
  const amount = Number(bankAmount);
  const check = amount > 0 ? compareWithBank(ticket, checkDate || today, amount) : null;

  return (
    <FormModal
      title={`Day by day · #${ticket.ticketNumber}`}
      subtitle={`${ticket.bank} · ${ticket.annualRate}% a year · ${money(perDay)} a day. Payable = principal + principal × ${ticket.annualRate}% ÷ 365 × days.`}
      icon={<CalendarClock size={19} />}
      className="gl-schedule-modal"
      onClose={onClose}
    >
      <div className="gl-schedule">
        <section className="gl-bank-check" aria-label="Check the bank's amount">
          <h4>Check the bank&apos;s amount</h4>
          <div className="gl-bank-fields">
            <label>
              <span>Date</span>
              <input
                type="date"
                value={checkDate}
                min={ticket.startDate}
                onChange={(event) => setCheckDate(event.target.value)}
              />
            </label>
            <label>
              <span>Amount the bank asks (LKR)</span>
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                placeholder="e.g. 2411433.22"
                value={bankAmount}
                onChange={(event) => setBankAmount(event.target.value)}
              />
            </label>
          </div>
          {check && (
            <dl className="gl-bank-result">
              <div>
                <dt>Estimate here · {check.days} days</dt>
                <dd>{money(check.estimate)}</dd>
              </div>
              <div>
                <dt>Bank&apos;s interest</dt>
                <dd>{money(check.bankInterest)}</dd>
              </div>
              <div>
                <dt>Difference</dt>
                <dd className={check.matches ? 'is-good' : 'is-warn'}>
                  {Math.abs(check.difference) < 1
                    ? 'Matches'
                    : `${money(Math.abs(check.difference))} ${check.difference < 0 ? 'less' : 'more'}`}
                </dd>
              </div>
              {check.matches && Math.abs(check.difference) >= 1 && (
                <p>
                  Within one day&apos;s interest of the estimate: the difference is likely a bank
                  charge or rounding.
                </p>
              )}
              {!check.matches && (
                <p>
                  The bank&apos;s amount fits a loan of about <b>{money(check.loanFits)}</b> at{' '}
                  {ticket.annualRate}% for {check.days} days. If that is the{' '}
                  <b>Advance / Overdraft</b> on the ticket, edit the ticket&apos;s loan amount to it
                  (not the &quot;Amount Payable&quot; total). Otherwise the bank counts from another
                  date or rate: its interest equals {check.bankDays} days at {ticket.annualRate}%,
                  or {check.bankRate}% a year.
                </p>
              )}
            </dl>
          )}
        </section>

        <div className="gl-schedule-nav">
          <button
            type="button"
            aria-label="Previous month"
            disabled={month <= firstMonth}
            onClick={() => setMonth(addMonths(`${month}-01`, -1).slice(0, 7))}
          >
            <ChevronLeft size={16} />
          </button>
          <strong>{monthLabel(month)}</strong>
          <button
            type="button"
            aria-label="Next month"
            disabled={month >= lastMonth}
            onClick={() => setMonth(addMonths(`${month}-01`, 1).slice(0, 7))}
          >
            <ChevronRight size={16} />
          </button>
        </div>

        {rows.length === 0 ? (
          <p className="gl-empty">Nothing to pay in this month.</p>
        ) : (
          <div className="gl-schedule-table">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Days</th>
                  <th>Interest</th>
                  <th>Payable</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr
                    key={row.date}
                    className={[
                      row.date === today ? 'is-today' : '',
                      row.date === ticket.maturityDate ? 'is-maturity' : '',
                      row.date === checkDate && check ? 'is-checked' : '',
                    ].join(' ')}
                    onClick={() => setCheckDate(row.date)}
                  >
                    <td>
                      {formatDate(row.date)}
                      {row.date === today && <em>Today</em>}
                      {row.date === ticket.maturityDate && <em>Maturity</em>}
                    </td>
                    <td>{row.days}</td>
                    <td>{money(row.interest)}</td>
                    <td>
                      <b>{money(row.payable)}</b>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </FormModal>
  );
}
