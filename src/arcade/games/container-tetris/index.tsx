import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { AlertTriangle, ChevronDown, ChevronLeft, ChevronRight, ChevronsDown, RotateCw } from 'lucide-react';
import { block, glow, rr, vertical, type Ctx } from '../../engine/art';
import { alpha, shade } from '../../engine/color';
import { uiFont } from '../../engine/draw';
import { Effects } from '../../engine/fx';
import { detectSwipe, useCoarsePointer, useGameKeys } from '../../engine/input';
import { useArcadePalette, type ArcadePalette } from '../../engine/palette';
import { readBest } from '../../engine/scores';
import { useGameLoop } from '../../engine/useGameLoop';
import { canvasText } from '../../engine/canvasText';
import { beginFrame, useFittedCanvas } from '../../engine/viewport';
import { heroColor, NIGHT, worldOf } from '../../engine/world';
import { ARCADE_DEMO_RESTART_MS, ARCADE_GAME_ROOT_CLASS, type ArcadeGameProps } from '../../types';
import { demoTarget } from './demo';
import {
  CELL,
  COLS,
  createTetris,
  DANGER_ROWS,
  ghostPiece,
  hardDrop,
  isDanger,
  LABEL_H,
  movePiece,
  NODE_COLS,
  NODE_NAMES,
  pieceCells,
  PIECES,
  rotatePiece,
  ROWS,
  shapeCells,
  softDrop,
  stepTetris,
  type PieceKind,
  type TetrisState,
} from './logic';

/** Gap between nodes, and the rim around the board. */
const GAP = 6;
const PAD = 5;
/** Three node bays side by side, each standing on its own name plate. */
const VIEW = { width: COLS * CELL + 2 * GAP + 2 * PAD, height: ROWS * CELL + 2 * PAD + LABEL_H + 5 };
const { width: W, height: H } = VIEW;
const BOARD_H = ROWS * CELL;
const GOOD = '#2bc48a';
const TONES: Record<PieceKind, string> = {
  I: '#2bc48a',
  O: '#f5b01f',
  T: '#8b72f0',
  S: '#22b8d6',
  Z: '#ef5350',
  J: '#8fa3be',
  L: '#ec6ead',
};
/** Pace of the picker's self-playing preview. */
const DEMO_STEP_MS = 110;
const DAS_MS = 150;
const REPEAT_MS = 50;
const SOFT_REPEAT_MS = 50;
const TAP_PX = 12;
const PANEL_W = 208;
const PANEL_W_COMPACT = 132;
const CONTROLS_H = 72;

type HoldKey = 'left' | 'right' | 'down';

interface Hud {
  score: number;
  lines: number;
  level: number;
  next: PieceKind;
  danger: boolean;
  clearAt: number;
  clearText: string;
}

const formatNumber = (n: number) => n.toLocaleString('en-US');
const clearMessage = (points: number) => `Node fully scheduled! +${formatNumber(points)}`;

function hudOf(s: TetrisState, prev?: Hud): Hud {
  const clear = s.lastClear;
  return {
    score: s.score,
    lines: s.lines,
    level: s.level,
    next: s.queue[0],
    danger: isDanger(s.board),
    clearAt: clear ? clear.at : -1,
    clearText: clear ? (prev && prev.clearAt === clear.at ? prev.clearText : clearMessage(clear.points)) : '',
  };
}

const sameHud = (a: Hud, b: Hud) =>
  a.score === b.score &&
  a.lines === b.lines &&
  a.level === b.level &&
  a.next === b.next &&
  a.danger === b.danger &&
  a.clearAt === b.clearAt;

function useBoxSize(ref: RefObject<HTMLElement | null>): { w: number; h: number } {
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const apply = () => {
      const next = { w: el.clientWidth, h: el.clientHeight };
      setSize((prev) => (prev.w === next.w && prev.h === next.h ? prev : next));
    };
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}

// ---------- canvas drawing ----------

