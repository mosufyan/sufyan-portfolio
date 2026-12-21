import { describe, expect, it } from 'vitest';
import {
  activeIncidents,
  BURN_PER_SEC,
  createShift,
  DEMO_GAP_MS,
  DEMO_REACTION_MS,
  demoPick,
  demoTarget,
  FALSE_PAGE_PENALTY,
  formatClock,
  formatScore,
  incidentLife,
  OUTAGE_BURN,
  resolveTile,
  SAMPLES,
  SHIFT_MS,
  spawnInterval,
  stepShift,
  type AlertType,
  type ShiftEvent,
  type ShiftState,
} from './logic';

const run = (s: ShiftState, ms: number, each?: (s: ShiftState) => ShiftState) => {
  let next = s;
  for (let t = 0; t < ms; t += 16) {
    next = stepShift(next, 16);
    if (each) next = each(next);
  }
  return next;
};
const quiet = (s: ShiftState): ShiftState => ({ ...s, nextSpawn: 1e12 });
const withIncident = (s: ShiftState, tile: number, age = 0, life = 4000, type: AlertType = '5xx spike'): ShiftState => {
  const tiles = s.tiles.slice();
  tiles[tile] = { ...tiles[tile], incident: { id: 900 + tile, type, age, life } };
  return { ...s, tiles };
};

describe('oncall hero', () => {
  it('spawns the same incidents for the same seed', () => {
    const log = (seed: number) => {
      const events: ShiftEvent[] = [];
      run(createShift({ seed }), 20_000, (s) => {
        events.push(...s.events);
        return { ...s, budget: 100 };
      });
      return events;
    };
    const a = log(42);
    expect(a.length).toBeGreaterThan(5);
    expect(a).toEqual(log(42));
    expect(a).not.toEqual(log(43));
    expect(a.every((e) => e.tile >= 0 && e.tile < 9)).toBe(true);
  });

  it('only spawns on calm tiles and keeps sparklines a fixed length', () => {
    const s = run(createShift({ seed: 3 }), 10_000, (next) => {
      for (const e of next.events) if (e.kind === 'spawn') expect(next.tiles[e.tile].incident?.age).toBe(0);
      return { ...next, budget: 100 };
    });
    expect(s.tiles.every((t) => t.samples.length === SAMPLES)).toBe(true);
  });

  it('scores a fast resolve with the speed bonus and grows the combo', () => {
    let s = withIncident(quiet(createShift({ seed: 1 })), 2, 0, 4000);
    const first = resolveTile(s, 2);
    expect(first.outcome).toEqual({ kind: 'resolved', tile: 2, points: 150, bonus: 50, multiplier: 1 });
    expect(first.state.tiles[2].incident).toBeNull();
    expect(first.state.combo).toBe(1);
    s = withIncident(first.state, 4, 2000, 4000);
    const second = resolveTile(s, 4);
    // Half its life gone: no speed bonus, but the x1.25 combo applies.
    expect(second.outcome).toMatchObject({ kind: 'resolved', points: 125, bonus: 0, multiplier: 1.25 });
    expect(second.state.score).toBe(275);
    expect(second.state.combo).toBe(2);
    expect(second.state.resolved).toBe(2);
  });

  it('caps the combo multiplier at x2', () => {
    let s = quiet(createShift({ seed: 1 }));
    let last = 0;
    for (let i = 0; i < 8; i++) {
      const r = resolveTile(withIncident(s, 0, 4000, 4000), 0);
      s = r.state;
      if (r.outcome.kind === 'resolved') last = r.outcome.multiplier;
    }
    expect(last).toBe(2);
  });

  it('penalises a false page, breaks the combo and never goes below zero', () => {
    const s = { ...quiet(createShift({ seed: 2 })), score: 300, combo: 3 };
    const r = resolveTile(s, 5);
    expect(r.outcome).toEqual({ kind: 'false-page', tile: 5, points: -FALSE_PAGE_PENALTY });
    expect(r.state.score).toBe(275);
    expect(r.state.combo).toBe(0);
    expect(r.state.falsePages).toBe(1);
    expect(resolveTile({ ...s, score: 10 }, 5).state.score).toBe(0);
    expect(resolveTile(s, 12).outcome.kind).toBe('ignored');
  });

  it('burns error budget per firing incident and a chunk on an outage', () => {
    let s = quiet(createShift({ seed: 4 }));
    s = withIncident(withIncident(withIncident(s, 0, 0, 1e9), 1, 0, 1e9), 2, 0, 1e9);
    const burned = stepShift(s, 1000);
    expect(burned.budget).toBeCloseTo(100 - 3 * BURN_PER_SEC, 5);

    const expiring = { ...withIncident(quiet(createShift({ seed: 4 })), 7, 0, 500), combo: 4 };
    const after = run(expiring, 600);
    expect(after.tiles[7].incident).toBeNull();
    expect(after.outages).toBe(1);
    expect(after.combo).toBe(0);
    expect(after.budget).toBeLessThan(100 - OUTAGE_BURN + 0.01);
    expect(after.budget).toBeGreaterThan(100 - OUTAGE_BURN - 1);
  });

  it('ends the shift when the error budget runs out, then ignores input', () => {
    const s = { ...withIncident(quiet(createShift({ seed: 5 })), 3, 0, 100), budget: 5 };
    const over = run(s, 200);
    expect(over.over).toBe(true);
    expect(over.overReason).toBe('budget');
    expect(over.budget).toBe(0);
    expect(over.timeLeft).toBeGreaterThan(0);
    expect(stepShift(over, 16)).toBe(over);
    expect(resolveTile(over, 0).outcome.kind).toBe('ignored');
  });

  it('ends the shift when the timer hits zero', () => {
    const s = run(quiet(createShift({ seed: 6 })), SHIFT_MS + 100);
    expect(s.over).toBe(true);
    expect(s.overReason).toBe('time');
    expect(s.timeLeft).toBe(0);
    expect(s.budget).toBe(100);
  });

  it('a perfect on-call survives the full shift', () => {
    const s = run(createShift({ seed: 7 }), SHIFT_MS + 100, (next) => {
      let cur = next;
      for (const e of next.events) if (e.kind === 'spawn') cur = resolveTile(cur, e.tile).state;
      return cur;
    });
    expect(s.overReason).toBe('time');
    expect(s.score).toBeGreaterThan(5000);
    expect(s.falsePages).toBe(0);
  });

  it('is balanced: an idle on-call burns out, a human-speed one survives', () => {
    const idle = run(createShift({ seed: 11 }), SHIFT_MS + 100);
    expect(idle.overReason).toBe('budget');

    for (const seed of [11, 12, 13]) {
      let busy = 0;
      const human = run(createShift({ seed }), SHIFT_MS + 100, (next) => {
        busy -= 16;
        if (busy > 0) return next;
        // Reacts after ~0.9s, then needs ~0.5s before the next click.
        const ready = next.tiles.findIndex((t) => t.incident !== null && t.incident.age >= 900);
        if (ready < 0) return next;
        busy = 500;
        return resolveTile(next, ready).state;
      });
      expect(human.overReason).toBe('time');
      expect(human.budget).toBeLessThan(90);
    }
  });

  it('never exceeds the concurrent incident cap (3 early, 4 late)', () => {
    let early = 0;
    let late = 0;
    run({ ...createShift({ seed: 8 }), lifeScale: 100 }, SHIFT_MS - 100, (next) => {
      const n = activeIncidents(next);
      if (next.elapsed < SHIFT_MS * 0.45) early = Math.max(early, n);
      else late = Math.max(late, n);
      return { ...next, budget: 100 };
    });
    expect(early).toBe(3);
    expect(late).toBe(4);
  });

  it('shortens incident lifetimes and spawn gaps as the shift goes on', () => {
    expect(incidentLife(SHIFT_MS)).toBeLessThan(incidentLife(0));
    expect(incidentLife(0, 1.25)).toBeGreaterThan(incidentLife(0));
    expect(spawnInterval(SHIFT_MS)).toBeLessThan(spawnInterval(0));
  });

  it('formats the clock and score for the HUD', () => {
    expect(formatClock(42_000)).toBe('00:42');
    expect(formatClock(41_200)).toBe('00:42');
    expect(formatClock(60_000)).toBe('01:00');
    expect(formatClock(0)).toBe('00:00');
    expect(formatScore(2300)).toBe('2,300');
    expect(formatScore(1234567)).toBe('1,234,567');
  });
});

