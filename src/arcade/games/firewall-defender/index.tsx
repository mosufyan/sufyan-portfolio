import { useEffect, useRef, useState } from 'react';
import { Crosshair } from 'lucide-react';
import { cube, glow, pill, poly, rr, stars, vertical, type Ctx } from '../../engine/art';
import { canvasText } from '../../engine/canvasText';
import { alpha, mix, shade } from '../../engine/color';
import { uiFont } from '../../engine/draw';
import { Effects } from '../../engine/fx';
import { useCoarsePointer, useGameKeys } from '../../engine/input';
import { useArcadePalette, type ArcadePalette } from '../../engine/palette';
import { useGameLoop } from '../../engine/useGameLoop';
import { beginFill, useFillCanvas } from '../../engine/viewport';
import { heroColor, worldOf } from '../../engine/world';
import { HudBar, useHud } from '../../Hud';
import { ARCADE_DEMO_RESTART_MS, ARCADE_GAME_ROOT_CLASS, type ArcadeGameProps } from '../../types';
import {
  BEAM_H,
  BEAM_W,
  createDefender,
  DEFENDER_AREA,
  demoInput,
  FIRE_COOLDOWN_MS,
  MAX_HP,
  newThreats,
  SERVER_Y,
  stepDefender,
  TURRET_W,
  TURRET_Y,
  type DefenderEvent,
  type DefenderState,
  type Packet,
} from './logic';

const { width: W, height: H } = DEFENDER_AREA;
const HINT_MS = 7000;

interface Scene {
  fx: Effects;
  /** ms left of the red flash on the server. */
  flash: number;
}

const fmt = (n: number) => n.toLocaleString('en-US');
const BAD = '#e11d48';
const GOOD = '#2bc48a';
const FONT = uiFont(15, 800);

function label(ctx: Ctx, text: string, x: number, y: number, font: string, color: string, max?: number) {
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, x, y, max);
}

/** Attacks are spiked and carry a warning triangle; users are smooth and carry a tick. */
function drawPacket(ctx: Ctx, p: Packet, calm: boolean) {
  const bad = p.kind === 'malicious';
  const color = bad ? BAD : GOOD;
  ctx.save();
  ctx.globalAlpha *= Math.min(1, Math.max(0, (p.y + p.h) / 34));
  if (!calm) {
    const tail = vertical(ctx, p.y - p.h * 2.4, p.y, alpha(color, 0), alpha(color, 0.42));
    rr(ctx, p.x - p.w * 0.36, p.y - p.h * 2.4, p.w * 0.72, p.h * 2.4, p.h * 0.4, tail);
  }
  glow(ctx, p.x, p.y, p.w * 0.75, bad ? '#ff4d5e' : color, 0.4);
  if (p.small) {
    const pts = Array.from({ length: 16 }, (_, i) => {
      const a = (Math.PI * i) / 8;
      const q = i % 2 ? p.w * 0.36 : p.w * 0.6;
      return { x: p.x + Math.cos(a) * q, y: p.y + Math.sin(a) * q };
    });
    poly(ctx, pts, vertical(ctx, p.y - p.w / 2, p.y + p.w / 2, '#ff8a96', '#9f1239'));
    label(ctx, '!', p.x, p.y + 1, uiFont(15, 800), '#ffffff');
    ctx.restore();
    return;
  }
  if (bad) {
    for (const sx of [-0.28, 0, 0.28]) {
      for (const side of [-1, 1]) {
        const x = p.x + sx * p.w;
        const y = p.y + side * p.h * 0.42;
        poly(ctx, [{ x: x - 6, y }, { x, y: y + side * 9 }, { x: x + 6, y }], side < 0 ? '#ff8a96' : '#881337');
      }
    }
  }
  pill(ctx, p.x, p.y, p.w, p.h, bad ? BAD : '#0f9d6b');
  const gx = p.x - p.w / 2 + 17;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#ffffff';
  if (bad) {
    poly(ctx, [{ x: gx, y: p.y - 8 }, { x: gx + 8.5, y: p.y + 7 }, { x: gx - 8.5, y: p.y + 7 }], '#ffffff');
    label(ctx, '!', gx, p.y + 2.5, uiFont(11, 800), '#9f1239');
  } else {
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(gx - 5, p.y);
    ctx.lineTo(gx - 1, p.y + 4.5);
    ctx.lineTo(gx + 6, p.y - 5);
    ctx.stroke();
  }
  label(ctx, p.label, p.x + 11, p.y + 1, uiFont(14, 800), '#ffffff', p.w - 38);
  ctx.restore();
}

