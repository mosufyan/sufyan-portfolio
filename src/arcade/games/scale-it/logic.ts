/** Scale It!: pick components per tier, then a pure traffic model decides if the design survives. */

export type ComponentKind = 'cdn' | 'lb' | 'app' | 'cache' | 'queue' | 'db' | 'replica';
export type TierId = 'cdn' | 'lb' | 'app' | 'cache' | 'queue' | 'db';

/** How many of each component the design has. `db` is the primary and is always exactly 1. */
export type Design = Record<ComponentKind, number>;

export interface ComponentSpec {
  kind: ComponentKind;
  label: string;
  cost: number;
  min: number;
  max: number;
}

/** Palette order, matching the sidebar. */
export const COMPONENTS: readonly ComponentSpec[] = [
  { kind: 'lb', label: 'Load Balancer', cost: 20, min: 0, max: 1 },
  { kind: 'cache', label: 'Cache', cost: 30, min: 0, max: 1 },
  { kind: 'app', label: 'App Server', cost: 40, min: 1, max: 6 },
  { kind: 'db', label: 'Database', cost: 50, min: 1, max: 1 },
  { kind: 'replica', label: 'Read Replica', cost: 35, min: 0, max: 3 },
  { kind: 'queue', label: 'Queue', cost: 25, min: 0, max: 1 },
  { kind: 'cdn', label: 'CDN', cost: 30, min: 0, max: 1 },
];

export const COMPONENT_BY_KIND = Object.fromEntries(COMPONENTS.map((c) => [c.kind, c])) as Record<
  ComponentKind,
  ComponentSpec
>;

export const START_DESIGN: Design = { cdn: 0, lb: 0, app: 1, cache: 0, queue: 0, db: 1, replica: 0 };

/** Model constants (requests per second, milliseconds). */
export const MODEL = {
  cdnReadAbsorb: 0.6,
  cacheReadAbsorb: 0.7,
  appCapacity: 5000,
  primaryCapacity: 4000,
  replicaReadCapacity: 5000,
  /** A queue smooths write spikes: the primary sees half the peak, up to 2× its capacity. */
  queueCapacity: 8000,
  queueSmoothing: 0.5,
  queueLatency: 40,
  cdnCapacity: 200_000,
  lbCapacity: 60_000,
  cacheCapacity: 40_000,
  clientRtt: 30,
  /** Growth term: k·u/(1−u) ms per hop, capped. */
  growthK: 10,
  hopCap: 400,
} as const;

const HOP_BASE: Record<TierId, number> = { cdn: 4, lb: 2, app: 20, cache: 2, queue: MODEL.queueLatency, db: 12 };

export interface Level {
  id: number;
  name: string;
  rps: number;
  /** Share of requests that are reads (the rest are writes). */
  readShare: number;
  budget: number;
  targetP99: number;
  blurb: string;
}

export const LEVELS: readonly Level[] = [
  { id: 1, name: 'Launch day', rps: 2_000, readShare: 0.8, budget: 100, targetP99: 300, blurb: 'A quiet launch. Keep it cheap.' },
  { id: 2, name: 'Featured on HN', rps: 12_000, readShare: 0.9, budget: 250, targetP99: 250, blurb: 'A read-heavy spike from the front page.' },
  { id: 3, name: 'Black Friday', rps: 30_000, readShare: 0.9, budget: 350, targetP99: 200, blurb: 'Everyone is browsing deals at once.' },
  { id: 4, name: 'Write storm', rps: 15_000, readShare: 0.55, budget: 330, targetP99: 300, blurb: 'Checkout floods the primary with writes.' },
  { id: 5, name: 'Viral', rps: 60_000, readShare: 0.96, budget: 480, targetP99: 200, blurb: 'The whole internet showed up at once.' },
];

export function designCost(d: Design): number {
  return COMPONENTS.reduce((sum, c) => sum + c.cost * d[c.kind], 0);
}

export type ChangeBlock = 'max' | 'min' | 'budget' | 'fixed';

/** Why a component cannot be added right now, or null if it can. */
export function addBlock(d: Design, kind: ComponentKind, budget: number): ChangeBlock | null {
  const spec = COMPONENT_BY_KIND[kind];
  if (spec.min === spec.max) return 'fixed';
  if (d[kind] >= spec.max) return 'max';
  if (designCost(d) + spec.cost > budget) return 'budget';
  return null;
}

export function removeBlock(d: Design, kind: ComponentKind): ChangeBlock | null {
  const spec = COMPONENT_BY_KIND[kind];
  if (spec.min === spec.max) return 'fixed';
  if (d[kind] <= spec.min) return 'min';
  return null;
}

