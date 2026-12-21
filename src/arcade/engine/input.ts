import { useEffect, useRef, useSyncExternalStore } from 'react';

export type SwipeDirection = 'up' | 'down' | 'left' | 'right';

export interface PointerSample {
  x: number;
  y: number;
  t: number;
}

const SWIPE_MIN_PX = 28;
const SWIPE_MAX_MS = 700;

/** A quick, mostly straight drag is a swipe; anything else (a tap, a slow drag) is not. */
export function detectSwipe(start: PointerSample, end: PointerSample): SwipeDirection | null {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  if (end.t - start.t > SWIPE_MAX_MS) return null;
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  if (Math.max(ax, ay) < SWIPE_MIN_PX) return null;
  if (ax > ay * 1.2) return dx > 0 ? 'right' : 'left';
  if (ay > ax * 1.2) return dy > 0 ? 'down' : 'up';
  return null;
}

const COARSE = '(pointer: coarse)';
/** A finger has touched the screen since the page loaded. */
let touched = false;
const touchListeners = new Set<() => void>();
if (typeof window !== 'undefined') {
  window.addEventListener(
    'pointerdown',
    (e) => {
      if (touched || e.pointerType !== 'touch') return;
      touched = true;
      touchListeners.forEach((tell) => tell());
    },
    { capture: true, passive: true }
  );
}

function subscribeTouch(tell: () => void): () => void {
  const mq = window.matchMedia?.(COARSE);
  mq?.addEventListener('change', tell);
  touchListeners.add(tell);
  return () => {
    mq?.removeEventListener('change', tell);
    touchListeners.delete(tell);
  };
}

/**
 * Show on-screen controls: true on phones and tablets, and on a touchscreen laptop or desktop from
 * the first touch. Keyboard and mouse keep working either way.
 */
export function useCoarsePointer(): boolean {
  return useSyncExternalStore(
    subscribeTouch,
    () => touched || Boolean(window.matchMedia?.(COARSE).matches),
    () => false
  );
}

/** Keys that would scroll the page or the modal; games swallow them while active. */
const SCROLL_KEYS = new Set([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown']);

/**
 * Window-level key handling for a running game. Ignores typing in form fields and modified keys,
 * and stops arrow / space keys from scrolling the page behind the game.
 */
export function useGameKeys(
  active: boolean,
  onKeyDown: (key: string, e: KeyboardEvent) => void,
  onKeyUp?: (key: string, e: KeyboardEvent) => void
): void {
  const down = useRef(onKeyDown);
  const up = useRef(onKeyUp);
  down.current = onKeyDown;
  up.current = onKeyUp;
  useEffect(() => {
    if (!active) return;
    const isField = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      return Boolean(el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)));
    };
    const handleDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isField(e)) return;
      if (SCROLL_KEYS.has(e.key)) e.preventDefault();
      down.current(e.key, e);
    };
    const handleUp = (e: KeyboardEvent) => {
      if (isField(e)) return;
      up.current?.(e.key, e);
    };
    window.addEventListener('keydown', handleDown);
    window.addEventListener('keyup', handleUp);
    return () => {
      window.removeEventListener('keydown', handleDown);
      window.removeEventListener('keyup', handleUp);
    };
  }, [active]);
}

/** Deterministic PRNG (mulberry32) so game logic is reproducible in tests. */
export function createRng(seed: number): () => number {
  let a = seed >>> 0 || 0x9e3779b9;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
