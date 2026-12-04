'use client';

import { useEffect, useRef, useState } from 'react';
import { Cloud, CloudOff, LoaderCircle } from 'lucide-react';
import { browserClient } from '@/lib/supabase/browser';
import { clearLocalWorkspace, workspaceOwnerKey } from '@/lib/local-workspace-storage';

const financeKey = 'infonits-finance-local-v1';
const officeKey = 'infonits-finance-office-v1';
const cloudBaselineKey = 'infonits-cloud-baseline-v1';
export const lastCloudSyncKey = 'infonits-last-cloud-sync-at';

export type CloudSnapshot = { finance: Record<string, unknown>; office: Record<string, unknown> };
type Snapshot = CloudSnapshot;
type SyncStatus = 'checking' | 'offline' | 'syncing' | 'synced' | 'error';

function parseStore(key: string) {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, unknown>;
  } catch {
    return {};
  }
}

function localSnapshot(): Snapshot {
  return { finance: parseStore(financeKey), office: parseStore(officeKey) };
}

function readBaseline(): Snapshot | null {
  try {
    const value = JSON.parse(localStorage.getItem(cloudBaselineKey) ?? 'null') as Snapshot | null;
    return value?.finance && value?.office ? value : null;
  } catch {
    return null;
  }
}

function rememberSynced(snapshot: Snapshot) {
  localStorage.setItem(cloudBaselineKey, JSON.stringify(snapshot));
}

function stableValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stableValue);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, item]) => [key, stableValue(item)]),
    );
  }
  return value;
}

function sameSnapshot(left: Snapshot, right: Snapshot) {
  return JSON.stringify(stableValue(left)) === JSON.stringify(stableValue(right));
}

