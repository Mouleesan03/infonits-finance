import 'server-only';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { isTrustedDevice, trustedDeviceCookie, trustedDeviceSecret } from '@/lib/trusted-device';

/** True when the user has an authenticator app set up. Read from the Auth server's user record. */
export function hasAuthenticator(user: Pick<User, 'factors'>) {
  return Boolean(
    user.factors?.some((factor) => factor.factor_type === 'totp' && factor.status === 'verified'),
  );
}

/**
 * Whether this request still needs the authenticator code: the user has an app set up,
 * the session has not passed the code check (aal2), and this browser is not trusted.
 * `user` must come from getUser(), which asks the Auth server, never from the cookie alone.
 */
export async function secondStepNeeded(db: SupabaseClient, user: User) {
  if (!hasAuthenticator(user)) return false;
  const { data } = await db.auth.getClaims();
  if (data?.claims?.aal === 'aal2') return false;
  const jar = await cookies();
  return !isTrustedDevice(jar.get(trustedDeviceCookie)?.value, user.id, trustedDeviceSecret());
}
