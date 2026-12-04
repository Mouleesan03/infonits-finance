import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * "Trust this device for a day": after an authenticator code is accepted, a signed,
 * http-only cookie lets the same browser skip the code until it expires.
 * The cookie names the user and the expiry, so it cannot be moved to another account
 * or stretched, and only the server can sign it.
 */
export const trustedDeviceCookie = 'inf-trusted-device';
export const trustedDeviceMs = 24 * 60 * 60 * 1000;

function signature(userId: string, expiresAt: number, secret: string) {
  return createHmac('sha256', secret)
    .update(`trusted-device:v1:${userId}:${expiresAt}`)
    .digest('base64url');
}

export function signTrustedDevice(userId: string, secret: string, now = Date.now()) {
  const expiresAt = now + trustedDeviceMs;
  return `${expiresAt}.${signature(userId, expiresAt, secret)}`;
}

export function isTrustedDevice(
  value: string | undefined,
  userId: string,
  secret: string,
  now = Date.now(),
) {
  if (!value || !secret) return false;
  const [rawExpiry, given] = value.split('.');
  const expiresAt = Number(rawExpiry);
  if (!Number.isFinite(expiresAt) || !given || expiresAt <= now) return false;
  // A cookie claiming more than a day is not one this server wrote.
  if (expiresAt - now > trustedDeviceMs + 60_000) return false;
  const expected = Buffer.from(signature(userId, expiresAt, secret));
  const actual = Buffer.from(given);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

/** The signing key: a dedicated secret if set, else the service key that already stays on the server. */
export function trustedDeviceSecret() {
  return process.env.TRUSTED_DEVICE_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
}
