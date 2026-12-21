import { createRng } from '../../engine/input';

/** Reading order: index 0 is top-left, 8 is bottom-right (keys 1-9). */
export const SERVICES = [
  'api-gateway',
  'auth',
  'payments',
  'redis',
  'k8s-node-2',
  'search',
  'cdn',
  'db-primary',
  'queue',
] as const;

export const ALERTS = ['CPU 98%', '5xx spike', 'p99 2.4s', 'disk 95%', 'OOMKilled', 'cert expiring', 'queue lag'] as const;
export type AlertType = (typeof ALERTS)[number];

export const SHIFT_MS = 60_000;
export const BASE_POINTS = 100;
export const MAX_SPEED_BONUS = 50;
export const FALSE_PAGE_PENALTY = 25;
/** Error budget (percent) each firing incident burns per second. */
export const BURN_PER_SEC = 0.4;
/** Error budget (percent) lost when an incident expires unresolved. */
export const OUTAGE_BURN = 8;
export const SAMPLES = 16;
const SAMPLE_MS = 450;
const FIRST_SPAWN_MS = 700;
const RETRY_SPAWN_MS = 150;
const MAX_COMBO_STEPS = 4;

export interface Incident {
  id: number;
  type: AlertType;
  /** ms since it started firing */
  age: number;
  /** ms until it becomes an outage */
  life: number;
}

export interface Tile {
  service: string;
  incident: Incident | null;
  /** Sparkline load samples in 0..1, oldest first. */
  samples: number[];
}

export type ShiftEvent = { kind: 'spawn'; tile: number; type: AlertType } | { kind: 'outage'; tile: number; type: AlertType };

export interface ShiftState {
  elapsed: number;
  timeLeft: number;
  /** Error budget remaining, percent 0..100. */
  budget: number;
  score: number;
  /** Consecutive resolves without a false page or outage. */
  combo: number;
  resolved: number;
  falsePages: number;
  outages: number;
  tiles: Tile[];
  nextSpawn: number;
  sampleIn: number;
  nextId: number;
  /** Stretches incident lifetimes (reduced motion is gentler). */
  lifeScale: number;
  over: boolean;
  overReason: 'time' | 'budget' | null;
  /** What happened during the latest step (spawns, outages). */
  events: ShiftEvent[];
  rng: () => number;
  /** Separate stream for sparkline noise so visuals never change the incident sequence. */
  noise: () => number;
}

export type ResolveOutcome =
  | { kind: 'resolved'; tile: number; points: number; bonus: number; multiplier: number }
  | { kind: 'false-page'; tile: number; points: number }
  | { kind: 'ignored' };

const NO_EVENTS: ShiftEvent[] = [];

const progressOf = (elapsed: number) => Math.min(1, Math.max(0, elapsed / SHIFT_MS));

/** How long a new incident may fire before it becomes an outage; shrinks over the shift. */
export function incidentLife(elapsed: number, lifeScale = 1): number {
  return (5200 - 2700 * progressOf(elapsed)) * lifeScale;
}

/** Average gap between spawns; shrinks over the shift. */
export function spawnInterval(elapsed: number): number {
  return 1700 - 950 * progressOf(elapsed);
}

export function maxConcurrent(elapsed: number): number {
  return progressOf(elapsed) < 0.45 ? 3 : 4;
}

/** x1 for the first resolve, +0.25 per streak step, capped at x2. */
export function comboMultiplier(combo: number): number {
  return 1 + Math.min(Math.max(combo - 1, 0), MAX_COMBO_STEPS) * 0.25;
}

/** Full +50 when resolved instantly, nothing once half the incident's life has passed. */
export function speedBonus(age: number, life: number): number {
  return Math.round(MAX_SPEED_BONUS * Math.max(0, 1 - age / (life / 2)));
}

const calmSample = (noise: () => number) => 0.15 + noise() * 0.3;
const firingSample = (noise: () => number) => 0.72 + noise() * 0.28;

export function createShift(options: { seed?: number; reducedMotion?: boolean } = {}): ShiftState {
  const seed = options.seed ?? Date.now();
  const noise = createRng(seed ^ 0x5bd1e995);
  return {
    elapsed: 0,
    timeLeft: SHIFT_MS,
    budget: 100,
    score: 0,
    combo: 0,
    resolved: 0,
    falsePages: 0,
    outages: 0,
    tiles: SERVICES.map((service) => ({
      service,
      incident: null,
      samples: Array.from({ length: SAMPLES }, () => calmSample(noise)),
    })),
    nextSpawn: FIRST_SPAWN_MS,
    sampleIn: SAMPLE_MS,
    nextId: 1,
    lifeScale: options.reducedMotion ? 1.25 : 1,
    over: false,
    overReason: null,
    events: NO_EVENTS,
    rng: createRng(seed),
    noise,
  };
}

export const activeIncidents = (s: Pick<ShiftState, 'tiles'>) => s.tiles.filter((t) => t.incident).length;

