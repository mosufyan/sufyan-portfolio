import { alpha, mix, shade } from './color';
import { NIGHT, type World } from './world';

/**
 * Drawing kit shared by the game boards and the cover pictures: lit, solid-looking shapes built
 * from a few flat facets and gradients. No `shadowBlur`, which is slow on large canvases.
 */
export type Ctx = CanvasRenderingContext2D;
export interface Pt {
  x: number;
  y: number;
}

/** The same "random" number for the same index, so scenery does not flicker. */
export const rnd = (i: number): number => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

export function poly(ctx: Ctx, pts: Pt[], fill: string | CanvasGradient): void {
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

export function rr(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient): void {
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(0, w), Math.max(0, h), Math.max(0, Math.min(r, w / 2, h / 2)));
  ctx.fillStyle = fill;
  ctx.fill();
}

export function oval(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, fill: string | CanvasGradient): void {
  ctx.beginPath();
  ctx.ellipse(cx, cy, Math.max(0, rx), Math.max(0, ry), 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

export function vertical(ctx: Ctx, y0: number, y1: number, a: string, b: string): CanvasGradient {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, a);
  g.addColorStop(1, b);
  return g;
}

export const hexPoints = (r: number): Pt[] =>
  Array.from({ length: 6 }, (_, i) => {
    const a = (i * Math.PI) / 3 - Math.PI / 2;
    return { x: Math.cos(a) * r, y: Math.sin(a) * r };
  });

const glows = new Map<string, HTMLCanvasElement>();
const GLOW_PX = 128;

/** A soft light. Each colour is painted once and stamped from then on. */
export function glow(ctx: Ctx, x: number, y: number, r: number, color: string, a = 0.7): void {
  if (r <= 0 || a <= 0) return;
  let stamp = glows.get(color);
  if (!stamp) {
    stamp = document.createElement('canvas');
    stamp.width = GLOW_PX;
    stamp.height = GLOW_PX;
    const g = stamp.getContext('2d');
    if (!g) return;
    const half = GLOW_PX / 2;
    const fade = g.createRadialGradient(half, half, 0, half, half, half);
    fade.addColorStop(0, alpha(color, 1));
    fade.addColorStop(0.4, alpha(color, 0.42));
    fade.addColorStop(1, alpha(color, 0));
    g.fillStyle = fade;
    g.fillRect(0, 0, GLOW_PX, GLOW_PX);
    if (glows.size > 60) glows.clear();
    glows.set(color, stamp);
  }
  const before = ctx.globalAlpha;
  ctx.globalAlpha = before * Math.min(1, a);
  ctx.drawImage(stamp, x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = before;
}

const GEM_TONES = [0.5, 0.05, -0.35, -0.5, -0.25, 0.65];

/** The player's faceted hexagon, with eyes. */
export function gem(
  ctx: Ctx,
  x: number,
  y: number,
  r: number,
  color: string,
  { squash = 1, blink = false, happy = false, tilt = 0 }: { squash?: number; blink?: boolean; happy?: boolean; tilt?: number } = {}
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.scale(1 + (1 - squash) * 0.35, squash);
  const o = hexPoints(r);
  const i = hexPoints(r * 0.6);
  for (let k = 0; k < 6; k++) poly(ctx, [o[k], o[(k + 1) % 6], i[(k + 1) % 6], i[k]], shade(color, GEM_TONES[k]));
  const face = ctx.createLinearGradient(-r * 0.5, -r * 0.5, r * 0.4, r * 0.4);
  face.addColorStop(0, shade(color, 0.28));
  face.addColorStop(0.75, color);
  poly(ctx, i, face);
  ctx.beginPath();
  o.forEach((p, k) => (k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(1, r * 0.035);
  ctx.strokeStyle = shade(color, 0.55);
  ctx.stroke();
  const w = r * 0.15;
  const h = blink ? r * 0.05 : r * 0.3;
  for (const s of [-1, 1]) rr(ctx, s * r * 0.23 - w / 2, -r * 0.06 - h / 2, w, h, w / 2, NIGHT);
  if (happy) {
    ctx.beginPath();
    ctx.arc(0, r * 0.16, r * 0.17, Math.PI * 0.08, Math.PI * 0.92);
    ctx.lineWidth = r * 0.065;
    ctx.lineCap = 'round';
    ctx.strokeStyle = NIGHT;
    ctx.stroke();
  }
  ctx.restore();
}

/** An isometric box standing on the floor at `y`. */
export function cube(ctx: Ctx, x: number, y: number, w: number, color: string, tall = 0.62): void {
  const h = w * 0.28;
  const d = w * tall * 0.75;
  const s = w / 2;
  oval(ctx, x, y + d * 0.62 + w * 0.18, w * 0.6, w * 0.18, 'rgba(0, 0, 0, 0.3)');
  poly(ctx, [{ x: x - s, y: y - d / 2 }, { x, y: y - d / 2 + h }, { x, y: y + d / 2 + h }, { x: x - s, y: y + d / 2 }], color);
  poly(ctx, [{ x: x + s, y: y - d / 2 }, { x, y: y - d / 2 + h }, { x, y: y + d / 2 + h }, { x: x + s, y: y + d / 2 }], shade(color, -0.42));
  poly(ctx, [{ x, y: y - d / 2 - h }, { x: x + s, y: y - d / 2 }, { x, y: y - d / 2 + h }, { x: x - s, y: y - d / 2 }], shade(color, 0.55));
}

/** A glossy rounded brick. */
export function block(ctx: Ctx, x: number, y: number, size: number, color: string): void {
  const w = size - 2;
  const k = size * 0.2;
  rr(ctx, x + 1, y + 1, w, w, k, shade(color, -0.4));
  rr(ctx, x + 1, y + 1, w, w * 0.88, k, vertical(ctx, y, y + size, shade(color, 0.22), color));
  rr(ctx, x + 1 + w * 0.16, y + 1 + w * 0.1, w * 0.68, w * 0.16, w * 0.1, 'rgba(255, 255, 255, 0.5)');
}

/** A glossy capsule, centred. */
export function pill(ctx: Ctx, x: number, y: number, w: number, h: number, color: string): void {
  rr(ctx, x - w / 2, y - h / 2 + h * 0.15, w, h, h / 2, shade(color, -0.45));
  rr(ctx, x - w / 2, y - h / 2, w, h, h / 2, vertical(ctx, y - h / 2, y + h / 2, shade(color, 0.16), color));
  rr(ctx, x - w / 2 + h * 0.35, y - h * 0.4, w - h * 0.7, h * 0.17, h * 0.1, 'rgba(255, 255, 255, 0.45)');
}

/** A burning brick wall with its feet at `y + h`. */
export function wall(ctx: Ctx, x: number, y: number, w: number, h: number, t: number): void {
  const rows = 4;
  const bh = h / rows;
  const bw = w / 3;
  oval(ctx, x + w * 0.52, y + h + bh * 0.1, w * 0.62, bh * 0.45, 'rgba(0, 0, 0, 0.35)');
  glow(ctx, x + w / 2, y - h * 0.1, w * 0.8, '#f97316', 0.45);
  [0.22, 0.5, 0.78].forEach((at, k) => {
    const f = 1 + 0.16 * Math.sin(t * 9 + k * 2);
    const bx = x + w * at;
    const tip = h * 0.52 * f;
    for (const [s, color] of [[1, '#f97316'], [0.72, '#fbbf24'], [0.4, '#fff3c4']] as const) {
      const a = bw * 0.42 * s;
      ctx.beginPath();
      ctx.moveTo(bx - a, y);
      ctx.quadraticCurveTo(bx - a * 1.1, y - tip * s * 0.5, bx + Math.sin(t * 7 + at * 9) * 3, y - tip * s);
      ctx.quadraticCurveTo(bx + a * 1.1, y - tip * s * 0.5, bx + a, y);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    }
  });
  rr(ctx, x, y, w, h, 2, '#9a3412');
  for (let i = 0; i < rows; i++) {
    let k = i;
    for (let bx = x - (i % 2 ? bw / 2 : 0); bx < x + w - 0.5; bx += bw) {
      const a = Math.max(bx, x);
      const b = Math.min(bx + bw, x + w);
      ctx.fillStyle = ['#ea580c', '#f97316', '#fb923c'][k % 3];
      ctx.fillRect(a + 0.8, y + i * bh + 0.8, Math.max(0, b - a - 1.6), bh - 1.6);
      k += 1;
    }
  }
  poly(ctx, [{ x, y }, { x: x - bw * 0.12, y: y - bh * 0.28 }, { x: x + w + bw * 0.12, y: y - bh * 0.28 }, { x: x + w, y }], '#fdba74');
}

export function drone(ctx: Ctx, x: number, y: number, w: number, t: number): void {
  ctx.lineCap = 'round';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(x + s * w * 0.18, y - w * 0.08);
    ctx.lineTo(x + s * w * 0.4, y - w * 0.24);
    ctx.lineWidth = w * 0.05;
    ctx.strokeStyle = '#cbd5e1';
    ctx.stroke();
    const q = w * 0.4 * (0.75 + 0.25 * Math.abs(Math.sin(t * 40)));
    oval(ctx, x + s * w * 0.4, y - w * 0.245, q / 2, w * 0.035, 'rgba(203, 213, 225, 0.75)');
  }
  rr(ctx, x - w * 0.27, y - w * 0.15, w * 0.54, w * 0.32, w * 0.14, vertical(ctx, y - w * 0.15, y + w * 0.17, '#ff5a6a', '#be123c'));
  rr(ctx, x - w * 0.19, y - w * 0.12, w * 0.38, w * 0.05, w * 0.03, 'rgba(255, 255, 255, 0.4)');
  glow(ctx, x, y, w * 0.22, '#ffffff', 0.5);
  oval(ctx, x, y, w * 0.1, w * 0.1, '#ffffff');
  oval(ctx, x, y, w * 0.045, w * 0.045, NIGHT);
}

/** A row of crystal spikes standing on `y`. */
export function spikes(ctx: Ctx, x: number, y: number, w: number, h: number, count = 4): void {
  const step = w / count;
  oval(ctx, x, y, w * 0.58, h * 0.14, 'rgba(0, 0, 0, 0.35)');
  for (let i = 0; i < count; i++) {
    const c = x + (i - (count - 1) / 2) * step;
    poly(ctx, [{ x: c - step / 2, y }, { x: c, y: y - h }, { x: c + step * 0.05, y }], '#fda4af');
    poly(ctx, [{ x: c + step * 0.05, y }, { x: c, y: y - h }, { x: c + step / 2, y }], '#be123c');
  }
}

export function stars(ctx: Ctx, w: number, h: number, t: number, color: string, count = 70): void {
  const before = ctx.globalAlpha;
  ctx.fillStyle = color;
  for (let i = 0; i < count; i++) {
    const r = (0.6 + rnd(i + 50) * 1.3) * Math.max(1, h / 700);
    const y = (rnd(i) * h + t * (6 + 14 * rnd(i + 99))) % h;
    ctx.globalAlpha = before * (0.25 + 0.6 * rnd(i + 20));
    ctx.beginPath();
    ctx.arc(rnd(i + 200) * w, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = before;
}

let skyline: { key: string; canvas: HTMLCanvasElement } | null = null;

/** A lit skyline along the horizon. Windows are many small shapes, so it is painted once per size. */
export function city(ctx: Ctx, w: number, h: number, base: number, world: World, dark: boolean, shift = 0): void {
  glow(ctx, w / 2, base, Math.max(w * 0.46, h * 0.3), world.glow, dark ? 0.5 : 0.4);
  const ratio = Math.min(2, Math.max(1, Math.abs(ctx.getTransform().a)));
  const key = [w, h, base, world.glow, world.top, dark, ratio].map(String).join();
  if (skyline?.key !== key) {
    const c = document.createElement('canvas');
    c.width = Math.ceil((w + 40) * ratio);
    c.height = Math.ceil(base * ratio);
    const g = c.getContext('2d');
    if (!g || !c.width || !c.height) return;
    g.scale(ratio, ratio);
    const unit = Math.min(64, Math.max(34, w / 11));
    const n = Math.ceil(w / unit) + 3;
    const [roof, foot] = dark ? [mix(world.bottom, world.top, 0.3), world.top] : [mix('#b6c7d8', world.glow, 0.28), mix('#e4ecf4', world.glow, 0.14)];
    for (let i = 0; i < n; i++) {
      const x = i * unit - unit / 2;
      const edge = Math.min(1, Math.abs(i - (n - 1) / 2) / ((n - 1) / 2));
      const tall = h * (0.08 + 0.17 * edge + 0.1 * rnd(i + 4));
      const y0 = base - tall;
      g.fillStyle = vertical(g, y0, base, roof, foot);
      g.fillRect(x, y0, unit * 0.94, tall);
      g.fillStyle = shade(roof, dark ? 0.16 : 0.4);
      g.fillRect(x, y0, unit * 0.94, 2);
      let k = i * 40;
      for (let y = y0 + 9; y < base - 10; y += 12) {
        for (let q = 0; q < 2; q++) {
          if (rnd(k) > 0.28) rr(g, x + unit * 0.11 + q * unit * 0.44, y, unit * 0.28, 2.8, 1, rnd(k + 7) > 0.8 ? 'rgba(253, 186, 116, 0.9)' : alpha(dark ? world.glow : '#ffffff', dark ? 0.55 : 0.85));
          k += 1;
        }
      }
    }
    skyline = { key, canvas: c };
  }
  ctx.drawImage(skyline.canvas, -20 - shift, 0, w + 40, base);
}