export function addComponent(d: Design, kind: ComponentKind, budget: number): Design {
  return addBlock(d, kind, budget) ? d : { ...d, [kind]: d[kind] + 1 };
}

export function removeComponent(d: Design, kind: ComponentKind): Design {
  return removeBlock(d, kind) ? d : { ...d, [kind]: d[kind] - 1 };
}

/** Latency added by one hop at utilisation `u`: base plus a term that explodes as u → 1. */
export function hopLatency(base: number, u: number): number {
  if (u >= 1) return base + MODEL.hopCap;
  const growth = (MODEL.growthK * Math.max(0, u)) / (1 - Math.max(0, u));
  return base + Math.min(MODEL.hopCap, growth);
}

export interface TierResult {
  id: TierId;
  label: string;
  load: number;
  capacity: number;
  utilisation: number;
  latency: number;
  overloaded: boolean;
}

export interface SimResult {
  tiers: TierResult[];
  p99: number;
  /** 0..1 share of requests dropped by overloaded tiers. */
  errorRate: number;
  passed: boolean;
  overloaded: TierId[];
  /** Traffic only reaches one app server because there is no load balancer. */
  lbMissing: boolean;
  /** Writes alone exceed what the primary can take (a queue would help). */
  writeBound: boolean;
  cost: number;
  hint: string;
}

const TIER_LABEL: Record<TierId, string> = {
  cdn: 'CDN',
  lb: 'Load balancer',
  app: 'App tier',
  cache: 'Cache',
  queue: 'Queue',
  db: 'Database',
};

function tier(id: TierId, load: number, capacity: number): TierResult {
  const utilisation = capacity > 0 ? load / capacity : 1;
  return {
    id,
    label: TIER_LABEL[id],
    load,
    capacity,
    utilisation,
    latency: hopLatency(HOP_BASE[id], utilisation),
    overloaded: utilisation > 1,
  };
}

/** Pure traffic model: the same design and level always give the same result. */
export function simulate(d: Design, level: Level): SimResult {
  const reads = level.rps * level.readShare;
  const writes = level.rps - reads;
  const tiers: TierResult[] = [];

  if (d.cdn > 0) tiers.push(tier('cdn', level.rps, MODEL.cdnCapacity));
  const edgeReads = d.cdn > 0 ? reads * (1 - MODEL.cdnReadAbsorb) : reads;
  const appLoad = edgeReads + writes;
  if (d.lb > 0) tiers.push(tier('lb', appLoad, MODEL.lbCapacity));
  const lbMissing = d.app > 1 && d.lb === 0;
  const servingApps = d.lb > 0 ? d.app : 1;
  tiers.push(tier('app', appLoad, servingApps * MODEL.appCapacity));

  if (d.cache > 0) tiers.push(tier('cache', edgeReads, MODEL.cacheCapacity));
  const dbReads = d.cache > 0 ? edgeReads * (1 - MODEL.cacheReadAbsorb) : edgeReads;

  if (d.queue > 0) tiers.push(tier('queue', writes, MODEL.queueCapacity));
  const primaryWrites = d.queue > 0 ? writes * MODEL.queueSmoothing : writes;
  const writeBound = primaryWrites > MODEL.primaryCapacity;

  const dbCapacity = MODEL.primaryCapacity + d.replica * MODEL.replicaReadCapacity;
  const db = tier('db', dbReads + primaryWrites, dbCapacity);
  // Writes can only land on the primary, so it may be the bottleneck even with spare replicas.
  const primaryUtil = primaryWrites / MODEL.primaryCapacity;
  if (primaryUtil > db.utilisation) {
    db.utilisation = primaryUtil;
    db.latency = hopLatency(HOP_BASE.db, primaryUtil);
    db.overloaded = primaryUtil > 1;
  }
  tiers.push(db);

  const lat = (id: TierId) => tiers.find((t) => t.id === id)?.latency ?? 0;
  const shared = MODEL.clientRtt + lat('cdn') + lat('lb') + lat('app') + lat('db');
  const readPath = shared + lat('cache');
  const writePath = shared + lat('queue');
  const p99 = Math.round(Math.max(readPath, writes > 0 ? writePath : 0));

  const served = tiers.reduce((ok, t) => ok * Math.min(1, 1 / Math.max(t.utilisation, 1e-9)), 1);
  const errorRate = Math.max(0, 1 - served);
  const overloaded = tiers.filter((t) => t.overloaded).map((t) => t.id);
  const cost = designCost(d);
  const passed = overloaded.length === 0 && errorRate === 0 && p99 <= level.targetP99 && cost <= level.budget;

  const partial: Omit<SimResult, 'hint'> = { tiers, p99, errorRate, passed, overloaded, lbMissing, writeBound, cost };
  return { ...partial, hint: hintFor(partial, d, level) };
}

