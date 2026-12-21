import { createRng } from '../../engine/input';

export const COLS = 20;
export const ROWS = 15;
/** Logical size of one grid cell. */
export const CELL = 30;
/** HUD band drawn above the board inside the canvas. */
export const HUD_H = 40;
/** Logical canvas: the 600×450 board plus the HUD band. */
export const SNAKE_AREA = { width: COLS * CELL, height: ROWS * CELL + HUD_H } as const;

export const START_LENGTH = 4;
export const START_SPEED = 7;
export const SPEED_STEP = 0.5;
export const COMMITS_PER_LEVEL = 5;
export const MAX_SPEED = 14;
export const MAX_SPEED_REDUCED = 10;
export const MAX_QUEUED_TURNS = 2;
/** Failing tests never spawn closer than this (Chebyshev distance) to the head. */
export const OBSTACLE_MIN_DISTANCE = 4;

export const COMMIT_LABELS = [
  'feat: login',
  'fix: null check',
  'chore: bump deps',
  'docs: readme',
  'perf: cache',
  'test: e2e',
  'refactor: auth',
  'ci: cache npm',
  'feat: dark mode',
  'fix: race cond',
  'style: lint',
  'build: vite 7',
] as const;

export type Dir = 'up' | 'down' | 'left' | 'right';
export type DeathCause = 'wall' | 'self' | 'test' | null;

export interface Cell {
  x: number;
  y: number;
}

export interface Commit extends Cell {
  label: string;
}

export interface SnakeState {
  /** Head first. */
  snake: Cell[];
  dir: Dir;
  /** Turns waiting for the next moves, oldest first. */
  queue: Dir[];
  food: Commit | null;
  obstacles: Cell[];
  commits: number;
  score: number;
  maxSpeed: number;
  /** Time banked toward the next move (fixed-tick accumulator). */
  acc: number;
  moves: number;
  over: boolean;
  cause: DeathCause;
  rng: () => number;
}

const DELTA: Record<Dir, Cell> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

const OPPOSITE: Record<Dir, Dir> = { up: 'down', down: 'up', left: 'right', right: 'left' };

const same = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y;
const key = (c: Cell) => c.y * COLS + c.x;

export function inBounds(c: Cell): boolean {
  return c.x >= 0 && c.x < COLS && c.y >= 0 && c.y < ROWS;
}

export function distance(a: Cell, b: Cell): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

/** Moves per second after `commits` commits. */
export function speedFor(commits: number, maxSpeed = MAX_SPEED): number {
  return Math.min(maxSpeed, START_SPEED + SPEED_STEP * Math.floor(Math.max(0, commits) / COMMITS_PER_LEVEL));
}

/** 1-based speed level; it stops rising once the speed is capped. */
export function levelFor(commits: number, maxSpeed = MAX_SPEED): number {
  return 1 + Math.round((speedFor(commits, maxSpeed) - START_SPEED) / SPEED_STEP);
}

function emptyCells(s: Pick<SnakeState, 'snake' | 'obstacles' | 'food'>): Cell[] {
  const taken = new Set<number>();
  for (const c of s.snake) taken.add(key(c));
  for (const c of s.obstacles) taken.add(key(c));
  if (s.food) taken.add(key(s.food));
  const out: Cell[] = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) if (!taken.has(y * COLS + x)) out.push({ x, y });
  }
  return out;
}

const pick = <T>(rng: () => number, list: readonly T[]): T => list[Math.floor(rng() * list.length)];

/** A commit on a random empty cell with a label different from the last one; null if the board is full. */
export function spawnCommit(s: SnakeState, previousLabel?: string): Commit | null {
  const cells = emptyCells({ ...s, food: null });
  if (cells.length === 0) return null;
  const cell = pick(s.rng, cells);
  const labels = COMMIT_LABELS.filter((l) => l !== previousLabel);
  return { ...cell, label: pick(s.rng, labels) };
}

/** A failing test on an empty cell at least OBSTACLE_MIN_DISTANCE from the head; null if none fits. */
export function spawnObstacle(s: SnakeState): Cell | null {
  const head = s.snake[0];
  const cells = emptyCells(s).filter((c) => distance(c, head) >= OBSTACLE_MIN_DISTANCE);
  return cells.length ? pick(s.rng, cells) : null;
}

export function createSnake(options: { seed?: number; reducedMotion?: boolean } = {}): SnakeState {
  const y = Math.floor(ROWS / 2);
  const headX = 6;
  const snake = Array.from({ length: START_LENGTH }, (_, i) => ({ x: headX - i, y }));
  const s: SnakeState = {
    snake,
    dir: 'right',
    queue: [],
    food: null,
    obstacles: [],
    commits: 0,
    score: 0,
    maxSpeed: options.reducedMotion ? MAX_SPEED_REDUCED : MAX_SPEED,
    acc: 0,
    moves: 0,
    over: false,
    cause: null,
    rng: createRng(options.seed ?? Date.now()),
  };
  s.food = spawnCommit(s);
  return s;
}

/** Buffer a turn. Ignores repeats, 180° reversals (against the last buffered heading) and overflow. */
export function queueTurn(prev: SnakeState, dir: Dir): SnakeState {
  if (prev.over || prev.queue.length >= MAX_QUEUED_TURNS) return prev;
  const heading = prev.queue.length ? prev.queue[prev.queue.length - 1] : prev.dir;
  if (dir === heading || dir === OPPOSITE[heading]) return prev;
  return { ...prev, queue: [...prev.queue, dir] };
}

