import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from 'lucide-react';
import { glow, oval, rr, vertical, type Ctx } from '../../engine/art';
import { canvasText } from '../../engine/canvasText';
import { shade } from '../../engine/color';
import { uiFont } from '../../engine/draw';
import { Effects } from '../../engine/fx';
import { detectSwipe, useCoarsePointer, useGameKeys, type PointerSample } from '../../engine/input';
import { useArcadePalette, type ArcadePalette } from '../../engine/palette';
import { readBest } from '../../engine/scores';
import { useGameLoop } from '../../engine/useGameLoop';
import { beginFill, useFillCanvas } from '../../engine/viewport';
import { heroColor, NIGHT, worldOf } from '../../engine/world';
import { HudBar, useHud } from '../../Hud';
import { ARCADE_DEMO_RESTART_MS, ARCADE_GAME_ROOT_CLASS, type ArcadeGameProps } from '../../types';
import { COLS, createSnake, demoTurn, queueTurn, ROWS, speedFor, stepSnake, type Cell, type Dir, type SnakeState } from './logic';

/** Drawing units per board cell. */
const CELL = 30;
const GREEN = '#2bc48a';

type Glyph = 'build' | 'test' | 'scan' | 'deploy';
const STAGES: readonly Glyph[] = ['build', 'test', 'scan', 'deploy'];

const KEY_DIRS: Record<string, Dir> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  W: 'up',
  s: 'down',
  S: 'down',
  a: 'left',
  A: 'left',
  d: 'right',
  D: 'right',
};

/** On upright screens the board is drawn on its side, so cells are as large as they can be. */
const FLIPPED: Record<Dir, Dir> = { up: 'left', left: 'up', down: 'right', right: 'down' };

interface View {
  flip: boolean;
  /** CSS pixels per drawing unit. */
  k: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

function viewOf(width: number, height: number): View {
  const fit = (cols: number, rows: number) => Math.min((width - 20) / cols, (height - 20) / rows);
  const flip = fit(ROWS, COLS) > fit(COLS, ROWS);
  const [cols, rows] = flip ? [ROWS, COLS] : [COLS, ROWS];
  const k = Math.max(0.1, fit(cols, rows) / CELL);
  const w = cols * CELL;
  const h = rows * CELL;
  return { flip, k, w, h, x: (width - w * k) / 2, y: (height - h * k) / 2 };
}

/** Centre of a cell (or a point between cells) on the drawn board. */
const spot = (v: View, c: Cell) => (v.flip ? { x: (c.y + 0.5) * CELL, y: (c.x + 0.5) * CELL } : { x: (c.x + 0.5) * CELL, y: (c.y + 0.5) * CELL });

const between = (a: Cell, b: Cell, t: number): Cell => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/** Phone held sideways: the D-pad sits beside the board instead of under it. */
function useShortLandscape(): boolean {
  const query = '(orientation: landscape) and (max-height: 540px)';
  const [match, setMatch] = useState(
    () => typeof window !== 'undefined' && Boolean(window.matchMedia?.(query).matches)
  );
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return;
    const onChange = () => setMatch(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return match;
}

/** Pipeline-stage glyphs, drawn in a ~16-unit box centred on the origin. */
function drawGlyph(ctx: Ctx, glyph: Glyph, color: string) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.8;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (glyph === 'build') {
    ctx.rotate(-Math.PI / 4);
    ctx.fillRect(-1.3, -2.5, 2.6, 10.5);
    ctx.fillRect(-6, -7, 12, 5);
  } else if (glyph === 'test') {
    ctx.beginPath();
    ctx.moveTo(-2.4, -7);
    ctx.lineTo(-2.4, -2);
    ctx.lineTo(-6.5, 6.5);
    ctx.lineTo(6.5, 6.5);
    ctx.lineTo(2.4, -2);
    ctx.lineTo(2.4, -7);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-4.2, 2.6);
    ctx.lineTo(4.2, 2.6);
    ctx.lineTo(6, 6);
    ctx.lineTo(-6, 6);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-4, -7);
    ctx.lineTo(4, -7);
    ctx.stroke();
  } else if (glyph === 'scan') {
    ctx.beginPath();
    ctx.moveTo(0, -7.5);
    ctx.lineTo(6.5, -4.8);
    ctx.lineTo(6.5, 0);
    ctx.quadraticCurveTo(6.5, 5.5, 0, 8);
    ctx.quadraticCurveTo(-6.5, 5.5, -6.5, 0);
    ctx.lineTo(-6.5, -4.8);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-3, 0);
    ctx.lineTo(-0.6, 2.6);
    ctx.lineTo(3.4, -2.4);
    ctx.stroke();
  } else {
    // Rocket pointing up.
    ctx.beginPath();
    ctx.moveTo(0, -8.5);
    ctx.quadraticCurveTo(4.6, -4.5, 4, 3.5);
    ctx.lineTo(-4, 3.5);
    ctx.quadraticCurveTo(-4.6, -4.5, 0, -8.5);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-4, 0.5);
    ctx.lineTo(-7, 6);
    ctx.lineTo(-3.2, 4.2);
    ctx.moveTo(4, 0.5);
    ctx.lineTo(7, 6);
    ctx.lineTo(3.2, 4.2);
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(-1.6, 4.8, 3.2, 3);
  }
  ctx.restore();
}