const colX = (col: number) => PAD + col * CELL + Math.floor(col / NODE_COLS) * GAP;

const toneOf = (kind: PieceKind, p: ArcadePalette) => (kind === 'S' && p.amber ? '#3b82f6' : TONES[kind]);

/** Glossy blocks are stamped from a picture painted once per colour and size. */
function makeStamps(p: ArcadePalette, scale: number) {
  const stamps = new Map<PieceKind, HTMLCanvasElement>();
  return (ctx: Ctx, kind: PieceKind, col: number, row: number) => {
    let stamp = stamps.get(kind);
    if (!stamp) {
      stamp = document.createElement('canvas');
      stamp.width = stamp.height = Math.max(1, Math.ceil(CELL * scale));
      const g = stamp.getContext('2d');
      if (!g) return;
      g.scale(stamp.width / CELL, stamp.height / CELL);
      const color = toneOf(kind, p);
      block(g, 0, 0, CELL, color);
      const { glyph } = PIECES[kind];
      g.font = uiFont(glyph.length > 1 ? 12 : 14, 800);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = shade(color, -0.66);
      g.fillText(glyph, CELL / 2, CELL / 2 + 2);
      stamps.set(kind, stamp);
    }
    ctx.drawImage(stamp, colX(col), PAD + row * CELL, CELL, CELL);
  };
}

function drawNodes(ctx: Ctx, p: ArcadePalette, danger: boolean, target: number) {
  const dark = p.theme === 'dark';
  const world = worldOf('container-tetris', p);
  const hero = heroColor(p);
  for (let n = 0; n < NODE_NAMES.length; n++) {
    const x = colX(n * NODE_COLS) - 2;
    const w = NODE_COLS * CELL + 4;
    const on = n === target;
    const fill = dark ? vertical(ctx, 0, BOARD_H, '#0a0719', '#191138') : vertical(ctx, 0, BOARD_H, '#ffffff', '#ebe6fb');
    rr(ctx, x, PAD - 2, w, BOARD_H + 4, 8, fill);
    ctx.strokeStyle = on ? p.accent : alpha(world.glow, dark ? 0.4 : 0.5);
    ctx.lineWidth = on ? 2.5 : 1.2;
    ctx.stroke();
    ctx.fillStyle = alpha(world.glow, dark ? 0.16 : 0.2);
    for (let row = 0; row < ROWS; row++) {
      for (let c = 0; c < NODE_COLS; c++) ctx.fillRect(colX(n * NODE_COLS + c) + CELL / 2 - 1, PAD + row * CELL + CELL / 2 - 1, 2, 2);
    }
    // The node itself: a lit base plate carrying its name.
    const y = BOARD_H + PAD + 5;
    const plate = on ? hero : dark ? '#4b3a8c' : '#8b72f0';
    rr(ctx, x, y + 3, w, LABEL_H - 5, 8, shade(plate, -0.45));
    rr(ctx, x, y, w, LABEL_H - 5, 8, vertical(ctx, y, y + LABEL_H, shade(plate, 0.2), plate));
    ctx.font = uiFont(13, 800);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = on ? NIGHT : '#ffffff';
    ctx.fillText(NODE_NAMES[n], x + w / 2, y + (LABEL_H - 5) / 2 + 1);
  }

  // Memory limit line: the stack crossing it is the OOMKilled risk.
  const y = PAD + (ROWS - DANGER_ROWS) * CELL;
  if (danger) glow(ctx, W / 2, y, W * 0.55, '#ef5350', 0.4);
  ctx.save();
  ctx.strokeStyle = danger ? '#ef5350' : alpha('#ef5350', 0.55);
  ctx.lineWidth = danger ? 2.5 : 1.5;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(PAD, y);
  ctx.lineTo(W - PAD, y);
  ctx.stroke();
  ctx.restore();
  ctx.font = uiFont(11, 700);
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = dark ? '#ff979b' : p.bad;
  ctx.fillText(canvasText('mem limit 75%'), W - PAD - 6, y - 5, W / 3);
}

