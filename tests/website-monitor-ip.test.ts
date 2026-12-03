import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const { isPublicIp } = await import('@/lib/website-monitor');

describe('isPublicIp', () => {
  it.each([
    '127.0.0.1',
    '10.1.2.3',
    '169.254.169.254',
    '::',
    '::1',
    '::ffff:127.0.0.1',
    '::ffff:7f00:1',
    '::7f00:1',
    '::ffff:a9fe:a9fe',
    '64:ff9b::a9fe:a9fe',
    '2002:7f00:1::',
    'fd00::1',
    'fe80::1',
    'ff02::1',
    '2001:db8::1',
  ])('blocks %s', (address) => expect(isPublicIp(address)).toBe(false));

  it.each(['8.8.8.8', '2606:4700:4700::1111', '::ffff:8.8.8.8', '2a00:1450:4001:80b::200e'])(
    'allows %s',
    (address) => expect(isPublicIp(address)).toBe(true),
  );
});
