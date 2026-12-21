import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FESTIVE_SETTINGS,
  FESTIVAL_IDS,
  FESTIVALS,
  activeFestival,
  celebratedYear,
  isFestivalDay,
  isOwnWording,
  nextFestivalWindow,
  sanitizeFestiveSettings,
  withYear,
  type FestiveSettings,
} from './festiveCalendar';

const day = (iso: string) => new Date(`${iso}T12:00:00`);
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const withModes = (modes: Partial<Record<(typeof FESTIVAL_IDS)[number], 'auto' | 'on' | 'off'>>, enabled = true): FestiveSettings => {
  const s = sanitizeFestiveSettings({});
  for (const [id, mode] of Object.entries(modes)) s.festivals[id as keyof typeof modes].mode = mode!;
  return { ...s, enabled };
};

describe('festive calendar windows', () => {
  it('runs Sankranti Jan 13-16', () => {
    expect(isFestivalDay('sankranti', day('2027-01-12'))).toBe(false);
    expect(isFestivalDay('sankranti', day('2027-01-13'))).toBe(true);
    expect(isFestivalDay('sankranti', day('2027-01-16'))).toBe(true);
    expect(isFestivalDay('sankranti', day('2027-01-17'))).toBe(false);
  });

  it('runs Christmas Dec 20-26 and New Year Dec 31-Jan 2', () => {
    expect(isFestivalDay('christmas', day('2026-12-19'))).toBe(false);
    expect(isFestivalDay('christmas', day('2026-12-20'))).toBe(true);
    expect(isFestivalDay('christmas', day('2026-12-26'))).toBe(true);
    expect(isFestivalDay('christmas', day('2026-12-27'))).toBe(false);
    expect(isFestivalDay('newyear', day('2026-12-30'))).toBe(false);
    expect(isFestivalDay('newyear', day('2026-12-31'))).toBe(true);
    expect(isFestivalDay('newyear', day('2027-01-02'))).toBe(true);
    expect(isFestivalDay('newyear', day('2027-01-03'))).toBe(false);
  });

  it('runs Thanksgiving from the 4th Thursday of November through Sunday', () => {
    const w = nextFestivalWindow('thanksgiving', day('2027-01-01'))!;
    expect(iso(w.start)).toBe('2027-11-25');
    expect(iso(w.end)).toBe('2027-11-28');
    expect(isFestivalDay('thanksgiving', day('2026-11-26'))).toBe(true);
    expect(isFestivalDay('thanksgiving', day('2026-11-25'))).toBe(false);
  });

  it('centres Diwali on the main day with two days either side', () => {
    const w = nextFestivalWindow('diwali', day('2027-01-01'))!;
    expect(iso(w.start)).toBe('2027-10-27');
    expect(iso(w.end)).toBe('2027-10-31');
  });

  it('uses the Umm al-Qura calendar for Eid and Islamic New Year', () => {
    const fitr = nextFestivalWindow('eidfitr', day('2027-01-01'))!;
    expect(iso(fitr.start)).toBe('2027-03-09');
    expect(iso(fitr.end)).toBe('2027-03-11');
    const adha = nextFestivalWindow('eidadha', day('2027-01-01'))!;
    expect(adha.end.getTime() - adha.start.getTime()).toBe(3 * 86_400_000);
    const muharram = nextFestivalWindow('muharram', day('2027-01-01'))!;
    expect(iso(muharram.start)).toBe('2027-06-06');
    expect(iso(muharram.end)).toBe('2027-06-07');
  });

  it('finds a window within the next year for every festival', () => {
    for (const id of FESTIVAL_IDS) expect(nextFestivalWindow(id, day('2026-12-19')), id).not.toBeNull();
  });
});

describe('activeFestival', () => {
  it('follows dates in auto mode and respects the master switch', () => {
    expect(activeFestival(DEFAULT_FESTIVE_SETTINGS, day('2026-12-22'))).toBe('christmas');
    expect(activeFestival(DEFAULT_FESTIVE_SETTINGS, day('2026-12-19'))).toBeNull();
    expect(activeFestival(withModes({}, false), day('2026-12-22'))).toBeNull();
  });

  it('lets a forced-on festival win and an off festival never show', () => {
    expect(activeFestival(withModes({ eidfitr: 'on' }), day('2026-12-22'))).toBe('eidfitr');
    expect(activeFestival(withModes({ christmas: 'off' }), day('2026-12-22'))).toBeNull();
    expect(activeFestival(withModes({ muharram: 'on' }, false), day('2026-12-22'))).toBeNull();
  });
});

describe('banner text helpers', () => {
  it('greets the coming year from Dec 31', () => {
    expect(celebratedYear(day('2026-12-31'))).toBe(2027);
    expect(celebratedYear(day('2027-01-01'))).toBe(2027);
    expect(withYear('Happy New Year {year}', day('2026-12-31'))).toBe('Happy New Year 2027');
  });

  it('treats a saved copy of the default wording as translatable', () => {
    expect(isOwnWording('', FESTIVALS.christmas.title)).toBe(false);
    expect(isOwnWording('  happy  holidays ', FESTIVALS.christmas.title)).toBe(false);
    expect(isOwnWording("Here's to building great things together", FESTIVALS.newyear.subtitle)).toBe(false);
    expect(isOwnWording('Season’s greetings from Sufyan', FESTIVALS.christmas.title)).toBe(true);
  });
});

describe('sanitizeFestiveSettings', () => {
  it('defaults missing data and drops unknown values', () => {
    const s = sanitizeFestiveSettings({
      enabled: 'yes',
      festivals: { christmas: { mode: 'always', banner: 'no', title: `  Hi\u0007 there ${'x'.repeat(100)}` }, halloween: { mode: 'on' } },
    });
    expect(s.enabled).toBe(true);
    expect(Object.keys(s.festivals).sort()).toEqual([...FESTIVAL_IDS].sort());
    expect(s.festivals.christmas.mode).toBe('auto');
    expect(s.festivals.christmas.banner).toBe(true);
    expect(s.festivals.christmas.title.length).toBe(80);
    expect(s.festivals.christmas.title).not.toMatch(/\u0007/);
  });

  it('drops the retired Deepavali default but keeps the owner’s own wording', () => {
    const title = (value: string) => sanitizeFestiveSettings({ festivals: { diwali: { title: value } } }).festivals.diwali.title;
    expect(title('Happy Deepavali')).toBe('');
    expect(title('Happy Diwali, friends')).toBe('Happy Diwali, friends');
  });
});
