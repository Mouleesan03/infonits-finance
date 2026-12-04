import { describe, expect, it } from 'vitest';
import { isTrustedDevice, signTrustedDevice, trustedDeviceMs } from '../lib/trusted-device';

const secret = 'test-secret';
const now = Date.UTC(2026, 11, 4, 9, 0, 0);

describe('trusted device cookie', () => {
  it('trusts the same user for one day', () => {
    const cookie = signTrustedDevice('user-1', secret, now);
    expect(isTrustedDevice(cookie, 'user-1', secret, now + 1000)).toBe(true);
    expect(isTrustedDevice(cookie, 'user-1', secret, now + trustedDeviceMs - 1)).toBe(true);
    expect(isTrustedDevice(cookie, 'user-1', secret, now + trustedDeviceMs)).toBe(false);
  });

  it('rejects another user, another key or a changed expiry', () => {
    const cookie = signTrustedDevice('user-1', secret, now);
    expect(isTrustedDevice(cookie, 'user-2', secret, now)).toBe(false);
    expect(isTrustedDevice(cookie, 'user-1', 'other-secret', now)).toBe(false);
    const [, sig] = cookie.split('.');
    expect(isTrustedDevice(`${now + trustedDeviceMs * 5}.${sig}`, 'user-1', secret, now)).toBe(
      false,
    );
  });

  it('rejects missing or malformed values', () => {
    expect(isTrustedDevice(undefined, 'user-1', secret, now)).toBe(false);
    expect(isTrustedDevice('garbage', 'user-1', secret, now)).toBe(false);
    expect(isTrustedDevice(signTrustedDevice('user-1', secret, now), 'user-1', '', now)).toBe(
      false,
    );
  });
});
