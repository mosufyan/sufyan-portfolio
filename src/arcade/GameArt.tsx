import { useEffect, useRef } from 'react';
import type { ArcadeGameId } from './catalog';
import { block, city, cube, drone, gem, glow, hexPoints, oval, pill, poly, stars, vertical, wall, type Ctx } from './engine/art';
import { alpha, shade } from './engine/color';
import { monoFont } from './engine/draw';
import { useArcadePalette, type ArcadePalette } from './engine/palette';
import { canvasRatio } from './engine/viewport';
import { heroColor, NIGHT, worldOf } from './engine/world';
import { ARCADE_GAME_ICONS } from './icons';

/** Games whose cover is a scene of their own; the rest show their icon in a lit hexagon. */
const SCENES = new Set<ArcadeGameId>(['packet-runner', 'firewall-defender', 'container-tetris', 'pipeline-snake', 'scale-it', 'techle']);

function paint(ctx: Ctx, w: number, h: number, id: ArcadeGameId, p: ArcadePalette): void {
  const world = worldOf(id, p);
  const dark = p.theme === 'dark';
  const hero = heroColor(p);
  const x = w / 2;
  const y = h / 2;
  const u = Math.min(w, h);
  const wide = w > h * 1.5 && h > 80;
  ctx.fillStyle = vertical(ctx, 0, h, dark ? world.top : shade(world.glow, 0.82), dark ? world.bottom : shade(world.glow, 0.55));
  ctx.fillRect(0, 0, w, h);
  glow(ctx, x, y, u * 0.8, world.glow, dark ? 0.4 : 0.35);

  if (id === 'packet-runner') {
    if (!wide) return gem(ctx, x, y, u * 0.34, hero);
    const floor = h * 0.66;
    city(ctx, w, h, floor, world, dark);
    ctx.fillStyle = dark ? world.top : shade(world.glow, 0.62);
    ctx.fillRect(0, floor, w, h - floor);
    ctx.strokeStyle = alpha(world.glow, 0.5);
    ctx.lineWidth = 1.5;
    for (let i = -5; i <= 5; i++) {
      ctx.beginPath();
      ctx.moveTo(x + i * 14, floor);
      ctx.lineTo(x + i * w * 0.2, h);
      ctx.stroke();
    }
    wall(ctx, x + u * 0.25, h * 0.5, u * 0.6, u * 0.34, 0.4);
    gem(ctx, x - u * 0.4, h * 0.56, u * 0.26, hero);
    drone(ctx, x + u * 1.05, h * 0.24, u * 0.32, 0.02);
  } else if (id === 'firewall-defender') {
    if (dark) stars(ctx, w, h, 0, '#ffffff', 40);
    pill(ctx, x - u * 0.16, y - u * 0.22, u * 0.42, u * 0.16, '#e11d48');
    pill(ctx, x + u * 0.2, y - u * 0.02, u * 0.36, u * 0.14, '#2bc48a');
    cube(ctx, x, y + u * 0.26, u * 0.34, hero);
  } else if (id === 'container-tetris') {
    const s = u * 0.2;
    const tones = [hero, '#8b72f0', '#2bc48a', '#ef5350'];
    for (const [cx, cy, k] of [[-1, 1, 0], [0, 1, 0], [1, 1, 2], [-1, 0, 1], [0, 0, 2], [0, -1, 2], [1, 0, 3]]) block(ctx, x + cx * s - s / 2, y + cy * s - s / 2, s, tones[k]);
  } else if (id === 'pipeline-snake') {
    const path = [[-0.28, 0.26], [-0.28, 0], [0.06, 0], [0.06, -0.24], [0.26, -0.24]];
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const [width, color] of [[0.2, shade(hero, -0.45)], [0.14, hero]] as const) {
      ctx.beginPath();
      path.forEach(([px, py], i) => (i ? ctx.lineTo(x + px * u, y + py * u) : ctx.moveTo(x + px * u, y + py * u)));
      ctx.lineWidth = u * width;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
    const hx = x + u * 0.26;
    const hy = y - u * 0.24;
    oval(ctx, hx, hy, u * 0.15, u * 0.15, shade(hero, 0.35));
    for (const s of [-1, 1]) {
      oval(ctx, hx + s * u * 0.06, hy - u * 0.02, u * 0.045, u * 0.045, '#ffffff');
      oval(ctx, hx + s * u * 0.06 + u * 0.01, hy - u * 0.02, u * 0.02, u * 0.02, NIGHT);
    }
  } else if (id === 'scale-it') {
    cube(ctx, x, y - u * 0.2, u * 0.32, '#8b72f0');
    cube(ctx, x - u * 0.2, y + u * 0.16, u * 0.32, '#2bc48a');
    cube(ctx, x + u * 0.2, y + u * 0.16, u * 0.32, '#f5b01f');
  } else if (id === 'techle') {
    const s = u * 0.28;
    [...'TECH'].forEach((letter, i) => {
      const bx = x + (i % 2 ? 1 : -s - 1);
      const by = y + (i < 2 ? -s - 1 : 1);
      block(ctx, bx, by, s, ['#22a565', '#d9980f', '#52617a', '#22a565'][i]);
      ctx.font = monoFont(s * 0.58, 800);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(letter, bx + s / 2, by + s * 0.52);
    });
  } else {
    ctx.save();
    ctx.translate(x, y);
    const hex = hexPoints(u * 0.4);
    poly(ctx, hex, alpha(world.glow, dark ? 0.24 : 0.55));
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(1.5, u * 0.03);
    ctx.strokeStyle = dark ? world.glow : shade(world.glow, -0.3);
    ctx.stroke();
    ctx.restore();
  }
}

/** Cover picture of a game, from a small list tile to a wide banner. Decorative. */
export function GameArt({ game, className = '' }: { game: ArcadeGameId; className?: string }) {
  const palette = useArcadePalette();
  const ref = useRef<HTMLCanvasElement>(null);
  const Icon = ARCADE_GAME_ICONS[game];

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const draw = () => {
      const { clientWidth: w, clientHeight: h } = canvas;
      const ctx = w && h ? canvas.getContext('2d') : null;
      if (!ctx) return;
      const k = canvasRatio(w, h, window.devicePixelRatio);
      canvas.width = Math.round(w * k);
      canvas.height = Math.round(h * k);
      ctx.setTransform(k, 0, 0, k, 0, 0);
      paint(ctx, w, h, game, palette);
    };
    draw();
    if (typeof ResizeObserver !== 'function') return;
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [game, palette]);

  return (
    <span className={`arcade-art relative block shrink-0 overflow-hidden ${className}`} aria-hidden="true">
      <canvas ref={ref} className="absolute inset-0 h-full w-full" />
      {!SCENES.has(game) && (
        <span className="absolute inset-0 flex items-center justify-center">
          <Icon className={`h-[40%] w-[40%] ${palette.theme === 'dark' ? 'text-white' : 'text-slate-900'}`} strokeWidth={2.25} />
        </span>
      )}
    </span>
  );
}
