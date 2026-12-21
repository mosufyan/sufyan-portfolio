/**
 * Festive themes: which festival is showing today, its banner text, and owner settings
 * (stored in portfolio_settings/festive, validated by firestore.rules).
 */

export const FESTIVAL_IDS = ['eidfitr', 'eidadha', 'diwali', 'muharram', 'christmas', 'newyear', 'thanksgiving', 'sankranti'] as const;
export type FestivalId = (typeof FESTIVAL_IDS)[number];
export type FestivalMode = 'auto' | 'on' | 'off';

export interface FestivalSettings {
  mode: FestivalMode;
  banner: boolean;
  /** Owner text; empty means the translated default. `{year}` becomes the year being celebrated. */
  title: string;
  subtitle: string;
}

export interface FestiveSettings {
  enabled: boolean;
  festivals: Record<FestivalId, FestivalSettings>;
}

export const FESTIVE_TITLE_MAX = 80;
export const FESTIVE_SUBTITLE_MAX = 160;

export interface FestivalInfo {
  id: FestivalId;
  name: string;
  emoji: string;
  title: string;
  subtitle: string;
  /** Banner gradient (three stops) and glow. */
  colors: [string, string, string];
  glow: string;
}

export const FESTIVALS: Record<FestivalId, FestivalInfo> = {
  christmas: {
    id: 'christmas', name: 'Christmas', emoji: '❄️',
    title: 'Happy Holidays', subtitle: 'Thanks for stopping by this season',
    colors: ['#7f1d1d', '#166534', '#a16207'], glow: '#38bdf8',
  },
  thanksgiving: {
    id: 'thanksgiving', name: 'Thanksgiving', emoji: '🍁',
    title: 'Happy Thanksgiving', subtitle: 'Grateful for every connection',
    colors: ['#7c2d12', '#c2410c', '#a16207'], glow: '#f97316',
  },
  diwali: {
    id: 'diwali', name: 'Diwali', emoji: '🪔',
    title: 'Happy Diwali', subtitle: 'May light and knowledge always win',
    colors: ['#831843', '#c2410c', '#ca8a04'], glow: '#f59e0b',
  },
  newyear: {
    id: 'newyear', name: 'New Year', emoji: '🎆',
    title: 'Happy New Year {year}', subtitle: 'Here’s to building great things together',
    colors: ['#1c1917', '#78350f', '#b45309'], glow: '#fbbf24',
  },
  eidfitr: {
    id: 'eidfitr', name: 'Eid al-Fitr', emoji: '🌙',
    title: 'Eid Mubarak', subtitle: 'Eid al-Fitr greetings to you and your family',
    colors: ['#134e4a', '#0f766e', '#a16207'], glow: '#2dd4bf',
  },
  eidadha: {
    id: 'eidadha', name: 'Eid al-Adha', emoji: '🕌',
    title: 'Eid al-Adha Mubarak', subtitle: 'Wishing you peace and blessings',
    colors: ['#064e3b', '#047857', '#92400e'], glow: '#f59e0b',
  },
  muharram: {
    id: 'muharram', name: 'Islamic New Year', emoji: '🌙',
    title: 'Happy Islamic New Year', subtitle: 'Peace and reflection for the year ahead',
    colors: ['#0f172a', '#1e3a5f', '#334155'], glow: '#94a3b8',
  },
  sankranti: {
    id: 'sankranti', name: 'Sankranti', emoji: '🪁',
    title: 'Happy Sankranti', subtitle: 'Wishing you a bountiful harvest',
    colors: ['#9a3412', '#ea580c', '#ca8a04'], glow: '#f59e0b',
  },
};

/** Main Diwali (Lakshmi Puja) day; extend as years pass. */
const DIWALI_DATES: Record<number, [number, number]> = {
  2026: [11, 8], 2027: [10, 29], 2028: [10, 17], 2029: [11, 5], 2030: [10, 26],
  2031: [11, 14], 2032: [11, 2], 2033: [10, 22], 2034: [11, 10], 2035: [10, 30],
};

const DAY = 86_400_000;
const atNoon = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12);

let hijriFormat: Intl.DateTimeFormat | null | undefined;
/** Umm al-Qura Hijri month (1-12) and day, or null where the browser lacks the calendar. */
export function hijriDate(date: Date): { month: number; day: number; year: number } | null {
  if (hijriFormat === undefined) {
    try {
      hijriFormat = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'numeric', year: 'numeric' });
    } catch {
      hijriFormat = null;
    }
  }
  if (!hijriFormat) return null;
  const parts = hijriFormat.formatToParts(atNoon(date));
  const num = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const month = num('month'), day = num('day'), year = num('year');
  return Number.isFinite(month) && Number.isFinite(day) ? { month, day, year } : null;
}

function fourthThursdayOfNovember(year: number): Date {
  const first = new Date(year, 10, 1, 12);
  const offset = (4 - first.getDay() + 7) % 7;
  return new Date(year, 10, 1 + offset + 21, 12);
}

