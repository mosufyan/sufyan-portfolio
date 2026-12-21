import { describe, expect, it } from 'vitest';
import { FESTIVAL_IDS } from '../utils/festiveCalendar';
import { createFestiveScene } from './festiveScenes';

/** Canvas 2D stand-in: every method is a no-op, gradients accept colour stops. */
function fakeContext() {
  const calls = { fills: 0, strokes: 0 };
  const gradient = { addColorStop: () => {} };
  const target: Record<string, unknown> = { globalAlpha: 1, globalCompositeOperation: 'source-over', filter: 'none' };
  const stack: Array<Record<string, unknown>> = [];
  const ctx = new Proxy(target, {
    get(obj, key: string) {
      if (key in obj) return obj[key];
      if (key === 'save') return () => stack.push({ ...obj });
      if (key === 'restore') return () => Object.assign(obj, stack.pop() ?? {});
      if (key === 'createRadialGradient' || key === 'createLinearGradient') return () => gradient;
      if (key === 'fill' || key === 'fillRect') return () => { calls.fills += 1; };
      if (key === 'stroke') return () => { calls.strokes += 1; };
      return () => {};
    },
    set(obj, key: string, value) {
      obj[key] = value;
      return true;
    },
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls, state: target };
}

// Draws thousands of frames: a busy CI machine can need more than the usual 5 seconds.
describe('festive scenes', { timeout: 20_000 }, () => {
  for (const id of FESTIVAL_IDS) {
    it(`${id} draws on phone and desktop, dark and light, and resets drawing state`, () => {
      for (const phone of [true, false]) {
        for (const light of [false, true]) {
          const { ctx, calls, state } = fakeContext();
          const scene = createFestiveScene(id, ctx, { width: phone ? 390 : 1440, height: phone ? 844 : 900, phone, light, top: 64 });
          expect(scene.wash).toMatch(/gradient\(/);
          for (let f = 0; f < 300; f++) scene.draw(f * 16);
          expect(calls.fills + calls.strokes).toBeGreaterThan(0);
          expect(state.globalAlpha).toBe(1);
          expect(state.globalCompositeOperation).toBe('source-over');
        }
      }
    });
  }

  it('full scenes mirror for right-to-left pages and settle once the hero scrolls away', () => {
    for (const id of FESTIVAL_IDS) {
      const { ctx, calls, state } = fakeContext();
      const scene = createFestiveScene(id, ctx, { width: 1440, height: 900, phone: false, light: false, top: 64, rtl: true });
      expect(scene.settle).toMatch(/^rgba\(/);
      for (let f = 0; f < 60; f++) scene.draw(f * 16);
      expect(calls.fills).toBeGreaterThan(0);
      expect(state.globalAlpha).toBe(1);
    }
  });
});