function drawGhost(ctx: Ctx, p: ArcadePalette, s: TetrisState) {
  const ghost = ghostPiece(s.board, s.piece);
  if (ghost.y === s.piece.y) return;
  const color = toneOf(s.piece.kind, p);
  ctx.lineWidth = 2;
  ctx.strokeStyle = color;
  for (const c of pieceCells(ghost)) {
    rr(ctx, colX(c.x) + 3, PAD + c.y * CELL + 3, CELL - 6, CELL - 6, 5, alpha(color, 0.16));
    ctx.stroke();
  }
}

function drawPodTag(ctx: Ctx, p: ArcadePalette, s: TetrisState) {
  const cells = pieceCells(s.piece);
  const xs = cells.map((c) => c.x);
  const ys = cells.map((c) => c.y);
  const { pod } = PIECES[s.piece.kind];
  ctx.font = uiFont(12, 800);
  const tw = ctx.measureText(pod).width + 16;
  const mid = (colX(Math.min(...xs)) + colX(Math.max(...xs)) + CELL) / 2;
  const cx = Math.max(tw / 2 + 4, Math.min(W - tw / 2 - 4, mid));
  const ty = PAD + (Math.min(...ys) >= 1 ? Math.min(...ys) * CELL - 22 : (Math.max(...ys) + 1) * CELL + 3);
  rr(ctx, cx - tw / 2, ty, tw, 19, 9.5, toneOf(s.piece.kind, p));
  ctx.fillStyle = NIGHT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(pod, cx, ty + 10);
}

function drawClear(ctx: Ctx, p: ArcadePalette, s: TetrisState, reducedMotion: boolean) {
  const clear = s.lastClear;
  if (!clear) return;
  const age = s.elapsed - clear.at;
  const duration = reducedMotion ? 1400 : 1100;
  if (age < 0 || age >= duration) return;
  if (!reducedMotion && age < 420) {
    const wide = W * (0.4 + 0.6 * Math.min(1, age / 160));
    for (const row of clear.rows) rr(ctx, (W - wide) / 2, PAD + row * CELL, wide, CELL, 6, `rgba(255, 255, 255, ${0.85 * (1 - age / 420)})`);
  }
  const mid = clear.rows.reduce((a, b) => a + b, 0) / clear.rows.length;
  const y = Math.max(60, Math.min(BOARD_H - 40, (mid + 0.5) * CELL));
  const text = canvasText(clearMessage(clear.points));
  ctx.save();
  if (!reducedMotion && age > duration - 250) ctx.globalAlpha = (duration - age) / 250;
  ctx.font = uiFont(14, 800);
  const tw = Math.min(W - 8, ctx.measureText(text).width + 30);
  glow(ctx, W / 2, y, tw * 0.7, GOOD, 0.5);
  rr(ctx, (W - tw) / 2, y - 17, tw, 37, 18, shade(GOOD, -0.4));
  rr(ctx, (W - tw) / 2, y - 19, tw, 36, 18, vertical(ctx, y - 19, y + 17, shade(GOOD, 0.35), GOOD));
  ctx.fillStyle = NIGHT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, W / 2, y, tw - 20);
  ctx.restore();
}

// ---------- DOM pieces ----------