function sameValue(left: unknown, right: unknown) {
  return JSON.stringify(stableValue(left)) === JSON.stringify(stableValue(right));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function mergeArrays(remote: unknown, local: unknown, baseline: unknown) {
  const remoteItems = Array.isArray(remote) ? remote : [];
  const localItems = Array.isArray(local) ? local : [];
  const baselineItems = Array.isArray(baseline) ? baseline : [];
  const allItems = [...remoteItems, ...localItems, ...baselineItems];
  if (!allItems.every((item) => isRecord(item) && 'id' in item)) {
    if (sameValue(remoteItems, localItems)) return localItems;
    if (sameValue(localItems, baselineItems)) return remoteItems;
    return localItems;
  }

  const byId = (items: unknown[]) =>
    new Map(items.map((item) => [String((item as Record<string, unknown>).id), item]));
  const remoteById = byId(remoteItems);
  const localById = byId(localItems);
  const baselineById = byId(baselineItems);
  const preferredOrder = baselineItems.length
    ? [...localById.keys(), ...remoteById.keys(), ...baselineById.keys()]
    : [...remoteById.keys(), ...localById.keys()];
  const ids = [...new Set(preferredOrder)];

  return ids.flatMap((id) => {
    const remoteItem = remoteById.get(id);
    const localItem = localById.get(id);
    const baselineItem = baselineById.get(id);
    const localChanged = !sameValue(localItem, baselineItem);
    const remoteChanged = !sameValue(remoteItem, baselineItem);
    let resolved: unknown;

    if (sameValue(remoteItem, localItem)) resolved = localItem;
    else if (localChanged && !remoteChanged) resolved = localItem;
    else if (remoteChanged && !localChanged) resolved = remoteItem;
    else if (!localChanged && !remoteChanged) resolved = localItem;
    else if (localItem === undefined || remoteItem === undefined) resolved = undefined;
    else resolved = mergeValue(remoteItem, localItem, baselineItem);

    return resolved === undefined ? [] : [resolved];
  });
}

function mergeValue(remote: unknown, local: unknown, baseline: unknown): unknown {
  if (sameValue(remote, local)) return local;
  if (sameValue(local, baseline)) return remote;
  if (sameValue(remote, baseline)) return local;
  if (Array.isArray(remote) || Array.isArray(local)) {
    return mergeArrays(remote, local, baseline);
  }
  if (isRecord(remote) && isRecord(local)) {
    const baselineRecord = isRecord(baseline) ? baseline : {};
    const merged: Record<string, unknown> = {};
    const keys = new Set([
      ...Object.keys(remote),
      ...Object.keys(local),
      ...Object.keys(baselineRecord),
    ]);
    for (const key of keys) {
      const resolved = mergeValue(remote[key], local[key], baselineRecord[key]);
      if (resolved !== undefined) merged[key] = resolved;
    }
    return merged;
  }
  return local;
}

function mergeSnapshots(
  remote: Partial<Snapshot>,
  local: Snapshot,
  baseline: Partial<Snapshot> = {},
): Snapshot {
  return {
    finance: mergeValue(remote.finance ?? {}, local.finance, baseline.finance ?? {}) as Record<
      string,
      unknown
    >,
    office: mergeValue(remote.office ?? {}, local.office, baseline.office ?? {}) as Record<
      string,
      unknown
    >,
  };
}

export function resolveCloudSnapshot(
  remote: CloudSnapshot | null,
  local: CloudSnapshot,
  baseline: CloudSnapshot | null,
) {
  if (!remote) return local;
  if (!baseline) return mergeSnapshots(remote, local);

  const localChanged = !sameSnapshot(local, baseline);
  const remoteChanged = !sameSnapshot(remote, baseline);
  if (remoteChanged && !localChanged) return remote;
  if (localChanged && !remoteChanged) return local;
  if (!localChanged && !remoteChanged) return local;
  if (sameSnapshot(remote, local)) return local;
  return mergeSnapshots(remote, local, baseline);
}

/** The calls writeMerged makes, so tests can pass a stand-in for Supabase. */
type DbError = { message: string; code?: string } | null;
export type WorkspaceTable = {
  from(table: 'local_workspaces'): {
    select(columns: string): {
      eq(
        column: string,
        value: string,
      ): {
        maybeSingle(): PromiseLike<{
          data: { data: unknown; updated_at: string } | null;
          error: DbError;
        }>;
      };
    };
    insert(row: { user_id: string; data: Snapshot }): PromiseLike<{ error: DbError }>;
    update(row: { data: Snapshot }): {
      eq(
        column: string,
        value: string,
      ): {
        eq(
          column: string,
          value: string,
        ): {
          select(columns: string): {
            maybeSingle(): PromiseLike<{ data: unknown; error: DbError }>;
          };
        };
      };
    };
  };
};

/**
 * Saves this device's copy without overwriting what others wrote since the last sync:
 * reads the cloud row, merges it with the local copy against the last synced baseline,
 * and writes only if the row is unchanged since it was read (compare-and-set on
 * updated_at). The server writes agent and monitoring data into the same row, so a
 * blind upsert from a stale tab would revert it.
 */
export async function writeMerged(
  db: WorkspaceTable,
  userId: string,
  local: Snapshot,
  baseline: Snapshot | null,
) {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const { data, error } = await db
      .from('local_workspaces')
      .select('data, updated_at')
      .eq('user_id', userId)
      .maybeSingle();
    if (error) return { error, resolved: local };
    const remote = data?.data ? (data.data as Snapshot) : null;
    const resolved = resolveCloudSnapshot(remote, local, baseline);
    if (remote && sameSnapshot(resolved, remote)) return { error: null, resolved };
    if (!data) {
      const { error: insertError } = await db
        .from('local_workspaces')
        .insert({ user_id: userId, data: resolved });
      if (!insertError) return { error: null, resolved };
      if (insertError.code === '23505') continue; // Another tab created it first.
      return { error: insertError, resolved };
    }
    const { data: updated, error: updateError } = await db
      .from('local_workspaces')
      .update({ data: resolved })
      .eq('user_id', userId)
      .eq('updated_at', data.updated_at)
      .select('user_id')
      .maybeSingle();
    if (updateError) return { error: updateError, resolved };
    if (updated) return { error: null, resolved };
    // The row changed between read and write (a heartbeat, another tab): merge again.
  }
  return { error: new Error('The cloud copy kept changing. Retrying.'), resolved: local };
}

