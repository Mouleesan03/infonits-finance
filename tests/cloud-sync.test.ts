import { describe, expect, it } from 'vitest';
import {
  resolveCloudSnapshot,
  writeMerged,
  type CloudSnapshot,
  type WorkspaceTable,
} from '@/components/local-cloud-sync';

function snapshot(rows: Array<{ id: string; name: string; manualStatus?: string }>): CloudSnapshot {
  return { finance: { rows }, office: {} };
}

describe('cloud workspace conflict resolution', () => {
  it('preserves a manual project status across cloud refresh and clears it when Auto is selected', () => {
    const automatic = snapshot([{ id: '1', name: 'Project' }]);
    const manual = snapshot([{ id: '1', name: 'Project', manualStatus: 'Overdue' }]);

    expect(resolveCloudSnapshot(manual, automatic, automatic)).toEqual(manual);
    expect(resolveCloudSnapshot(manual, automatic, manual)).toEqual(automatic);
  });

  it('merges a manual invoice status with an independent edit on another device', () => {
    const baseline = { finance: {}, office: { documents: [{ id: '1', status: 'Pending' }] } };
    const local = {
      ...baseline,
      office: { documents: [{ id: '1', status: 'Pending', statusOverride: 'Sent' }] },
    };
    const remote = {
      ...baseline,
      office: { documents: [{ id: '1', status: 'Pending', notes: 'Updated' }] },
    };

    expect(resolveCloudSnapshot(remote, local, baseline).office.documents).toEqual([
      { id: '1', status: 'Pending', statusOverride: 'Sent', notes: 'Updated' },
    ]);
  });

  it('accepts a newer cloud copy when this device has not changed', () => {
    const baseline = snapshot([{ id: '1', name: 'Original' }]);
    const remote = snapshot([{ id: '1', name: 'Edited on phone' }]);

    expect(resolveCloudSnapshot(remote, baseline, baseline)).toEqual(remote);
  });

  it('keeps an unsaved device change when the cloud still matches the baseline', () => {
    const baseline = snapshot([{ id: '1', name: 'Original' }]);
    const local = snapshot([{ id: '1', name: 'Edited on laptop' }]);

    expect(resolveCloudSnapshot(baseline, local, baseline)).toEqual(local);
  });

  it('combines records on a first connection without losing either device', () => {
    const remote = snapshot([{ id: '1', name: 'Phone project' }]);
    const local = snapshot([{ id: '2', name: 'Laptop project' }]);

    expect(resolveCloudSnapshot(remote, local, null).finance.rows).toEqual([
      { id: '1', name: 'Phone project' },
      { id: '2', name: 'Laptop project' },
    ]);
  });

  it('does not treat JSON object key order as a data change', () => {
    const baseline: CloudSnapshot = {
      finance: { rows: [], month: '2026-10' },
      office: { documents: [], users: [] },
    };
    const remote: CloudSnapshot = {
      office: { users: [], documents: [] },
      finance: { month: '2026-10', rows: [] },
    };

    expect(resolveCloudSnapshot(remote, baseline, baseline)).toEqual(baseline);
  });

  it('keeps a local deletion when the cloud copy is unchanged', () => {
    const baseline = snapshot([
      { id: '1', name: 'Keep' },
      { id: '2', name: 'Delete me' },
    ]);
    const local = snapshot([{ id: '1', name: 'Keep' }]);

    expect(resolveCloudSnapshot(baseline, local, baseline)).toEqual(local);
  });

  it('accepts a deletion made on another device when local data is unchanged', () => {
    const baseline = snapshot([
      { id: '1', name: 'Keep' },
      { id: '2', name: 'Delete on phone' },
    ]);
    const remote = snapshot([{ id: '1', name: 'Keep' }]);

    expect(resolveCloudSnapshot(remote, baseline, baseline)).toEqual(remote);
  });

  it('preserves independent edits to different records', () => {
    const baseline = snapshot([
      { id: '1', name: 'First' },
      { id: '2', name: 'Second' },
    ]);
    const remote = snapshot([
      { id: '1', name: 'Phone edit' },
      { id: '2', name: 'Second' },
    ]);
    const local = snapshot([
      { id: '1', name: 'First' },
      { id: '2', name: 'Laptop edit' },
    ]);

    expect(resolveCloudSnapshot(remote, local, baseline).finance.rows).toEqual([
      { id: '1', name: 'Phone edit' },
      { id: '2', name: 'Laptop edit' },
    ]);
  });
});