/** Advance exactly one grid move. */
export function moveSnake(prev: SnakeState): SnakeState {
  if (prev.over) return prev;
  const [dir = prev.dir, ...queue] = prev.queue;
  const s: SnakeState = { ...prev, dir, queue, moves: prev.moves + 1 };
  const head = s.snake[0];
  const next = { x: head.x + DELTA[dir].x, y: head.y + DELTA[dir].y };

  if (!inBounds(next)) return { ...s, over: true, cause: 'wall' };
  if (s.obstacles.some((o) => same(o, next))) return { ...s, over: true, cause: 'test' };
  const eating = s.food !== null && same(s.food, next);
  // The tail moves out of the way this tick unless the snake is growing.
  const body = eating ? s.snake : s.snake.slice(0, -1);
  if (body.some((c) => same(c, next))) return { ...s, over: true, cause: 'self' };

  s.snake = [next, ...body];
  if (!eating || !s.food) return s;

  const eatenLabel = s.food.label;
  s.score += 10 * levelFor(s.commits, s.maxSpeed);
  s.commits += 1;
  s.food = null;
  s.food = spawnCommit(s, eatenLabel);
  if (s.commits % COMMITS_PER_LEVEL === 0) {
    const obstacle = spawnObstacle(s);
    if (obstacle) s.obstacles = [...s.obstacles, obstacle];
  }
  return s;
}

const DIRS: readonly Dir[] = ['up', 'right', 'down', 'left'];
const BLOCKED = Number.POSITIVE_INFINITY;

const stepFrom = (c: Cell, d: Dir): Cell => ({ x: c.x + DELTA[d].x, y: c.y + DELTA[d].y });

/** Moves from now until each cell can be entered: body cells open up as the tail moves on. */
function openAfter(s: SnakeState): number[] {
  const open = Array<number>(COLS * ROWS).fill(0);
  for (const o of s.obstacles) open[key(o)] = BLOCKED;
  s.snake.forEach((c, i) => {
    open[key(c)] = s.snake.length - i;
  });
  return open;
}

/** Breadth-first walk from `from` (entered on move `start`) over cells that are open in time. */
function walk(open: number[], from: Cell, start: number, visit: (c: Cell, parent: Cell) => boolean): void {
  const seen = new Set([key(from)]);
  let frontier = [from];
  for (let t = start + 1; frontier.length; t++) {
    const next: Cell[] = [];
    for (const c of frontier) {
      for (const d of DIRS) {
        const n = stepFrom(c, d);
        if (!inBounds(n) || seen.has(key(n)) || open[key(n)] > t) continue;
        seen.add(key(n));
        if (visit(n, c)) return;
        next.push(n);
      }
    }
    frontier = next;
  }
}

/** Cells the head can still reach from `from`, counting its own. */
function room(open: number[], from: Cell, start: number): number {
  let count = 1;
  walk(open, from, start, () => {
    count += 1;
    return false;
  });
  return count;
}

/** Shortest timely path from the head to `target`, head excluded; null if there is none. */
function routeTo(s: SnakeState, open: number[], target: Cell): Cell[] | null {
  const parents = new Map<number, Cell>();
  let found = false;
  walk(open, s.snake[0], 0, (c, parent) => {
    parents.set(key(c), parent);
    found = same(c, target);
    return found;
  });
  if (!found) return null;
  const path = [target];
  for (let c = parents.get(key(target)); c && !same(c, s.snake[0]); c = parents.get(key(c))) path.unshift(c);
  return path;
}

/**
 * Attract-mode autopilot: take the shortest route to the commit when, having eaten it, the grown
 * pipeline would still have room to get out. Otherwise head away from the commit, so a body coiled
 * around it unwinds instead of circling it forever. A commit in a dead end never gets safer, so it
 * goes for it anyway rather than wander until the demo goes stale.
 */
export function demoTurn(s: SnakeState): Dir {
  const head = s.snake[0];
  const open = openAfter(s);
  const options = DIRS.filter((d) => d !== OPPOSITE[s.dir])
    .map((d) => ({ d, cell: stepFrom(head, d) }))
    .filter(({ cell }) => inBounds(cell) && open[key(cell)] <= 1)
    .map((o) => ({ ...o, room: room(open, o.cell, 1) }));
  if (!options.length) return s.dir;
  const roomiest = () => options.reduce((a, b) => (b.room > a.room ? b : a)).d;
  const food = s.food;
  if (!food) return roomiest();

  const path = routeTo(s, open, food);
  if (path) {
    const exits = DIRS.map((d) => stepFrom(food, d)).filter((c) => inBounds(c) && !s.obstacles.some((o) => same(o, c)));
    const grown = [...path].reverse().concat(s.snake).slice(0, s.snake.length + 1);
    if (exits.length <= 1 || room(openAfter({ ...s, snake: grown }), food, 0) > grown.length) {
      const first = options.find((o) => same(o.cell, path[0]));
      if (first) return first.d;
    }
  }
  const roomy = options.filter((o) => o.room > s.snake.length);
  if (!roomy.length) return roomiest();
  const away = (c: Cell) => Math.abs(c.x - food.x) + Math.abs(c.y - food.y);
  return roomy.reduce((a, b) => (away(b.cell) > away(a.cell) || (away(b.cell) === away(a.cell) && b.room > a.room) ? b : a)).d;
}

/** Bank `dt` ms and make as many moves as the current speed allows. */
export function stepSnake(prev: SnakeState, dt: number): SnakeState {
  if (prev.over) return prev;
  let s: SnakeState = { ...prev, acc: prev.acc + dt };
  let interval = 1000 / speedFor(s.commits, s.maxSpeed);
  while (s.acc >= interval && !s.over) {
    const acc = s.acc - interval;
    s = { ...moveSnake(s), acc };
    interval = 1000 / speedFor(s.commits, s.maxSpeed);
  }
  return s;
}
