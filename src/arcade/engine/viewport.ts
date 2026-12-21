import { useEffect, useLayoutEffect, useState, type RefObject } from 'react';

export interface PlayArea {
  width: number;
  height: number;
}

export interface CanvasFit {
  /** CSS pixels the canvas occupies. */
  cssWidth: number;
  cssHeight: number;
  /** CSS pixels per logical game unit. */
  scale: number;
  /** Backing-store pixels per CSS pixel (capped to keep large screens cheap). */
  pixelRatio: number;
}

/**
 * Largest size that fits `box` while keeping the play area's aspect ratio. Game rules run in
 * logical units, so difficulty and scoring are the same on every screen.
 */
export function fitPlayArea(area: PlayArea, box: { width: number; height: number }, dpr: number): CanvasFit {
  const bw = Math.max(1, box.width);
  const bh = Math.max(1, box.height);
  const scale = Math.max(0.05, Math.min(bw / area.width, bh / area.height));
  return {
    cssWidth: Math.floor(area.width * scale),
    cssHeight: Math.floor(area.height * scale),
    scale,
    pixelRatio: Math.min(2.5, Math.max(1, Number.isFinite(dpr) ? dpr : 1)),
  };
}

/**
 * Keeps a canvas sized to its container. Recomputes on resize and orientation change without
 * remounting, so a running game is not restarted. Returns the current fit.
 */
export function useFittedCanvas(
  containerRef: RefObject<HTMLElement | null>,
  canvasRef: RefObject<HTMLCanvasElement | null>,
  area: PlayArea
): CanvasFit {
  const [fit, setFit] = useState<CanvasFit>(() => fitPlayArea(area, area, 1));

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const apply = () => {
      const size = { width: container.clientWidth, height: container.clientHeight };
      const next = fitPlayArea(area, size, window.devicePixelRatio || 1);
      canvas.style.width = `${next.cssWidth}px`;
      canvas.style.height = `${next.cssHeight}px`;
      const w = Math.round(next.cssWidth * next.pixelRatio);
      const h = Math.round(next.cssHeight * next.pixelRatio);
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      setFit((prev) =>
        prev.cssWidth === next.cssWidth && prev.cssHeight === next.cssHeight && prev.pixelRatio === next.pixelRatio
          ? prev
          : next
      );
    };
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(container);
    window.addEventListener('orientationchange', apply);
    return () => {
      observer.disconnect();
      window.removeEventListener('orientationchange', apply);
    };
  }, [containerRef, canvasRef, area]);

  return fit;
}

/** Backing-store pixels one canvas may use: past this, sharpness is not worth the fill cost. */
const MAX_CANVAS_PIXELS = 5_000_000;

export interface CanvasBox {
  width: number;
  height: number;
  pixelRatio: number;
}

/**
 * Canvas pixels per CSS pixel. `zoom` is how much the page scales the canvas (the picker shows
 * demos scaled down), so a small preview does not paint full-size pixels.
 */
export function canvasRatio(width: number, height: number, dpr: number, zoom = 1): number {
  const wanted = Math.min(2.5, Math.max(1, dpr || 1)) * Math.min(1, Math.max(0.3, zoom || 1));
  return Math.min(wanted, Math.sqrt(MAX_CANVAS_PIXELS / Math.max(1, width * height)));
}

/** Keeps a canvas exactly as large as its container, for games that draw their scene to any shape. */
export function useFillCanvas(
  containerRef: RefObject<HTMLElement | null>,
  canvasRef: RefObject<HTMLCanvasElement | null>
): CanvasBox {
  const [box, setBox] = useState<CanvasBox>({ width: 0, height: 0, pixelRatio: 1 });
  useLayoutEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const apply = () => {
      const width = container.clientWidth;
      const height = container.clientHeight;
      const zoom = width ? container.getBoundingClientRect().width / width : 1;
      const pixelRatio = canvasRatio(width, height, window.devicePixelRatio, zoom);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      const w = Math.round(width * pixelRatio);
      const h = Math.round(height * pixelRatio);
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      setBox((b) => (b.width === width && b.height === height && b.pixelRatio === pixelRatio ? b : { width, height, pixelRatio }));
    };
    apply();
    if (typeof ResizeObserver !== 'function') return;
    const observer = new ResizeObserver(apply);
    observer.observe(container);
    return () => observer.disconnect();
  }, [containerRef, canvasRef]);
  return box;
}

/** Clear the canvas and draw in CSS pixels. */
export function beginFill(canvas: HTMLCanvasElement, box: CanvasBox): CanvasRenderingContext2D | null {
  const ctx = canvas.getContext('2d');
  if (!ctx || !box.width || !box.height) return null;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(box.pixelRatio, 0, 0, box.pixelRatio, 0, 0);
  ctx.direction = 'ltr'; // Arabic and Urdu pages: keep x positions and default alignment as drawn.
  return ctx;
}

/** Prepare a 2D context so drawing uses logical game units. */
export function beginFrame(canvas: HTMLCanvasElement, fit: CanvasFit): CanvasRenderingContext2D | null {
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const k = fit.scale * fit.pixelRatio;
  ctx.setTransform(k, 0, 0, k, 0, 0);
  ctx.direction = 'ltr'; // Arabic and Urdu pages: keep x positions and default alignment as drawn.
  return ctx;
}
