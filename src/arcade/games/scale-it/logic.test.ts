import { describe, expect, it } from 'vitest';
import {
  addBlock,
  addComponent,
  allDesigns,
  demoDesign,
  demoMove,
  demoStartLevel,
  designCost,
  hopLatency,
  LEVELS,
  levelScore,
  MIN_LEVEL_SCORE,
  removeBlock,
  removeComponent,
  simulate,
  START_DESIGN,
  type DemoMove,
  type Design,
  type Level,
} from './logic';

const design = (patch: Partial<Design>): Design => ({ ...START_DESIGN, ...patch });
const level = (patch: Partial<Level>): Level => ({ ...LEVELS[0], budget: 10_000, ...patch });
const util = (d: Design, l: Level, id: string) => simulate(d, l).tiers.find((t) => t.id === id)?.utilisation ?? NaN;

/** A known-good design for each level, all within that level's budget. */
const REFERENCE: Design[] = [
  design({}),
  design({ cdn: 1, lb: 1, app: 2, cache: 1 }),
  design({ cdn: 1, lb: 1, app: 4, cache: 1, replica: 1 }),
  design({ cdn: 1, lb: 1, app: 3, queue: 1, replica: 1 }),
  design({ cdn: 1, lb: 1, app: 6, cache: 1, replica: 2 }),
];

describe('scale it: budget', () => {
  it('prices the starting design and blocks adds past the budget', () => {
    expect(designCost(START_DESIGN)).toBe(90);
    expect(addBlock(START_DESIGN, 'lb', 100)).toBe('budget');
    expect(addBlock(START_DESIGN, 'lb', 110)).toBeNull();
    expect(addComponent(START_DESIGN, 'app', 100)).toBe(START_DESIGN);
    expect(addComponent(START_DESIGN, 'app', 130).app).toBe(2);
  });

  it('enforces per-tier limits and the fixed primary database', () => {
    expect(addBlock(design({ app: 6 }), 'app', 10_000)).toBe('max');
    expect(addBlock(design({ cdn: 1 }), 'cdn', 10_000)).toBe('max');
    expect(addBlock(design({ replica: 3 }), 'replica', 10_000)).toBe('max');
    expect(addBlock(START_DESIGN, 'db', 10_000)).toBe('fixed');
    expect(removeBlock(START_DESIGN, 'db')).toBe('fixed');
    expect(removeBlock(START_DESIGN, 'app')).toBe('min');
    expect(removeComponent(START_DESIGN, 'cache')).toBe(START_DESIGN);
    expect(removeComponent(design({ app: 3 }), 'app').app).toBe(2);
  });
});

