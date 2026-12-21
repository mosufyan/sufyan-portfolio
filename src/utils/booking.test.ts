import { describe, expect, it } from 'vitest';
import {
  BOOKING_URL_MAX_LENGTH,
  bookingUrlError,
  normalizeBookingUrl,
  resolveBookingAccess,
} from './booking';

describe('normalizeBookingUrl', () => {
  it('accepts https links on supported schedulers', () => {
    expect(normalizeBookingUrl('https://cal.com/someone/30min')).toBe('https://cal.com/someone/30min');
    expect(normalizeBookingUrl('  https://calendly.com/someone/intro  ')).toBe(
      'https://calendly.com/someone/intro'
    );
    expect(normalizeBookingUrl('https://calendar.app.google/AbC123')).toBe(
      'https://calendar.app.google/AbC123'
    );
  });

  it('accepts subdomains of supported schedulers', () => {
    expect(normalizeBookingUrl('https://app.cal.com/team/x')).toBe('https://app.cal.com/team/x');
  });

  it('rejects non-https, unknown hosts, and look-alike hosts', () => {
    expect(normalizeBookingUrl('http://cal.com/someone')).toBe('');
    expect(normalizeBookingUrl('javascript:alert(1)')).toBe('');
    expect(normalizeBookingUrl('https://example.com/book')).toBe('');
    expect(normalizeBookingUrl('https://evilcal.com/book')).toBe('');
    expect(normalizeBookingUrl('https://cal.com.evil.io/book')).toBe('');
  });

  it('rejects credentials, custom ports, junk, and overlong input', () => {
    expect(normalizeBookingUrl('https://user:pw@cal.com/x')).toBe('');
    expect(normalizeBookingUrl('https://cal.com:8443/x')).toBe('');
    expect(normalizeBookingUrl('not a url')).toBe('');
    expect(normalizeBookingUrl(42)).toBe('');
    expect(normalizeBookingUrl(`https://cal.com/${'a'.repeat(BOOKING_URL_MAX_LENGTH)}`)).toBe('');
  });
});

describe('bookingUrlError', () => {
  it('is empty for blank or valid input', () => {
    expect(bookingUrlError('')).toBe('');
    expect(bookingUrlError('https://cal.com/x')).toBe('');
  });

  it('explains invalid input', () => {
    expect(bookingUrlError('https://example.com')).toMatch(/supported scheduler/);
    expect(bookingUrlError(`https://cal.com/${'a'.repeat(400)}`)).toMatch(/at most/);
  });
});

describe('resolveBookingAccess', () => {
  const open = { enableBooking: true, bookingUrl: 'https://cal.com/x', requireOtpForBooking: false };

  it('returns the link only when enabled, valid and not gated', () => {
    expect(resolveBookingAccess(open)).toEqual({ mode: 'link', href: 'https://cal.com/x' });
    expect(resolveBookingAccess({ ...open, enableBooking: false })).toBeNull();
    expect(resolveBookingAccess({ ...open, bookingUrl: '' })).toBeNull();
    expect(resolveBookingAccess({ ...open, bookingUrl: 'https://example.com' })).toBeNull();
  });

  it('never exposes the link while the OTP gate is on', () => {
    expect(resolveBookingAccess({ ...open, requireOtpForBooking: true })).toEqual({ mode: 'gated' });
    expect(resolveBookingAccess({ ...open, requireOtpForBooking: true, enableBooking: false })).toBeNull();
  });
});
