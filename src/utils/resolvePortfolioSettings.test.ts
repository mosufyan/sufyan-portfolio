import { describe, expect, it } from 'vitest';
import { buildOwnerPolicySyncPayload } from './ownerPolicySync';
import {
  resolvePortfolioSettings,
  sanitizePortfolioSettings,
  toPublicPortfolioSettings,
} from './ownerGovernance';

const saved = sanitizePortfolioSettings({
  enableBooking: true,
  bookingUrl: 'https://cal.com/x',
  requireOtpForBooking: true,
  chatMaxQuestionsPerVisitor: 12,
});
const publicCopy = toPublicPortfolioSettings(saved);

describe('resolvePortfolioSettings', () => {
  it('keeps the owner booking link although the public copy withholds it', () => {
    expect(publicCopy.bookingUrl).toBe('');
    const shown = resolvePortfolioSettings(publicCopy, { status: 'ready', settings: saved });
    expect(shown).toEqual(saved);
    expect(buildOwnerPolicySyncPayload([], shown).bookingUrl).toBe('https://cal.com/x');
  });

  it('gives visitors the public copy, without the link', () => {
    const shown = resolvePortfolioSettings(publicCopy, null);
    expect(shown.enableBooking).toBe(true);
    expect(shown.bookingUrl).toBe('');
  });

  it('falls back to the public copy while the owner policy is missing', () => {
    for (const owner of [{ status: 'loading' }, { status: 'failed' }, { status: 'ready', settings: null }] as const) {
      expect(resolvePortfolioSettings(publicCopy, owner).enableBooking).toBe(true);
    }
  });
});
