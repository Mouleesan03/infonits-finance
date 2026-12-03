import { describe, expect, it } from 'vitest';
import {
  projectBalance,
  projectToCollect,
  projectCompletionMonth,
  projectValueAfterDiscount,
  resolveProjectPaymentStatus,
  summarizeProjectAmounts,
} from '@/lib/local-project-finance';

const project = {
  value: 1000,
  discount: 100,
  exchangeRate: 300,
  advance: 200,
  workDue: 80,
  workPaid: 20,
};

describe('local project finance', () => {
  it('honors manual status even when recorded payments imply a different status', () => {
    expect(resolveProjectPaymentStatus('Waiting', 'Overdue', 200, 1000)).toBe('Overdue');
    expect(resolveProjectPaymentStatus('Waiting', 'Waiting', 1000, 1000)).toBe('Waiting');
    expect(resolveProjectPaymentStatus('Waiting', 'Paid', 200, 1000)).toBe('Paid');
  });

  it('retains automatic payment status for older projects and when switching back to Auto', () => {
    expect(resolveProjectPaymentStatus('Waiting', undefined, 1000, 1000)).toBe('Paid');
    expect(resolveProjectPaymentStatus('Waiting', undefined, 200, 1000)).toBe('Partial');
    expect(resolveProjectPaymentStatus('Overdue', undefined, 0, 1000)).toBe('Overdue');
  });

  it('deducts the discount, advance, and work costs in both currencies', () => {
    expect(projectValueAfterDiscount(project)).toBe(900);
    expect(projectBalance(project)).toEqual({ original: 600, lkr: 180_000 });
  });

  it('uses synced payment totals in place of the manual advance', () => {
    expect(projectBalance({ ...project, receivedLkr: 90_000 })).toEqual({
      original: 500,
      lkr: 150_000,
    });
  });

  it('sums mixed-currency project amounts and uses synced receipts without counting advances twice', () => {
    expect(
      summarizeProjectAmounts([
        { ...project, receivedLkr: 90_000 },
        { value: 25_000, exchangeRate: 1, advance: 5_000, workDue: 0, workPaid: 0 },
      ]),
    ).toEqual({
      value: 325_000,
      valueAfterDiscount: 295_000,
      received: 95_000,
      work: 30_000,
      balance: 170_000,
      toCollect: 200_000,
    });
  });

  it('supports older records without a discount and caps the discounted value at zero', () => {
    expect(projectBalance({ ...project, discount: undefined })).toEqual({
      original: 700,
      lkr: 210_000,
    });
    expect(projectValueAfterDiscount({ value: 100, discount: 150 })).toBe(0);
  });

  it('uses a one-off project’s completion month and keeps recurring work active after payment', () => {
    const oneOff = { recurring: false, status: 'Paid' as const, startMonth: '2026-10' };
    expect(projectCompletionMonth(oneOff, '2026-11')).toBe('2026-11');
    expect(projectCompletionMonth({ ...oneOff, completedMonth: '2026-12' }, '2026-11')).toBe(
      '2026-12',
    );
    expect(projectCompletionMonth(oneOff)).toBe('2026-10');
    expect(projectCompletionMonth({ ...oneOff, status: 'Waiting' })).toBeUndefined();
    expect(projectCompletionMonth({ ...oneOff, recurring: true }, '2026-11')).toBeUndefined();
  });
});

describe('projectToCollect', () => {
  it('is value after discount minus received, never below zero', () => {
    const base = {
      value: 1000,
      discount: 100,
      exchangeRate: 2,
      advance: 0,
      workDue: 0,
      workPaid: 0,
    };
    expect(projectToCollect({ ...base, receivedLkr: 600 })).toEqual({ original: 600, lkr: 1200 });
    expect(projectToCollect({ ...base, advance: 400 })).toEqual({ original: 500, lkr: 1000 });
    expect(projectToCollect({ ...base, receivedLkr: 5000 })).toEqual({ original: 0, lkr: 0 });
  });
});
