/**
 * Real-user performance (Core Web Vitals) and section engagement, shared by the browser beacon,
 * the server aggregate, and the owner dashboards. Everything is stored as monotonic counters so
 * replicas can merge with `max`, like the rest of the site telemetry.
 */

import { ARCADE_GAME_IDS, ARCADE_GAME_LABELS, ARCADE_SCORE_CAP, isArcadeGameId, type ArcadeGameId } from '../arcade/catalog';

export const VITAL_METRICS = ['LCP', 'INP', 'CLS', 'FCP', 'TTFB'] as const;
export type VitalMetric = (typeof VITAL_METRICS)[number];
export const VITAL_DEVICES = ['mobile', 'desktop'] as const;
export type VitalDevice = (typeof VITAL_DEVICES)[number];

/**
 * Bucket upper edges. Google's "good" and "poor" thresholds are edges, so the good / needs
 * improvement / poor split is exact; p75 is accurate to one bucket.
 */
export const VITAL_EDGES: Record<VitalMetric, readonly number[]> = {
  LCP: [1000, 1500, 2000, 2500, 3000, 4000, 6000, 10000],
  INP: [50, 100, 150, 200, 300, 500, 1000, 2000],
  CLS: [0.01, 0.05, 0.1, 0.15, 0.25, 0.5, 1],
  FCP: [600, 1000, 1400, 1800, 2400, 3000, 5000],
  TTFB: [200, 400, 600, 800, 1200, 1800, 3000],
};

export const VITAL_THRESHOLDS: Record<VitalMetric, { good: number; poor: number }> = {
  LCP: { good: 2500, poor: 4000 },
  INP: { good: 200, poor: 500 },
  CLS: { good: 0.1, poor: 0.25 },
  FCP: { good: 1800, poor: 3000 },
  TTFB: { good: 800, poor: 1800 },
};

export const VITAL_LABELS: Record<VitalMetric, string> = {
  LCP: 'Largest Contentful Paint',
  INP: 'Interaction to Next Paint',
  CLS: 'Cumulative Layout Shift',
  FCP: 'First Contentful Paint',
  TTFB: 'Time to First Byte',
};

/** Larger values are sent by broken clocks or tampering, not real visits. */
const VITAL_MAX: Record<VitalMetric, number> = { LCP: 60000, INP: 30000, CLS: 10, FCP: 60000, TTFB: 60000 };

export type VitalsState = Record<VitalMetric, Record<VitalDevice, number[]>>;

/** Sections a visitor can scroll through, in page order. */
export const ENGAGEMENT_SECTIONS = [
  'overview',
  'philosophy',
  'experience',
  'case-studies',
  'skills',
  'certifications',
  'honors',
  'education',
  'contact',
] as const;
export type EngagementSection = (typeof ENGAGEMENT_SECTIONS)[number];

export const SECTION_LABELS: Record<EngagementSection, string> = {
  overview: 'Overview',
  philosophy: 'Philosophy',
  experience: 'Experience',
  'case-studies': 'Case studies',
  skills: 'Skills',
  certifications: 'Certifications',
  honors: 'Honors',
  education: 'Education',
  contact: 'Contact',
};

export const SCROLL_MILESTONES = [25, 50, 75, 100] as const;
export type ScrollMilestone = (typeof SCROLL_MILESTONES)[number];

export const SKILL_FILTER_KEY_CAP = 60;
/** One page view cannot plausibly spend longer than this in one section. */
export const SECTION_SECONDS_MAX = 1800;

export interface EngagementState {
  sections: Record<EngagementSection, { views: number; seconds: number }>;
  /** Page views that scrolled at least this far. */
  scrollDepth: Record<ScrollMilestone, number>;
  skillFilters: Record<string, number>;
  roleFitRuns: number;
  arcade: ArcadeEngagement;
}

export interface ArcadeGameStats {
  plays: number;
  finishes: number;
  seconds: number;
  /** Browsers that started this game for the first time (no visitor id is ever sent). */
  players: number;
  /** Highest finished score reported, capped per game by `ARCADE_SCORE_CAP`. */
  topScore: number;
}
export interface ArcadeEngagement {
  opens: number;
  /** Browsers that started any arcade game for the first time. */
  players: number;
  games: Record<ArcadeGameId, ArcadeGameStats>;
}
/** Per beacon: one page view cannot plausibly start more runs or play longer than this. */
const ARCADE_BEACON_MAX = { opens: 10, plays: 50, seconds: 3600 } as const;

