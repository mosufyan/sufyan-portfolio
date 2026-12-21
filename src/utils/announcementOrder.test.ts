import { describe, expect, it } from 'vitest';
import { compareAnnouncementsForVisitors } from './announcementOrder';

describe('compareAnnouncementsForVisitors', () => {
  const item = (date: string, createdAtMs: number, scheduledAtMs: number | null = null) => ({
    date,
    createdAtMs,
    scheduledAtMs,
  });
  const order = (items: ReturnType<typeof item>[]) =>
    [...items].sort(compareAnnouncementsForVisitors).map((i) => i.date);

  it('puts the newest month first when posts were created at the same time', () => {
    // The order visitors got on 20 Dec 2026: three posts share one created time.
    expect(
      order([
        item('DECEMBER 2026', 2000),
        item('MARCH 2026', 1000),
        item('APRIL 2026', 1000),
        item('OCTOBER 2026', 1000),
      ])
    ).toEqual(['DECEMBER 2026', 'OCTOBER 2026', 'APRIL 2026', 'MARCH 2026']);
  });

  it('compares years before months, and puts unreadable dates last', () => {
    expect(
      order([item('Soon', 1000), item('DECEMBER 2025', 1000), item('Jan 2026', 1000)])
    ).toEqual(['Jan 2026', 'DECEMBER 2025', 'Soon']);
  });

  it('uses the month only as a tie-break: publish time and created time still win', () => {
    expect(
      order([
        item('OCTOBER 2026', 1000),
        item('MARCH 2026', 2000),
        item('JANUARY 2026', 500, 5000),
      ])
    ).toEqual(['JANUARY 2026', 'MARCH 2026', 'OCTOBER 2026']);
  });
});
