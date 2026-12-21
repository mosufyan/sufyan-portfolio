import { glow, type Ctx } from './art';

interface Spark { x: number; y: number; vx: number; vy: number; life: number; full: number; size: number; color: string }
interface Ring { x: number; y: number; life: number; color: string; size: number }
interface Note { x: number; y: number; life: number; text: string; color: string }

const RING_MS = 450;
const NOTE_MS = 900;

/** Short-lived sparks, light rings and floating points. Units are the caller's own. */
export class Effects {
  private sparks: Spark[] = [];
  private rings: Ring[] = [];
  private notes: Note[] = [];

  /** `calm`: reduced motion. Only the still parts (points) are shown. */
  constructor(private readonly calm: boolean) {}

  burst(x: number, y: number, color: string, count = 12, size = 1): void {
    if (this.calm) return;
    this.rings.push({ x, y, life: RING_MS, color, size });
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = (0.05 + Math.random() * 0.2) * size;
      const full = 380 + Math.random() * 380;
      this.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: full, full, size: (1.6 + Math.random() * 2.6) * size, color: i % 3 ? color : '#fff7d6' });
    }
    if (this.sparks.length > 240) this.sparks.splice(0, this.sparks.length - 240);
  }

  note(x: number, y: number, text: string, color: string): void {
    this.notes.push({ x, y, life: NOTE_MS, text, color });
  }

  step(dt: number): void {
    for (const s of this.sparks) {
      s.life -= dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 0.0003 * dt;
    }
    for (const r of this.rings) r.life -= dt;
    for (const n of this.notes) {
      n.life -= dt;
      if (!this.calm) n.y -= 0.03 * dt;
    }
    this.sparks = this.sparks.filter((s) => s.life > 0);
    this.rings = this.rings.filter((r) => r.life > 0);
    this.notes = this.notes.filter((n) => n.life > 0);
  }

  draw(ctx: Ctx, font: string): void {
    ctx.save();
    ctx.lineCap = 'round';
    for (const r of this.rings) {
      const a = 1 - r.life / RING_MS;
      glow(ctx, r.x, r.y, (20 + 50 * a) * r.size, r.color, 0.9 * (1 - a));
      ctx.globalAlpha = 1 - a;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 3.5 * r.size;
      for (let i = 0; i < 8; i++) {
        const q = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(r.x + Math.cos(q) * 40 * a * r.size, r.y + Math.sin(q) * 40 * a * r.size);
        ctx.lineTo(r.x + Math.cos(q) * (12 + 42 * a) * r.size, r.y + Math.sin(q) * (12 + 42 * a) * r.size);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    for (const s of this.sparks) {
      ctx.globalAlpha = Math.min(1, (s.life / s.full) * 1.6);
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, (s.size * s.life) / s.full, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const n of this.notes) {
      ctx.globalAlpha = Math.min(1, n.life / 400);
      ctx.fillStyle = n.color;
      ctx.fillText(n.text, n.x, n.y);
    }
    ctx.restore();
  }
}
