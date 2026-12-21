import { createRng } from '../../engine/input';

/** 12 columns = 3 nodes of 4 columns each. */
export const COLS = 12;
export const ROWS = 20;
export const NODE_COLS = 4;
export const NODE_NAMES = ['node-1', 'node-2', 'node-3'] as const;
/** Logical px per cell; the canvas scales it to fit any screen. */
export const CELL = 28;
/** Strip under the board for the node labels. */
export const LABEL_H = 26;
export const TETRIS_AREA = { width: COLS * CELL, height: ROWS * CELL + LABEL_H } as const;
export const LOCK_DELAY_MS = 400;
/** Moving or rotating a grounded piece restarts the lock timer, but not forever. */
const MAX_LOCK_RESETS = 15;
/** A stack this tall (75% of the board) shows the OOMKilled warning. */
export const DANGER_ROWS = 15;
const KICKS = [0, 1, -1, 2, -2] as const;
const LINE_POINTS = [0, 100, 300, 500, 800] as const;

export type PieceKind = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L';
export const PIECE_KINDS: readonly PieceKind[] = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];
export type PieceTone = 'good' | 'bad' | 'accent' | 'warn' | 'muted';

export interface PieceInfo {
  pod: string;
  /** Drawn on every block so pieces are not told apart by colour alone. */
  glyph: string;
  tone: PieceTone;
  /** Outlined blocks instead of solid ones, a second visual channel next to colour. */
  hollow: boolean;
  shape: readonly string[];
}

export const PIECES: Record<PieceKind, PieceInfo> = {
  I: { pod: 'nginx', glyph: 'N', tone: 'good', hollow: false, shape: ['....', '####', '....', '....'] },
  O: { pod: 'redis', glyph: 'R', tone: 'bad', hollow: false, shape: ['##', '##'] },
  T: { pod: 'api', glyph: 'A', tone: 'accent', hollow: false, shape: ['.#.', '###', '...'] },
  S: { pod: 'db', glyph: 'D', tone: 'warn', hollow: false, shape: ['.##', '##.', '...'] },
  Z: { pod: 'auth', glyph: 'Au', tone: 'bad', hollow: true, shape: ['##.', '.##', '...'] },
  J: { pod: 'cron', glyph: 'C', tone: 'muted', hollow: false, shape: ['#..', '###', '...'] },
  L: { pod: 'worker', glyph: 'W', tone: 'accent', hollow: true, shape: ['..#', '###', '...'] },
};

export interface Point {
  x: number;
  y: number;
}

export type Cell = PieceKind | null;
export type Board = Cell[][];

export interface ActivePiece {
  kind: PieceKind;
  /** 0..3, clockwise quarter turns from spawn. */
  rot: number;
  x: number;
  y: number;
}

export interface ClearEvent {
  rows: number[];
  lines: number;
  points: number;
  /** `elapsed` when the rows cleared, for the flash / banner. */
  at: number;
}

export interface TetrisState {
  board: Board;
  piece: ActivePiece;
  queue: PieceKind[];
  score: number;
  lines: number;
  level: number;
  over: boolean;
  elapsed: number;
  gravityMs: number;
  lockMs: number;
  lockResets: number;
  reducedMotion: boolean;
  lastClear: ClearEvent | null;
  rng: () => number;
}

function rotateCells(cells: Point[], size: number): Point[] {
  return cells.map(({ x, y }) => ({ x: size - 1 - y, y: x }));
}

const SHAPES: Record<PieceKind, Point[][]> = (() => {
  const out = {} as Record<PieceKind, Point[][]>;
  for (const kind of PIECE_KINDS) {
    const { shape } = PIECES[kind];
    let cells: Point[] = [];
    shape.forEach((row, y) => [...row].forEach((c, x) => c === '#' && cells.push({ x, y })));
    const rotations: Point[][] = [];
    for (let r = 0; r < 4; r++) {
      rotations.push(cells);
      cells = rotateCells(cells, shape.length);
    }
    out[kind] = rotations;
  }
  return out;
})();

/** Cell offsets of a piece kind in a rotation, relative to its box. */
export function shapeCells(kind: PieceKind, rot: number): Point[] {
  return SHAPES[kind][((rot % 4) + 4) % 4];
}

export function pieceCells(p: ActivePiece): Point[] {
  return shapeCells(p.kind, p.rot).map((c) => ({ x: p.x + c.x, y: p.y + c.y }));
}

export function emptyBoard(): Board {
  return Array.from({ length: ROWS }, () => Array<Cell>(COLS).fill(null));
}

/** Walls, floor and the ceiling all block; so do locked pods. */
export function collides(board: Board, p: ActivePiece): boolean {
  return pieceCells(p).some(({ x, y }) => x < 0 || x >= COLS || y < 0 || y >= ROWS || board[y][x] !== null);
}

export function spawnPiece(kind: PieceKind): ActivePiece {
  const size = PIECES[kind].shape.length;
  const top = Math.min(...shapeCells(kind, 0).map((c) => c.y));
  return { kind, rot: 0, x: Math.floor((COLS - size) / 2), y: -top };
}

/** One shuffled bag holding each of the seven pieces exactly once. */
export function drawBag(rng: () => number): PieceKind[] {
  const bag = [...PIECE_KINDS];
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  return bag;
}

function refill(queue: PieceKind[], rng: () => number): PieceKind[] {
  return queue.length >= PIECE_KINDS.length ? queue : [...queue, ...drawBag(rng)];
}

export function scoreForLines(lines: number, level: number): number {
  return (LINE_POINTS[Math.max(0, Math.min(4, lines))] ?? 0) * level;
}

export function levelForLines(lines: number): number {
  return 1 + Math.floor(lines / 10);
}