function PodPreview({ kind, cell, tone }: { kind: PieceKind; cell: number; tone: string }) {
  const info = PIECES[kind];
  const cells = shapeCells(kind, 0);
  const minX = Math.min(...cells.map((c) => c.x));
  const minY = Math.min(...cells.map((c) => c.y));
  const cols = Math.max(...cells.map((c) => c.x)) - minX + 1;
  const rows = Math.max(...cells.map((c) => c.y)) - minY + 1;
  return (
    <svg
      viewBox={`0 0 ${cols * 10} ${rows * 10}`}
      width={cols * cell}
      height={rows * cell}
      role="img"
      aria-label={`${info.pod} pod`}
      className="block flex-none"
    >
      {cells.map((c) => {
        const x = (c.x - minX) * 10;
        const y = (c.y - minY) * 10;
        return (
          <g key={`${c.x}-${c.y}`}>
            <rect x={x + 0.4} y={y + 0.4} width={9.2} height={9.2} rx={2} fill={shade(tone, -0.4)} />
            <rect x={x + 0.4} y={y + 0.4} width={9.2} height={8.1} rx={2} fill={tone} />
            <rect x={x + 1.8} y={y + 1.3} width={6.4} height={1.5} rx={0.75} fill="#ffffff" opacity={0.5} />
          </g>
        );
      })}
    </svg>
  );
}

function DangerChip({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={`flex items-center gap-1.5 rounded-full bg-[var(--arcade-bad)] font-bold text-[var(--arcade-on-status)] ${
        compact ? 'px-2 py-1 text-xs' : 'px-2.5 py-1.5 text-xs'
      }`}
      data-testid="tetris-danger"
    >
      <AlertTriangle className="h-4 w-4 flex-none" aria-hidden="true" />
      <span>
        <span translate="no">OOMKilled</span> risk
      </span>
    </div>
  );
}

function StatRow({ label, value, big = false }: { label: string; value: string; big?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <span className="text-xs font-semibold text-[var(--arcade-muted)]">{label}</span>
      <span
        className={`font-bold tabular-nums text-[var(--arcade-ink)] ${big ? 'text-lg' : 'text-sm'}`}
      >
        {value}
      </span>
    </div>
  );
}

interface PadButtonProps {
  label: string;
  icon: ReactNode;
  onPress: () => void;
  onRelease?: () => void;
  primary?: boolean;
  testId: string;
}

function PadButton({ label, icon, onPress, onRelease, primary = false, testId }: PadButtonProps) {
  const release = onRelease ?? (() => undefined);
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`arcade-surface arcade-key min-w-12 flex-1 ${primary ? 'arcade-key-main' : ''}`}
      onPointerDown={(e) => {
        e.preventDefault();
        onPress();
      }}
      onPointerUp={release}
      onPointerLeave={release}
      onPointerCancel={release}
      onContextMenu={(e) => e.preventDefault()}
      data-testid={testId}
    >
      {icon}
    </button>
  );
}

// ---------- game ----------