const within = (date: Date, start: Date, days: number) => {
  const t = atNoon(date).getTime(), s = atNoon(start).getTime();
  return t >= s && t <= s + days * DAY;
};

/** Is `date` (local) inside the festival's automatic window? */
export function isFestivalDay(id: FestivalId, date: Date): boolean {
  const y = date.getFullYear(), m = date.getMonth() + 1, d = date.getDate();
  switch (id) {
    case 'christmas':
      return m === 12 && d >= 20 && d <= 26;
    case 'newyear':
      return (m === 12 && d === 31) || (m === 1 && d <= 2);
    case 'thanksgiving':
      return within(date, fourthThursdayOfNovember(y), 3);
    case 'diwali': {
      const main = DIWALI_DATES[y];
      return Boolean(main) && within(date, new Date(y, main[0] - 1, main[1] - 2, 12), 4);
    }
    case 'eidfitr': {
      const h = hijriDate(date);
      return Boolean(h) && h!.month === 10 && h!.day <= 3;
    }
    case 'eidadha': {
      const h = hijriDate(date);
      return Boolean(h) && h!.month === 12 && h!.day >= 10 && h!.day <= 13;
    }
    case 'muharram': {
      const h = hijriDate(date);
      return Boolean(h) && h!.month === 1 && h!.day <= 2;
    }
    case 'sankranti':
      // Bhogi through Kanuma / Mattu Pongal.
      return m === 1 && d >= 13 && d <= 16;
  }
}

/** First window (start and end day) on or after `from`, searching about 13 months ahead. */
export function nextFestivalWindow(id: FestivalId, from: Date): { start: Date; end: Date } | null {
  let day = atNoon(from);
  for (let i = 0; i < 400; i++, day = new Date(day.getTime() + DAY)) {
    if (!isFestivalDay(id, day)) continue;
    let start = day;
    while (isFestivalDay(id, new Date(start.getTime() - DAY))) start = new Date(start.getTime() - DAY);
    let end = day;
    while (isFestivalDay(id, new Date(end.getTime() + DAY))) end = new Date(end.getTime() + DAY);
    return { start, end };
  }
  return null;
}

/** Festival to show now: a forced-on festival first, otherwise the first one whose dates match. */
export function activeFestival(settings: FestiveSettings, now: Date): FestivalId | null {
  if (!settings.enabled) return null;
  const forced = FESTIVAL_IDS.find((id) => settings.festivals[id].mode === 'on');
  if (forced) return forced;
  return FESTIVAL_IDS.find((id) => settings.festivals[id].mode === 'auto' && isFestivalDay(id, now)) ?? null;
}

/** The year a New Year banner celebrates: Dec 31 already greets the coming year. */
export function celebratedYear(now: Date): number {
  return now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear();
}

export function withYear(text: string, now: Date): string {
  return text.replace(/\{year\}/g, String(celebratedYear(now)));
}

const comparable = (text: string) => text.replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase();

/** True when saved banner text is the owner's own wording rather than a copy of the default (which has translations). */
export function isOwnWording(saved: string, defaultText: string): boolean {
  return Boolean(saved.trim()) && comparable(saved) !== comparable(defaultText);
}

export const DEFAULT_FESTIVE_SETTINGS: FestiveSettings = {
  enabled: true,
  festivals: Object.fromEntries(
    FESTIVAL_IDS.map((id) => [id, { mode: 'auto', banner: true, title: '', subtitle: '' }])
  ) as unknown as Record<FestivalId, FestivalSettings>,
};

/** Banner text saved before Deepavali was renamed counts as the default, so it follows the new name. */
const RETIRED_TITLES: Partial<Record<FestivalId, RegExp>> = { diwali: /^happy\s+deepavali$/i };

const clip = (value: unknown, max: number) =>
  typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '';

export function sanitizeFestiveSettings(raw: unknown): FestiveSettings {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const festivals = (src.festivals && typeof src.festivals === 'object' ? src.festivals : {}) as Record<string, unknown>;
  return {
    enabled: typeof src.enabled === 'boolean' ? src.enabled : DEFAULT_FESTIVE_SETTINGS.enabled,
    festivals: Object.fromEntries(
      FESTIVAL_IDS.map((id) => {
        const f = (festivals[id] && typeof festivals[id] === 'object' ? festivals[id] : {}) as Record<string, unknown>;
        const title = clip(f.title, FESTIVE_TITLE_MAX);
        const mode: FestivalMode = f.mode === 'on' || f.mode === 'off' ? f.mode : 'auto';
        return [id, {
          mode,
          banner: typeof f.banner === 'boolean' ? f.banner : true,
          title: RETIRED_TITLES[id]?.test(title) ? '' : title,
          subtitle: clip(f.subtitle, FESTIVE_SUBTITLE_MAX),
        }];
      })
    ) as unknown as Record<FestivalId, FestivalSettings>,
  };
}

export function isFestivalId(value: unknown): value is FestivalId {
  return typeof value === 'string' && (FESTIVAL_IDS as readonly string[]).includes(value);
}