function saveSnapshot(snapshot: Snapshot) {
  localStorage.setItem(financeKey, JSON.stringify(snapshot.finance));
  localStorage.setItem(officeKey, JSON.stringify(snapshot.office));
}

export function LocalCloudSync() {
  const configured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
  const [status, setStatus] = useState<SyncStatus>('checking');
  const [message, setMessage] = useState('');
  const [lastSyncedAt, setLastSyncedAt] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const syncNow = useRef<() => void>(() => undefined);
  const ready = useRef(false);
  const pulling = useRef(false);
  const pushing = useRef(false);
  const dirty = useRef(false);
  const changeVersion = useRef(0);

  useEffect(() => {
    if (!configured) {
      setStatus('offline');
      return;
    }
    const db = browserClient();
    let active = true;
    let realtimeChannel: ReturnType<typeof db.channel> | null = null;

    function markCloudSync() {
      const syncedAt = new Date();
      localStorage.setItem(lastCloudSyncKey, syncedAt.toISOString());
      setLastSyncedAt(syncedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      window.dispatchEvent(
        new CustomEvent('infonits:sync-status', { detail: { syncedAt: syncedAt.toISOString() } }),
      );
    }

    /**
     * After a save, brings in what the merge took from the cloud. Edits made on this device
     * while saving are kept: the saved copy is merged into the current one, with the copy
     * that was sent as the common base.
     */
    function applyMerged(sent: Snapshot, resolved: Snapshot) {
      if (sameSnapshot(resolved, sent)) return;
      const current = localSnapshot();
      const next = resolveCloudSnapshot(resolved, current, sent);
      if (sameSnapshot(next, current)) return;
      saveSnapshot(next);
      window.dispatchEvent(new Event('infonits:cloud-update'));
    }

    async function pushLocal() {
      if (pushing.current) return false;
      pushing.current = true;
      const {
        data: { user },
      } = await db.auth.getUser();
      if (!active || !user) {
        pushing.current = false;
        return false;
      }
      setStatus('syncing');
      const pushVersion = changeVersion.current;
      const snapshot = localSnapshot();
      const { error, resolved } = await writeMerged(
        db as unknown as WorkspaceTable,
        user.id,
        snapshot,
        readBaseline(),
      );
      if (!active) {
        pushing.current = false;
        return false;
      }
      setStatus(error ? 'error' : 'synced');
      if (error) {
        setMessage('Cloud sync failed. Your changes are safe here and will retry automatically.');
      } else {
        dirty.current = changeVersion.current !== pushVersion;
        rememberSynced(resolved);
        applyMerged(snapshot, resolved);
        setMessage('');
        markCloudSync();
      }
      pushing.current = false;
      if (!error && dirty.current) {
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => {
          timer.current = null;
          void pushLocal();
        }, 150);
      }
      return !error;
    }

    async function pullAndMerge() {
      if (pulling.current) return;
      if (dirty.current && !(await pushLocal())) return;
      pulling.current = true;
      const {
        data: { user },
      } = await db.auth.getUser();
      if (!active || !user) {
        if (active) setStatus('offline');
        pulling.current = false;
        return;
      }
      const { data, error } = await db
        .from('local_workspaces')
        .select('data, updated_at')
        .eq('user_id', user.id)
        .maybeSingle();
      if (error) {
        setStatus('error');
        setMessage('Cloud table is not ready yet. Apply the latest Supabase migration.');
        pulling.current = false;
        return;
      }
      // Data written by a different account never reaches this account's cloud row.
      const owner = localStorage.getItem(workspaceOwnerKey);
      if (owner && owner !== user.id) {
        clearLocalWorkspace();
        window.dispatchEvent(new Event('infonits:cloud-update'));
      }
      localStorage.setItem(workspaceOwnerKey, user.id);
      const local = localSnapshot();
      const remote = data?.data ? (data.data as Snapshot) : null;
      let resolved = resolveCloudSnapshot(remote, local, readBaseline());
      const remoteChanged = !remote || !sameSnapshot(resolved, remote);
      let saved: { error: unknown } = { error: null };
      if (remoteChanged) {
        const written = await writeMerged(
          db as unknown as WorkspaceTable,
          user.id,
          local,
          readBaseline(),
        );
        saved = written;
        resolved = written.resolved;
      }
      if (!active) {
        pulling.current = false;
        return;
      }
      if (saved.error) {
        setStatus('error');
        setMessage('Unable to save to Supabase.');
        pulling.current = false;
        return;
      }
      rememberSynced(resolved);
      ready.current = true;
      setMessage('');
      setStatus('synced');
      markCloudSync();
      pulling.current = false;
      applyMerged(local, resolved);
    }

    const schedulePush = () => {
      if (!ready.current) return;
      dirty.current = true;
      changeVersion.current += 1;
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        timer.current = null;
        void pushLocal();
      }, 150);
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') void pullAndMerge();
    };
    const onFocus = () => void pullAndMerge();
    const onOnline = () => void pullAndMerge();
    const onSyncNow = () => void pullAndMerge();
    const onFlushRequest = () => {
      const finish = () => window.dispatchEvent(new Event('infonits:flush-done'));
      if (!dirty.current && !timer.current) return finish();
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      void pushLocal().finally(finish);
    };
    syncNow.current = onSyncNow;
    void pullAndMerge();
    void db.auth.getUser().then(({ data: { user } }) => {
      if (!active || !user) return;
      realtimeChannel = db
        .channel(`local-workspace-${user.id}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'local_workspaces',
            filter: `user_id=eq.${user.id}`,
          },
          () => void pullAndMerge(),
        )
        .subscribe();
    });
    window.addEventListener('infonits:local-change', schedulePush);
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onOnline);
    window.addEventListener('infonits:sync-now', onSyncNow);
    window.addEventListener('infonits:flush-request', onFlushRequest);
    document.addEventListener('visibilitychange', onVisible);
    const refresh = window.setInterval(() => {
      if (document.visibilityState === 'visible') void pullAndMerge();
    }, 15_000);
    const {
      data: { subscription },
    } = db.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN') void pullAndMerge();
      if (event === 'SIGNED_OUT') {
        ready.current = false;
        setStatus('offline');
      }
    });
    return () => {
      active = false;
      if (timer.current) clearTimeout(timer.current);
      window.removeEventListener('infonits:local-change', schedulePush);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('infonits:sync-now', onSyncNow);
      window.removeEventListener('infonits:flush-request', onFlushRequest);
      document.removeEventListener('visibilitychange', onVisible);
      window.clearInterval(refresh);
      if (realtimeChannel) void db.removeChannel(realtimeChannel);
      subscription.unsubscribe();
    };
  }, [configured]);

  return (
    <button
      className={`local-cloud-button ${status}`}
      disabled={status === 'checking' || status === 'syncing'}
      title={message || (lastSyncedAt ? `Saved at ${lastSyncedAt}` : 'Supabase cloud status')}
      onClick={() => syncNow.current()}
    >
      {status === 'syncing' || status === 'checking' ? (
        <LoaderCircle size={15} className="spin" />
      ) : status === 'synced' ? (
        <Cloud size={15} />
      ) : (
        <CloudOff size={15} />
      )}
      <span>
        {status === 'synced'
          ? 'Saved to cloud'
          : status === 'syncing' || status === 'checking'
            ? 'Saving…'
            : 'Cloud unavailable'}
      </span>
    </button>
  );
}
