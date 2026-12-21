import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { city, drone, gem, glow, oval, spikes, stars, vertical, wall, type Ctx } from '../../engine/art';
import { alpha, mix, shade } from '../../engine/color';
import { useCoarsePointer, useGameKeys, type PointerSample } from '../../engine/input';
import { useArcadePalette, type ArcadePalette } from '../../engine/palette';
import { readBest } from '../../engine/scores';
import { useGameLoop } from '../../engine/useGameLoop';
import { beginFill, useFillCanvas } from '../../engine/viewport';
import { heroColor, worldOf } from '../../engine/world';
import { HudBar, useHud } from '../../Hud';
import { ARCADE_DEMO_RESTART_MS, ARCADE_GAME_ROOT_CLASS, type ArcadeGameProps } from '../../types';
import { createRunner, demoInput, PLAYER_X, RUNNER_AREA, stepRunner, type Obstacle, type RunnerState } from './logic';

const SWIPE_DUCK_MS = 520;
const SWIPE_PX = 22;
/** Height of the touch keys, kept clear under the player on upright phones. */
const KEYS_H = 76;
/** Road half-width and lane spacing, in the units the player is drawn in. */
const LANE = 80;

/** How much nearer things are drawn larger: 1 at the player, shrinking toward the horizon. */
const near = (d: number) => 1 / (1 + 5 * Math.max(-0.16, d));
/** The rules run along a side-on track; here it is how far down the road something is. */
const depthOf = (o: Obstacle) => (o.x - PLAYER_X) / (RUNNER_AREA.width - PLAYER_X);

function drawScene(ctx: Ctx, w: number, h: number, p: ArcadePalette, s: RunnerState, calm: boolean, foot: number) {
  const world = worldOf('packet-runner', p);
  const dark = p.theme === 'dark';
  const hero = heroColor(p);
  const now = calm ? 0 : s.elapsed / 1000;
  const u = Math.min(2, Math.max(0.42, Math.min(w / 390, (h - foot) / 520)));
  const mid = w / 2;
  const horizon = (h - foot) * 0.42;
  const floor = (h - foot) * 0.9;
  const at = (x: number, d: number) => ({ x: mid + x * u * near(d), y: horizon + (floor - horizon) * near(d) });

  ctx.fillStyle = vertical(ctx, 0, horizon, dark ? world.top : shade(world.glow, 0.9), dark ? world.bottom : shade(world.glow, 0.72));
  ctx.fillRect(0, 0, w, horizon + 1);
  if (dark) stars(ctx, w, horizon * 0.8, 0, '#ffffff', 46);
  city(ctx, w, h, horizon, world, dark, calm ? 0 : Math.sin(s.distance / 900) * 8);
  const road = dark ? mix(world.bottom, world.glow, 0.1) : shade(world.glow, 0.62);
  ctx.fillStyle = vertical(ctx, horizon, h, road, dark ? world.top : shade(world.glow, 0.86));
  ctx.fillRect(0, horizon, w, h - horizon);

  const line = dark ? world.glow : shade(world.glow, -0.2);
  const lanes = Math.ceil(w / 2 / (LANE * u)) + 8;
  for (let i = -lanes; i <= lanes; i++) {
    const a = at(i * LANE, 6);
    const b = at(i * LANE, -0.16);
    const edge = Math.abs(i) === 3;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y + (h - floor));
    ctx.lineWidth = (edge ? 3.5 : 1.4) * Math.max(0.8, u);
    ctx.strokeStyle = alpha(line, edge ? 0.95 : Math.abs(i) < 3 ? 0.34 : 0.16);
    ctx.stroke();
  }
  const off = (s.distance / 120) % 1;
  for (let i = 0; i < 18; i++) {
    const k = near((i - off) * 0.17);
    const y = horizon + (floor - horizon) * k;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = alpha(line, 0.38 * Math.min(1, k * 1.5));
    ctx.stroke();
  }

  const drawHero = () => {
    const lift = s.lift * 1.55 * u;
    const low = s.ducking && s.lift === 0;
    const x = mid;
    oval(ctx, x, floor, Math.max(20, 52 * u - lift * 0.1), 12 * u, 'rgba(0, 0, 0, 0.42)');
    if (!calm) {
      // Light trail on the road behind the packet; longer as the network speeds up.
      for (let i = 1; i <= 3; i++) oval(ctx, x, floor + i * 9 * u, (40 - i * 7) * u, 4 * u, alpha(hero, 0.28 - i * 0.07));
    }
    glow(ctx, x, floor - 46 * u - lift, 96 * u, hero, dark ? 0.5 : 0.35);
    gem(ctx, x, floor - (low ? 27 : 50) * u - lift, 52 * u, hero, {
      squash: low ? 0.5 : s.lift > 2 ? 1.08 : calm ? 1 : 1 + 0.03 * Math.sin(now * 16),
      blink: !calm && Math.floor(now * 10) % 37 === 0,
      tilt: calm || s.lift === 0 ? 0 : s.vy * 0.12,
    });
  };

  let drawn = false;
  for (const o of [...s.obstacles].sort((a, b) => b.x - a.x)) {
    const d = depthOf(o);
    if (d > 1.3 || d < -0.13) continue;
    if (d < 0 && !drawn) {
      drawHero();
      drawn = true;
    }
    const q = near(d) * u;
    const { x, y } = at(0, d);
    ctx.save();
    ctx.globalAlpha = d < -0.02 ? Math.max(0, 1 + (d + 0.02) * 9) : Math.min(1, (1.3 - d) * 5);
    if (o.kind === 'firewall') wall(ctx, x - 95 * q, y - 84 * q, 190 * q, 84 * q, now);
    else if (o.kind === 'spike') spikes(ctx, x, y, 176 * q, 66 * q);
    else {
      oval(ctx, x, y, 60 * q, 9 * q, 'rgba(0, 0, 0, 0.35)');
      drone(ctx, x, y - 116 * q + Math.sin(now * 6) * 3 * u, 170 * q, now);
    }
    ctx.restore();
  }
  if (!drawn) drawHero();
}

