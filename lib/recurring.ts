export type RecurringFrequency = 'Twice a month' | 'Monthly' | 'Quarterly' | 'Yearly';

export const recurringFrequencies: RecurringFrequency[] = [
  'Twice a month',
  'Monthly',
  'Quarterly',
  'Yearly',
];

const daysInMonth = (year: number, month: number) =>
  new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

/**
 * The next invoice date after `date` (YYYY-MM-DD).
 * "Twice a month" alternates between two days 15 apart: a schedule starting on the
 * 1st runs on the 1st and 16th, one starting on the 10th runs on the 10th and 25th.
 */
export function advanceRecurringDate(date: string, frequency: RecurringFrequency) {
  const value = new Date(`${date}T00:00:00Z`);
  const year = value.getUTCFullYear();
  const month = value.getUTCMonth();
  const day = value.getUTCDate();
  if (frequency === 'Twice a month') {
    if (day <= 15) {
      return new Date(Date.UTC(year, month, Math.min(day + 15, daysInMonth(year, month))))
        .toISOString()
        .slice(0, 10);
    }
    const nextDay = Math.min(Math.max(day - 15, 1), daysInMonth(year, month + 1));
    return new Date(Date.UTC(year, month + 1, nextDay)).toISOString().slice(0, 10);
  }
  const months = frequency === 'Yearly' ? 12 : frequency === 'Quarterly' ? 3 : 1;
  // Keep the same day of month, using the last day when the month is shorter.
  const target = month + months;
  const clamped = Math.min(day, daysInMonth(year, target));
  return new Date(Date.UTC(year, target, clamped)).toISOString().slice(0, 10);
}