/** Advance the shift by `dt` ms. Pure apart from the state's own seeded RNGs. */
export function stepShift(prev: ShiftState, dt: number): ShiftState {
  if (prev.over) return prev;
  const s: ShiftState = { ...prev, events: NO_EVENTS };
  const events: ShiftEvent[] = [];
  s.elapsed += dt;
  s.timeLeft = Math.max(0, SHIFT_MS - s.elapsed);

  let firing = 0;
  const tiles = s.tiles.map((t, i): Tile => {
    if (!t.incident) return t;
    const age = t.incident.age + dt;
    if (age >= t.incident.life) {
      s.budget -= OUTAGE_BURN;
      s.combo = 0;
      s.outages += 1;
      events.push({ kind: 'outage', tile: i, type: t.incident.type });
      return { ...t, incident: null };
    }
    firing += 1;
    return { ...t, incident: { ...t.incident, age } };
  });
  s.budget -= (BURN_PER_SEC * firing * dt) / 1000;

  s.sampleIn -= dt;
  if (s.sampleIn <= 0) {
    s.sampleIn += SAMPLE_MS;
    for (let i = 0; i < tiles.length; i++) {
      const t = tiles[i];
      const next = t.incident ? firingSample(s.noise) : calmSample(s.noise);
      tiles[i] = { ...t, samples: [...t.samples.slice(1 - SAMPLES), next] };
    }
  }

  s.nextSpawn -= dt;
  if (s.nextSpawn <= 0) {
    const calm = tiles.flatMap((t, i) => (t.incident ? [] : [i]));
    if (firing < maxConcurrent(s.elapsed) && calm.length > 0) {
      const tile = calm[Math.floor(s.rng() * calm.length)];
      const type = ALERTS[Math.floor(s.rng() * ALERTS.length)];
      tiles[tile] = {
        ...tiles[tile],
        incident: { id: s.nextId, type, age: 0, life: incidentLife(s.elapsed, s.lifeScale) },
      };
      s.nextId += 1;
      events.push({ kind: 'spawn', tile, type });
      s.nextSpawn = spawnInterval(s.elapsed) * (0.7 + s.rng() * 0.6);
    } else {
      s.nextSpawn = RETRY_SPAWN_MS;
    }
  }

  s.tiles = tiles;
  if (events.length) s.events = events;
  s.budget = Math.max(0, s.budget);
  if (s.budget <= 0) {
    s.over = true;
    s.overReason = 'budget';
  } else if (s.timeLeft <= 0) {
    s.over = true;
    s.overReason = 'time';
  }
  return s;
}

/** Page the on-call for tile `index`: resolves a firing incident, or costs points on a healthy one. */
export function resolveTile(prev: ShiftState, index: number): { state: ShiftState; outcome: ResolveOutcome } {
  const tile = prev.tiles[index];
  if (prev.over || !tile) return { state: prev, outcome: { kind: 'ignored' } };
  const incident = tile.incident;
  if (!incident) {
    const state: ShiftState = {
      ...prev,
      score: Math.max(0, prev.score - FALSE_PAGE_PENALTY),
      combo: 0,
      falsePages: prev.falsePages + 1,
    };
    return { state, outcome: { kind: 'false-page', tile: index, points: -FALSE_PAGE_PENALTY } };
  }
  const combo = prev.combo + 1;
  const bonus = speedBonus(incident.age, incident.life);
  const multiplier = comboMultiplier(combo);
  const points = Math.round((BASE_POINTS + bonus) * multiplier);
  const tiles = prev.tiles.slice();
  tiles[index] = { ...tile, incident: null };
  const state: ShiftState = { ...prev, tiles, combo, score: prev.score + points, resolved: prev.resolved + 1 };
  return { state, outcome: { kind: 'resolved', tile: index, points, bonus, multiplier } };
}

/** Attract mode: how long an incident fires before the autopilot notices it. */
export const DEMO_REACTION_MS = 600;
/** Attract mode: minimum gap between two autopilot fixes (one pair of hands). */
export const DEMO_GAP_MS = 380;

/** The firing tile closest to becoming an outage, or null when every service is healthy. */
export function demoTarget(s: Pick<ShiftState, 'tiles'>): number | null {
  let best: number | null = null;
  let bestLeft = Infinity;
  for (let i = 0; i < s.tiles.length; i++) {
    const inc = s.tiles[i].incident;
    if (inc && inc.life - inc.age < bestLeft) {
      best = i;
      bestLeft = inc.life - inc.age;
    }
  }
  return best;
}

/**
 * Attract-mode autopilot: the tile to resolve now, or null to keep watching. Fixes the most urgent
 * incident once it has fired for the reaction time and the previous fix was `sinceLastMs` ago.
 */
export function demoPick(s: ShiftState, sinceLastMs: number): number | null {
  if (s.over || sinceLastMs < DEMO_GAP_MS) return null;
  const target = demoTarget(s);
  if (target === null) return null;
  const incident = s.tiles[target].incident;
  return incident && incident.age >= DEMO_REACTION_MS ? target : null;
}

/** "00:42", rounding up so the clock reads 00:01 until the very end. */
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const sec = total % 60;
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export function formatScore(n: number): string {
  return String(Math.max(0, Math.floor(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