/** ms per row of gravity. Reduced motion keeps a slower floor. */
export function gravityInterval(level: number, reducedMotion = false): number {
  const base = 800 * Math.pow(reducedMotion ? 0.9 : 0.85, Math.max(0, level - 1));
  return Math.max(reducedMotion ? 180 : 70, Math.round(base));
}

/** Rows of the board occupied from the floor up to the highest pod. */
export function stackHeight(board: Board): number {
  const top = board.findIndex((row) => row.some((c) => c !== null));
  return top === -1 ? 0 : ROWS - top;
}

export function isDanger(board: Board): boolean {
  return stackHeight(board) >= DANGER_ROWS;
}

/** Where the piece would land if hard-dropped. */
export function ghostPiece(board: Board, p: ActivePiece): ActivePiece {
  let g = p;
  while (!collides(board, { ...g, y: g.y + 1 })) g = { ...g, y: g.y + 1 };
  return g;
}

export function clearLines(board: Board): { board: Board; rows: number[] } {
  const rows: number[] = [];
  const kept = board.filter((row, y) => {
    const full = row.every((c) => c !== null);
    if (full) rows.push(y);
    return !full;
  });
  const fresh = Array.from({ length: rows.length }, () => Array<Cell>(COLS).fill(null));
  return { board: [...fresh, ...kept], rows };
}

export function createTetris(options: { seed?: number; reducedMotion?: boolean; board?: Board } = {}): TetrisState {
  const rng = createRng(options.seed ?? Date.now());
  const [first, ...rest] = refill([], rng);
  const board = options.board ?? emptyBoard();
  const piece = spawnPiece(first);
  return {
    board,
    piece,
    queue: refill(rest, rng),
    score: 0,
    lines: 0,
    level: 1,
    over: collides(board, piece),
    elapsed: 0,
    gravityMs: 0,
    lockMs: 0,
    lockResets: 0,
    reducedMotion: Boolean(options.reducedMotion),
    lastClear: null,
    rng,
  };
}

function lockReset(s: TetrisState): Pick<TetrisState, 'lockMs' | 'lockResets'> {
  if (s.lockMs === 0 || s.lockResets >= MAX_LOCK_RESETS) return { lockMs: s.lockMs, lockResets: s.lockResets };
  return { lockMs: 0, lockResets: s.lockResets + 1 };
}

/** Write the piece into the board, clear rows, score, and spawn the next pod. */
export function lockPiece(s: TetrisState): TetrisState {
  if (s.over) return s;
  const placed = s.board.map((row) => [...row]);
  for (const { x, y } of pieceCells(s.piece)) placed[y][x] = s.piece.kind;
  const { board, rows } = clearLines(placed);
  const points = scoreForLines(rows.length, s.level);
  const lines = s.lines + rows.length;
  const [nextKind, ...rest] = s.queue;
  const piece = spawnPiece(nextKind);
  return {
    ...s,
    board,
    piece,
    queue: refill(rest, s.rng),
    score: s.score + points,
    lines,
    level: levelForLines(lines),
    over: collides(board, piece),
    gravityMs: 0,
    lockMs: 0,
    lockResets: 0,
    lastClear: rows.length ? { rows, lines: rows.length, points, at: s.elapsed } : s.lastClear,
  };
}

export function movePiece(s: TetrisState, dx: number): TetrisState {
  if (s.over) return s;
  const next = { ...s.piece, x: s.piece.x + dx };
  if (collides(s.board, next)) return s;
  return { ...s, piece: next, ...lockReset(s) };
}

/** Rotate (1 = clockwise, -1 = counter-clockwise) with simple sideways wall kicks. */
export function rotatePiece(s: TetrisState, dir: 1 | -1): TetrisState {
  if (s.over || s.piece.kind === 'O') return s;
  const rot = (s.piece.rot + dir + 4) % 4;
  for (const dx of KICKS) {
    const next = { ...s.piece, rot, x: s.piece.x + dx };
    if (!collides(s.board, next)) return { ...s, piece: next, ...lockReset(s) };
  }
  return s;
}

/** One row down, +1 point. Grounded pieces are left for the lock timer. */
export function softDrop(s: TetrisState): TetrisState {
  if (s.over) return s;
  const next = { ...s.piece, y: s.piece.y + 1 };
  if (collides(s.board, next)) return s;
  return { ...s, piece: next, score: s.score + 1, gravityMs: 0 };
}

/** Drop to the ghost position (+2 per row) and lock at once. */
export function hardDrop(s: TetrisState): TetrisState {
  if (s.over) return s;
  const ghost = ghostPiece(s.board, s.piece);
  return lockPiece({ ...s, piece: ghost, score: s.score + 2 * (ghost.y - s.piece.y) });
}

/** Advance gravity and the lock timer by `dt` ms. */
export function stepTetris(prev: TetrisState, dt: number): TetrisState {
  if (prev.over) return prev;
  let s: TetrisState = { ...prev, elapsed: prev.elapsed + dt };
  const grounded = collides(s.board, { ...s.piece, y: s.piece.y + 1 });
  if (grounded) {
    s.gravityMs = 0;
    s.lockMs += dt;
    return s.lockMs >= LOCK_DELAY_MS ? lockPiece(s) : s;
  }
  s.lockMs = 0;
  s.gravityMs += dt;
  const interval = gravityInterval(s.level, s.reducedMotion);
  while (s.gravityMs >= interval) {
    s.gravityMs -= interval;
    const next = { ...s.piece, y: s.piece.y + 1 };
    if (collides(s.board, next)) {
      s.gravityMs = 0;
      break;
    }
    s = { ...s, piece: next };
  }
  return s;
}