function drawBoard(ctx: Ctx, v: View, p: ArcadePalette) {
  const dark = p.theme === 'dark';
  const [a, b, rim] = dark ? ['#05251a', '#0a3324', '#14532d'] : ['#d9f5e6', '#c5ecd8', '#86d3ad'];
  rr(ctx, -9, -4, v.w + 18, v.h + 18, 18, shade(rim, -0.45));
  rr(ctx, -9, -9, v.w + 18, v.h + 18, 18, vertical(ctx, 0, v.h, shade(rim, 0.25), rim));
  ctx.fillStyle = a;
  ctx.fillRect(0, 0, v.w, v.h);
  ctx.fillStyle = b;
  for (let y = 0; y * CELL < v.h; y++) for (let x = y % 2; x * CELL < v.w; x += 2) ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
  ctx.fillStyle = vertical(ctx, 0, 14, 'rgba(0, 0, 0, 0.28)', 'rgba(0, 0, 0, 0)');
  ctx.fillRect(0, 0, v.w, 14);
}

function drawObstacle(ctx: Ctx, v: View, c: Cell) {
  const { x, y } = spot(v, c);
  const q = CELL / 2 - 2;
  oval(ctx, x, y + q, q, 5, 'rgba(0, 0, 0, 0.35)');
  rr(ctx, x - q, y - q + 2, q * 2, q * 2, 7, '#881337');
  rr(ctx, x - q, y - q - 1, q * 2, q * 2 - 1, 7, vertical(ctx, y - q, y + q, '#ff6b7a', '#e11d48'));
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 6, y - 7);
  ctx.lineTo(x + 6, y + 5);
  ctx.moveTo(x + 6, y - 7);
  ctx.lineTo(x - 6, y + 5);
  ctx.stroke();
}

/** Small pill label kept inside the board: above the cell, or below it on the top row. */
function drawTag(ctx: Ctx, v: View, c: Cell, text: string, fill: string, ink: string) {
  const { x, y } = spot(v, c);
  ctx.font = uiFont(13, 800);
  const w = Math.min(v.w - 8, ctx.measureText(text).width + 18);
  const left = Math.max(4, Math.min(v.w - 4 - w, x - w / 2));
  const top = y > CELL ? y - CELL / 2 - 25 : y + CELL / 2 + 5;
  rr(ctx, left, top + 2, w, 21, 10.5, shade(fill, -0.45));
  rr(ctx, left, top, w, 21, 10.5, fill);
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, left + w / 2, top + 11, w - 12);
}

