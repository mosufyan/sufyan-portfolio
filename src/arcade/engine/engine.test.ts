import { describe, expect, it } from 'vitest';
import { createRng, detectSwipe } from './input';
import { ARCADE_GAME_IDS } from '../catalog';
import { HOW_TO_PLAY } from '../howToPlay';
import { clampScore, hasSeenTour, markPlayed, markTourSeen, readBest, recordScore } from './scores';
import { canvasRatio, fitPlayArea } from './viewport';

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    map,
  };
}

describe('arcade engine', () => {
  it('fits a play area inside any box keeping its aspect ratio', () => {
    const phone = fitPlayArea({ width: 800, height: 300 }, { width: 390, height: 600 }, 3);
    expect(phone.cssWidth).toBe(390);
    expect(phone.cssHeight).toBe(146);
    expect(phone.pixelRatio).toBe(2.5);
    const laptop = fitPlayArea({ width: 800, height: 300 }, { width: 1400, height: 400 }, 1);
    expect(laptop.cssHeight).toBe(400);
    expect(laptop.cssWidth).toBe(1066);
    expect(fitPlayArea({ width: 10, height: 10 }, { width: 0, height: 0 }, NaN).pixelRatio).toBe(1);
  });

  it('keeps canvases sharp, small previews cheap and huge screens within budget', () => {
    expect(canvasRatio(390, 700, 3)).toBe(2.5);
    expect(canvasRatio(900, 560, 2, 0.4)).toBeCloseTo(0.8);
    expect(canvasRatio(3000, 2000, 2) ** 2 * 3000 * 2000).toBeLessThanOrEqual(5_000_001);
  });

  it('detects swipes and ignores taps and slow drags', () => {
    expect(detectSwipe({ x: 0, y: 0, t: 0 }, { x: 0, y: 80, t: 150 })).toBe('down');
    expect(detectSwipe({ x: 0, y: 0, t: 0 }, { x: -60, y: 5, t: 150 })).toBe('left');
    expect(detectSwipe({ x: 0, y: 0, t: 0 }, { x: 3, y: 4, t: 80 })).toBeNull();
    expect(detectSwipe({ x: 0, y: 0, t: 0 }, { x: 0, y: 90, t: 2000 })).toBeNull();
    expect(detectSwipe({ x: 0, y: 0, t: 0 }, { x: 50, y: 50, t: 100 })).toBeNull();
  });

  it('produces a reproducible random sequence', () => {
    const a = createRng(42);
    const b = createRng(42);
    const seq = [a(), a(), a()];
    expect([b(), b(), b()]).toEqual(seq);
    expect(seq.every((n) => n >= 0 && n < 1)).toBe(true);
  });

  it('stores only better, clamped personal bests', () => {
    const storage = memoryStorage();
    expect(readBest('techle', storage)).toBe(0);
    expect(recordScore('techle', 300, storage)).toEqual({ best: 300, isNewBest: true });
    expect(recordScore('techle', 100, storage)).toEqual({ best: 300, isNewBest: false });
    storage.map.set('arcade:best:techle', 'not-a-number');
    expect(readBest('techle', storage)).toBe(0);
    expect(clampScore(-5)).toBe(0);
    expect(clampScore(1e12)).toBe(9_999_999);
  });

  it('marks a first play per game and per arcade only once', () => {
    const storage = memoryStorage();
    expect(markPlayed('techle', storage)).toEqual({ firstPlay: true, firstArcadePlay: true });
    expect(markPlayed('techle', storage)).toEqual({ firstPlay: false, firstArcadePlay: false });
    expect(markPlayed('scale-it', storage)).toEqual({ firstPlay: true, firstArcadePlay: false });
  });

  it('remembers the walkthrough per game', () => {
    const storage = memoryStorage();
    expect(hasSeenTour('techle', storage)).toBe(false);
    markTourSeen('techle', storage);
    expect(hasSeenTour('techle', storage)).toBe(true);
    expect(hasSeenTour('scale-it', storage)).toBe(false);
  });

  it('gives every game a complete how-to-play walkthrough', () => {
    for (const id of ARCADE_GAME_IDS) {
      const how = HOW_TO_PLAY[id];
      expect(how.goal, id).toMatch(/[.?!]$/);
      expect(how.legend.length, id).toBeGreaterThanOrEqual(3);
      expect(how.keyboard.length, id).toBeGreaterThanOrEqual(1);
      expect(how.touch.length, id).toBeGreaterThanOrEqual(1);
      expect(how.scoring.length, id).toBeGreaterThanOrEqual(1);
      expect(how.tip.length, id).toBeGreaterThan(10);
      expect(new Set(how.legend.map((l) => l.label)).size, `${id} legend labels are unique`).toBe(how.legend.length);
    }
  });
});
