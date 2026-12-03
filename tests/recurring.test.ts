import { describe, expect, it } from 'vitest';
import { advanceRecurringDate } from '@/lib/recurring';

const run = (
  start: string,
  times: number,
  frequency: Parameters<typeof advanceRecurringDate>[1],
) => {
  const dates = [start];
  for (let i = 0; i < times; i += 1) dates.push(advanceRecurringDate(dates.at(-1)!, frequency));
  return dates;
};

describe('advanceRecurringDate', () => {
  it('runs twice a month on two days 15 apart', () => {
    expect(run('2026-12-01', 4, 'Twice a month')).toEqual([
      '2026-12-01',
      '2026-12-16',
      '2027-01-01',
      '2027-01-16',
      '2027-02-01',
    ]);
    expect(run('2026-12-10', 3, 'Twice a month')).toEqual([
      '2026-12-10',
      '2026-12-25',
      '2027-01-10',
      '2027-01-25',
    ]);
  });

  it('stays inside short months', () => {
    expect(advanceRecurringDate('2027-02-15', 'Twice a month')).toBe('2027-02-28');
    expect(advanceRecurringDate('2027-01-31', 'Monthly')).toBe('2027-02-28');
  });

  it('keeps monthly, quarterly and yearly schedules', () => {
    expect(advanceRecurringDate('2026-12-05', 'Monthly')).toBe('2027-01-05');
    expect(advanceRecurringDate('2026-12-05', 'Quarterly')).toBe('2027-03-05');
    expect(advanceRecurringDate('2026-12-05', 'Yearly')).toBe('2027-12-05');
  });
});
