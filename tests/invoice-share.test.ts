import { describe, expect, it } from 'vitest';
import { whatsappNumber } from '../components/invoice-share';

describe('whatsappNumber', () => {
  it('adds the Sri Lankan country code to local numbers', () => {
    expect(whatsappNumber('077 123 4567')).toBe('94771234567');
    expect(whatsappNumber('771234567', 'Sri Lanka')).toBe('94771234567');
  });

  it('keeps international numbers as they are', () => {
    expect(whatsappNumber('+41 79 555 0102', 'Switzerland')).toBe('41795550102');
    expect(whatsappNumber('0044 20 7946 0958')).toBe('442079460958');
    expect(whatsappNumber('020 7946 0958', 'United Kingdom')).toBe('02079460958');
  });

  it('returns nothing without a number', () => {
    expect(whatsappNumber(undefined)).toBe('');
    expect(whatsappNumber(' - ')).toBe('');
  });
});