function hintFor(r: Omit<SimResult, 'hint'>, d: Design, level: Level): string {
  if (r.passed) return 'Every tier held. Nice capacity planning.';
  if (r.cost > level.budget) return 'This design is over budget. Remove something before running.';
  const over = new Set(r.overloaded);
  if (over.has('app') && r.lbMissing) return 'Only one app server gets traffic. Add a load balancer to spread it.';
  if (over.has('app'))
    return d.cdn === 0
      ? 'App servers are swamped. A CDN serves static reads at the edge, or add more servers.'
      : 'App servers are swamped. Add more servers behind the load balancer.';
  if (over.has('queue')) return 'Even the queue cannot absorb this many writes.';
  if (over.has('db') && r.writeBound)
    return d.queue === 0
      ? 'Writes are swamping the primary. A queue smooths write spikes.'
      : 'The primary cannot keep up with writes.';
  if (over.has('db'))
    return d.cache === 0
      ? 'Reads are hammering the database. A cache takes most of them.'
      : 'The database is still overloaded. Read replicas add read capacity.';
  if (over.size > 0) return 'A tier is overloaded. Add capacity there.';
  const hottest = [...r.tiers].sort((a, b) => b.utilisation - a.utilisation)[0];
  return `Nothing fell over, but p99 is above ${level.targetP99}ms. ${hottest.label} runs hottest at ${Math.round(
    hottest.utilisation * 100
  )}%: give it headroom.`;
}

export const FAIL_PENALTY = 100;
export const MIN_LEVEL_SCORE = 200;

/** 1000 + 5 per unspent dollar + latency headroom, minus 100 per failed run (never below 200). */
export function levelScore(result: SimResult, level: Level, failedRuns: number): number {
  if (!result.passed) return 0;
  const unspent = Math.max(0, level.budget - result.cost);
  const latencyBonus = Math.max(0, level.targetP99 - result.p99);
  const raw = 1000 + 5 * unspent + latencyBonus - FAIL_PENALTY * failedRuns;
  return Math.max(MIN_LEVEL_SCORE, Math.round(raw));
}

/** Every design the tier rules allow (used for tests and tuning). */
export function allDesigns(): Design[] {
  const out: Design[] = [];
  for (let cdn = 0; cdn <= 1; cdn++)
    for (let lb = 0; lb <= 1; lb++)
      for (let app = 1; app <= 6; app++)
        for (let cache = 0; cache <= 1; cache++)
          for (let queue = 0; queue <= 1; queue++)
            for (let replica = 0; replica <= 3; replica++)
              out.push({ cdn, lb, app, cache, queue, db: 1, replica });
  return out;
}

/** Order the demo autopilot adds components in: front door, compute, then data, edge last. */
export const DEMO_ADD_ORDER: readonly ComponentKind[] = ['lb', 'app', 'cache', 'replica', 'queue', 'cdn'];

/** What the demo builds for a level: the cheapest passing design, lowest p99 on ties. */
export function demoDesign(level: Level): Design {
  let best: { design: Design; result: SimResult } | null = null;
  for (const design of allDesigns()) {
    const result = simulate(design, level);
    if (!result.passed) continue;
    if (!best || result.cost < best.result.cost || (result.cost === best.result.cost && result.p99 < best.result.p99)) {
      best = { design, result };
    }
  }
  return best?.design ?? START_DESIGN;
}

export type DemoMove = { type: 'add' | 'remove'; kind: ComponentKind } | { type: 'run' };

/** Next demo move from `d` toward `target`: drop extras first (frees budget), then add in order, then run. */
export function demoMove(d: Design, target: Design): DemoMove {
  const extra = DEMO_ADD_ORDER.find((kind) => d[kind] > target[kind]);
  if (extra) return { type: 'remove', kind: extra };
  const missing = DEMO_ADD_ORDER.find((kind) => d[kind] < target[kind]);
  return missing ? { type: 'add', kind: missing } : { type: 'run' };
}

/** The demo starts on the first level where it has something to build. */
export function demoStartLevel(): number {
  return Math.max(
    0,
    LEVELS.findIndex((level) => demoMove(START_DESIGN, demoDesign(level)).type !== 'run')
  );
}