describe('scale it: traffic model', () => {
  it('needs a load balancer to use more than one app server', () => {
    const l = level({ rps: 8000, readShare: 0.5 });
    const noLb = simulate(design({ app: 3, replica: 3 }), l);
    expect(noLb.lbMissing).toBe(true);
    expect(noLb.overloaded).toContain('app');
    expect(noLb.hint).toMatch(/load balancer/i);
    const withLb = simulate(design({ app: 3, lb: 1, replica: 3 }), l);
    expect(withLb.lbMissing).toBe(false);
    expect(withLb.overloaded).not.toContain('app');
  });

  it('CDN absorbs 60% of reads before the app tier', () => {
    const l = level({ rps: 10_000, readShare: 1 });
    const base = simulate(design({ lb: 1, app: 6 }), l).tiers.find((t) => t.id === 'app')!;
    const cdn = simulate(design({ lb: 1, app: 6, cdn: 1 }), l).tiers.find((t) => t.id === 'app')!;
    expect(base.load).toBe(10_000);
    expect(cdn.load).toBeCloseTo(4_000);
  });

  it('cache absorbs 70% of the reads that reach the database', () => {
    const l = level({ rps: 3_000, readShare: 1 });
    const noCache = simulate(design({}), l).tiers.find((t) => t.id === 'db')!;
    const cache = simulate(design({ cache: 1 }), l).tiers.find((t) => t.id === 'db')!;
    expect(noCache.load).toBe(3_000);
    expect(cache.load).toBeCloseTo(900);
  });

  it('replicas add read capacity but writes stay on the primary', () => {
    const reads = level({ rps: 8_000, readShare: 1 });
    expect(simulate(design({ lb: 1, app: 2 }), reads).overloaded).toContain('db');
    expect(simulate(design({ lb: 1, app: 2, replica: 1 }), reads).overloaded).not.toContain('db');
    const writes = level({ rps: 6_000, readShare: 0 });
    const r = simulate(design({ lb: 1, app: 2, replica: 3 }), writes);
    expect(r.writeBound).toBe(true);
    expect(r.overloaded).toContain('db');
    expect(r.hint).toMatch(/queue/i);
  });

  it('a queue smooths writes up to 2x primary capacity at +40ms', () => {
    const writes = level({ rps: 6_000, readShare: 0 });
    const without = simulate(design({ lb: 1, app: 2 }), writes);
    const withQueue = simulate(design({ lb: 1, app: 2, queue: 1 }), writes);
    expect(without.overloaded).toContain('db');
    expect(withQueue.overloaded).toEqual([]);
    expect(simulate(design({ lb: 1, app: 2, queue: 1 }), level({ rps: 9_000, readShare: 0 })).overloaded).toContain(
      'queue'
    );
    const light = level({ rps: 100, readShare: 0 });
    const delta = simulate(design({ queue: 1 }), light).p99 - simulate(design({}), light).p99;
    expect(delta).toBeGreaterThanOrEqual(40);
    expect(delta).toBeLessThan(45);
  });

  it('flags overloaded tiers with errors and a failing result', () => {
    const r = simulate(START_DESIGN, level({ rps: 10_000 }));
    expect(r.overloaded).toEqual(expect.arrayContaining(['app', 'db']));
    expect(r.tiers.find((t) => t.id === 'app')!.overloaded).toBe(true);
    expect(r.errorRate).toBeGreaterThan(0);
    expect(r.passed).toBe(false);
  });

  it('latency grows monotonically with load and steeply near saturation', () => {
    let prev = -1;
    for (let u = 0; u <= 1.2; u += 0.05) {
      const ms = hopLatency(10, u);
      expect(ms).toBeGreaterThanOrEqual(prev);
      prev = ms;
    }
    expect(hopLatency(10, 0.95) - hopLatency(10, 0.9)).toBeGreaterThan(hopLatency(10, 0.5) - hopLatency(10, 0.45));
    let p99 = 0;
    for (const rps of [500, 1000, 2000, 3000, 3800]) {
      const next = simulate(START_DESIGN, level({ rps })).p99;
      expect(next).toBeGreaterThan(p99);
      p99 = next;
    }
    expect(util(START_DESIGN, level({ rps: 2_500 }), 'app')).toBeCloseTo(0.5);
  });

  it('is deterministic', () => {
    expect(simulate(REFERENCE[4], LEVELS[4])).toEqual(simulate(REFERENCE[4], LEVELS[4]));
  });
});