function emptyArcade(): ArcadeEngagement {
  const games = {} as ArcadeEngagement['games'];
  for (const id of ARCADE_GAME_IDS) games[id] = { plays: 0, finishes: 0, seconds: 0, players: 0, topScore: 0 };
  return { opens: 0, players: 0, games };
}

const count = (value: unknown, max = Number.MAX_SAFE_INTEGER): number => {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n > 0 ? Math.min(n, max) : 0;
};

export function emptyVitals(): VitalsState {
  const out = {} as VitalsState;
  for (const metric of VITAL_METRICS) {
    out[metric] = { mobile: [], desktop: [] };
    for (const device of VITAL_DEVICES) {
      out[metric][device] = new Array(VITAL_EDGES[metric].length + 1).fill(0);
    }
  }
  return out;
}

export function emptyEngagement(): EngagementState {
  const sections = {} as EngagementState['sections'];
  for (const id of ENGAGEMENT_SECTIONS) sections[id] = { views: 0, seconds: 0 };
  return {
    sections,
    scrollDepth: { 25: 0, 50: 0, 75: 0, 100: 0 },
    skillFilters: {},
    roleFitRuns: 0,
    arcade: emptyArcade(),
  };
}

export function vitalBucket(metric: VitalMetric, value: number): number {
  const edges = VITAL_EDGES[metric];
  const index = edges.findIndex((edge) => value <= edge);
  return index === -1 ? edges.length : index;
}

export function isVitalMetric(value: unknown): value is VitalMetric {
  return typeof value === 'string' && (VITAL_METRICS as readonly string[]).includes(value);
}

export function isEngagementSection(value: unknown): value is EngagementSection {
  return typeof value === 'string' && (ENGAGEMENT_SECTIONS as readonly string[]).includes(value);
}

