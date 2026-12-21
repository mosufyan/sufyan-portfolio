import { createRng } from '../../engine/input';

/** Logical play area; the canvas scales it to fit any screen. */
export const RUNNER_AREA = { width: 800, height: 300 } as const;
export const GROUND_Y = 250;
export const PLAYER_X = 110;
const PLAYER_W = 34;
const PLAYER_H = 34;
const DUCK_W = 44;
const DUCK_H = 20;
/** px per ms², px per ms */
const GRAVITY = 0.0028;
const JUMP_V = 0.95;
const FAST_FALL = 0.006;
const START_SPEED = 0.36;
const ACCEL = 0.0000085;
/** Forgiveness so near-misses don't feel unfair. */
const HIT_INSET = 4;

export type ObstacleKind = 'firewall' | 'spike' | 'drone';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Obstacle extends Rect {
  id: number;
  kind: ObstacleKind;
}

export interface RunnerState {
  elapsed: number;
  speed: number;
  maxSpeed: number;
  distance: number;
  score: number;
  /** Height of the packet's feet above the ground. */
  lift: number;
  vy: number;
  ducking: boolean;
  obstacles: Obstacle[];
  /** Distance (px) until the next obstacle spawns. */
  nextGap: number;
  nextId: number;
  over: boolean;
  rng: () => number;
}

export interface RunnerInput {
  jump: boolean;
  duck: boolean;
}

export function createRunner(options: { seed?: number; reducedMotion?: boolean } = {}): RunnerState {
  return {
    elapsed: 0,
    speed: START_SPEED,
    maxSpeed: options.reducedMotion ? 0.7 : 0.95,
    distance: 0,
    score: 0,
    lift: 0,
    vy: 0,
    ducking: false,
    obstacles: [],
    nextGap: 420,
    nextId: 1,
    over: false,
    rng: createRng(options.seed ?? Date.now()),
  };
}

export function playerRect(s: Pick<RunnerState, 'lift' | 'ducking'>): Rect {
  const low = s.ducking && s.lift === 0;
  const w = low ? DUCK_W : PLAYER_W;
  const h = low ? DUCK_H : PLAYER_H;
  return { x: PLAYER_X, y: GROUND_Y - s.lift - h, w, h };
}

export function collides(a: Rect, b: Rect, inset = HIT_INSET): boolean {
  return (
    a.x + inset < b.x + b.w - inset &&
    a.x + a.w - inset > b.x + inset &&
    a.y + inset < b.y + b.h - inset &&
    a.y + a.h - inset > b.y + inset
  );
}

function spawn(s: RunnerState): Obstacle {
  const roll = s.rng();
  const dronesAllowed = s.score >= 150;
  const kind: ObstacleKind = dronesAllowed && roll < 0.3 ? 'drone' : roll < 0.65 ? 'firewall' : 'spike';
  const x = RUNNER_AREA.width + 20;
  const id = s.nextId;
  if (kind === 'firewall') {
    const h = 34 + Math.floor(s.rng() * 18);
    return { id, kind, x, y: GROUND_Y - h, w: 26, h };
  }
  if (kind === 'spike') return { id, kind, x, y: GROUND_Y - 24, w: 30 + Math.floor(s.rng() * 3) * 14, h: 24 };
  // Bottom (228) sits just above a ducking packet's top (230) and well below a standing one's (216),
  // allowing for the hit-box inset on both sides.
  return { id, kind, x, y: GROUND_Y - DUCK_H - 28, w: 46, h: 26 };
}

/** Advance the run by `dt` ms. Pure apart from the state's own seeded RNG. */
export function stepRunner(prev: RunnerState, dt: number, input: RunnerInput): RunnerState {
  if (prev.over) return prev;
  const s: RunnerState = { ...prev, obstacles: prev.obstacles };

  if (input.jump && s.lift === 0) s.vy = JUMP_V;
  s.ducking = input.duck;
  const gravity = GRAVITY + (input.duck && s.lift > 0 ? FAST_FALL : 0);
  s.lift = s.lift + s.vy * dt;
  s.vy = s.vy - gravity * dt;
  if (s.lift <= 0) {
    s.lift = 0;
    s.vy = 0;
  }

  s.elapsed += dt;
  s.speed = Math.min(s.maxSpeed, s.speed + ACCEL * dt);
  const moved = s.speed * dt;
  s.distance += moved;
  s.score = Math.floor(s.distance / 10);

  const obstacles: Obstacle[] = [];
  for (const o of s.obstacles) {
    const x = o.x - moved * (o.kind === 'drone' ? 1.12 : 1);
    if (x + o.w > -10) obstacles.push({ ...o, x });
  }
  s.nextGap -= moved;
  if (s.nextGap <= 0) {
    obstacles.push(spawn(s));
    s.nextId += 1;
    s.nextGap = 260 + s.rng() * 340 + s.speed * 260;
  }
  s.obstacles = obstacles;

  const me = playerRect(s);
  if (obstacles.some((o) => collides(me, o))) s.over = true;
  return s;
}

/** Take-off to the top of the jump arc. */
const PEAK_MS = JUMP_V / GRAVITY;
const DEMO_DUCK_MS = 260;

/**
 * Attract-mode autopilot: jump so the next firewall or spike passes under the top of the arc,
 * and duck once a drone is about to arrive.
 */
export function demoInput(s: RunnerState): RunnerInput {
  const next = s.obstacles.find((o) => o.x + o.w > PLAYER_X);
  if (!next) return { jump: false, duck: false };
  if (next.kind === 'drone') {
    return { jump: false, duck: next.x - (PLAYER_X + DUCK_W) < s.speed * 1.12 * DEMO_DUCK_MS };
  }
  const gap = next.x + next.w / 2 - (PLAYER_X + PLAYER_W / 2);
  return { jump: s.lift === 0 && gap <= s.speed * PEAK_MS, duck: false };
}