describe('scale it: levels', () => {
  it('every level is solvable within budget by a reference design', () => {
    LEVELS.forEach((l, i) => {
      const r = simulate(REFERENCE[i], l);
      expect(r.cost).toBeLessThanOrEqual(l.budget);
      expect(r.overloaded).toEqual([]);
      expect(r.errorRate).toBe(0);
      expect(r.p99).toBeLessThanOrEqual(l.targetP99);
      expect(r.passed).toBe(true);
    });
  });

  it('the starting design passes launch day but fails every later level', () => {
    expect(simulate(START_DESIGN, LEVELS[0]).passed).toBe(true);
    for (const l of LEVELS.slice(1)) expect(simulate(START_DESIGN, l).passed).toBe(false);
  });

  it('write storm needs a queue; viral needs CDN, cache and replicas', () => {
    const affordable = (l: Level) => allDesigns().filter((d) => designCost(d) <= l.budget && simulate(d, l).passed);
    const storm = affordable(LEVELS[3]);
    expect(storm.length).toBeGreaterThan(0);
    expect(storm.every((d) => d.queue === 1)).toBe(true);
    const viral = affordable(LEVELS[4]);
    expect(viral.length).toBeGreaterThan(0);
    expect(viral.every((d) => d.cdn === 1 && d.cache === 1 && d.replica > 0)).toBe(true);
  });

  it('a design over the level budget never passes', () => {
    const r = simulate(REFERENCE[4], { ...LEVELS[4], budget: 100 });
    expect(r.passed).toBe(false);
    expect(r.hint).toMatch(/budget/i);
  });
});

describe('scale it: demo autopilot', () => {
  /** Apply demo moves the way the component does until it runs; returns the moves and the built design. */
  const build = (from: Design, l: Level) => {
    const target = demoDesign(l);
    const moves: DemoMove[] = [];
    let d = from;
    for (let step = 0; step < 40; step++) {
      const move = demoMove(d, target);
      moves.push(move);
      if (move.type === 'run') break;
      const next = move.type === 'add' ? addComponent(d, move.kind, l.budget) : removeComponent(d, move.kind);
      expect(next, `${l.name}: ${move.type} ${move.kind}`).not.toBe(d);
      expect(designCost(next)).toBeLessThanOrEqual(l.budget);
      d = next;
    }
    return { moves, design: d };
  };

  it('builds a design that passes every level within budget', () => {
    for (const l of LEVELS) {
      const r = simulate(demoDesign(l), l);
      expect(r.passed, l.name).toBe(true);
      expect(r.cost).toBeLessThanOrEqual(l.budget);
    }
  });

  it('passes level 1 with the starting design, since its budget leaves nothing to add', () => {
    expect(demoDesign(LEVELS[0])).toEqual(START_DESIGN);
    expect(demoMove(START_DESIGN, demoDesign(LEVELS[0]))).toEqual({ type: 'run' });
    expect(simulate(build(START_DESIGN, LEVELS[0]).design, LEVELS[0]).passed).toBe(true);
  });

  it('starts on the first level with something to build, adding the load balancer first', () => {
    const start = demoStartLevel();
    expect(start).toBe(1);
    const { moves } = build(START_DESIGN, LEVELS[start]);
    expect(moves[0]).toEqual({ type: 'add', kind: 'lb' });
    expect(moves.filter((m) => m.type === 'add').length).toBeGreaterThanOrEqual(3);
    expect(moves.at(-1)).toEqual({ type: 'run' });
  });

  it('plays from the start level to the last, carrying the design over, and passes each one', () => {
    let d = START_DESIGN;
    for (const l of LEVELS.slice(demoStartLevel())) {
      const { moves, design: built } = build(d, l);
      expect(moves.at(-1), l.name).toEqual({ type: 'run' });
      expect(simulate(built, l).passed, l.name).toBe(true);
      d = built;
    }
  });
});

describe('scale it: scoring', () => {
  it('scores 1000 + 5x unspent budget + latency headroom', () => {
    const l = LEVELS[0];
    const r = simulate(START_DESIGN, l);
    expect(levelScore(r, l, 0)).toBe(1000 + 5 * (l.budget - 90) + (l.targetP99 - r.p99));
  });

  it('takes 100 per failed run, never below 200, and 0 for a failed result', () => {
    const l = LEVELS[0];
    const r = simulate(START_DESIGN, l);
    const clean = levelScore(r, l, 0);
    expect(levelScore(r, l, 2)).toBe(clean - 200);
    expect(levelScore(r, l, 50)).toBe(MIN_LEVEL_SCORE);
    expect(levelScore(simulate(START_DESIGN, LEVELS[4]), LEVELS[4], 0)).toBe(0);
  });
});
