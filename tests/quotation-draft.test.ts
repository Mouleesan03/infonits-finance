import { describe, expect, it } from 'vitest';
import { quotationFromDraft } from '@/lib/quotation-draft';

describe('quotationFromDraft', () => {
  it('builds numbered lines, totals and the validity date', () => {
    let next = 1;
    const fields = quotationFromDraft(
      {
        subject: ' Company website ',
        summary: 'A five page website.',
        items: [
          { title: 'Design', description: 'Home and inner pages', amount: 120000.456 },
          { title: 'Build', description: 'Responsive pages', amount: 130000 },
          { title: '', description: 'ignored', amount: 5 },
        ],
        discount: 999999,
        taxRate: 150,
        validDays: 3,
        terms: '50% to start.',
      },
      { issueDate: '2026-12-03', projectId: 'p1', makeId: () => `id-${next++}` },
    );
    expect(fields.items.map((item) => [item.id, item.projectId, item.amount])).toEqual([
      ['line-1', 'p1', 120000.46],
      ['id-1', '', 130000],
    ]);
    expect(fields.amount).toBe(250000.46);
    expect(fields.discount).toBe(250000.46);
    expect(fields.taxRate).toBe(100);
    expect(fields.dueDate).toBe('2026-12-10');
    expect(fields.subject).toBe('Company website');
    expect(fields.notes).toBe('50% to start.');
  });

  it('rejects a draft without priced items', () => {
    expect(() =>
      quotationFromDraft(
        {
          subject: 'x',
          summary: '',
          items: [],
          discount: 0,
          taxRate: 0,
          validDays: 30,
          terms: '',
        },
        { issueDate: '2026-12-03' },
      ),
    ).toThrow();
  });
});