describe('oncall hero demo autopilot', () => {
  const autopilot = (s: ShiftState) => {
    let state = s;
    let since = 0;
    let firstFixAt = -1;
    while (!state.over) {
      state = stepShift(state, 16);
      since += 16;
      const pick = demoPick(state, since);
      if (pick === null) continue;
      expect(state.tiles[pick].incident).not.toBeNull();
      state = resolveTile(state, pick).state;
      since = 0;
      if (firstFixAt < 0) firstFixAt = state.elapsed;
    }
    return { state, firstFixAt };
  };

  it('targets the incident closest to an outage', () => {
    const s = withIncident(withIncident(quiet(createShift({ seed: 1 })), 2, 100, 4000), 6, 1500, 3000);
    expect(demoTarget(s)).toBe(6);
    expect(demoTarget(createShift({ seed: 1 }))).toBeNull();
  });

  it('waits for the reaction time and the gap between fixes', () => {
    const s = withIncident(quiet(createShift({ seed: 1 })), 4, DEMO_REACTION_MS - 1);
    expect(demoPick(s, 10_000)).toBeNull();
    const ready = withIncident(s, 4, DEMO_REACTION_MS);
    expect(demoPick(ready, 10_000)).toBe(4);
    expect(demoPick(ready, DEMO_GAP_MS - 1)).toBeNull();
  });

  it.each([1, 7, 42, 2026])('resolves incidents through a whole shift without false pages (seed %i)', (seed) => {
    const { state, firstFixAt } = autopilot(createShift({ seed }));
    expect(firstFixAt).toBeGreaterThan(0);
    expect(firstFixAt).toBeLessThan(3000);
    expect(state.overReason).toBe('time');
    expect(state.falsePages).toBe(0);
    expect(state.resolved).toBeGreaterThan(20);
    expect(state.outages).toBeLessThanOrEqual(2);
    expect(state.score).toBeGreaterThan(0);
  });

  it('keeps up with the gentler reduced-motion shift too', () => {
    const { state } = autopilot(createShift({ seed: 9, reducedMotion: true }));
    expect(state.overReason).toBe('time');
    expect(state.outages).toBe(0);
  });
});