/** A display-safe skill label, or '' when it is not one. */
export function normalizeSkillLabel(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const label = raw.replace(/\s+/g, ' ').trim();
  if (!label || label.length > 40) return '';
  return /^[\p{L}\p{N} .+#/&()'_-]+$/u.test(label) ? label : '';
}

export function sanitizeVitals(raw: unknown): VitalsState {
  const out = emptyVitals();
  if (!raw || typeof raw !== 'object') return out;
  const src = raw as Record<string, unknown>;
  for (const metric of VITAL_METRICS) {
    const byDevice = src[metric];
    if (!byDevice || typeof byDevice !== 'object') continue;
    for (const device of VITAL_DEVICES) {
      const buckets = (byDevice as Record<string, unknown>)[device];
      if (!Array.isArray(buckets)) continue;
      out[metric][device] = out[metric][device].map((_, i) => count(buckets[i]));
    }
  }
  return out;
}

export function sanitizeEngagement(raw: unknown): EngagementState {
  const out = emptyEngagement();
  if (!raw || typeof raw !== 'object') return out;
  const src = raw as Record<string, unknown>;
  const sections = (src.sections && typeof src.sections === 'object' ? src.sections : {}) as Record<string, unknown>;
  for (const id of ENGAGEMENT_SECTIONS) {
    const s = sections[id];
    if (!s || typeof s !== 'object') continue;
    const r = s as Record<string, unknown>;
    out.sections[id] = { views: count(r.views), seconds: count(r.seconds) };
  }
  const depth = (src.scrollDepth && typeof src.scrollDepth === 'object' ? src.scrollDepth : {}) as Record<string, unknown>;
  for (const m of SCROLL_MILESTONES) out.scrollDepth[m] = count(depth[m]);
  const skills = (src.skillFilters && typeof src.skillFilters === 'object' ? src.skillFilters : {}) as Record<
    string,
    unknown
  >;
  for (const [key, value] of Object.entries(skills)) {
    const label = normalizeSkillLabel(key);
    const n = count(value);
    if (!label || !n) continue;
    if (Object.keys(out.skillFilters).length >= SKILL_FILTER_KEY_CAP) break;
    out.skillFilters[label] = n;
  }
  out.roleFitRuns = count(src.roleFitRuns);
  const arcade = (src.arcade && typeof src.arcade === 'object' ? src.arcade : {}) as Record<string, unknown>;
  out.arcade.opens = count(arcade.opens);
  out.arcade.players = count(arcade.players);
  const games = (arcade.games && typeof arcade.games === 'object' ? arcade.games : {}) as Record<string, unknown>;
  for (const id of ARCADE_GAME_IDS) {
    const g = (games[id] && typeof games[id] === 'object' ? games[id] : {}) as Record<string, unknown>;
    out.arcade.games[id] = {
      plays: count(g.plays),
      finishes: count(g.finishes),
      seconds: count(g.seconds),
      players: count(g.players),
      topScore: count(g.topScore, ARCADE_SCORE_CAP[id]),
    };
  }
  return out;
}

export function mergeVitals(a: VitalsState, b: VitalsState): VitalsState {
  const out = emptyVitals();
  for (const metric of VITAL_METRICS) {
    for (const device of VITAL_DEVICES) {
      out[metric][device] = out[metric][device].map((_, i) =>
        Math.max(a[metric][device][i] || 0, b[metric][device][i] || 0)
      );
    }
  }
  return out;
}

export function mergeEngagement(a: EngagementState, b: EngagementState): EngagementState {
  const out = emptyEngagement();
  for (const id of ENGAGEMENT_SECTIONS) {
    out.sections[id] = {
      views: Math.max(a.sections[id].views, b.sections[id].views),
      seconds: Math.max(a.sections[id].seconds, b.sections[id].seconds),
    };
  }
  for (const m of SCROLL_MILESTONES) out.scrollDepth[m] = Math.max(a.scrollDepth[m], b.scrollDepth[m]);
  const keys = [...new Set([...Object.keys(a.skillFilters), ...Object.keys(b.skillFilters)])];
  for (const key of keys.slice(0, SKILL_FILTER_KEY_CAP)) {
    out.skillFilters[key] = Math.max(a.skillFilters[key] || 0, b.skillFilters[key] || 0);
  }
  out.roleFitRuns = Math.max(a.roleFitRuns, b.roleFitRuns);
  out.arcade.opens = Math.max(a.arcade.opens, b.arcade.opens);
  out.arcade.players = Math.max(a.arcade.players, b.arcade.players);
  for (const id of ARCADE_GAME_IDS) {
    const x = a.arcade.games[id];
    const y = b.arcade.games[id];
    out.arcade.games[id] = {
      plays: Math.max(x.plays, y.plays),
      finishes: Math.max(x.finishes, y.finishes),
      seconds: Math.max(x.seconds, y.seconds),
      players: Math.max(x.players, y.players),
      topScore: Math.max(x.topScore, y.topScore),
    };
  }
  return out;
}

/** What one page view reports. Everything is optional; invalid parts are dropped. */
export interface InsightsBeacon {
  device: VitalDevice;
  vitals: Array<{ name: VitalMetric; value: number }>;
  /** Seconds spent in each section since the last beacon; a section's first beacon has `viewed`. */
  sections: Array<{ id: EngagementSection; seconds: number; viewed: boolean }>;
  /** Deepest milestone reached since the last beacon, and the one reported before it. */
  scroll: { from: number; to: number } | null;
  skills: string[];
  /** Arcade activity since the last beacon. */
  arcade: {
    opens: number;
    newPlayers: number;
    games: Array<{ id: ArcadeGameId; plays: number; finishes: number; seconds: number; newPlayers: number; best: number }>;
  } | null;
}

function parseArcadeBeacon(raw: unknown): InsightsBeacon['arcade'] {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const src = raw as Record<string, unknown>;
  const opens = count(src.opens, ARCADE_BEACON_MAX.opens);
  const games: NonNullable<InsightsBeacon['arcade']>['games'] = [];
  const seen = new Set<string>();
  for (const item of Array.isArray(src.games) ? src.games.slice(0, ARCADE_GAME_IDS.length) : []) {
    const r = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    if (!isArcadeGameId(r.id) || seen.has(r.id)) continue;
    seen.add(r.id);
    const plays = count(r.plays, ARCADE_BEACON_MAX.plays);
    const finishes = Math.min(plays, count(r.finishes, ARCADE_BEACON_MAX.plays));
    const seconds = count(r.seconds, ARCADE_BEACON_MAX.seconds);
    // A first play needs a run in the same beacon; a score needs a finished run.
    const newPlayers = plays ? count(r.newPlayers, 1) : 0;
    const best = finishes ? count(r.best, ARCADE_SCORE_CAP[r.id]) : 0;
    if (plays || finishes || seconds) games.push({ id: r.id, plays, finishes, seconds, newPlayers, best });
  }
  const newPlayers = games.some((g) => g.plays) ? count(src.newPlayers, 1) : 0;
  return opens || games.length ? { opens, newPlayers, games } : null;
}

export function parseInsightsBeacon(raw: unknown): InsightsBeacon | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const src = raw as Record<string, unknown>;
  const device: VitalDevice = src.device === 'mobile' ? 'mobile' : 'desktop';

  const vitals: InsightsBeacon['vitals'] = [];
  const seenVitals = new Set<string>();
  for (const item of Array.isArray(src.vitals) ? src.vitals.slice(0, VITAL_METRICS.length) : []) {
    const r = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const value = Number(r.value);
    if (!isVitalMetric(r.name) || seenVitals.has(r.name)) continue;
    if (!Number.isFinite(value) || value < 0 || value > VITAL_MAX[r.name]) continue;
    seenVitals.add(r.name);
    vitals.push({ name: r.name, value });
  }

  const sections: InsightsBeacon['sections'] = [];
  const seenSections = new Set<string>();
  for (const item of Array.isArray(src.sections) ? src.sections.slice(0, ENGAGEMENT_SECTIONS.length) : []) {
    const r = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    if (!isEngagementSection(r.id) || seenSections.has(r.id)) continue;
    seenSections.add(r.id);
    const seconds = Math.min(SECTION_SECONDS_MAX, Math.max(0, Math.round(Number(r.seconds) || 0)));
    const viewed = r.viewed === true;
    if (seconds > 0 || viewed) sections.push({ id: r.id, seconds, viewed });
  }

  let scroll: InsightsBeacon['scroll'] = null;
  const s = (src.scroll && typeof src.scroll === 'object' ? src.scroll : null) as Record<string, unknown> | null;
  if (s) {
    const from = Number(s.from);
    const to = Number(s.to);
    const valid = (n: number) => n === 0 || (SCROLL_MILESTONES as readonly number[]).includes(n);
    if (valid(from) && valid(to) && to > from) scroll = { from, to };
  }

  const skills = [
    ...new Set((Array.isArray(src.skills) ? src.skills.slice(0, 6) : []).map(normalizeSkillLabel).filter(Boolean)),
  ];

  const arcade = parseArcadeBeacon(src.arcade);

  if (!vitals.length && !sections.length && !scroll && !skills.length && !arcade) return null;
  return { device, vitals, sections, scroll, skills, arcade };
}

