import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { configured, serverClient } from '@/lib/supabase/server';
import { secondStepNeeded } from '@/lib/supabase/second-step';
import {
  signTrustedDevice,
  trustedDeviceCookie,
  trustedDeviceMs,
  trustedDeviceSecret,
} from '@/lib/trusted-device';
import { isSessionExpired } from '@/lib/session-security';

export const dynamic = 'force-dynamic';

async function signedInUser() {
  if (!configured()) return null;
  const db = await serverClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user || isSessionExpired(user.last_sign_in_at)) return null;
  return { db, user };
}

/** Does this browser still need the authenticator code? */
export async function GET() {
  const session = await signedInUser();
  if (!session) return NextResponse.json({ needed: false, signedIn: false });
  return NextResponse.json({
    needed: await secondStepNeeded(session.db, session.user),
    signedIn: true,
  });
}

/** Trust this browser for a day. Only after the code was accepted in this session (aal2). */
export async function POST() {
  const session = await signedInUser();
  if (!session) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
  const { data } = await session.db.auth.getClaims();
  if (data?.claims?.aal !== 'aal2')
    return NextResponse.json({ error: 'CODE_REQUIRED' }, { status: 403 });
  const secret = trustedDeviceSecret();
  if (!secret) return NextResponse.json({ error: 'NOT_CONFIGURED' }, { status: 500 });
  const jar = await cookies();
  jar.set(trustedDeviceCookie, signTrustedDevice(session.user.id, secret), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: trustedDeviceMs / 1000,
  });
  return NextResponse.json({ trusted: true });
}

/** Forget this browser, for example on sign-out. */
export async function DELETE() {
  const jar = await cookies();
  jar.delete(trustedDeviceCookie);
  return NextResponse.json({ trusted: false });
}