function drawCommit(ctx: Ctx, v: View, c: Cell, t: number) {
  const { x, y } = spot(v, c);
  const beat = Math.sin(t / 220);
  glow(ctx, x, y, 34 + beat * 4, GREEN, 0.75);
  oval(ctx, x, y + 12, 10, 3.5, 'rgba(0, 0, 0, 0.3)');
  const r = 10.5 + beat * 0.8;
  const ball = ctx.createRadialGradient(x - 4, y - 5, 1, x, y, r);
  ball.addColorStop(0, '#d7ffe9');
  ball.addColorStop(0.45, GREEN);
  ball.addColorStop(1, '#0b7a50');
  oval(ctx, x, y, r, r, ball);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(x, y, 4, 0, Math.PI * 2);
  ctx.moveTo(x - r, y);
  ctx.lineTo(x - 4, y);
  ctx.moveTo(x + 4, y);
  ctx.lineTo(x + r, y);
  ctx.stroke();
}

/** `t`: how far the head has slid toward its newest cell; `tail`: the cell it just left. */
function drawSnake(ctx: Ctx, v: View, s: SnakeState, color: string, t: number, tail: Cell | null) {
  const body = s.snake;
  const last = body[body.length - 1];
  const head = between(body[1], body[0], t);
  const path = [head, ...body.slice(1)];
  if (tail && t < 1) path.push(between(tail, last, t));
  const pts = path.map((c) => spot(v, c));
  const line = (width: number, stroke: string, dy = 0) => {
    ctx.beginPath();
    pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y + dy) : ctx.moveTo(q.x, q.y + dy)));
    ctx.lineWidth = width;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  };
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  line(24, 'rgba(0, 0, 0, 0.3)', 5);
  line(25, shade(color, -0.55), 1);
  line(21, color);
  line(7, shade(color, 0.4), -5);

  // Each section of the pipe carries its stage.
  for (let i = body.length - 1; i >= 1; i--) {
    const m = spot(v, body[i]);
    oval(ctx, m.x, m.y, 8.5, 8.5, shade(color, -0.5));
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.scale(0.62, 0.62);
    drawGlyph(ctx, STAGES[(i - 1) % STAGES.length], '#ffffff');
    ctx.restore();
  }

  const m = pts[0];
  const ahead = spot(v, body[0]);
  const from = spot(v, body[1]);
  const face = Math.atan2(ahead.y - from.y, ahead.x - from.x);
  glow(ctx, m.x, m.y, 34, color, 0.5);
  ctx.save();
  ctx.translate(m.x, m.y);
  ctx.rotate(face);
  oval(ctx, 1, 0, 17.5, 16, shade(color, -0.5));
  const skin = ctx.createRadialGradient(-3, -5, 2, 0, 0, 17);
  skin.addColorStop(0, shade(color, 0.6));
  skin.addColorStop(1, color);
  oval(ctx, 1, 0, 16, 14.5, skin);
  for (const side of [-1, 1]) {
    oval(ctx, 6, side * 7, 5.4, 5.4, '#ffffff');
    if (s.over) {
      ctx.strokeStyle = NIGHT;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(3.5, side * 7 - 2.5);
      ctx.lineTo(8.5, side * 7 + 2.5);
      ctx.moveTo(8.5, side * 7 - 2.5);
      ctx.lineTo(3.5, side * 7 + 2.5);
      ctx.stroke();
    } else oval(ctx, 7.8, side * 7, 2.7, 2.7, NIGHT);
  }
  ctx.restore();
}

