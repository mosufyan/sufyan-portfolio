import { describe, expect, it } from 'vitest';
import { collides, createRunner, demoInput, GROUND_Y, playerRect, PLAYER_X, stepRunner, type RunnerState } from './logic';

const idle = { jump: false, duck: false };
const run = (s: RunnerState, ms: number, input = idle) => {
  let next = s;
  for (let t = 0; t < ms; t += 16) next = stepRunner(next, 16, input);
  return next;
};
const clear = (s: RunnerState): RunnerState => ({ ...s, obstacles: [], nextGap: 1e9 });

describe('packet runner', () => {
  it('jumps, lands and cannot double-jump in the air', () => {
    let s = clear(createRunner({ seed: 1 }));
    s = stepRunner(s, 16, { jump: true, duck: false });
    expect(s.lift).toBeGreaterThan(0);
    const vyAfterJump = s.vy;
    s = stepRunner(s, 16, { jump: true, duck: false });
    expect(s.vy).toBeLessThan(vyAfterJump);
    s = run(s, 1200);
    expect(s.lift).toBe(0);
    expect(s.over).toBe(false);
  });

  it('ends the run on hitting a firewall', () => {
    const s = clear(createRunner({ seed: 2 }));
    const wall = { id: 99, kind: 'firewall' as const, x: PLAYER_X + 40, y: GROUND_Y - 40, w: 26, h: 40 };
    expect(run({ ...s, obstacles: [wall] }, 400).over).toBe(true);
  });

  it('clears a firewall with a well-timed jump', () => {
    const s = clear(createRunner({ seed: 3 }));
    const wall = { id: 99, kind: 'firewall' as const, x: PLAYER_X + 90, y: GROUND_Y - 40, w: 26, h: 40 };
    const jumped = stepRunner({ ...s, obstacles: [wall] }, 16, { jump: true, duck: false });
    expect(run(jumped, 900).over).toBe(false);
  });

  it('a drone hits a standing packet but passes over a ducking one', () => {
    const s = clear(createRunner({ seed: 4 }));
    const drone = { id: 7, kind: 'drone' as const, x: PLAYER_X + 30, y: GROUND_Y - 48, w: 46, h: 26 };
    expect(run({ ...s, obstacles: [drone] }, 600).over).toBe(true);
    expect(run({ ...s, obstacles: [drone] }, 600, { jump: false, duck: true }).over).toBe(false);
  });

  it('scores distance, speeds up and caps speed', () => {
    const s = run(clear(createRunner({ seed: 5 })), 60_000);
    expect(s.score).toBeGreaterThan(1000);
    expect(s.speed).toBeLessThanOrEqual(0.95);
    expect(run(clear(createRunner({ seed: 5, reducedMotion: true })), 120_000).speed).toBeLessThanOrEqual(0.7);
  });

  it('spawns the same course for the same seed and drops off-screen obstacles', () => {
    const a = run(createRunner({ seed: 9 }), 3000, { jump: false, duck: false });
    const b = run(createRunner({ seed: 9 }), 3000, { jump: false, duck: false });
    expect(a.obstacles.map((o) => [o.kind, Math.round(o.x)])).toEqual(b.obstacles.map((o) => [o.kind, Math.round(o.x)]));
    expect(a.obstacles.every((o) => o.x + o.w > -10)).toBe(true);
  });

  it('the demo autopilot jumps, ducks under drones and survives a minute', () => {
    for (let seed = 1; seed <= 12; seed++) {
      let s = createRunner({ seed });
      let jumps = 0;
      let firstJumpAt = -1;
      let duckedUnderDrone = false;
      while (!s.over && s.elapsed < 60_000) {
        const input = demoInput(s);
        if (input.jump && s.lift === 0) {
          jumps += 1;
          if (firstJumpAt < 0) firstJumpAt = s.elapsed;
        }
        if (input.duck && s.lift === 0 && s.obstacles.some((o) => o.kind === 'drone' && o.x < PLAYER_X + 44)) {
          duckedUnderDrone = true;
        }
        s = stepRunner(s, 1000 / 60, input);
      }
      expect(s.over).toBe(false);
      expect(firstJumpAt).toBeGreaterThan(0);
      expect(firstJumpAt).toBeLessThan(3500);
      expect(jumps).toBeGreaterThan(25);
      expect(duckedUnderDrone).toBe(true);
    }
  });

  it('the demo autopilot stays put on an empty track', () => {
    expect(demoInput(clear(createRunner({ seed: 6 })))).toEqual({ jump: false, duck: false });
  });

  it('ducking makes the packet shorter only on the ground', () => {
    expect(playerRect({ lift: 0, ducking: true }).h).toBeLessThan(playerRect({ lift: 0, ducking: false }).h);
    expect(playerRect({ lift: 30, ducking: true }).h).toBe(playerRect({ lift: 30, ducking: false }).h);
    expect(collides({ x: 0, y: 0, w: 10, h: 10 }, { x: 20, y: 0, w: 10, h: 10 })).toBe(false);
  });
});