/** An in-memory local_workspaces row with compare-and-set on updated_at, like Postgres. */
function fakeTable(initial: CloudSnapshot | null, beforeWrite?: (row: FakeRow) => void) {
  const state: { row: FakeRow | null; writes: number; tick: number } = {
    row: initial ? { data: structuredClone(initial), updated_at: 't0' } : null,
    writes: 0,
    tick: 0,
  };
  let hook = beforeWrite;
  const db: WorkspaceTable = {
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: state.row ? structuredClone(state.row) : null,
            error: null,
          }),
        }),
      }),
      insert: async (row) => {
        if (state.row) return { error: { message: 'duplicate', code: '23505' } };
        state.row = { data: row.data, updated_at: `t${++state.tick}` };
        state.writes += 1;
        return { error: null };
      },
      update: (row) => ({
        eq: () => ({
          eq: (_column: string, expected: string) => ({
            select: () => ({
              maybeSingle: async () => {
                if (hook && state.row) {
                  hook(state.row); // Someone else writes between our read and write.
                  state.row.updated_at = `t${++state.tick}`;
                  hook = undefined;
                }
                if (!state.row || state.row.updated_at !== expected) {
                  return { data: null, error: null };
                }
                state.row = { data: row.data, updated_at: `t${++state.tick}` };
                state.writes += 1;
                return { data: { user_id: 'u' }, error: null };
              },
            }),
          }),
        }),
      }),
    }),
  };
  return { db, state };
}
type FakeRow = { data: CloudSnapshot; updated_at: string };

const site = (extra: Record<string, unknown>) => ({
  finance: {},
  office: { renewals: [{ id: 's1', website: 'HertsGas', ...extra }] },
});

describe('saving to the cloud without losing server writes', () => {
  it('keeps a heartbeat that arrived after the last sync when this device saves an edit', async () => {
    const baseline = site({ agentLastSeen: 'Oct 21', notes: '' });
    const remote = site({ agentLastSeen: 'Dec 4', notes: '' }); // written by the heartbeat
    const local = site({ agentLastSeen: 'Oct 21', notes: 'Call client' }); // stale tab edit
    const { db, state } = fakeTable(remote);

    const { error, resolved } = await writeMerged(db, 'u', local, baseline);

    expect(error).toBeNull();
    expect(resolved.office.renewals).toEqual([
      { id: 's1', website: 'HertsGas', agentLastSeen: 'Dec 4', notes: 'Call client' },
    ]);
    expect(state.row?.data).toEqual(resolved);
  });

  it('merges again when the row changes between reading and writing', async () => {
    const baseline = site({ agentLastSeen: 'Oct 21', notes: '' });
    const local = site({ agentLastSeen: 'Oct 21', notes: 'Renew domain' });
    const { db, state } = fakeTable(baseline, (row) => {
      (row.data.office.renewals as Record<string, unknown>[])[0].agentLastSeen = 'Dec 4 10:15';
    });

    const { error, resolved } = await writeMerged(db, 'u', local, baseline);

    expect(error).toBeNull();
    expect(resolved.office.renewals).toEqual([
      { id: 's1', website: 'HertsGas', agentLastSeen: 'Dec 4 10:15', notes: 'Renew domain' },
    ]);
    expect(state.writes).toBe(1);
  });

  it('does not write when the cloud already holds the merged copy', async () => {
    const remote = site({ agentLastSeen: 'Dec 4' });
    const { db, state } = fakeTable(remote);

    await writeMerged(
      db,
      'u',
      site({ agentLastSeen: 'Oct 21' }),
      site({ agentLastSeen: 'Oct 21' }),
    );

    expect(state.writes).toBe(0);
  });

  it('creates the row on a first sync', async () => {
    const local = site({ notes: 'First' });
    const { db, state } = fakeTable(null);

    const { error } = await writeMerged(db, 'u', local, null);

    expect(error).toBeNull();
    expect(state.row?.data).toEqual(local);
  });
});