export default function PipelineSnake({ paused, reducedMotion, onFinish, onRequestPause, demo = false }: ArcadeGameProps) {
  const palette = useArcadePalette();
  const coarse = useCoarsePointer();
  const sideways = useShortLandscape();
  const rootRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const box = useFillCanvas(boxRef, canvasRef);
  const hud = useHud();
  const fx = useRef(new Effects(reducedMotion));
  /** Cell the tail has just left, so the pipe slides instead of jumping. */
  const tail = useRef<Cell | null>(null);
  const stateRef = useRef<SnakeState>(createSnake({ reducedMotion }));
  const bestRef = useRef(readBest('pipeline-snake'));
  const clock = useRef(0);
  const finished = useRef(false);
  const lastScoreAttr = useRef(-1);
  const swipeStart = useRef<PointerSample | null>(null);
  const [over, setOver] = useState(false);
  const active = !paused && !over;

  /** `dir` is the way it looks on screen. */
  const turn = (dir: Dir) => {
    if (!active || demo) return;
    stateRef.current = queueTurn(stateRef.current, viewOf(box.width, box.height).flip ? FLIPPED[dir] : dir);
  };

  useEffect(() => {
    if (!demo || !over || paused) return;
    const timer = window.setTimeout(() => {
      stateRef.current = createSnake({ reducedMotion });
      tail.current = null;
      finished.current = false;
      rootRef.current?.setAttribute('data-state', 'playing');
      setOver(false);
    }, ARCADE_DEMO_RESTART_MS);
    return () => window.clearTimeout(timer);
  }, [demo, over, paused, reducedMotion]);

  useGameKeys(active && !demo, (key) => {
    const dir = KEY_DIRS[key];
    if (dir) turn(dir);
    else if (key === 'p' || key === 'P') onRequestPause();
  });

  useGameLoop(active, {
    update: (dt) => {
      clock.current += dt;
      fx.current.step(dt);
      let prev = stateRef.current;
      if (demo && !prev.queue.length) prev = queueTurn(prev, demoTurn(prev));
      const next = stepSnake(prev, dt);
      if (next.moves !== prev.moves) tail.current = next.snake.length > prev.snake.length ? null : prev.snake[prev.snake.length - 1];
      if (next.commits > prev.commits && prev.food) {
        const at = spot(viewOf(box.width, box.height), prev.food);
        fx.current.burst(at.x, at.y, GREEN, 14, 0.9);
        fx.current.note(at.x, at.y - 18, `+${next.score - prev.score}`, palette.theme === 'dark' ? '#ffffff' : palette.ink);
      }
      stateRef.current = next;
      if (next.over && !finished.current) {
        finished.current = true;
        rootRef.current?.setAttribute('data-state', 'over');
        setOver(true);
        if (!demo) onFinish(next.score);
      }
    },
    render: () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = beginFill(canvas, box);
      if (!ctx) return;
      const s = stateRef.current;
      const v = viewOf(box.width, box.height);
      const world = worldOf('pipeline-snake', palette);
      const dark = palette.theme === 'dark';
      glow(ctx, box.width / 2, box.height / 2, Math.max(v.w, v.h) * v.k * 0.75, world.glow, dark ? 0.28 : 0.2);
      ctx.save();
      ctx.translate(v.x, v.y);
      ctx.scale(v.k, v.k);
      drawBoard(ctx, v, palette);
      const now = reducedMotion ? 0 : clock.current;
      for (const o of s.obstacles) drawObstacle(ctx, v, o);
      if (s.food) drawCommit(ctx, v, s.food, now);
      const slide = reducedMotion || s.over ? 1 : Math.min(1, (s.acc * speedFor(s.commits, s.maxSpeed)) / 1000);
      drawSnake(ctx, v, s, heroColor(palette), slide, tail.current);
      // Newest failing tests get a caption; older ones keep just the X so the board stays readable.
      for (const o of s.obstacles.slice(-3)) drawTag(ctx, v, o, canvasText('failing test'), '#be123c', '#ffffff');
      if (s.food) drawTag(ctx, v, s.food, s.food.label, '#ffffff', NIGHT);
      fx.current.draw(ctx, uiFont(18, 800));
      ctx.restore();
      hud.set('score', s.score.toLocaleString('en-US'));
      hud.set('commits', String(s.commits));
      hud.set('length', String(s.snake.length));
      hud.set('best', Math.max(bestRef.current, s.score).toLocaleString('en-US'));

      const root = rootRef.current;
      if (root && s.score !== lastScoreAttr.current) {
        lastScoreAttr.current = s.score;
        root.setAttribute('data-score', String(s.score));
        root.setAttribute('data-commits', String(s.commits));
      }
    },
  });

  const onPointerDown = (e: React.PointerEvent) => {
    swipeStart.current = { x: e.clientX, y: e.clientY, t: performance.now() };
  };
  const readSwipe = (e: React.PointerEvent) => {
    const start = swipeStart.current;
    if (!start) return;
    const now = { x: e.clientX, y: e.clientY, t: performance.now() };
    const dir = detectSwipe(start, now);
    if (dir) {
      turn(dir);
      // Keep tracking from here so one continuous drag can chain turns.
      swipeStart.current = now;
    }
  };
  const onPointerUp = (e: React.PointerEvent) => {
    readSwipe(e);
    swipeStart.current = null;
  };

  const pad = (dir: Dir, label: string, Icon: typeof ArrowUp, place: string) => (
    <button
      type="button"
      className={`arcade-surface arcade-key w-full ${place}`}
      aria-label={label}
      data-testid={`snake-${dir}`}
      onPointerDown={(e) => {
        e.preventDefault();
        turn(dir);
      }}
      onClick={(e) => {
        // Keyboard activation (Enter / Space) has no pointer down.
        if (e.detail === 0) turn(dir);
      }}
    >
      <Icon className="h-7 w-7" aria-hidden="true" />
    </button>
  );
  const beside = coarse && sideways && !demo;

  return (
    <div
      ref={rootRef}
      className={`${ARCADE_GAME_ROOT_CLASS} flex h-full min-h-0 w-full overflow-hidden ${beside ? 'flex-row items-center' : 'flex-col'}`}
      data-arcade-game="pipeline-snake"
      data-state="playing"
      data-score="0"
      data-demo={demo ? 'true' : undefined}
    >
      <HudBar
        hud={hud}
        className={`pointer-events-none shrink-0 p-2 ${beside ? 'flex-col' : ''}`}
        items={[
          { id: 'score', label: 'Score', main: true },
          { id: 'commits', label: 'Commits' },
          { id: 'length', label: 'Length', initial: '4' },
          { id: 'best', label: 'Best' },
        ]}
      />
      <div ref={boxRef} className="relative min-h-0 min-w-0 flex-1 self-stretch">
        <canvas
          ref={canvasRef}
          className="arcade-surface absolute inset-0 block touch-none"
          role="img"
          aria-label="Pipeline Snake: steer the CI/CD pipeline to eat commits, avoid walls, yourself and failing tests"
          onPointerDown={onPointerDown}
          onPointerMove={readSwipe}
          onPointerUp={onPointerUp}
          onPointerCancel={() => (swipeStart.current = null)}
        />
      </div>
      {coarse && !demo && (
        <div
          className={`grid shrink-0 grid-cols-3 grid-rows-2 gap-2 p-3 ${
            beside
              ? 'w-56 pr-[max(0.75rem,env(safe-area-inset-right))]'
              : 'mx-auto w-full max-w-md pb-[max(0.75rem,env(safe-area-inset-bottom))]'
          }`}
          role="group"
          aria-label="Direction pad"
        >
          {pad('up', 'Turn up', ArrowUp, 'col-start-2 row-start-1')}
          {pad('left', 'Turn left', ArrowLeft, 'col-start-1 row-start-2')}
          {pad('down', 'Turn down', ArrowDown, 'col-start-2 row-start-2')}
          {pad('right', 'Turn right', ArrowRight, 'col-start-3 row-start-2')}
        </div>
      )}
    </div>
  );
}
