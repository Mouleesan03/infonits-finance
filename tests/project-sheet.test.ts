import { describe, expect, it } from 'vitest';
import { emptyProjectDraft, parseProjectDraft } from '@/components/project-sheet';

const draft = (patch: Partial<typeof emptyProjectDraft>) => ({ ...emptyProjectDraft, ...patch });

describe('parseProjectDraft', () => {
  it('asks for a name and an amount', () => {
    expect(parseProjectDraft(draft({ value: '100' }), '2026-12-03')).toEqual({
      error: 'Add a project name.',
    });
    expect(parseProjectDraft(draft({ project: 'Site' }), '2026-12-03')).toEqual({
      error: 'Add the project amount.',
    });
  });

  it('rejects a discount larger than the amount and a missing rate', () => {
    expect(
      parseProjectDraft(draft({ project: 'Site', value: '100', discount: '150' }), '2026-12-03'),
    ).toEqual({ error: 'The discount cannot be more than the project amount.' });
    expect(
      parseProjectDraft(
        draft({ project: 'Site', value: '100', currency: 'USD', exchangeRate: '' }),
        '2026-12-03',
      ),
    ).toEqual({ error: 'Add the exchange rate to LKR.' });
  });

  it('returns clean values with the default month', () => {
    const result = parseProjectDraft(
      draft({
        project: '  Mobile app ',
        phase: ' Phase 1 ',
        value: '3000',
        discount: '200',
        advance: '1000',
        workDue: '500',
        currency: 'USD',
        exchangeRate: '305',
      }),
      '2026-12-03',
    );
    expect(result).toEqual({
      values: {
        project: 'Mobile app',
        clientId: '',
        phase: 'Phase 1',
        note: '',
        currency: 'USD',
        exchangeRate: 305,
        value: 3000,
        discount: 200,
        advance: 1000,
        workDue: 500,
        workPaid: 0,
        recurring: false,
        createdAt: '2026-12-03',
        startMonth: '2026-12',
        endDate: undefined,
      },
    });
  });
});