interface View {
  w: number;
  h: number;
  /** Field scale and top-left corner inside the canvas. */
  k: number;
  x: number;
  y: number;
}

const viewOf = (w: number, h: number): View => {
  const k = Math.min(w / W, h / H);
  return { w, h, k, x: (w - W * k) / 2, y: h - H * k };
};

function drawScene(ctx: Ctx, v: View, p: ArcadePalette, s: DefenderState, scene: Scene, calm: boolean) {
  const world = worldOf('firewall-defender', p);
  const dark = p.theme === 'dark';
  const hero = heroColor(p);
  const now = calm ? 0 : s.elapsed / 1000;
  const { w, h } = v;
  ctx.fillStyle = vertical(ctx, 0, h, dark ? world.top : shade(world.glow, 0.92), dark ? world.bottom : shade('#8b72f0', 0.66));
  ctx.fillRect(0, 0, w, h);
  stars(ctx, w, h, now, dark ? '#ffffff' : '#8b72f0', Math.min(150, Math.round((w * h) / 7000)));

  // Planet the server stands on, reaching past the field on wide screens.
  const ground = v.y + SERVER_Y * v.k;
  glow(ctx, w / 2, ground, Math.max(w, h) * 0.55, hero, dark ? 0.3 : 0.25);
  const rim = Math.max(w * 1.5, 900);
  const arc = (lift: number, color: string | CanvasGradient) => {
    ctx.beginPath();
    ctx.arc(w / 2, ground + rim - lift, rim, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  };
  arc(5, hero);
  arc(2, vertical(ctx, ground, h, dark ? mix(world.bottom, hero, 0.2) : mix('#ffffff', hero, 0.2), dark ? world.top : '#ffffff'));

  ctx.save();
  ctx.translate(v.x, v.y);
  ctx.scale(v.k, v.k);
  // Edges of the lane the turret can cover, when there is room beside it.
  if (v.x > 12) {
    for (const x of [0, W]) {
      ctx.fillStyle = vertical(ctx, 0, SERVER_Y, alpha(hero, 0), alpha(hero, 0.55));
      ctx.fillRect(x - 1, 0, 2, SERVER_Y);
    }
  }
  if (scene.flash > 0) glow(ctx, W / 2, SERVER_Y, W * 0.75, '#ff4d5e', Math.min(0.8, scene.flash / 500));

  for (const b of s.beams) {
    glow(ctx, b.x, b.y + BEAM_H / 2, 30, hero, 0.85);
    rr(ctx, b.x - BEAM_W, b.y - 5, BEAM_W * 2, BEAM_H + 10, BEAM_W, hero);
    rr(ctx, b.x - 1.6, b.y - 2, 3.2, BEAM_H + 4, 1.6, '#ffffff');
  }
  for (const packet of s.packets) drawPacket(ctx, packet, calm);

  // Turret: a lit block with a barrel that kicks back on each shot.
  const kick = calm ? 0 : Math.max(0, s.cooldown / FIRE_COOLDOWN_MS) * 6;
  glow(ctx, s.turretX, TURRET_Y, 74, hero, 0.55);
  cube(ctx, s.turretX, TURRET_Y + 10, TURRET_W + 8, hero, 0.6);
  rr(ctx, s.turretX - 8, TURRET_Y - 38 + kick, 16, 36, 5, shade(hero, -0.4));
  rr(ctx, s.turretX - 8, TURRET_Y - 38 + kick, 9, 36, 5, shade(hero, 0.35));
  rr(ctx, s.turretX - 10, TURRET_Y - 42 + kick, 20, 9, 4, shade(hero, 0.6));

  drawServer(ctx, p, s);
  if (s.wave === 1 && s.elapsed < HINT_MS) drawHint(ctx, p, Math.min(1, (HINT_MS - s.elapsed) / 1000), calm);
  scene.fx.draw(ctx, FONT);
  if (s.waveBreak > 0 && !s.over) drawBanner(ctx, p, s, world.glow);
  ctx.restore();
}

function drawServer(ctx: Ctx, p: ArcadePalette, s: DefenderState) {
  const pct = Math.round((s.hp / MAX_HP) * 100);
  const color = pct > 50 ? GOOD : pct > 25 ? '#f5b01f' : '#ef5350';
  const x = 84;
  const width = W - x - 24;
  rr(ctx, 14, SERVER_Y + 2, W - 28, 46, 23, p.theme === 'dark' ? '#0d0a20' : '#ffffff');
  for (let i = 0; i < 3; i++) {
    rr(ctx, 34, SERVER_Y + 8 + i * 12, 36, 10, 3, vertical(ctx, SERVER_Y + 8 + i * 12, SERVER_Y + 18 + i * 12, '#94a3b8', '#475569'));
    ctx.fillStyle = color;
    ctx.fillRect(60, SERVER_Y + 11.5 + i * 12, 5, 3);
  }
  ctx.font = uiFont(13, 700);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = p.ink;
  ctx.fillText(`${canvasText('Server HP')} ${pct}%`, x, SERVER_Y + 16, width * 0.6);
  ctx.textAlign = 'right';
  ctx.fillStyle = p.muted;
  ctx.fillText(`${canvasText('Served')} ${fmt(s.served)}`, x + width, SERVER_Y + 16, width * 0.38);
  rr(ctx, x, SERVER_Y + 27, width, 12, 6, p.grid);
  if (s.hp > 0) {
    const fill = Math.max(12, (width * s.hp) / MAX_HP);
    rr(ctx, x, SERVER_Y + 27, fill, 12, 6, vertical(ctx, SERVER_Y + 27, SERVER_Y + 39, shade(color, 0.35), color));
    rr(ctx, x + 5, SERVER_Y + 29, fill - 10, 2.5, 1.2, 'rgba(255, 255, 255, 0.55)');
  }
}

function drawBanner(ctx: Ctx, p: ArcadePalette, s: DefenderState, light: string) {
  const fresh = newThreats(s.wave);
  const sub =
    s.wave === 1
      ? canvasText('Block attacks. Let real users through.')
      : fresh.length
        ? `${canvasText('New threat')}: ${fresh.join(', ')}`
        : canvasText('Faster traffic incoming');
  ctx.save();
  ctx.globalAlpha = Math.min(1, s.waveBreak / 250);
  glow(ctx, W / 2, 290, 230, light, 0.4);
  label(ctx, `${canvasText('WAVE')} ${s.wave}`, W / 2, 278, uiFont(46, 800), p.ink, W - 40);
  label(ctx, sub, W / 2, 320, uiFont(15, 700), p.ink, W - 40);
  ctx.restore();
}

/** First-run legend: the two packet shapes and what to do with them. */
function drawHint(ctx: Ctx, p: ArcadePalette, opacity: number, calm: boolean) {
  const bad: Packet = { id: -1, kind: 'malicious', label: 'attack', x: W / 2 - 78, y: 440, w: 112, h: 30, vy: 0, small: false };
  const ok: Packet = { ...bad, kind: 'legit', label: 'user', w: 96, x: W / 2 + 78 };
  ctx.save();
  ctx.globalAlpha = opacity;
  for (const one of [bad, ok]) drawPacket(ctx, one, calm);
  label(ctx, canvasText('shoot'), bad.x, 476, uiFont(14, 700), p.ink, 140);
  label(ctx, canvasText('let through'), ok.x, 476, uiFont(14, 700), p.ink, 140);
  ctx.restore();
}

function showEvent(scene: Scene, e: DefenderEvent, p: ArcadePalette) {
  if (e.kind === 'wave') return;
  const hit = e.kind === 'blocked' || e.kind === 'false-positive';
  if (hit) scene.fx.burst(e.x, e.y, e.kind === 'blocked' ? '#ff6b3d' : GOOD, e.small ? 8 : 16, e.small ? 0.8 : 1.2);
  if (e.kind === 'breach') {
    scene.flash = 600;
    scene.fx.burst(e.x, SERVER_Y, '#ff4d5e', 14, 1.4);
  }
  const text =
    e.kind === 'false-positive'
      ? `${e.amount} ${canvasText('false positive')}`
      : e.kind === 'breach'
        ? `-${e.amount} HP`
        : `+${e.amount}`;
  const color = e.kind === 'blocked' ? p.accent : e.kind === 'served' ? p.good : p.bad;
  scene.fx.note(Math.min(W - 70, Math.max(70, e.x)), hit ? e.y : SERVER_Y - 14, text, color);
}

export default function FirewallDefender({ paused, reducedMotion, onFinish, onRequestPause, demo = false }: ArcadeGameProps) {
  const palette = useArcadePalette();
  const coarse = useCoarsePointer();
  const rootRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const box = useFillCanvas(boxRef, canvasRef);
  const hud = useHud();
  const stateRef = useRef<DefenderState>(createDefender({ reducedMotion }));
  const effects = useRef<Scene>({ fx: new Effects(reducedMotion), flash: 0 });
  const input = useRef({ left: false, right: false, fireKey: false, firePointer: false, fireButton: false, targetX: null as number | null });
  const dragging = useRef<number | null>(null);
  const finished = useRef(false);
  const lastAttrs = useRef({ score: -1, wave: -1, hp: -1 });
  const [over, setOver] = useState(false);
  const active = !paused && !over;

  useEffect(() => {
    if (active) return;
    Object.assign(input.current, { left: false, right: false, fireKey: false, firePointer: false, fireButton: false, targetX: null });
    dragging.current = null;
    rootRef.current?.setAttribute('data-firing', 'false');
  }, [active]);

  useEffect(() => {
    if (!demo || !over || paused) return;
    const timer = window.setTimeout(() => {
      stateRef.current = createDefender({ reducedMotion });
      effects.current = { fx: new Effects(reducedMotion), flash: 0 };
      finished.current = false;
      lastAttrs.current = { score: -1, wave: -1, hp: -1 };
      rootRef.current?.setAttribute('data-state', 'playing');
      setOver(false);
    }, ARCADE_DEMO_RESTART_MS);
    return () => window.clearTimeout(timer);
  }, [demo, over, paused, reducedMotion]);

  useGameKeys(
    active && !demo,
    (key) => {
      const i = input.current;
      if (key === 'ArrowLeft' || key === 'a' || key === 'A') {
        i.left = true;
        i.targetX = null;
      } else if (key === 'ArrowRight' || key === 'd' || key === 'D') {
        i.right = true;
        i.targetX = null;
      } else if (key === ' ') i.fireKey = true;
      else if (key === 'p' || key === 'P') onRequestPause();
    },
    (key) => {
      const i = input.current;
      if (key === 'ArrowLeft' || key === 'a' || key === 'A') i.left = false;
      else if (key === 'ArrowRight' || key === 'd' || key === 'D') i.right = false;
      else if (key === ' ') i.fireKey = false;
    }
  );

  useGameLoop(active, {
    update: (dt) => {
      const i = input.current;
      const move = i.left === i.right ? 0 : i.left ? -1 : 1;
      const next = stepDefender(
        stateRef.current,
        dt,
        demo
          ? demoInput(stateRef.current)
          : { move, targetX: i.targetX, fire: i.fireKey || i.firePointer || i.fireButton }
      );
      stateRef.current = next;
      const scene = effects.current;
      for (const e of next.events) showEvent(scene, e, palette);
      scene.flash = Math.max(0, scene.flash - dt);
      scene.fx.step(dt);
      if (next.over && !finished.current) {
        finished.current = true;
        rootRef.current?.setAttribute('data-state', 'over');
        rootRef.current?.setAttribute('data-score', String(next.score));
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
      drawScene(ctx, viewOf(box.width, box.height), palette, s, effects.current, reducedMotion);
      hud.set('score', fmt(s.score));
      hud.set('wave', String(s.wave));
      hud.set('blocked', fmt(s.blocked));
      hud.set('false', fmt(s.falsePositives));

      const root = rootRef.current;
      const last = lastAttrs.current;
      if (root && (last.score !== s.score || last.wave !== s.wave || last.hp !== s.hp)) {
        lastAttrs.current = { score: s.score, wave: s.wave, hp: s.hp };
        root.setAttribute('data-score', String(s.score));
        root.setAttribute('data-wave', String(s.wave));
        root.setAttribute('data-hp', String(s.hp));
      }
    },
  });

  const toLogicalX = (clientX: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || !rect.width || !box.width) return null;
    const view = viewOf(box.width, box.height);
    const x = ((clientX - rect.left) * box.width) / rect.width;
    return Math.min(W, Math.max(0, (x - view.x) / view.k));
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!active || demo) return;
    input.current.targetX = toLogicalX(e.clientX);
    if (e.pointerType === 'mouse') {
      if (e.button === 0) input.current.firePointer = true;
      return;
    }
    // Touch and pen: a tap aims and shoots; dragging keeps firing while the finger moves.
    input.current.firePointer = true;
    dragging.current = e.pointerId;
    rootRef.current?.setAttribute('data-firing', 'true');
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!active || demo) return;
    if (e.pointerType === 'mouse' || dragging.current === e.pointerId) input.current.targetX = toLogicalX(e.clientX);
  };
  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (demo) return;
    if (e.pointerType === 'mouse') {
      input.current.firePointer = false;
      return;
    }
    if (dragging.current === e.pointerId) {
      dragging.current = null;
      input.current.targetX = null;
      input.current.firePointer = false;
      rootRef.current?.setAttribute('data-firing', 'false');
    }
  };
  const onPointerLeave = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (demo || e.pointerType !== 'mouse') return;
    input.current.firePointer = false;
    input.current.targetX = null;
  };

  const holdFire = (on: boolean) => {
    input.current.fireButton = on && active;
  };

  return (
    <div
      ref={rootRef}
      className={`${ARCADE_GAME_ROOT_CLASS} flex h-full min-h-0 w-full flex-col overflow-hidden`}
      data-arcade-game="firewall-defender"
      data-state="playing"
      data-score="0"
      data-firing="false"
      data-demo={demo ? 'true' : undefined}
    >
      <HudBar
        hud={hud}
        className="pointer-events-none relative z-[1] shrink-0 px-2 py-2 landscape:absolute landscape:left-1 landscape:top-0 landscape:flex-col sm:landscape:left-3"
        items={[
          { id: 'score', label: 'Score', main: true },
          { id: 'wave', label: 'Wave', initial: '1' },
          { id: 'blocked', label: 'Blocked' },
          { id: 'false', label: 'False positives' },
        ]}
      />
      <div ref={boxRef} className="relative min-h-0 w-full flex-1">
        <canvas
          ref={canvasRef}
          className={`arcade-surface block ${demo ? '' : 'cursor-crosshair'}`}
          role="img"
          aria-label="Firewall Defender: move the shield turret and shoot red attack packets before they reach the server, while letting green user requests through"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onPointerLeave={onPointerLeave}
          onContextMenu={(e) => e.preventDefault()}
        />
      </div>
      {coarse && !demo && (
        <div className="mx-auto w-full max-w-2xl shrink-0 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] [@media(max-height:480px)]:absolute [@media(max-height:480px)]:bottom-0 [@media(max-height:480px)]:right-0 [@media(max-height:480px)]:w-40">
          <button
            type="button"
            className="arcade-surface arcade-key arcade-key-main w-full"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              holdFire(true);
            }}
            onPointerUp={() => holdFire(false)}
            onPointerCancel={() => holdFire(false)}
            onLostPointerCapture={() => holdFire(false)}
            onContextMenu={(e) => e.preventDefault()}
            data-testid="defender-fire"
          >
            <Crosshair className="h-5 w-5" aria-hidden="true" />
            Fire
          </button>
        </div>
      )}
    </div>
  );
}