export function applyInsightsBeacon(
  vitals: VitalsState,
  engagement: EngagementState,
  beacon: InsightsBeacon
): { vitals: VitalsState; engagement: EngagementState } {
  const nextVitals = sanitizeVitals(vitals);
  for (const { name, value } of beacon.vitals) {
    nextVitals[name][beacon.device][vitalBucket(name, value)] += 1;
  }
  const next = sanitizeEngagement(engagement);
  for (const { id, seconds, viewed } of beacon.sections) {
    next.sections[id] = {
      views: next.sections[id].views + (viewed ? 1 : 0),
      seconds: next.sections[id].seconds + seconds,
    };
  }
  if (beacon.scroll) {
    for (const m of SCROLL_MILESTONES) {
      if (m > beacon.scroll.from && m <= beacon.scroll.to) next.scrollDepth[m] += 1;
    }
  }
  for (const skill of beacon.skills) {
    const existing = Object.keys(next.skillFilters).find((k) => k.toLowerCase() === skill.toLowerCase());
    if (existing) next.skillFilters[existing] += 1;
    else if (Object.keys(next.skillFilters).length < SKILL_FILTER_KEY_CAP) next.skillFilters[skill] = 1;
  }
  if (beacon.arcade) {
    next.arcade.opens += beacon.arcade.opens;
    next.arcade.players += beacon.arcade.newPlayers;
    for (const { id, plays, finishes, seconds, newPlayers, best } of beacon.arcade.games) {
      const g = next.arcade.games[id];
      next.arcade.games[id] = {
        plays: g.plays + plays,
        finishes: g.finishes + finishes,
        seconds: g.seconds + seconds,
        players: g.players + newPlayers,
        topScore: Math.max(g.topScore, best),
      };
    }
  }
  return { vitals: nextVitals, engagement: next };
}

export type VitalRating = 'good' | 'needs-improvement' | 'poor' | 'none';

export interface VitalSummary {
  metric: VitalMetric;
  device: VitalDevice | 'all';
  samples: number;
  /** Upper edge of the bucket holding the 75th percentile; `p75Open` when it is the open last bucket. */
  p75: number | null;
  p75Open: boolean;
  rating: VitalRating;
  goodPct: number;
  poorPct: number;
}

