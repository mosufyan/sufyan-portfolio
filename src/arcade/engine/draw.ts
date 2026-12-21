import type { ArcadePalette } from './palette';

export function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/** Dark theme: neon glow. Light theme: no glow, so shapes stay crisp on a pale background. */
export function withGlow(
  ctx: CanvasRenderingContext2D,
  palette: ArcadePalette,
  color: string,
  blur: number,
  draw: () => void
): void {
  ctx.save();
  if (palette.glow && blur > 0) {
    ctx.shadowColor = color;
    ctx.shadowBlur = blur;
  }
  draw();
  ctx.restore();
}

/** Faint background grid. */
export function drawGrid(
  ctx: CanvasRenderingContext2D,
  palette: ArcadePalette,
  width: number,
  height: number,
  step: number,
  offsetX = 0
): void {
  ctx.save();
  ctx.strokeStyle = palette.grid;
  ctx.globalAlpha = palette.glow ? 0.55 : 0.8;
  ctx.lineWidth = 1;
  ctx.beginPath();
  const start = -((offsetX % step) + step) % step;
  for (let x = start; x <= width; x += step) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
  }
  for (let y = 0; y <= height; y += step) {
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
  }
  ctx.stroke();
  ctx.restore();
}

export function monoFont(size: number, weight = 600): string {
  return `${weight} ${size}px "JetBrains Mono", ui-monospace, monospace`;
}

/** The site's reading font, for words and numbers drawn on a canvas. */
export function uiFont(size: number, weight = 700): string {
  return `${weight} ${size}px "Plus Jakarta Sans", system-ui, sans-serif`;
}
