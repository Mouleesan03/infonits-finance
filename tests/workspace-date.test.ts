import { expect, it } from 'vitest';
import { formatWorkspaceMonth, workspaceToday } from '@/lib/workspace-date';

it('rolls into December at midnight in Sri Lanka and formats November independently', () => {
  expect(workspaceToday(new Date('2026-11-30T18:29:59Z'))).toBe('2026-11-30');
  expect(workspaceToday(new Date('2026-11-30T18:30:00Z'))).toBe('2026-12-01');
  expect(formatWorkspaceMonth('2026-11')).toBe('November 2026');
});
