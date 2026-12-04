import { beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { createAgentToken, isPublicIp, verifyAgentToken } from '@/lib/website-monitor';

beforeAll(() => {
  process.env.WEBSITE_MONITOR_SECRET = 'test-secret-that-is-long-enough-for-hmac';
});

describe('website monitoring security', () => {
  it('rejects loopback and private network addresses', () => {
    expect(isPublicIp('127.0.0.1')).toBe(false);
    expect(isPublicIp('10.1.2.3')).toBe(false);
    expect(isPublicIp('172.20.1.1')).toBe(false);
    expect(isPublicIp('192.168.1.1')).toBe(false);
    expect(isPublicIp('::1')).toBe(false);
    expect(isPublicIp('fd00::1')).toBe(false);
  });

  it('allows public addresses', () => {
    expect(isPublicIp('1.1.1.1')).toBe(true);
    expect(isPublicIp('2606:4700:4700::1111')).toBe(true);
  });

  it('verifies signed agent identity and rejects tampering', () => {
    const token = createAgentToken('user-1', 'site-1', 'version-1');
    expect(verifyAgentToken(token)).toEqual({
      userId: 'user-1',
      siteId: 'site-1',
      tokenVersion: 'version-1',
    });
    expect(() => verifyAgentToken(`${token}x`)).toThrow(/Invalid agent token/);
  });
});

describe('website name from the home page', () => {
  it('prefers og:site_name', async () => {
    const { siteNameFromHtml } = await import('@/lib/website-monitor');
    expect(
      siteNameFromHtml(
        '<meta property="og:site_name" content="Nexplate &amp; Co"><title>Home | X</title>',
      ),
    ).toBe('Nexplate & Co');
  });
  it('takes the shortest part of the title', async () => {
    const { siteNameFromHtml } = await import('@/lib/website-monitor');
    expect(siteNameFromHtml('<title>HertsGas &#8211; Your Local LPG Experts</title>')).toBe(
      'HertsGas',
    );
    expect(
      siteNameFromHtml('<title>Web Development, Custom Software &amp; Branding | Infonits</title>'),
    ).toBe('Infonits');
    expect(siteNameFromHtml('<p>no title</p>')).toBe('');
  });
});

describe('error messages and platform domains', () => {
  it('reads Supabase plain-object errors', async () => {
    vi.doMock('@supabase/supabase-js', () => ({ createClient: vi.fn() }));
    const { errorMessage } = await import('@/lib/website-workspace');
    expect(errorMessage({ message: 'Invalid API key' }, 'Heartbeat failed.')).toBe(
      'Invalid API key',
    );
    expect(errorMessage({ message: 'permission denied', code: '42501' }, 'x')).toBe(
      'permission denied (42501)',
    );
    expect(errorMessage(new Error('boom'), 'x')).toBe('boom');
    expect(errorMessage('nope', 'Heartbeat failed.')).toBe('Heartbeat failed.');
  });
  it('does not look up a hosting platform as the site domain', async () => {
    const { checkDomainExpiry } = await import('@/lib/website-monitor');
    const result = await checkDomainExpiry('https://someone.github.io/');
    expect(result.expires).toBe('');
    expect(result.error).toMatch(/hosting platform/);
  });
});