export default function ContainerTetris({ paused, reducedMotion, onFinish, onRequestPause, demo = false }: ArcadeGameProps) {
  const palette = useArcadePalette();
  const coarse = useCoarsePointer();
  const rootRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fit = useFittedCanvas(boxRef, canvasRef, VIEW);
  const size = useBoxSize(rootRef);
  const stateRef = useRef<TetrisState>(createTetris({ reducedMotion }));
  const [hud, setHud] = useState<Hud>(() => hudOf(stateRef.current));
  const hudRef = useRef(hud);
  const [over, setOver] = useState(false);
  const overRef = useRef(false);
  const finished = useRef(false);
  const bestRef = useRef(readBest('container-tetris'));
  const held = useRef({ left: false, right: false, down: false, dir: 0, dasMs: 0, softMs: 0 });
  const fx = useRef(new Effects(reducedMotion));
  const stamp = useMemo(() => makeStamps(palette, fit.scale * fit.pixelRatio), [palette, fit]);
  const plan = useRef({ piece: '', rot: 0, x: 0, wait: 0 });
  const gesture = useRef<{ x: number; y: number; t: number; anchorX: number; moved: boolean } | null>(null);
  const inactive = paused || over;

  const commit = useCallback(
    (s: TetrisState) => {
      const clear = s.lastClear;
      if (clear && clear !== stateRef.current.lastClear) {
        for (const row of clear.rows) {
          for (let c = 1; c < COLS; c += 2) fx.current.burst(colX(c), PAD + (row + 0.5) * CELL, c % 4 === 1 ? GOOD : '#8b72f0', 5, 0.8);
        }
      }
      stateRef.current = s;
      const nextHud = hudOf(s, hudRef.current);
      if (!sameHud(nextHud, hudRef.current)) {
        hudRef.current = nextHud;
        setHud(nextHud);
        rootRef.current?.setAttribute('data-score', String(s.score));
      }
      if (s.over && !finished.current) {
        finished.current = true;
        overRef.current = true;
        rootRef.current?.setAttribute('data-state', 'over');
        setOver(true);
        if (!demo) onFinish(s.score);
      }
    },
    [demo, onFinish]
  );

  useEffect(() => {
    if (!demo || !over || paused) return;
    const timer = window.setTimeout(() => {
      finished.current = false;
      overRef.current = false;
      rootRef.current?.setAttribute('data-state', 'playing');
      setOver(false);
      commit(createTetris({ reducedMotion }));
    }, ARCADE_DEMO_RESTART_MS);
    return () => window.clearTimeout(timer);
  }, [commit, demo, over, paused, reducedMotion]);

  /** Picker preview: one sideways step or turn at a time toward the best landing spot, then drop. */
  const autopilot = (s: TetrisState, dt: number): TetrisState => {
    const p = plan.current;
    const id = `${s.piece.kind}${s.queue.length}${s.lines}${s.board.flat().filter(Boolean).length}`;
    if (p.piece !== id) plan.current = { piece: id, ...demoTarget(s.board, s.piece), wait: DEMO_STEP_MS * 3 };
    const now = plan.current;
    now.wait -= dt;
    if (now.wait > 0) return s;
    now.wait = DEMO_STEP_MS;
    const before = s.piece;
    const next = before.rot !== now.rot ? rotatePiece(s, 1) : before.x !== now.x ? movePiece(s, Math.sign(now.x - before.x)) : softDrop(s);
    // Blocked on the way: let it fall where it is.
    return next.piece === before ? softDrop(s) : next;
  };

  const apply = useCallback(
    (fn: (s: TetrisState) => TetrisState) => {
      if (overRef.current) return;
      commit(fn(stateRef.current));
    },
    [commit]
  );

  const press = useCallback(
    (key: HoldKey) => {
      const h = held.current;
      if (h[key] || overRef.current) return;
      h[key] = true;
      if (key === 'down') {
        h.softMs = SOFT_REPEAT_MS;
        apply(softDrop);
      } else {
        const dir = key === 'left' ? -1 : 1;
        h.dir = dir;
        h.dasMs = DAS_MS;
        apply((s) => movePiece(s, dir));
      }
    },
    [apply]
  );

  const release = useCallback((key: HoldKey) => {
    const h = held.current;
    if (!h[key]) return;
    h[key] = false;
    if (key !== 'down') {
      const dir = h.left ? -1 : h.right ? 1 : 0;
      if (dir !== h.dir) h.dasMs = DAS_MS;
      h.dir = dir;
    }
  }, []);

  useEffect(() => {
    if (inactive) {
      held.current = { left: false, right: false, down: false, dir: 0, dasMs: 0, softMs: 0 };
      gesture.current = null;
    }
  }, [inactive]);

  useGameKeys(
    !inactive && !demo,
    (key, e) => {
      if (key === 'ArrowLeft' || key === 'a' || key === 'A') press('left');
      else if (key === 'ArrowRight' || key === 'd' || key === 'D') press('right');
      else if (key === 'ArrowDown' || key === 's' || key === 'S') press('down');
      else if (e.repeat) return;
      else if (key === 'ArrowUp' || key === 'x' || key === 'X' || key === 'w' || key === 'W')
        apply((s) => rotatePiece(s, 1));
      else if (key === 'z' || key === 'Z') apply((s) => rotatePiece(s, -1));
      else if (key === ' ') apply(hardDrop);
      else if (key === 'p' || key === 'P') onRequestPause();
    },
    (key) => {
      if (key === 'ArrowLeft' || key === 'a' || key === 'A') release('left');
      else if (key === 'ArrowRight' || key === 'd' || key === 'D') release('right');
      else if (key === 'ArrowDown' || key === 's' || key === 'S') release('down');
    }
  );

  useGameLoop(!inactive, {
    update: (dt) => {
      const h = held.current;
      fx.current.step(dt);
      let s = stateRef.current;
      if (demo) s = autopilot(s, dt);
      if (h.dir !== 0) {
        h.dasMs -= dt;
        while (h.dasMs <= 0) {
          s = movePiece(s, h.dir);
          h.dasMs += REPEAT_MS;
        }
      }
      if (h.down) {
        h.softMs -= dt;
        while (h.softMs <= 0) {
          s = softDrop(s);
          h.softMs += SOFT_REPEAT_MS;
        }
      }
      if (!overRef.current) commit(stepTetris(s, dt));
    },
    render: () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = beginFrame(canvas, fit);
      if (!ctx) return;
      const s = stateRef.current;
      const cells = pieceCells(s.piece);
      const centre = (Math.min(...cells.map((c) => c.x)) + Math.max(...cells.map((c) => c.x)) + 1) / 2;
      drawNodes(ctx, palette, isDanger(s.board), s.over ? -1 : Math.min(NODE_NAMES.length - 1, Math.floor(centre / NODE_COLS)));
      s.board.forEach((row, y) =>
        row.forEach((kind, x) => {
          if (kind) stamp(ctx, kind, x, y);
        })
      );
      if (!s.over) {
        drawGhost(ctx, palette, s);
        const mid = cells.reduce((a, c) => ({ x: a.x + colX(c.x) / 4, y: a.y + (c.y * CELL) / 4 }), { x: 0, y: 0 });
        ctx.save();
        ctx.beginPath();
        ctx.rect(PAD, PAD, W - 2 * PAD, BOARD_H);
        ctx.clip();
        glow(ctx, mid.x + CELL / 2, mid.y + CELL / 2, CELL * 2.6, toneOf(s.piece.kind, palette), 0.35);
        ctx.restore();
      }
      for (const c of cells) if (c.y >= 0 && c.y < ROWS) stamp(ctx, s.piece.kind, c.x, c.y);
      if (!s.over) drawPodTag(ctx, palette, s);
      fx.current.draw(ctx, uiFont(14, 800));
      drawClear(ctx, palette, s, reducedMotion);
    },
  });

  // Canvas gestures: tap rotates, a horizontal drag moves one column per cell dragged, a swipe down hard-drops.
  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (inactive) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    gesture.current = { x: e.clientX, y: e.clientY, t: performance.now(), anchorX: e.clientX, moved: false };
  };
  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const g = gesture.current;
    if (!g || inactive) return;
    if (Math.abs(e.clientX - g.x) < Math.abs(e.clientY - g.y)) return;
    const cellPx = Math.max(8, fit.scale * CELL);
    while (e.clientX - g.anchorX >= cellPx) {
      g.anchorX += cellPx;
      g.moved = true;
      apply((s) => movePiece(s, 1));
    }
    while (g.anchorX - e.clientX >= cellPx) {
      g.anchorX -= cellPx;
      g.moved = true;
      apply((s) => movePiece(s, -1));
    }
  };
  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const g = gesture.current;
    gesture.current = null;
    if (!g || inactive || g.moved) return;
    const end = { x: e.clientX, y: e.clientY, t: performance.now() };
    if (detectSwipe(g, end) === 'down') apply(hardDrop);
    else if (Math.hypot(end.x - g.x, end.y - g.y) < TAP_PX) apply((s) => rotatePiece(s, 1));
  };

  // Layout from the space the shell gives us: side panel when the board leaves room for it,
  // otherwise a stats strip above the board (phone portrait).
  const aspect = W / H;
  const controlsH = coarse && !demo ? CONTROLS_H : 0;
  const side = size.w - PANEL_W - 12 >= (size.h - controlsH) * aspect * 0.85;
  const compact = side && size.h < 500;
  const rails = compact && coarse && !demo;
  const panelW = compact ? PANEL_W_COMPACT : PANEL_W;
  const boardAvailH = size.h - (coarse && !rails && !demo ? CONTROLS_H : 0);
  const boardBoxW = side
    ? Math.max(0, Math.min(size.w - panelW - 12 - (rails ? 92 : 0), Math.ceil(boardAvailH * aspect) + 2))
    : undefined;

  const nextInfo = PIECES[hud.next];
  const scoreText = formatNumber(hud.score);
  const best = Math.max(bestRef.current, hud.score);

  const leftIcon = <ChevronLeft className="h-6 w-6" aria-hidden="true" />;
  const rightIcon = <ChevronRight className="h-6 w-6" aria-hidden="true" />;
  const rotateIcon = <RotateCw className="h-5 w-5" aria-hidden="true" />;
  const softIcon = <ChevronDown className="h-6 w-6" aria-hidden="true" />;
  const hardIcon = <ChevronsDown className="h-6 w-6" aria-hidden="true" />;
  const rotate = () => !inactive && apply((s) => rotatePiece(s, 1));
  const drop = () => !inactive && apply(hardDrop);
  const pressIf = (key: HoldKey) => () => !inactive && press(key);

  return (
    <div
      ref={rootRef}
      className={`${ARCADE_GAME_ROOT_CLASS} flex h-full min-h-0 w-full flex-col gap-2 overflow-hidden`}
      data-arcade-game="container-tetris"
      data-state="playing"
      data-score="0"
      data-demo={demo ? 'true' : undefined}
    >
      {!side && (
        <div className="grid flex-none grid-cols-[1.5fr_1.2fr_1fr_1fr] gap-1.5" data-testid="tetris-strip">
          <div className="flex min-w-0 flex-col gap-0.5 arcade-slab px-2.5 py-1.5">
            <span className="text-xs font-semibold text-[var(--arcade-muted)]">Next pod</span>
            <div className="flex min-w-0 items-center gap-1.5">
              <PodPreview kind={hud.next} cell={8} tone={toneOf(hud.next, palette)} />
              <span className="truncate font-mono text-xs font-bold text-[var(--arcade-ink)]" translate="no">
                {nextInfo.pod}
              </span>
            </div>
          </div>
          {(
            [
              ['Score', scoreText],
              ['Lines', String(hud.lines)],
              ['Level', String(hud.level)],
            ] as const
          ).map(([label, value]) => (
            <div
              key={label}
              className="flex min-w-0 flex-col gap-0.5 arcade-slab px-2.5 py-1.5"
            >
              <span className="text-xs font-semibold text-[var(--arcade-muted)]">{label}</span>
              <span className="truncate text-sm font-bold tabular-nums text-[var(--arcade-ink)]">
                {value}
              </span>
            </div>
          ))}
        </div>
      )}

      <div className={`flex min-h-0 w-full flex-1 items-stretch gap-3 ${rails ? 'justify-between' : 'justify-center'}`}>
        {rails && (
          <div className="flex w-20 flex-none flex-col justify-center gap-2 pl-[env(safe-area-inset-left)]">
            <PadButton label="Move left" icon={leftIcon} onPress={pressIf('left')} onRelease={() => release('left')} testId="tetris-left" />
            <PadButton label="Move right" icon={rightIcon} onPress={pressIf('right')} onRelease={() => release('right')} testId="tetris-right" />
            <PadButton label="Soft drop" icon={softIcon} onPress={pressIf('down')} onRelease={() => release('down')} testId="tetris-soft" />
          </div>
        )}
        <div
          ref={boxRef}
          className={`relative flex min-h-0 min-w-0 items-center justify-center ${side ? 'flex-none' : 'flex-1'}`}
          style={boardBoxW !== undefined ? { width: boardBoxW } : undefined}
        >
          <canvas
            ref={canvasRef}
            className="arcade-surface block"
            role="img"
            aria-label="Container Tetris: a 3-node Kubernetes cluster. Stack falling pods into full rows to schedule them and keep the stack below the memory limit."
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={() => (gesture.current = null)}
          />
          {!side && hud.danger && (
            <div className="pointer-events-none absolute left-1/2 top-2 -translate-x-1/2">
              <DangerChip compact />
            </div>
          )}
        </div>

        {side && (
          <aside
            className={`flex flex-none flex-col gap-2 ${compact ? 'justify-center' : 'justify-start py-1'}`}
            style={{ width: panelW }}
          >
            <section className="flex flex-col gap-1.5 arcade-slab p-3">
              <span className="text-xs font-semibold text-[var(--arcade-muted)]">Next pod</span>
              <div className={`flex items-center justify-center ${compact ? 'min-h-8' : 'min-h-14'}`}>
                <PodPreview kind={hud.next} cell={compact ? 14 : 24} tone={toneOf(hud.next, palette)} />
              </div>
              <span className="text-center text-sm font-bold text-[var(--arcade-ink)]" translate="no">
                {nextInfo.pod}
              </span>
            </section>
            <section className="flex flex-col gap-1 arcade-slab p-3">
              <StatRow label="Score" value={scoreText} big={!compact} />
              <StatRow label="Lines" value={String(hud.lines)} />
              <StatRow label="Level" value={String(hud.level)} />
              {!compact && <StatRow label="Best" value={formatNumber(best)} />}
            </section>
            {hud.danger && <DangerChip compact={compact} />}
            {rails && (
              <div className="flex gap-2">
                <PadButton label="Rotate" icon={rotateIcon} onPress={rotate} testId="tetris-rotate" />
                <PadButton label="Hard drop" icon={hardIcon} onPress={drop} primary testId="tetris-hard" />
              </div>
            )}
            {!coarse && !compact && !demo && (
              <ul className="flex flex-col gap-1 arcade-slab p-3 text-xs text-[var(--arcade-muted)]">
                <li>
                  <kbd className="font-mono text-[var(--arcade-ink)]">← →</kbd> Move
                </li>
                <li>
                  <kbd className="font-mono text-[var(--arcade-ink)]">↑ X / Z</kbd> Rotate
                </li>
                <li>
                  <kbd className="font-mono text-[var(--arcade-ink)]">↓</kbd> Soft drop
                </li>
                <li>
                  <kbd className="font-mono text-[var(--arcade-ink)]">Space</kbd> Hard drop
                </li>
                <li>
                  <kbd className="font-mono text-[var(--arcade-ink)]">P</kbd> Pause
                </li>
              </ul>
            )}
          </aside>
        )}
      </div>

      {coarse && !rails && !demo && (
        <div className="mx-auto flex w-full max-w-md flex-none gap-2 pb-[max(0.25rem,env(safe-area-inset-bottom))]">
          <PadButton label="Move left" icon={leftIcon} onPress={pressIf('left')} onRelease={() => release('left')} testId="tetris-left" />
          <PadButton label="Move right" icon={rightIcon} onPress={pressIf('right')} onRelease={() => release('right')} testId="tetris-right" />
          <PadButton label="Rotate" icon={rotateIcon} onPress={rotate} testId="tetris-rotate" />
          <PadButton label="Soft drop" icon={softIcon} onPress={pressIf('down')} onRelease={() => release('down')} testId="tetris-soft" />
          <PadButton label="Hard drop" icon={hardIcon} onPress={drop} primary testId="tetris-hard" />
        </div>
      )}

      <div className="sr-only" aria-live="polite">
        {hud.clearText}
        {hud.danger ? ' OOMKilled risk: the stack is above 75% of the cluster.' : ''}
      </div>
    </div>
  );
}
