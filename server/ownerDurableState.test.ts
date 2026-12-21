import { describe, expect, it } from 'vitest';
import {
  TELEMETRY_PERIOD,
  addUniqueEmail,
  addUniqueVisitor,
  emptySiteTelemetry,
  mergeSiteTelemetry,
  sanitizeSiteTelemetry,
  unionUniqueEmails,
  uniqueVisitorTotal,
} from './ownerDurableState.ts';

describe('ownerDurableState', () => {
  it('sanitizes telemetry and rejects junk', () => {
    expect(sanitizeSiteTelemetry(null).pageviews).toBe(0);
    const clean = sanitizeSiteTelemetry({
      period: TELEMETRY_PERIOD,
      pageviews: 12.9,
      ogShares: -3,
      ogByTrack: { executive: 2, evil: 9, security: '1' },
      updatedAtIso: '2026-01-01T00:00:00.000Z',
    });
    expect(clean.pageviews).toBe(12);
    expect(clean.ogShares).toBe(0);
    expect(clean.ogByTrack).toEqual({ executive: 2, security: 1 });
    expect(clean.updatedAtIso).toBe('2026-01-01T00:00:00.000Z');
  });

  it('merges remote and local by taking the higher counters', () => {
    const local = {
      ...emptySiteTelemetry(),
      pageviews: 5,
      ogShares: 1,
      ogByTrack: { executive: 1 },
      updatedAtIso: '2026-01-01T00:00:00.000Z',
    };
    const remote = {
      ...emptySiteTelemetry(),
      pageviews: 40,
      ogShares: 0,
      ogByTrack: { executive: 3, ai: 2 },
      updatedAtIso: '2026-01-02T00:00:00.000Z',
    };
    const merged = mergeSiteTelemetry(local, remote);
    expect(merged.pageviews).toBe(40);
    expect(merged.ogShares).toBe(1);
    expect(merged.ogByTrack).toEqual({ executive: 3, ai: 2 });
    expect(merged.updatedAtIso).toBe('2026-01-02T00:00:00.000Z');
  });

  it('merges engagement counters and unique email unions', () => {
    const local = {
      ...emptySiteTelemetry(),
      architectureViews: 3,
      architectureUniqueEmails: ['a@example.com', 'b@example.com'],
      pwaInstalls: 1,
      pwaUniqueEmails: ['a@example.com'],
      updatedAtIso: '2026-01-01T00:00:00.000Z',
    };
    const remote = {
      ...emptySiteTelemetry(),
      architectureViews: 7,
      architectureUniqueEmails: ['b@example.com', 'c@example.com'],
      pwaInstalls: 2,
      pwaUniqueEmails: ['d@example.com'],
      updatedAtIso: '2026-01-02T00:00:00.000Z',
    };
    const merged = mergeSiteTelemetry(local, remote);
    expect(merged.architectureViews).toBe(7);
    expect(merged.pwaInstalls).toBe(2);
    expect(merged.architectureUniqueEmails).toEqual([
      'a@example.com',
      'b@example.com',
      'c@example.com',
    ]);
    expect(merged.pwaUniqueEmails).toEqual(['a@example.com', 'd@example.com']);
  });

  it('counts a Book a Call click as unique without a verified email', () => {
    const start = emptySiteTelemetry();
    expect(uniqueVisitorTotal(start, 'booking_click')).toBe(0);
    const one = addUniqueVisitor(start, 'booking_click', new Date('2026-12-15T10:00:00Z'));
    const two = addUniqueVisitor(one, 'booking_click', new Date('2026-12-16T10:00:00Z'));
    expect(uniqueVisitorTotal(two, 'booking_click')).toBe(2);
    expect(uniqueVisitorTotal(two, 'pageview')).toBe(0);
    expect(two.uniqueSinceIso).toBe('2026-12-15T10:00:00.000Z');
    // Verified emails recorded before this counter existed are never lost.
    expect(uniqueVisitorTotal(two, 'booking_click', ['a@x.com', 'b@x.com', 'c@x.com'])).toBe(3);
  });

  it('keeps unique visitors through storage and merges, and drops junk', () => {
    const clean = sanitizeSiteTelemetry({
      period: TELEMETRY_PERIOD,
      uniqueVisitors: { pageview: '7', booking_click: -2, evil: 9, __proto__: { x: 1 } },
      uniqueSinceIso: 'not a date',
    });
    expect(clean.uniqueVisitors).toEqual({ pageview: 7 });
    expect(clean.uniqueSinceIso).toBe('');
    const a = { ...clean, uniqueSinceIso: '2026-12-16T00:00:00.000Z' };
    const b = {
      ...emptySiteTelemetry(),
      uniqueVisitors: { pageview: 3, qr_download: 2 },
      uniqueSinceIso: '2026-12-15T00:00:00.000Z',
    };
    const merged = mergeSiteTelemetry(a, b);
    expect(merged.uniqueVisitors).toEqual({ pageview: 7, qr_download: 2 });
    expect(merged.uniqueSinceIso).toBe('2026-12-15T00:00:00.000Z');
  });

  it('ignores old totals that an outgoing server copy saved under the first reset label', () => {
    // What Firestore held after the 1.3.26 rollout: old counters, first reset label, new uniques.
    const relabelled = {
      ...emptySiteTelemetry(),
      period: '2026-12-15',
      pageviews: 1441,
      bookingClicks: 43,
      uniqueVisitors: { pageview: 3 },
    };
    const clean = sanitizeSiteTelemetry(relabelled);
    expect([clean.pageviews, clean.bookingClicks, clean.uniqueVisitors]).toEqual([0, 0, {}]);
  });

  it('resets old totals once and never merges them back', () => {
    const old = {
      pageviews: 1441,
      ogShares: 3,
      ogByTrack: { executive: 3 },
      bookingClicks: 43,
      architectureUniqueEmails: ['a@x.com'],
      updatedAtIso: '2026-12-15T00:00:00.000Z',
    };
    expect(sanitizeSiteTelemetry(old)).toMatchObject({
      pageviews: 0,
      ogShares: 0,
      ogByTrack: {},
      bookingClicks: 0,
      architectureUniqueEmails: [],
    });
    const current = { ...emptySiteTelemetry(), pageviews: 2, bookingClicks: 1 };
    const merged = mergeSiteTelemetry(current, sanitizeSiteTelemetry(old));
    expect([merged.pageviews, merged.bookingClicks]).toEqual([2, 1]);
    const saved = sanitizeSiteTelemetry(JSON.parse(JSON.stringify(merged)));
    expect([saved.pageviews, saved.bookingClicks]).toEqual([2, 1]);
  });

  it('dedupes and caps unique emails', () => {
    expect(addUniqueEmail(['a@x.com'], 'A@X.COM')).toEqual(['a@x.com']);
    expect(addUniqueEmail(['a@x.com'], 'b@x.com')).toEqual(['a@x.com', 'b@x.com']);
    expect(unionUniqueEmails(['z@y.com'], ['z@y.com', 'w@y.com'])).toEqual(['z@y.com', 'w@y.com']);
  });
});
