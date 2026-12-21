/**
 * Full landscape scenes, one per festival.
 * Detailed parts are painted once into an offscreen layer, so each frame only moves a few things.
 * A tone layer keeps the side that holds the page text calm; moons, kites and fireworks stay on the other side.
 */
import type { FestivalId } from '../utils/festiveCalendar';

export interface SceneOptions {
  width: number;
  height: number;
  phone: boolean;
  light: boolean;
  /** Height of the sticky header; hanging decorations start here. */
  top: number;
  /** Right-to-left page: the text side is on the right. */
  rtl?: boolean;
}

export interface FestiveScene {
  /** CSS background for the colour wash above the page background. */
  wash: string;
  /** Colour that fades in over the scene once the hero has scrolled away. */
  settle: string;
  draw: (t: number) => void;
}

/** These scenes hold no one-way detail, so right-to-left pages simply get a mirror image. */
const MIRRORED: readonly FestivalId[] = ['christmas', 'eidadha', 'diwali', 'thanksgiving'];

type Ctx = CanvasRenderingContext2D;
type Draw = (t: number) => void;
type Stops = Array<[number, string]>;

const TAU = Math.PI * 2;
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)];

export function createFestiveScene(id: FestivalId, ctx: Ctx, o: SceneOptions): FestiveScene {
  const { width: W, phone: PHONE, light: LIGHT, top: NAV } = o;
  const H = Math.max(1, o.height - NAV);
  const mirror = Boolean(o.rtl) && MIRRORED.includes(id);
  const rtl = Boolean(o.rtl) && !mirror;
  /** Text sits on the left (right in Arabic and Urdu); `px` places things for either direction. */
  const px = (k: number) => W * (rtl ? 1 - k : k);
  const U = Math.min(1, W / 1100);
  const many = <T,>(n: number, make: (i: number) => T) => Array.from({ length: Math.round(n * Math.max(0.5, U)) }, (_, i) => make(i));

  /** Paint once offscreen; without canvas support it paints directly each frame. */
  const layer = (paint: (c: Ctx) => void): (() => void) => {
    const canvas = typeof document === 'undefined' ? null : document.createElement('canvas');
    const c = canvas?.getContext?.('2d');
    if (!canvas || !c) return () => { ctx.save(); paint(ctx); ctx.restore(); };
    const ratio = (ctx.canvas?.width || W) / W;
    canvas.width = Math.round(W * ratio);
    canvas.height = Math.round(H * ratio);
    c.scale(ratio, ratio);
    paint(c);
    return () => ctx.drawImage(canvas, 0, 0, W, H);
  };
  const sky = (c: Ctx, stops: Stops) => {
    const g = c.createLinearGradient(0, 0, 0, H);
    for (const [at, color] of stops) g.addColorStop(at, color);
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
  };
  const glow = (c: Ctx, x: number, y: number, r: number, rgb: string, a: number) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rgb},${a})`);
    g.addColorStop(0.4, `rgba(${rgb},${a * 0.35})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  };
  const disc = (c: Ctx, x: number, y: number, r: number) => {
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fill();
  };
  const hills = (c: Ctx, base: number, amp: number, freq: number, phase: number, fill: string) => {
    c.fillStyle = fill;
    c.beginPath();
    c.moveTo(0, H);
    for (let x = 0; x <= W + 6; x += 6) {
      const k = x / W;
      c.lineTo(x, base - (Math.sin(k * freq + phase) * amp + Math.sin(k * freq * 2.3 + phase * 1.7) * amp * 0.4));
    }
    c.lineTo(W, H);
    c.closePath();
    c.fill();
  };
  const crescent = (c: Ctx, x: number, y: number, r: number, rot: number, fill: string | CanvasGradient) => {
    c.save();
    c.translate(x, y);
    c.rotate(rot);
    c.fillStyle = fill;
    c.beginPath();
    c.arc(0, 0, r, Math.PI * 0.2, Math.PI * 1.8);
    c.arc(r * 0.36, 0, r * 0.79, Math.PI * 1.74, Math.PI * 0.26, true);
    c.closePath();
    c.fill();
    c.restore();
  };
  const dome = (c: Ctx, x: number, y: number, r: number) => {
    c.beginPath();
    c.moveTo(x - r, y);
    c.bezierCurveTo(x - r * 1.25, y - r * 0.75, x - r * 0.35, y - r * 1.05, x, y - r * 1.55);
    c.bezierCurveTo(x + r * 0.35, y - r * 1.05, x + r * 1.25, y - r * 0.75, x + r, y);
    c.closePath();
    c.fill();
    c.fillRect(x - 1, y - r * 1.95, 2, r * 0.45);
    disc(c, x, y - r * 1.98, Math.min(2.6, r * 0.3));
  };
  const minaret = (c: Ctx, x: number, y: number, w: number, h: number) => {
    c.fillRect(x - w / 2, y - h, w, h);
    c.fillRect(x - w * 0.85, y - h * 0.62, w * 1.7, 4);
    c.fillRect(x - w * 0.85, y - h, w * 1.7, 4);
    c.fillRect(x - w * 0.32, y - h - 16, w * 0.64, 16);
    dome(c, x, y - h - 14, w * 0.42);
  };
  const archWindow = (c: Ctx, x: number, y: number, w: number, h: number) => {
    c.beginPath();
    c.moveTo(x - w / 2, y);
    c.lineTo(x - w / 2, y - h * 0.6);
    c.quadraticCurveTo(x - w / 2, y - h * 0.85, x, y - h);
    c.quadraticCurveTo(x + w / 2, y - h * 0.85, x + w / 2, y - h * 0.6);
    c.lineTo(x + w / 2, y);
    c.closePath();
    c.fill();
  };
  const stars = (n: number, maxY: number): Draw => {
    if (LIGHT) return () => {};
    const all = many(n, () => ({ x: rand(0, W), y: rand(0, maxY), r: rand(0.4, 1.5), p: rand(0, 6) }));
    return (t) => {
      ctx.fillStyle = '#fff';
      for (const s of all) {
        ctx.globalAlpha = 0.25 + 0.25 * (Math.sin(t / 900 + s.p) + 1);
        disc(ctx, s.x, s.y, s.r);
      }
      ctx.globalAlpha = 1;
    };
  };

  const base = LIGHT ? '248,250,252' : '6,8,13';
  const tone = ctx.createLinearGradient(px(0), 0, px(1), 0);
  const strong = LIGHT ? 0.62 : W < 1024 ? 0.76 : 0.7;
  tone.addColorStop(0, `rgba(${base},${strong})`);
  tone.addColorStop(0.58, `rgba(${base},${PHONE ? strong : strong - 0.06})`);
  tone.addColorStop(1, `rgba(${base},${PHONE ? strong : LIGHT ? 0.48 : 0.14})`);
  /** 1 on the free side, falling to 0.15 over the text. */
  const clear = (x: number) => {
    const k = rtl ? 1 - x / W : x / W;
    return PHONE ? 0.45 : Math.min(1, Math.max(0.15, (k - 0.5) / 0.14));
  };
  const quieten = () => {
    ctx.fillStyle = tone;
    ctx.fillRect(0, 0, W, H);
  };

  /** Where a moon is clear of the greeting, the name, the job title and the photo. */
  const moon = { x: px(PHONE ? 0.87 : W < 1024 ? 0.9 : 0.62), y: PHONE ? H * 0.12 : Math.max(96, H * 0.17), r: PHONE ? 24 : 46 };

  /* ---------- New Year: skyline, fireworks, reflections ---------- */
  function newyear(): [Stops, Draw] {
    const stops: Stops = LIGHT
      ? [[0, '#dbe4ff'], [0.6, '#f3e8ff'], [0.84, '#ffe9d6'], [1, '#dfe7fb']]
      : [[0, '#04060f'], [0.6, '#0d1330'], [0.84, '#2a1a3f'], [1, '#0a0d1c']];
    const water = H * 0.84;
    const back = layer((c) => sky(c, stops));
    const city = layer((c) => {
      const rows: Array<[string, number, boolean]> = [[LIGHT ? '#cdd8f6' : '#101a33', 0.3, false], [LIGHT ? '#aebde8' : '#070c1a', 0.22, true]];
      for (const [color, tallest, lit] of rows) {
        for (let x = -10; x < W; ) {
          const w = rand(28, 70), h = rand(0.07, tallest) * H;
          c.fillStyle = color;
          c.fillRect(x, water - h, w, h);
          if (Math.random() > 0.7) c.fillRect(x + w / 2 - 1, water - h - 22, 2, 22);
          if (lit) {
            for (let wy = water - h + 7; wy < water - 5; wy += 9) {
              for (let wx = x + 5; wx < x + w - 5; wx += 8) {
                if (Math.random() < 0.55) continue;
                c.fillStyle = LIGHT ? pick(['rgba(255,255,255,.75)', 'rgba(254,243,199,.9)']) : pick(['rgba(253,230,138,.85)', 'rgba(254,243,199,.6)', 'rgba(147,197,253,.6)']);
                c.fillRect(wx, wy, 3, 4);
              }
            }
          }
          x += w + (lit ? rand(0, 8) : 0);
        }
      }
    });
    const twinkle = stars(80, H * 0.5);
    const colors = LIGHT
      ? [['202,138,4', '234,179,8'], ['219,39,119', '236,72,153'], ['13,148,136', '20,184,166'], ['79,70,229', '99,102,241'], ['234,88,12', '249,115,22']]
      : [['255,214,102', '255,247,214'], ['244,114,182', '255,228,240'], ['94,234,212', '224,255,250'], ['129,140,248', '224,231,255'], ['251,146,60', '255,237,213']];
    interface Spark { vx: number; vy: number; x: number; y: number; life: number; fade: number; color: string[]; tail: number; trail: number[] }
    const rockets: Array<{ x: number; y: number; to: number; color: string[] }> = [];
    let sparks: Spark[] = [];
    let flash: { x: number; y: number; rgb: string; a: number } | null = null;
    let next = 0, count = 0;
    const size = PHONE ? 0.85 : Math.max(1.15, Math.min(1.7, H / 560));
    const burst = (x: number, y: number, color: string[]) => {
      const willow = count % 3 === 0;
      for (let i = 0; i < (PHONE ? 70 : 140) && sparks.length < (PHONE ? 260 : 620); i++) {
        const a = rand(0, TAU), v = (willow ? rand(1.2, 3.6) : 3.6 * Math.sqrt(rand(0.35, 1))) * size;
        sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, fade: willow ? 0.0085 : 0.0115, color: willow ? colors[0] : color, tail: willow ? 9 : 6, trail: [] });
      }
      flash = { x, y, rgb: color[0], a: 1 };
    };
    const fireworks = (t: number, soften: boolean) => {
      ctx.globalCompositeOperation = LIGHT ? 'source-over' : 'lighter';
      for (const r of rockets) {
        const g = ctx.createLinearGradient(0, r.y, 0, r.y + 46);
        g.addColorStop(0, LIGHT ? 'rgba(234,88,12,.8)' : 'rgba(255,237,213,.95)');
        g.addColorStop(1, 'rgba(251,146,60,0)');
        ctx.fillStyle = g;
        ctx.fillRect(r.x - 1, r.y, 2, 46);
      }
      ctx.lineWidth = PHONE ? 1.6 : 2.2;
      for (const s of sparks) {
        if (s.trail.length < 4) continue;
        const a = s.life < 0.35 ? s.life * (1.6 + Math.sin(t / 28 + s.vx * 40)) : s.life;
        ctx.strokeStyle = `rgba(${s.life > 0.7 ? s.color[1] : s.color[0]},${Math.min(1, Math.max(0, a)) * (soften ? clear(s.x) : 1)})`;
        ctx.beginPath();
        ctx.moveTo(s.trail[0], s.trail[1]);
        for (let i = 2; i < s.trail.length; i += 2) ctx.lineTo(s.trail[i], s.trail[i + 1]);
        ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';
    };
    burst(px(PHONE ? 0.84 : 0.68), H * 0.2, colors[1]);
    return [stops, (t) => {
      back();
      twinkle(t);
      if (t >= next) {
        count += 1;
        rockets.push({ x: px(PHONE ? rand(0.08, 0.92) : rand(0.6, 0.97)), y: water, to: H * rand(0.1, PHONE ? 0.3 : 0.34), color: colors[count % colors.length] });
        next = t + (PHONE ? rand(700, 1200) : rand(380, 760));
      }
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.y += (r.to - r.y) * 0.035 - 1.4;
        if (r.y <= r.to + 4) { burst(r.x, r.y, r.color); rockets.splice(i, 1); }
      }
      for (const s of sparks) {
        s.trail.push(s.x, s.y);
        if (s.trail.length > s.tail * 2) s.trail.splice(0, 2);
        s.x += s.vx;
        s.y += s.vy;
        s.vx *= 0.975;
        s.vy = s.vy * 0.975 + 0.03;
        s.life -= s.fade;
      }
      sparks = sparks.filter((s) => s.life > 0);
      city();
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, water, W, H - water);
      ctx.clip();
      ctx.fillStyle = LIGHT ? '#d3def7' : '#080c1b';
      ctx.fillRect(0, water, W, H);
      ctx.translate(0, water * 1.32);
      ctx.scale(1, -0.32);
      ctx.globalAlpha = 0.5;
      fireworks(t, false);
      city();
      ctx.restore();
      quieten();
      // Over the tone layer, so the bursts stay bright.
      if (flash) {
        glow(ctx, flash.x, flash.y, H * 0.45, flash.rgb, (LIGHT ? 0.12 : 0.26) * flash.a);
        flash.a *= 0.93;
      }
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W, water - H * 0.06);
      ctx.clip();
      fireworks(t, true);
      ctx.restore();
    }];
  }

  /* ---------- Sankranti: sunrise, kites, village, paddy ---------- */
  function sankranti(): [Stops, Draw] {
    const stops: Stops = LIGHT
      ? [[0, '#cfe6fb'], [0.45, '#fdebd3'], [0.75, '#fdd9a0'], [1, '#f7d08a']]
      : [[0, '#13224d'], [0.35, '#512c58'], [0.62, '#8a3d2c'], [0.8, '#a0622b'], [1, '#a0622b']];
    const sun = { x: px(PHONE ? 0.5 : 0.68), y: H * 0.68 };
    const back = layer((c) => {
      sky(c, stops);
      glow(c, sun.x, sun.y, H * 0.7, LIGHT ? '255,214,120' : '255,220,140', 0.8);
      c.fillStyle = LIGHT ? '#ffe08a' : '#ffb03b';
      disc(c, sun.x, sun.y, PHONE ? 30 : 46);
      hills(c, H * 0.78, 16, 6, 2, LIGHT ? '#e3b98c' : '#75402f');
      hills(c, H * 0.83, 10, 5, 0.4, LIGHT ? '#c9b479' : '#473722');
      const hx = px(PHONE ? 0.74 : 0.84), hy = H * 0.865;
      for (const [d, s] of [[0, 1], [-92, 0.72], [86, 0.62]]) {
        const x = hx + d * Math.max(0.6, U);
        c.fillStyle = LIGHT ? '#b5703f' : '#7c3f20';
        c.fillRect(x - 34 * s, hy - 30 * s, 68 * s, 34 * s);
        c.fillStyle = '#e8c27a';
        c.beginPath();
        c.moveTo(x - 48 * s, hy - 26 * s);
        c.quadraticCurveTo(x, hy - 92 * s, x + 48 * s, hy - 26 * s);
        c.fill();
        c.strokeStyle = 'rgba(120,70,20,.4)';
        for (let i = -4; i < 5; i++) {
          c.beginPath();
          c.moveTo(x, hy - 60 * s);
          c.lineTo(x + i * 11 * s, hy - 27 * s);
          c.stroke();
        }
        c.fillStyle = '#2a1208';
        c.fillRect(x - 8 * s, hy - 22 * s, 16 * s, 26 * s);
      }
      hills(c, H * 0.895, 7, 5, 4, LIGHT ? '#ccd39a' : '#3d4a1c');
    });
    const paddy = many(300, () => ({ x: rand(0, W), h: rand(34, 78), z: Math.random(), p: rand(0, 6) })).sort((a, b) => a.z - b.z);
    const green = LIGHT ? ['#b3c67a', '#c0d084', '#d0d18c'] : ['#4d6b1c', '#6f8f22', '#a3a62a'];
    const pairs = [['#e11d48', '#fde047'], ['#0ea5e9', '#fff7ed'], ['#16a34a', '#fb923c'], ['#7c3aed', '#f9a8d4'], ['#f97316', '#1d4ed8'], ['#facc15', '#be123c'], ['#14b8a6', '#fef08a']];
    // The gaps in the page: right of the name, beside and under the photo, the far corner.
    const spots = PHONE
      ? [[0.12, 0.13, 0.95], [0.89, 0.12, 1], [0.1, 0.29, 0.65], [0.9, 0.31, 0.7]]
      : [[0.6, 0.13, 0.95], [0.69, 0.22, 1.5], [0.67, 0.52, 1.05], [0.72, 0.72, 0.75], [0.96, 0.12, 1.05], [0.84, 0.09, 0.8]].filter(([, y]) => W >= 1024 || y < 0.5);
    const kites = spots.map(([x, y, s], i) => ({ x: px(x), y: y * H, s, c: pairs[i], p: i * 1.9 }));
    return [stops, (t) => {
      back();
      for (const b of paddy) {
        const sway = Math.sin(t / 900 + b.x / 120) * 10 + Math.sin(t / 400 + b.p) * 2, y = H + 4 - (1 - b.z) * 26;
        ctx.strokeStyle = green[Math.floor(b.z * 2.99)];
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(b.x, y);
        ctx.quadraticCurveTo(b.x + sway * 0.2, y - b.h * 0.6, b.x + sway + 8, y - b.h * 0.92);
        ctx.stroke();
        ctx.fillStyle = LIGHT ? (b.z > 0.5 ? '#f6dc94' : '#ead08a') : b.z > 0.5 ? '#f5c542' : '#c99a2c';
        for (let i = 0; i < 4; i++) {
          ctx.beginPath();
          ctx.ellipse(b.x + sway + 5 + i * 2.3, y - b.h * 0.95 + i * 3.2, 1.7, 3.4, -0.5, 0, TAU);
          ctx.fill();
        }
      }
      quieten();
      for (const k of kites) {
        const x = k.x + Math.sin(t / 1900 + k.p) * 16 * k.s, y = k.y + Math.sin(t / 1300 + k.p * 2) * 12 * k.s;
        ctx.strokeStyle = LIGHT ? 'rgba(120,70,20,.3)' : 'rgba(255,245,220,.25)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y + 6);
        ctx.quadraticCurveTo(x + (rtl ? -20 : 20), H * 0.6, px(PHONE ? 0.8 : 0.86), H * 0.86);
        ctx.stroke();
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.sin(t / 1100 + k.p) * 0.28);
        ctx.scale(k.s, k.s);
        ctx.globalAlpha = 0.92;
        ctx.fillStyle = k.c[0];
        ctx.beginPath();
        ctx.moveTo(0, -30);
        ctx.quadraticCurveTo(14, -14, 27, 0);
        ctx.lineTo(0, 32);
        ctx.lineTo(-27, 0);
        ctx.quadraticCurveTo(-14, -14, 0, -30);
        ctx.fill();
        ctx.fillStyle = k.c[1];
        ctx.beginPath();
        ctx.moveTo(0, -30);
        ctx.quadraticCurveTo(14, -14, 27, 0);
        ctx.lineTo(0, 0);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(0, 32);
        ctx.lineTo(-27, 0);
        ctx.lineTo(0, 0);
        ctx.fill();
        ctx.fillStyle = k.c[0];
        disc(ctx, 0, 0, 6);
        ctx.strokeStyle = 'rgba(40,15,5,.6)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(0, -30);
        ctx.lineTo(0, 32);
        ctx.moveTo(-27, 0);
        ctx.quadraticCurveTo(0, -24, 27, 0);
        ctx.stroke();
        ctx.strokeStyle = k.c[1];
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (let i = 0; i < 18; i++) ctx.lineTo(Math.sin(i / 2.2 - t / 190 + k.p) * (2 + i * 0.5), 32 + i * 4);
        ctx.stroke();
        ctx.restore();
      }
    }];
  }

  /* ---------- Eid al-Fitr: crescent, star, swinging lanterns ---------- */
  function eidfitr(): [Stops, Draw] {
    const stops: Stops = LIGHT
      ? [[0, '#d5f1ea'], [0.6, '#eef9f1'], [1, '#fdf3d7']]
      : [[0, '#031b22'], [0.6, '#06333a'], [1, '#0d4a47']];
    const near = LIGHT ? '#a9d5cb' : '#04232a';
    const back = layer((c) => {
      sky(c, stops);
      c.strokeStyle = LIGHT ? 'rgba(13,148,136,.13)' : 'rgba(94,234,212,.075)';
      c.lineWidth = 1.2;
      const s = 74;
      for (let y = 0; y < H + s; y += s) {
        for (let x = 0; x < W + s; x += s) {
          for (const turn of [0, Math.PI / 4]) {
            c.save();
            c.translate(x, y);
            c.rotate(turn);
            c.strokeRect(-s * 0.36, -s * 0.36, s * 0.72, s * 0.72);
            c.restore();
          }
        }
      }
      hills(c, H * 0.93, 8, 5, 1, LIGHT ? '#b5dcd1' : '#05282d');
      for (const [k, r, h] of [[0.1, 34, 50], [0.19, 22, 34], [0.03, 20, 30], [0.5, 26, 38], [0.58, 18, 28], [0.9, 30, 46], [0.82, 20, 32]]) {
        c.fillStyle = near;
        c.fillRect(W * k - r * 1.1, H * 0.95 - h, r * 2.2, h + 20);
        dome(c, W * k, H * 0.95 - h + 1, r * 0.95);
        c.fillStyle = LIGHT ? 'rgba(255,251,225,.95)' : 'rgba(253,224,71,.75)';
        for (const d of [-0.55, 0, 0.55]) archWindow(c, W * k + d * r, H * 0.95 - 4, r * 0.28, h * 0.5);
      }
      c.fillStyle = near;
      for (const k of [0.145, 0.055, 0.54, 0.86]) minaret(c, W * k, H * 0.96, 11, H * 0.17);
      c.fillRect(0, H * 0.95, W, H);
    });
    const { x: mx, y: my, r: mr } = moon;
    const gold = layer((c) => {
      glow(c, mx, my, mr * 4, LIGHT ? '250,204,21' : '253,230,138', 0.3);
      const g = c.createLinearGradient(mx - mr, my - mr, mx + mr, my + mr);
      g.addColorStop(0, LIGHT ? '#fcd34d' : '#fffbeb');
      g.addColorStop(0.6, LIGHT ? '#eab308' : '#fcd34d');
      g.addColorStop(1, '#b45309');
      crescent(c, mx, my, mr, -0.45, g);
    });
    const twinkle = stars(110, H * 0.75);
    // Lanterns hang from the header in the gaps, short enough to stay above the job title.
    const hang = PHONE ? [[0.07, 60, 0.75], [0.17, 20, 0.5], [0.95, 170, 0.6]] : [[0.475, 26, 0.75], [0.54, 70, 0.9], [0.71, 66, 1], [0.765, 18, 0.7], [0.93, 14, 0.75], [0.982, 120, 1.1]];
    const tints = ['251,191,36', '45,212,191', '244,114,182', '251,146,60'];
    const lanterns = hang.map(([k, l, s], i) => ({ x: px(k), l: W < 1024 && !PHONE ? l * 0.4 : l, s, p: i * 1.3, rgb: tints[i % 4] }));
    return [stops, (t) => {
      back();
      twinkle(t);
      quieten();
      gold();
      const sx = mx + mr * 0.62, sy = my - mr * 0.08, k = mr / 84;
      glow(ctx, sx, sy, 40 * k, LIGHT ? '234,179,8' : '255,251,235', 0.5 + Math.sin(t / 800) * 0.15);
      ctx.fillStyle = LIGHT ? '#ca8a04' : '#fffbeb';
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU - Math.PI / 2, r = (i % 2 ? 7 : 16) * k;
        ctx.lineTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      for (const l of lanterns) {
        const flicker = 0.85 + Math.sin(t / 160 + l.p) * 0.08;
        ctx.save();
        ctx.translate(l.x, 0);
        ctx.rotate(Math.sin(t / 1300 + l.p) * 0.055);
        ctx.strokeStyle = LIGHT ? 'rgba(146,64,14,.55)' : 'rgba(253,230,138,.65)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, l.l);
        ctx.stroke();
        ctx.translate(0, l.l);
        ctx.scale(l.s, l.s);
        glow(ctx, 0, 44, 96, l.rgb, (LIGHT ? 0.28 : 0.42) * flicker);
        const metal = ctx.createLinearGradient(-20, 0, 20, 0);
        metal.addColorStop(0, '#92400e');
        metal.addColorStop(0.4, '#fde68a');
        metal.addColorStop(1, '#a16207');
        ctx.fillStyle = metal;
        disc(ctx, 0, 4, 4);
        ctx.beginPath();
        ctx.moveTo(-18, 24);
        ctx.quadraticCurveTo(-14, 12, 0, 7);
        ctx.quadraticCurveTo(14, 12, 18, 24);
        ctx.closePath();
        ctx.fill();
        ctx.fillRect(-20, 24, 40, 4);
        ctx.fillRect(-17, 66, 34, 4);
        ctx.beginPath();
        ctx.moveTo(-12, 70);
        ctx.lineTo(12, 70);
        ctx.lineTo(0, 82);
        ctx.fill();
        ctx.fillStyle = `rgba(${l.rgb},${0.85 * flicker})`;
        ctx.beginPath();
        ctx.moveTo(-18, 28);
        ctx.lineTo(18, 28);
        ctx.lineTo(15, 66);
        ctx.lineTo(-15, 66);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,251,235,.8)';
        for (const x of [-9.5, 0, 9.5]) archWindow(ctx, x, 61, 6.5, 27);
        ctx.strokeStyle = '#92400e';
        ctx.lineWidth = 1.6;
        for (const x of [-18, -5, 5, 18]) {
          ctx.beginPath();
          ctx.moveTo(x, 28);
          ctx.lineTo(x * 0.84, 66);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.moveTo(0, 82);
        ctx.lineTo(0, 98);
        ctx.stroke();
        ctx.restore();
      }
    }];
  }

  /* ---------- Islamic New Year: crescent over still water ---------- */
  function muharram(): [Stops, Draw] {
    const stops: Stops = LIGHT
      ? [[0, '#cfe0f5'], [0.5, '#e4eefa'], [0.72, '#f7fafd'], [1, '#d9e6f5']]
      : [[0, '#050a1a'], [0.5, '#101f3f'], [0.72, '#34507a'], [1, '#101f3f']];
    const shore = H * 0.72;
    const { x: mx, y: my, r: mr } = moon;
    const back = layer((c) => {
      sky(c, stops);
      hills(c, shore - 8, 26, 7, 1.2, LIGHT ? '#b9cde6' : '#1b315a');
      hills(c, shore - 2, 15, 9, 3.4, LIGHT ? '#a3bcda' : '#122344');
      const g = c.createLinearGradient(0, shore, 0, H);
      g.addColorStop(0, LIGHT ? '#c8dbf0' : '#29456f');
      g.addColorStop(1, LIGHT ? '#a9c3e0' : '#070d1e');
      c.fillStyle = g;
      c.fillRect(0, shore, W, H);
      // A small mosque on the bank, on the side away from the text.
      const x = px(PHONE ? 0.84 : 0.9), y = H * 0.885;
      c.fillStyle = LIGHT ? '#7f9cc0' : '#060b18';
      c.beginPath();
      c.ellipse(x, H + 8, W * (PHONE ? 0.4 : 0.22), H * 0.14, 0, 0, TAU);
      c.fill();
      c.fillRect(x - 30, y - 34, 60, 40);
      dome(c, x, y - 33, 24);
      minaret(c, x + 46, y + 8, 9, 100);
      c.fillStyle = LIGHT ? 'rgba(255,252,235,.95)' : 'rgba(254,240,200,.85)';
      for (const d of [-16, 0, 16]) archWindow(c, x + d, y - 2, 7, 19);
    });
    const silver = layer((c) => {
      glow(c, mx, my, mr * 5, LIGHT ? '255,255,255' : '191,219,254', LIGHT ? 0.8 : 0.28);
      crescent(c, mx, my, mr, 0.5 + Math.PI, LIGHT ? '#7590b5' : '#f8fafc');
    });
    const twinkle = stars(170, shore * 0.85);
    const clouds = many(6, () => ({ x: rand(0, W), y: rand(H * 0.1, H * 0.62), w: rand(140, 320), v: rand(0.06, 0.16) }));
    let trail = { x: 0, y: 0, life: 0 };
    let nextTrail = 900;
    return [stops, (t) => {
      back();
      twinkle(t);
      for (const k of clouds) {
        k.x += k.v;
        if (k.x - k.w > W) k.x = -k.w;
        // A soft cloud: a round glow squashed flat.
        ctx.save();
        ctx.translate(k.x, k.y);
        ctx.scale(1, 0.12);
        glow(ctx, 0, 0, k.w, LIGHT ? '255,255,255' : '219,234,254', LIGHT ? 0.7 : 0.22);
        ctx.restore();
      }
      for (let y = shore + 4; y < H; y += 5) {
        const k = (y - shore) / (H - shore), w = mr * (0.6 + k * 2.3) * (0.7 + Math.sin(t / 380 + y * 1.7) * 0.3);
        ctx.fillStyle = `rgba(${LIGHT ? '255,255,255' : '226,240,255'},${(LIGHT ? 0.85 : 0.6) * (1 - k * 0.75)})`;
        ctx.fillRect(mx - w / 2 + Math.sin(t / 620 + y * 0.6) * 7, y, w, 1.8);
        ctx.fillStyle = LIGHT ? 'rgba(255,255,255,.22)' : 'rgba(147,180,225,.07)';
        ctx.fillRect(Math.sin(t / 900 + y) * 40 - 40, y + 2, W + 80, 1);
      }
      quieten();
      silver();
      if (LIGHT) return;
      if (t > nextTrail) {
        trail = { x: px(rand(0.55, 0.8)), y: rand(20, H * 0.12), life: 1 };
        nextTrail = t + 6200;
      }
      if (trail.life > 0) {
        const g = ctx.createLinearGradient(trail.x, trail.y, trail.x - 90, trail.y - 34);
        g.addColorStop(0, `rgba(255,255,255,${trail.life * 0.8})`);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.strokeStyle = g;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(trail.x, trail.y);
        ctx.lineTo(trail.x - 90, trail.y - 34);
        ctx.stroke();
        trail.x += 9;
        trail.y += 3.4;
        trail.life = Math.max(0, trail.life - 0.02);
      }
    }];
  }

  /** Tablets keep the desktop hero, only tighter: decorations stay on the photo side, a little smaller. */
  const TABLET = !PHONE && W < 1024;
  /** Dims bright details that end up behind the number cards at the foot of the hero. */
  const overCards = (x: number, y: number) => (y > H * 0.6 && x < W * 0.93 ? 0.4 : 1);
  const starPath = (c: Ctx, r: number, points = 5, inset = 0.42) => {
    c.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const a = (i / (points * 2)) * TAU - Math.PI / 2, q = i % 2 ? r * inset : r;
      c.lineTo(Math.cos(a) * q, Math.sin(a) * q);
    }
    c.closePath();
  };

  /* ---------- Christmas: ice crystals, icicles, light snow ---------- */
  function christmas(): [Stops, Draw] {
    const stops: Stops = LIGHT
      ? [[0, '#d3e9fb'], [0.55, '#eaf5ff'], [1, '#cfe5f7']]
      : [[0, '#06142b'], [0.55, '#0d2c50'], [1, '#1d4a73']];
    const back = layer((c) => {
      sky(c, stops);
      glow(c, W * 0.8, H * 0.35, H * 0.95, LIGHT ? '255,255,255' : '125,211,252', LIGHT ? 0.7 : 0.3);
      hills(c, H * 0.95, 14, 5, 1, LIGHT ? '#ffffff' : '#a9cbe4');
    });
    const ice = LIGHT ? '#3d96cf' : '#eaf6ff';
    const halo = LIGHT ? '125,190,235' : '125,211,252';
    const branches: Array<Array<[number, number]>> = [
      [[0.36, 0.2], [0.56, 0.3], [0.76, 0.2]],
      [[0.5, 0.36], [0.78, 0.17]],
      [[0.3, 0.13], [0.45, 0.2], [0.6, 0.25], [0.75, 0.18], [0.88, 0.1]],
    ];
    const crystal = (c: Ctx, R: number, kind: number) => {
      c.strokeStyle = ice;
      c.fillStyle = LIGHT ? 'rgba(125,190,235,.35)' : 'rgba(186,230,253,.28)';
      c.lineCap = 'round';
      c.shadowColor = `rgb(${halo})`;
      c.shadowBlur = R * 0.35;
      for (let i = 0; i < 6; i++) {
        c.save();
        c.rotate((i / 6) * TAU);
        c.lineWidth = Math.max(1, R / 17);
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(0, -R);
        for (const [k, l] of branches[kind]) {
          for (const d of [-1, 1]) {
            c.moveTo(0, -R * k);
            c.lineTo(d * R * l * 0.87, -R * (k + l * 0.5));
          }
        }
        c.stroke();
        if (kind !== 2) {
          c.lineWidth = Math.max(0.7, R / 30);
          c.beginPath();
          c.moveTo(0, -R * 0.14);
          c.lineTo(R * 0.1, -R * 0.26);
          c.lineTo(0, -R * 0.4);
          c.lineTo(-R * 0.1, -R * 0.26);
          c.closePath();
          c.fill();
          c.stroke();
        }
        c.restore();
      }
      c.beginPath();
      for (let i = 0; i < 6; i++) c.lineTo(Math.cos((i / 6) * TAU) * R * 0.17, Math.sin((i / 6) * TAU) * R * 0.17);
      c.closePath();
      c.stroke();
    };
    const ART = 48, BOX = 120;
    const art = branches.map((_, kind) => {
      const canvas = typeof document === 'undefined' ? null : document.createElement('canvas');
      const c = canvas?.getContext?.('2d');
      if (!canvas || !c) return null;
      canvas.width = canvas.height = BOX * 2;
      c.scale(2, 2);
      c.translate(BOX / 2, BOX / 2);
      crystal(c, ART, kind);
      return canvas;
    });
    const stamp = (kind: number, x: number, y: number, r: number, rot: number, a: number) => {
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(x, y);
      ctx.rotate(rot);
      const image = art[kind], size = (BOX * r) / ART;
      if (image) ctx.drawImage(image, -size / 2, -size / 2, size, size);
      else crystal(ctx, r, kind);
      ctx.restore();
    };
    const spots = PHONE
      ? [[0.1, 0.1, 24], [0.9, 0.09, 28], [0.92, 0.3, 17]]
      : [[0.53, 0.14, 24], [0.625, 0.17, 46], [0.7, 0.07, 20], [0.69, 0.62, 34], [0.965, 0.1, 40], [0.62, 0.72, 18], [0.97, 0.8, 26]];
    const large = spots.filter(([x]) => !TABLET || x > 0.62).map(([x, y, r], i) => ({ x: x * W, y: y * H, r: TABLET ? r * 0.75 : r, i, p: i * 1.7 }));
    const small = many(34, (i) => ({ x: rand(0, W), y: rand(0, H), r: rand(6, 15), kind: i % 3, v: rand(0.35, 0.9), p: rand(0, 6) }));
    const snow = many(170, () => ({ x: rand(0, W), y: rand(0, H), d: Math.random() ** 1.6, p: rand(0, 6) }));
    const edge = (x: number) => 7 + Math.sin(x / 47) * 3 + Math.sin(x / 19 + 1) * 1.8 + Math.sin(x / 130) * 4;
    const icicles = layer((c) => {
      for (let x = 6; x < W; x += rand(9, 26)) {
        const length = rand(8, 34), w = rand(2, 4.6), y = edge(x) - 2;
        const g = c.createLinearGradient(0, y, 0, y + length);
        g.addColorStop(0, LIGHT ? 'rgba(150,203,238,.95)' : 'rgba(224,242,254,.95)');
        g.addColorStop(1, LIGHT ? 'rgba(96,170,220,.25)' : 'rgba(125,211,252,.15)');
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(x - w, y);
        c.quadraticCurveTo(x - w * 0.3, y + length * 0.5, x, y + length);
        c.quadraticCurveTo(x + w * 0.3, y + length * 0.5, x + w, y);
        c.fill();
      }
      const g = c.createLinearGradient(0, 0, 0, 15);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(1, LIGHT ? '#a9d3ef' : '#bfdcf2');
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(0, 0);
      for (let x = 0; x <= W + 4; x += 4) c.lineTo(x, edge(x));
      c.lineTo(W, 0);
      c.fill();
    });
    const twinkle = stars(90, H * 0.55);
    return [stops, (t) => {
      back();
      twinkle(t);
      quieten();
      for (const b of large) {
        const x = b.x + Math.sin(t / 2600 + b.p) * 7, y = b.y + Math.sin(t / 1900 + b.p) * 9;
        const a = overCards(x, y);
        glow(ctx, x, y, b.r * 1.9, halo, 0.28 * a);
        stamp(b.i % 3, x, y, b.r, (t / 9000) * (b.i % 2 ? 1 : -1) + b.p, 0.95 * a);
      }
      for (const f of small) {
        f.y += f.v;
        f.x += Math.sin(t / 1300 + f.p) * 0.5 + 0.06;
        if (f.y > H + 20) { f.y = -20; f.x = rand(0, W); }
        if (f.x > W + 20) f.x = -20;
        stamp(f.kind, f.x, f.y, f.r, t / 2600 + f.p, clear(f.x) * overCards(f.x, f.y) * (LIGHT ? 0.7 : 0.85));
      }
      ctx.fillStyle = LIGHT ? '#6fb4e0' : '#fff';
      for (const f of snow) {
        f.y += 0.4 + f.d * 1.5;
        f.x += Math.sin(t / 1400 + f.p) * 0.35 + 0.15 * (0.3 + f.d);
        if (f.y > H) { f.y = -6; f.x = rand(-40, W); }
        if (f.x > W) f.x = 0;
        ctx.globalAlpha = (0.3 + f.d * 0.65) * Math.max(0.35, clear(f.x) * overCards(f.x, f.y));
        disc(ctx, f.x, f.y, 0.8 + f.d * 2);
      }
      ctx.globalAlpha = 1;
      icicles();
    }];
  }

  /* ---------- Eid al-Adha: emerald night, gold stars and crescents ---------- */
  function eidadha(): [Stops, Draw] {
    const stops: Stops = LIGHT
      ? [[0, '#d3f1e2'], [0.55, '#ecf9f1'], [1, '#d2ece8']]
      : [[0, '#03211a'], [0.55, '#064e3b'], [1, '#0b3b4a']];
    const back = layer((c) => {
      sky(c, stops);
      glow(c, W * 0.8, H * 0.4, H, LIGHT ? '110,231,183' : '16,185,129', 0.32);
      c.translate(W * (PHONE ? 0.5 : 0.82), H * (PHONE ? 0.22 : TABLET ? 0.3 : 0.46));
      c.strokeStyle = LIGHT ? 'rgba(161,98,7,.28)' : 'rgba(252,211,77,.22)';
      c.lineWidth = 1.2;
      // Eight-point lattice: squares turned in steps of 22.5 degrees.
      for (const r of [90, 150, 215, 285, 360, 440]) {
        for (let i = 0; i < 4; i++) {
          c.save();
          c.rotate((i * Math.PI) / 8);
          c.strokeRect(-r * 0.72, -r * 0.72, r * 1.44, r * 1.44);
          c.restore();
        }
      }
    });
    const spots: Array<[number, number, number, boolean]> = PHONE
      ? [[0.07, 88, 0.75, false], [0.17, 40, 0.42, true], [0.86, 42, 0.45, false], [0.94, 112, 0.7, true]]
      : [[0.475, 30, 0.6, true], [0.54, 74, 0.8, false], [0.625, 44, 1.25, true], [0.69, 122, 0.7, false], [0.755, 26, 0.65, true], [0.925, 24, 0.7, false], [0.98, 98, 1, true]];
    const ornaments = spots.filter(([x]) => !TABLET || x > 0.6).map(([x, drop, size, star], i) => ({ x: x * W, drop, size: TABLET ? size * 0.75 : size, star, p: i * 1.4 }));
    const gold = ctx.createLinearGradient(-26, -26, 26, 26);
    gold.addColorStop(0, LIGHT ? '#fcd34d' : '#fffbeb');
    gold.addColorStop(0.45, LIGHT ? '#d99a1c' : '#fbbf24');
    gold.addColorStop(1, '#92400e');
    const dust = many(90, () => ({ x: rand(0, W), y: rand(0, H), v: rand(0.2, 0.6), p: rand(0, 6) }));
    const twinkle = stars(120, H);
    return [stops, (t) => {
      back();
      twinkle(t);
      quieten();
      for (const o of ornaments) {
        ctx.save();
        ctx.translate(o.x, 0);
        ctx.rotate(Math.sin(t / 1500 + o.p) * 0.05);
        ctx.strokeStyle = LIGHT ? 'rgba(161,98,7,.65)' : 'rgba(252,211,77,.6)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, o.drop);
        ctx.stroke();
        ctx.translate(0, o.drop);
        ctx.scale(o.size, o.size);
        ctx.translate(0, 30);
        glow(ctx, 0, 0, 84, LIGHT ? '250,204,21' : '252,211,77', 0.36 + Math.sin(t / 800 + o.p) * 0.1);
        ctx.scale(0.8 + Math.cos(t / 1600 + o.p) * 0.2, 1);
        ctx.fillStyle = gold;
        if (o.star) {
          starPath(ctx, 30, 8, 0.72);
          ctx.fill();
          ctx.fillStyle = LIGHT ? '#047857' : '#065f46';
          starPath(ctx, 21, 8, 0.72);
          ctx.fill();
          ctx.strokeStyle = '#fde68a';
          ctx.lineWidth = 1.3;
          ctx.stroke();
          ctx.fillStyle = gold;
          starPath(ctx, 12, 8, 0.6);
          ctx.fill();
        } else {
          crescent(ctx, 0, 0, 28, -0.45, gold);
          ctx.translate(11, 0);
          ctx.fillStyle = LIGHT ? '#d99a1c' : '#fef3c7';
          starPath(ctx, 7.5);
          ctx.fill();
        }
        ctx.restore();
      }
      for (const d of dust) {
        d.y += d.v;
        if (d.y > H) d.y = 0;
        ctx.save();
        ctx.translate(d.x, d.y);
        ctx.fillStyle = `rgba(${LIGHT ? '202,138,4' : '253,230,138'},${Math.max(0, Math.sin(t / 420 + d.p)) * clear(d.x)})`;
        starPath(ctx, 4.4, 4, 0.28);
        ctx.fill();
        ctx.restore();
      }
    }];
  }

  /* ---------- Diwali: gold fireworks and spark fountains over a lit town ---------- */
  function diwali(): [Stops, Draw] {
    const stops: Stops = LIGHT
      ? [[0, '#f7e3f3'], [0.6, '#ffead6'], [1, '#ffd7b5']]
      : [[0, '#0f0620'], [0.6, '#341044'], [1, '#5b1a3a']];
    const ground = H * 0.86;
    const town = layer((c) => {
      sky(c, stops);
      glow(c, W * 0.8, H, H * 0.9, LIGHT ? '251,146,60' : '234,88,12', LIGHT ? 0.3 : 0.42);
      for (let x = -6; x < W;) {
        const w = rand(64, 130), h = rand(34, 92);
        c.fillStyle = LIGHT ? '#e3b3a6' : '#1b0820';
        c.fillRect(x, ground - h, w, H);
        c.fillRect(x - 3, ground - h - 5, w + 6, 6);
        for (let k = 0; k < w; k += 8) {
          c.fillStyle = LIGHT ? pick(['#ea9a1f', '#ea580c', '#db2777']) : pick(['#fde047', '#fb923c', '#f9a8d4', '#fef3c7']);
          disc(c, x + k + 3, ground - h + 3 + Math.sin((k / 22) * Math.PI) * 4, 1.7);
        }
        for (let k = 12; k < w - 12; k += 24) {
          // Windows behind the number cards are dimmer, so the small print there stays readable.
          const lit = LIGHT || x + k > W * 0.92;
          glow(c, x + k + 5, ground - h + 34, 20, '251,191,36', lit ? 0.5 : 0.22);
          c.fillStyle = LIGHT ? '#fff3c4' : lit ? '#fcd34d' : '#a97a26';
          archWindow(c, x + k + 5, ground - h + 42, 12, 20);
        }
        x += w + 5;
      }
    });
    const twinkle = stars(90, H * 0.6);
    const colors = LIGHT
      ? [['202,138,4', '180,83,9'], ['219,39,119', '190,24,93'], ['234,88,12', '194,65,12'], ['147,51,234', '126,34,206']]
      : [['251,191,36', '255,251,235'], ['244,114,182', '255,228,240'], ['251,146,60', '255,237,213'], ['192,132,252', '243,232,255']];
    const fountainColors = LIGHT ? ['202,138,4', '234,88,12', '217,119,6'] : ['251,191,36', '253,224,71', '251,146,60'];
    interface Spark { x: number; y: number; vx: number; vy: number; life: number; fade: number; color: string[]; tail: number; pull: number; fountain: boolean; trail: number[] }
    let sparks: Spark[] = [];
    const rockets: Array<{ x: number; y: number; to: number; color: string[] }> = [];
    const fountains = (PHONE ? [0.12, 0.88] : [0.6, 0.79, 0.975]).map((k) => k * W);
    const limit = PHONE ? 340 : 760;
    let next = 0, count = 0;
    const burst = (x: number, y: number, color: string[]) => {
      const willow = count % 2 === 0, total = PHONE ? 60 : 120;
      for (let i = 0; i < total && sparks.length < limit; i++) {
        const a = (i / total) * TAU * 3 + rand(0, 0.1), v = (willow ? rand(1, 3.6) : [3.9, 2.7, 1.5][i % 3]) * (PHONE ? 0.8 : 1.15);
        sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, fade: willow ? 0.008 : 0.012, color: willow ? colors[0] : color, tail: willow ? 9 : 5, pull: 0.03, fountain: false, trail: [] });
      }
    };
    burst(W * (PHONE ? 0.85 : 0.64), H * 0.2, colors[1]);
    return [stops, (t) => {
      town();
      twinkle(t);
      quieten();
      if (t >= next) {
        count += 1;
        rockets.push({ x: W * (PHONE ? rand(0.08, 0.92) : rand(0.6, 0.97)), y: ground - 40, to: H * rand(0.1, 0.34), color: colors[count % colors.length] });
        next = t + (PHONE ? rand(800, 1400) : rand(500, 950));
      }
      for (const x of fountains) {
        for (let i = 0; i < (PHONE ? 2 : 3) && sparks.length < limit; i++) {
          const a = -Math.PI / 2 + rand(-0.3, 0.3), v = rand(3.2, 6.2) * (PHONE ? 0.7 : 1);
          sparks.push({ x, y: ground - 30, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, fade: 0.016, color: [pick(fountainColors), colors[0][1]], tail: 3, pull: 0.085, fountain: true, trail: [] });
        }
      }
      ctx.globalCompositeOperation = LIGHT ? 'source-over' : 'lighter';
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.y += (r.to - r.y) * 0.035 - 1.4;
        ctx.fillStyle = `rgba(${r.color[0]},${0.8 * clear(r.x)})`;
        ctx.fillRect(r.x - 1, r.y, 2, 14);
        if (r.y <= r.to + 4) {
          glow(ctx, r.x, r.y, H * 0.4, r.color[0], (LIGHT ? 0.15 : 0.4) * clear(r.x));
          burst(r.x, r.y, r.color);
          rockets.splice(i, 1);
        }
      }
      ctx.lineWidth = PHONE ? 1.4 : 1.9;
      for (const s of sparks) {
        s.trail.push(s.x, s.y);
        if (s.trail.length > s.tail * 2) s.trail.splice(0, 2);
        s.x += s.vx;
        s.y += s.vy;
        s.vx *= 0.977;
        s.vy = s.vy * 0.977 + s.pull;
        s.life -= s.fade;
        if (s.life <= 0) continue;
        const a = s.life * (s.life < 0.35 ? 1.6 + Math.sin(t / 28 + s.vx * 90) : 1);
        ctx.strokeStyle = `rgba(${s.life > 0.7 ? s.color[1] : s.color[0]},${Math.min(1, Math.max(0, a)) * clear(s.x) * (s.fountain ? overCards(s.x, s.y) ** 2 : 1)})`;
        ctx.beginPath();
        ctx.moveTo(s.trail[0], s.trail[1]);
        for (let i = 2; i < s.trail.length; i += 2) ctx.lineTo(s.trail[i], s.trail[i + 1]);
        ctx.lineTo(s.x, s.y);
        ctx.stroke();
      }
      sparks = sparks.filter((s) => s.life > 0);
      for (const x of fountains) glow(ctx, x, ground - 34, 80, '251,191,36', (0.5 + Math.sin(t / 90 + x) * 0.06) * (PHONE ? 0.6 : overCards(x, ground) ** 2));
      ctx.globalCompositeOperation = 'source-over';
    }];
  }

  /* ---------- Thanksgiving: maple boughs and string lights ---------- */
  function thanksgiving(): [Stops, Draw] {
    const stops: Stops = LIGHT
      ? [[0, '#fff4df'], [0.55, '#ffecd2'], [1, '#fbdcb4']]
      : [[0, '#1a0d12'], [0.55, '#33170f'], [1, '#4a240f']];
    const back = layer((c) => {
      sky(c, stops);
      glow(c, W * 0.82, H * 0.35, H * 0.95, LIGHT ? '251,191,36' : '217,119,6', LIGHT ? 0.3 : 0.42);
      if (!LIGHT) glow(c, W * 0.1, H, H * 0.7, '153,27,27', 0.35);
    });
    const orbs = many(42, () => ({ x: rand(0, W), y: rand(H * 0.2, H), r: rand(10, 44), rgb: pick(['251,191,36', '249,115,22', LIGHT ? '253,186,116' : '254,215,170']), p: rand(0, 6), v: rand(0.05, 0.2) }));
    const reds = ['#b91c1c', '#dc2626', '#ea580c', '#f97316', '#f59e0b', '#9a3412'];
    const outline = [[0, -12], [2, -6.5], [4.6, -8], [4, -3], [8.5, -6], [7.8, -3.4], [11, -3], [7.4, 0.6], [8.4, 2.4], [3, 2.4], [0.8, 4], [0.8, 11], [-0.8, 11], [-0.8, 4], [-3, 2.4], [-8.4, 2.4], [-7.4, 0.6], [-11, -3], [-7.8, -3.4], [-8.5, -6], [-4, -3], [-4.6, -8], [-2, -6.5]];
    const leaf = (c: Ctx, x: number, y: number, size: number, rot: number, color: string) => {
      c.save();
      c.translate(x, y);
      c.rotate(rot);
      c.scale(size, size);
      c.fillStyle = color;
      c.beginPath();
      for (const [a, b] of outline) c.lineTo(a, b);
      c.closePath();
      c.fill();
      c.strokeStyle = 'rgba(255,237,213,.3)';
      c.lineWidth = 0.6;
      c.beginPath();
      c.moveTo(0, 9); c.lineTo(0, -9);
      c.moveTo(0, 1); c.lineTo(7, -3.5);
      c.moveTo(0, 1); c.lineTo(-7, -3.5);
      c.stroke();
      c.restore();
    };
    const size = PHONE ? 0.5 : TABLET ? 0.7 : 1;
    const bough = layer((c) => {
      const tips: Array<[number, number]> = [];
      const grow = (x: number, y: number, a: number, length: number, w: number) => {
        const ex = x + Math.cos(a) * length, ey = y + Math.sin(a) * length;
        c.strokeStyle = LIGHT ? '#7a4a2c' : '#3b1d10';
        c.lineWidth = w;
        c.beginPath();
        c.moveTo(x, y);
        c.quadraticCurveTo((x + ex) / 2, (y + ey) / 2 - length * 0.08, ex, ey);
        c.stroke();
        if (length > 26 * size) {
          grow(ex, ey, a + rand(0.12, 0.42), length * 0.74, w * 0.68);
          grow(ex, ey, a - rand(0.2, 0.5), length * 0.66, w * 0.6);
        }
        tips.push([ex, ey]);
      };
      c.lineCap = 'round';
      grow(W + 10, -6, Math.PI * 0.97, 116 * size, 9 * size);
      grow(W + 8, 18 * size, Math.PI * 0.86, 74 * size, 6 * size);
      if (PHONE) grow(-8, -4, 0.14, 100 * size, 8 * size);
      for (const [x, y] of tips) {
        for (let i = 0; i < 4; i++) leaf(c, x + rand(-19, 19) * size, y + rand(-12, 20) * size, rand(0.9, 1.75) * (PHONE ? 0.72 : 1), rand(0, 6), pick(reds));
      }
    });
    const from = PHONE ? 0 : W * 0.44, swags = W < 1024 ? 2 : 3, sag = W < 1024 ? 26 : 46;
    const wire = (k: number): [number, number] => {
      const f = (k * swags) % 1;
      return [from + (W - from) * k, 4 + 4 * f * (1 - f) * sag];
    };
    const bulbs = Array.from({ length: swags * 6 }, (_, i) => i).filter((i) => i % 6).map((i) => [...wire(i / (swags * 6)), i]);
    const falling = many(34, () => ({ x: rand(W * 0.5, W), y: rand(0, H), d: rand(0.5, 1.1), p: rand(0, 6), color: pick(reds) }));
    return [stops, (t) => {
      back();
      for (const o of orbs) {
        o.x += o.v;
        if (o.x > W + 50) o.x = -50;
        ctx.fillStyle = `rgba(${o.rgb},${(LIGHT ? 0.16 : 0.1) + 0.07 * Math.sin(t / 1100 + o.p)})`;
        disc(ctx, o.x, o.y, o.r);
      }
      quieten();
      ctx.strokeStyle = LIGHT ? 'rgba(92,52,30,.8)' : 'rgba(30,14,8,.95)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i <= 120; i++) ctx.lineTo(...wire(i / 120));
      ctx.stroke();
      for (const [x, y, i] of bulbs) {
        const a = 0.82 + Math.sin(t / 900 + i * 2) * 0.14;
        glow(ctx, x, y + 14, 52, '251,191,36', (LIGHT ? 0.7 : 0.6) * a);
        ctx.fillStyle = LIGHT ? '#5c341e' : '#1c0f0a';
        ctx.fillRect(x - 3, y, 6, 7);
        ctx.fillStyle = LIGHT ? `rgba(245,158,11,${0.55 * a + 0.25})` : `rgba(254,215,130,${0.55 * a + 0.25})`;
        ctx.beginPath();
        ctx.ellipse(x, y + 15, 6.4, 9, 0, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = '#fffbeb';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x - 2, y + 10);
        ctx.lineTo(x - 1.6, y + 19);
        ctx.lineTo(x + 1.6, y + 19);
        ctx.lineTo(x + 2, y + 10);
        ctx.stroke();
      }
      ctx.save();
      ctx.translate(W, 0);
      ctx.rotate(PHONE ? 0 : Math.sin(t / 2100) * 0.012);
      ctx.translate(-W, 0);
      bough();
      ctx.restore();
      for (const l of falling) {
        l.x -= 0.35 * l.d + Math.sin(t / 900 + l.p) * 0.7;
        l.y += 0.45 + l.d * 0.6;
        if (l.y > H + 20 || l.x < (PHONE ? -20 : W * 0.46)) {
          l.y = rand(-60, -10);
          l.x = rand(W * (PHONE ? 0.2 : 0.6), W * 1.05);
        }
        ctx.save();
        ctx.globalAlpha = clear(l.x);
        ctx.translate(l.x, l.y);
        ctx.scale(Math.cos(t / 620 + l.p) * 0.6 + 0.45, 1);
        leaf(ctx, 0, 0, l.d * 1.35, t / 1500 + l.p, l.color);
        ctx.restore();
      }
    }];
  }

  const [stops, paint] = { newyear, sankranti, eidfitr, muharram, christmas, eidadha, diwali, thanksgiving }[id]();
  return {
    wash: `linear-gradient(180deg, ${stops.map(([at, color]) => `${color} ${at * 100}%`).join(', ')})`,
    // Lower sections put text across the whole width, so the scene steps back once the hero scrolls away.
    settle: `rgba(${base},${LIGHT ? 0.76 : 0.74})`,
    draw(t) {
      ctx.save();
      ctx.translate(mirror ? W : 0, NAV);
      if (mirror) ctx.scale(-1, 1);
      paint(t);
      ctx.restore();
    },
  };
}
