/**
 * Runs the website's own holiday scenes (src/festive/festiveScenes.ts) inside the app.
 * This mirrors FestiveBackdrop in src/components/FestiveTheme.tsx, so both always look the same.
 */
import { createFestiveScene, type FestiveScene } from '../../src/festive/festiveScenes';
import { FESTIVAL_IDS, type FestivalId } from '../../src/utils/festiveCalendar';

interface Options { id: string; light: boolean; rtl: boolean; top: number; still: boolean; paused: boolean; settle: number }

const canvas = document.querySelector('canvas')!;
const wash = document.getElementById('wash')!;
const settle = document.getElementById('settle')!;
const ctx = canvas.getContext('2d')!;
let scene: FestiveScene | null = null;
let shown = '';
let width = 0;
let height = 0;
let frame = 0;
let start = 0;
let last = 0;
let options: Options | null = null;

const paint = (t: number) => {
  ctx.clearRect(0, 0, width, height);
  scene?.draw(t);
};
const loop = (time: number) => {
  frame = requestAnimationFrame(loop);
  if (!start) start = time;
  if (time - last < 15) return;
  last = time;
  paint(time - start);
};

function show(next: Options) {
  options = next;
  if (!(FESTIVAL_IDS as readonly string[]).includes(next.id) || !innerWidth || !innerHeight) return;
  settle.style.opacity = String(next.settle);
  const key = [next.id, next.light, next.rtl, next.top, next.still, innerWidth, innerHeight].join();
  cancelAnimationFrame(frame);
  if (key !== shown) {
    shown = key;
    width = innerWidth;
    height = innerHeight;
    start = 0;
    const phone = width < 640;
    const dpr = Math.min(devicePixelRatio || 1, phone ? 1.5 : 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    scene = createFestiveScene(next.id as FestivalId, ctx, { width, height, phone, light: next.light, top: next.top, rtl: next.rtl });
    wash.style.background = scene.wash;
    settle.style.background = scene.settle;
    // Reduced motion: settle the particles, then hold one calm frame.
    if (next.still) for (let i = 0; i < 180; i++) paint(i * 16);
    else paint(0);
  }
  if (!next.still && !next.paused) frame = requestAnimationFrame(loop);
}
addEventListener('resize', () => options && show(options));
Object.assign(window, { festive: show });
