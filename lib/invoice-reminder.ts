import { formatDate, formatNumber } from './format';

/** A short, polite payment reminder that fits a WhatsApp message. */
export function invoiceReminderMessage({
  name,
  number,
  currency,
  balance,
  dueDate,
  today,
}: {
  name?: string;
  number: string;
  currency: string;
  balance: number;
  dueDate?: string;
  today: string;
}) {
  const amount = `${currency} ${formatNumber(balance)}`;
  const late =
    dueDate && dueDate < today
      ? Math.round(
          (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${dueDate}T00:00:00Z`)) / 86_400_000,
        )
      : 0;
  const when = !dueDate
    ? ''
    : late > 0
      ? ` It was due on ${formatDate(dueDate)} (${late} ${late === 1 ? 'day' : 'days'} ago).`
      : dueDate === today
        ? ' It is due today.'
        : ` It is due on ${formatDate(dueDate)}.`;
  return `Hello ${name || 'there'}, this is a friendly reminder that invoice ${number} has a balance of ${amount}.${when} Please let us know once payment has been arranged. Thank you, Infonits.`;
}