export default function PacketRunner({ paused, reducedMotion, onFinish, onRequestPause, demo = false }: ArcadeGameProps) {
  const palette = useArcadePalette();
  const coarse = useCoarsePointer();
  const rootRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const box = useFillCanvas(boxRef, canvasRef);
  const hud = useHud();
  const stateRef = useRef<RunnerState>(createRunner({ reducedMotion }));
  const input = useRef({ jump: false, duck: false, duckUntil: 0 });
  const bestRef = useRef(readBest('packet-runner'));
  const finished = useRef(false);
  const swipeStart = useRef<PointerSample | null>(null);
  const lastScoreAttr = useRef(-1);
  const [demoOver, setDemoOver] = useState(false);

  const jump = useCallback(() => {
    input.current.jump = true;
  }, []);

  useEffect(() => {
    if (!demoOver || paused) return;
    const timer = window.setTimeout(() => {
      stateRef.current = createRunner({ reducedMotion });
      finished.current = false;
      lastScoreAttr.current = -1;
      rootRef.current?.setAttribute('data-state', 'playing');
      rootRef.current?.setAttribute('data-score', '0');
      setDemoOver(false);
    }, ARCADE_DEMO_RESTART_MS);
    return () => window.clearTimeout(timer);
  }, [demoOver, paused, reducedMotion]);

  useGameKeys(
    !paused && !demo,
    (key) => {
      if (key === ' ' || key === 'ArrowUp' || key === 'w' || key === 'W') jump();
      else if (key === 'ArrowDown' || key === 's' || key === 'S') input.current.duck = true;
      else if (key === 'p' || key === 'P') onRequestPause();
    },
    (key) => {
      if (key === 'ArrowDown' || key === 's' || key === 'S') input.current.duck = false;
    }
  );

  useGameLoop(!paused, {
    update: (dt) => {
      const now = performance.now();
      const duck = input.current.duck || now < input.current.duckUntil;
      const step = demo ? demoInput(stateRef.current) : { jump: input.current.jump, duck };
      const next = stepRunner(stateRef.current, dt, step);
      input.current.jump = false;
      stateRef.current = next;
      if (next.over && !finished.current) {
        finished.current = true;
        rootRef.current?.setAttribute('data-state', 'over');
        if (demo) setDemoOver(true);
        else onFinish(next.score);
      }
    },
    render: () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = beginFill(canvas, box);
      if (!ctx) return;
      const s = stateRef.current;
      drawScene(ctx, box.width, box.height, palette, s, reducedMotion, coarse && !demo && box.height > box.width ? KEYS_H : 0);
      hud.set('score', s.score.toLocaleString('en-US'));
      hud.set('best', Math.max(bestRef.current, s.score).toLocaleString('en-US'));
      const root = rootRef.current;
      if (root && s.score - lastScoreAttr.current >= 5) {
        lastScoreAttr.current = s.score;
        root.setAttribute('data-score', String(s.score));
      }
      root?.setAttribute('data-airborne', s.lift > 0 ? 'true' : 'false');
    },
  });

  useEffect(() => {
    rootRef.current?.setAttribute('data-palette-bg', palette.bg);
  }, [palette]);

  const onPointerDown = (e: React.PointerEvent) => {
    if (demo || paused) return;
    swipeStart.current = { x: e.clientX, y: e.clientY, t: performance.now() };
    if (e.pointerType === 'mouse') {
      jump();
      swipeStart.current = null;
    }
  };
  // Act as soon as the finger's direction is clear; keep ducking while it stays down.
  const onPointerMove = (e: React.PointerEvent) => {
    const start = swipeStart.current;
    if (!start || paused) return;
    const dy = e.clientY - start.y;
    if (dy > SWIPE_PX) input.current.duck = true;
    else if (dy < -SWIPE_PX) {
      jump();
      swipeStart.current = null;
    }
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const start = swipeStart.current;
    swipeStart.current = null;
    if (!start || paused) return;
    if (input.current.duck) {
      input.current.duck = false;
      input.current.duckUntil = Math.max(performance.now() + 120, start.t + SWIPE_DUCK_MS);
    } else if (e.type === 'pointerup') jump();
  };

  const holdDuck = (on: boolean) => {
    input.current.duck = on;
  };

  return (
    <div
      ref={rootRef}
      className={`${ARCADE_GAME_ROOT_CLASS} relative h-full min-h-0 w-full overflow-hidden`}
      data-arcade-game="packet-runner"
      data-state="playing"
      data-score="0"
      data-demo={demo ? 'true' : undefined}
    >
      <div ref={boxRef} className="absolute inset-0">
        <canvas
          ref={canvasRef}
          className="arcade-surface block"
          role="img"
          aria-label="Packet Runner: jump firewalls and latency spikes, duck under timeout drones"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        />
      </div>
      <HudBar
        hud={hud}
        className="pointer-events-none absolute inset-x-2 top-2"
        items={[
          { id: 'score', label: 'Score', main: true },
          { id: 'best', label: 'Best' },
        ]}
      />
      {coarse && !demo && (
        <div className="absolute inset-x-3 bottom-3 mx-auto flex max-w-2xl justify-between gap-3 pb-[env(safe-area-inset-bottom)] landscape:max-w-none">
          <button
            type="button"
            className="arcade-surface arcade-key flex-1 landscape:max-w-44"
            onPointerDown={() => holdDuck(true)}
            onPointerUp={() => holdDuck(false)}
            onPointerLeave={() => holdDuck(false)}
            onPointerCancel={() => holdDuck(false)}
            onContextMenu={(e) => e.preventDefault()}
            data-testid="runner-duck"
          >
            <ArrowDown className="h-5 w-5" aria-hidden="true" />
            Duck
          </button>
          <button
            type="button"
            className="arcade-surface arcade-key arcade-key-main flex-1 landscape:max-w-44"
            onPointerDown={jump}
            onContextMenu={(e) => e.preventDefault()}
            data-testid="runner-jump"
          >
            <ArrowUp className="h-5 w-5" aria-hidden="true" />
            Jump
          </button>
        </div>
      )}
    </div>
  );
}
