/** Colour maths for the game art. Everything takes and returns CSS colours the canvas and React styles accept. */

type Rgb = [number, number, number];
const parsed = new Map<string, Rgb>();
const mixed = new Map<string, string>();

/** `#rgb`, `#rrggbb` or `rgb(…)`; anything else falls back to mid grey. */
export function parseColor(color: string): Rgb {
  const hit = parsed.get(color);
  if (hit) return hit;
  let out: Rgb = [128, 128, 128];
  const hex = color.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i)?.[1];
  if (hex) {
    const full = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex;
    out = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as Rgb;
  } else {
    const nums = color.match(/^rgba?\(([^)]+)\)/)?.[1].split(/[\s,/]+/).map(Number);
    if (nums && nums.length >= 3 && nums.slice(0, 3).every(Number.isFinite)) out = [nums[0], nums[1], nums[2]];
  }
  parsed.set(color, out);
  return out;
}

const toHex = (rgb: Rgb) => `#${rgb.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`;

/** `a` moved `t` (0..1) of the way to `b`. */
export function mix(a: string, b: string, t: number): string {
  const key = `${a}|${b}|${t}`;
  const hit = mixed.get(key);
  if (hit) return hit;
  const x = parseColor(a);
  const y = parseColor(b);
  const out = toHex([0, 1, 2].map((i) => x[i] + (y[i] - x[i]) * t) as Rgb);
  if (mixed.size > 2000) mixed.clear();
  mixed.set(key, out);
  return out;
}

/** Lighter for positive `by`, darker for negative. */
export const shade = (color: string, by: number): string => (by >= 0 ? mix(color, '#ffffff', by) : mix(color, '#000000', -by));

export function alpha(color: string, a: number): string {
  const [r, g, b] = parseColor(color);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

function luminance(color: string): number {
  const [r, g, b] = parseColor(color).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio, 1..21. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
