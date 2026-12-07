import { browserClient } from '@/lib/supabase/browser';

// The workspace is kept in localStorage so it opens instantly. On sign-out it is
// removed, so the next person on a shared computer cannot read it, and it is tied to
// the account that wrote it, so it can never be merged into a different account.
export const workspaceOwnerKey = 'infonits-workspace-owner';
// Kept on sign-out: the login email, the preview seed, and the day the daily briefing
// was last shown (so it opens once a day, not after every sign-in). None hold workspace data.
const keptKeys = new Set([
  'infonits-finance-login-email',
  'infonits-mobile-preview-seed-version',
  'infonits-briefing-day',
]);

export function clearLocalWorkspace() {
  try {
    const keys = Array.from({ length: window.localStorage.length }, (_, index) =>
      window.localStorage.key(index),
    );
    keys.forEach((key) => {
      if (key?.startsWith('infonits-') && !keptKeys.has(key)) window.localStorage.removeItem(key);
    });
    window.sessionStorage.clear();
  } catch {
    // Storage may be blocked; there is then nothing to clear.
  }
}

/** Asks the cloud sync to save any pending change, waiting at most `timeoutMs`. */
export function flushCloudSync(timeoutMs = 3_000) {
  return new Promise<void>((resolve) => {
    const done = () => {
      window.clearTimeout(timer);
      window.removeEventListener('infonits:flush-done', done);
      resolve();
    };
    const timer = window.setTimeout(done, timeoutMs);
    window.addEventListener('infonits:flush-done', done);
    window.dispatchEvent(new Event('infonits:flush-request'));
  });
}

/** Saves pending changes, signs out and removes the workspace from this browser. */
export async function secureSignOut(scope: 'local' | 'global' = 'local') {
  await flushCloudSync();
  const { error } = await browserClient().auth.signOut({ scope });
  if (error) return error;
  clearLocalWorkspace();
  return null;
}
