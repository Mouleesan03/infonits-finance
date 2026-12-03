// One place for how money, numbers and dates look across the workspace.
// Every page imports from here so the same value always reads the same way.

const fullNumber = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const compactNumber = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumFractionDigits: 1,
});
const dayMonthYear = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});
const dayMonth = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});
const monthYear = new Intl.DateTimeFormat('en-GB', {
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});
const dateTime = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Asia/Colombo',
});

const finite = (value: number) => (Number.isFinite(value) ? value : 0);
// Avoid "-0" and floating-point noise such as 0.30000000000000004.
const clean = (value: number) => {
  const rounded = Math.round(finite(value) * 100) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
};

/** 1,234,567.5 */
export function formatNumber(value: number) {
  return fullNumber.format(clean(value));
}

/** 2.1M, 316.8K, 950 */
export function formatCompactNumber(value: number) {
  const amount = clean(value);
  return Math.abs(amount) < 1000 ? fullNumber.format(amount) : compactNumber.format(amount);
}

/** LKR 125,000 · USD 1,200.5 · -LKR 12,600 */
export function formatMoney(value: number, currency = 'LKR') {
  const amount = clean(value);
  return `${amount < 0 ? '-' : ''}${currency} ${fullNumber.format(Math.abs(amount))}`;
}

/** LKR 2.1M · USD 1.2K · -LKR 12.6K (use with formatMoney in a title for the exact value) */
export function formatCompactMoney(value: number, currency = 'LKR') {
  const amount = clean(value);
  return `${amount < 0 ? '-' : ''}${currency} ${formatCompactNumber(Math.abs(amount))}`;
}

function parseDate(value: string) {
  if (!value) return null;
  // Plain YYYY-MM-DD dates are calendar days, so read them as UTC to avoid
  // shifting a day in other time zones.
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T00:00:00Z`)
    : /^\d{4}-\d{2}$/.test(value)
      ? new Date(`${value}-01T00:00:00Z`)
      : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** 27 Nov 2026 */
export function formatDate(value: string | undefined | null) {
  if (!value) return '';
  const date = parseDate(value);
  return date ? dayMonthYear.format(date) : value;
}

/** 27 Nov (for compact lists inside the current year) */
export function formatShortDate(value: string | undefined | null) {
  if (!value) return '';
  const date = parseDate(value);
  return date ? dayMonth.format(date) : value;
}

/** Nov 2026 */
export function formatMonth(value: string | undefined | null) {
  if (!value) return '';
  const date = parseDate(value.slice(0, 7));
  return date ? monthYear.format(date) : value;
}

/** 27 Nov 2026, 14:05 (Sri Lanka time) */
export function formatDateTime(value: string | undefined | null) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : dateTime.format(date);
}
