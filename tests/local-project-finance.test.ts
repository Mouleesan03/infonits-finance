import { describe, expect, it } from 'vitest';
import { projectBalance, projectValueAfterDiscount } from '@/lib/local-project-finance';

const project = {
  value: 1000,
  discount: 100,
  exchangeRate: 300,
  advance: 200,
  workDue: 80,
  workPaid: 20,
};

describe('local project finance', () => {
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

  it('supports older records without a discount and caps the discounted value at zero', () => {
    expect(projectBalance({ ...project, discount: undefined })).toEqual({
      original: 700,
      lkr: 210_000,
    });
    expect(projectValueAfterDiscount({ value: 100, discount: 150 })).toBe(0);
  });
});
