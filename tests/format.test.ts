import { describe, expect, it } from 'vitest';
import {
  formatCompactMoney,
  formatCompactNumber,
  formatDate,
  formatDateTime,
  formatMoney,
  formatMonth,
  formatNumber,
  formatShortDate,
} from '@/lib/format';

describe('money and numbers', () => {
  it('formats full amounts with the currency code and no trailing zeros', () => {
    expect(formatMoney(125000)).toBe('LKR 125,000');
    expect(formatMoney(1200.5, 'USD')).toBe('USD 1,200.5');
    expect(formatMoney(2120000.004)).toBe('LKR 2,120,000');
  });

  it('puts the minus sign before the currency', () => {
    expect(formatMoney(-12600)).toBe('-LKR 12,600');
    expect(formatCompactMoney(-12600)).toBe('-LKR 12.6K');
  });

  it('shortens large amounts and keeps small ones exact', () => {
    expect(formatCompactMoney(2107400)).toBe('LKR 2.1M');
    expect(formatCompactMoney(316800)).toBe('LKR 316.8K');
    expect(formatCompactMoney(950)).toBe('LKR 950');
    expect(formatCompactNumber(1600)).toBe('1.6K');
  });

  it('never shows -0 or floating-point noise', () => {
    expect(formatMoney(-0.001)).toBe('LKR 0');
    expect(formatNumber(0.1 + 0.2)).toBe('0.3');
    expect(formatMoney(Number.NaN)).toBe('LKR 0');
  });
});

describe('dates', () => {
  it('formats calendar dates the same way everywhere', () => {
    expect(formatDate('2026-11-27')).toBe('27 Nov 2026');
    expect(formatShortDate('2026-11-27')).toBe('27 Nov');
    expect(formatMonth('2026-12')).toBe('Dec 2026');
    expect(formatMonth('2026-12-15')).toBe('Dec 2026');
  });

  it('handles empty and unreadable values', () => {
    expect(formatDate('')).toBe('');
    expect(formatDate(undefined)).toBe('');
    expect(formatDate('not a date')).toBe('not a date');
  });

  it('shows timestamps in Sri Lanka time', () => {
    expect(formatDateTime('2026-11-27T08:35:00Z')).toBe('27 Nov 2026, 14:05');
  });
});