export function summarizeVital(metric: VitalMetric, buckets: number[], device: VitalSummary['device']): VitalSummary {
  const edges = VITAL_EDGES[metric];
  const samples = buckets.reduce((a, b) => a + b, 0);
  if (!samples) {
    return { metric, device, samples: 0, p75: null, p75Open: false, rating: 'none', goodPct: 0, poorPct: 0 };
  }
  const { good, poor } = VITAL_THRESHOLDS[metric];
  let goodCount = 0;
  let poorCount = 0;
  buckets.forEach((n, i) => {
    const upper = i < edges.length ? edges[i] : Infinity;
    if (upper <= good) goodCount += n;
    else if (upper > poor) poorCount += n;
  });
  const target = Math.ceil(samples * 0.75);
  let running = 0;
  let index = buckets.length - 1;
  for (let i = 0; i < buckets.length; i++) {
    running += buckets[i];
    if (running >= target) {
      index = i;
      break;
    }
  }
  const p75Open = index >= edges.length;
  const p75 = p75Open ? edges[edges.length - 1] : edges[index];
  const rating: VitalRating = p75 <= good && !p75Open ? 'good' : p75 <= poor && !p75Open ? 'needs-improvement' : 'poor';
  return {
    metric,
    device,
    samples,
    p75,
    p75Open,
    rating,
    goodPct: Math.round((goodCount / samples) * 100),
    poorPct: Math.round((poorCount / samples) * 100),
  };
}

export interface InsightsSummary {
  vitals: VitalSummary[];
  sections: Array<{ id: EngagementSection; label: string; views: number; seconds: number; avgSeconds: number }>;
  scrollDepth: Array<{ milestone: ScrollMilestone; pageviews: number }>;
  topSkills: Array<{ skill: string; count: number }>;
  roleFitRuns: number;
  arcade: {
    opens: number;
    plays: number;
    players: number;
    games: Array<{
      id: ArcadeGameId;
      label: string;
      players: number;
      plays: number;
      finishes: number;
      avgSeconds: number;
      topScore: number;
    }>;
  };
}

export function summarizeInsights(vitals: VitalsState, engagement: EngagementState): InsightsSummary {
  const out: VitalSummary[] = [];
  for (const metric of VITAL_METRICS) {
    const all = vitals[metric].mobile.map((n, i) => n + (vitals[metric].desktop[i] || 0));
    out.push(summarizeVital(metric, all, 'all'));
    for (const device of VITAL_DEVICES) out.push(summarizeVital(metric, vitals[metric][device], device));
  }
  return {
    vitals: out,
    sections: ENGAGEMENT_SECTIONS.map((id) => {
      const s = engagement.sections[id];
      return {
        id,
        label: SECTION_LABELS[id],
        views: s.views,
        seconds: s.seconds,
        avgSeconds: s.views ? Math.round(s.seconds / s.views) : 0,
      };
    }),
    scrollDepth: SCROLL_MILESTONES.map((milestone) => ({ milestone, pageviews: engagement.scrollDepth[milestone] })),
    topSkills: Object.entries(engagement.skillFilters)
      .map(([skill, n]) => ({ skill, count: n }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 12),
    roleFitRuns: engagement.roleFitRuns,
    arcade: {
      opens: engagement.arcade.opens,
      plays: ARCADE_GAME_IDS.reduce((sum, id) => sum + engagement.arcade.games[id].plays, 0),
      players: engagement.arcade.players,
      games: ARCADE_GAME_IDS.map((id) => {
        const g = engagement.arcade.games[id];
        return {
          id,
          label: ARCADE_GAME_LABELS[id].title,
          players: g.players,
          plays: g.plays,
          finishes: g.finishes,
          avgSeconds: g.finishes ? Math.round(g.seconds / g.finishes) : 0,
          topScore: g.topScore,
        };
      })
        .filter((g) => g.plays > 0)
        .sort((a, b) => b.plays - a.plays),
    },
  };
}

export function formatVitalValue(metric: VitalMetric, value: number | null, open = false): string {
  if (value === null) return '—';
  const text = metric === 'CLS' ? value.toFixed(2) : value >= 1000 ? `${(value / 1000).toFixed(1)} s` : `${value} ms`;
  return open ? `> ${text}` : `≤ ${text}`;
}
