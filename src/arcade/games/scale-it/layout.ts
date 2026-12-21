import { createRng } from '../../engine/input';
import { MODEL, type ComponentKind, type Design, type Level, type SimResult, type TierId } from './logic';

/** `wide` for laptops / tablets / phone landscape, `tall` for narrow portrait phones. */
export type Orientation = 'wide' | 'tall';

export interface Point {
  x: number;
  y: number;
}

export interface GraphNode extends Point {
  id: string;
  kind: ComponentKind | 'users';
  tier: TierId | null;
  w: number;
  h: number;
  label: string;
  /** Empty optional slot, drawn dashed. */
  ghost: boolean;
  /** Present but receives no traffic (extra app servers without a load balancer). */
  idle: boolean;
}

export interface GraphEdge {
  id: string;
  from: Point;
  to: Point;
  idle: boolean;
  replication: boolean;
}

export interface GraphLayout {
  orientation: Orientation;
  width: number;
  height: number;
  nodes: GraphNode[];
  edges: GraphEdge[];
}

interface Slots {
  width: number;
  height: number;
  users: Point;
  cdn: Point;
  lb: Point;
  app: (i: number, n: number) => Point;
  junction: Point;
  cache: Point;
  queue: Point;
  db: Point;
  replica: (i: number, n: number) => Point;
  size: Record<GraphNode['kind'], { w: number; h: number }>;
}

const WIDE: Slots = {
  width: 976,
  height: 420,
  users: { x: 70, y: 210 },
  cdn: { x: 205, y: 210 },
  lb: { x: 337, y: 210 },
  app: (i, n) => ({ x: 468, y: 210 + (i - (n - 1) / 2) * 56 }),
  junction: { x: 560, y: 210 },
  cache: { x: 648, y: 118 },
  queue: { x: 648, y: 302 },
  db: { x: 778, y: 210 },
  replica: (i, n) => ({ x: 908, y: 210 + (i - (n - 1) / 2) * 50 }),
  size: {
    users: { w: 112, h: 58 },
    cdn: { w: 116, h: 48 },
    lb: { w: 122, h: 48 },
    app: { w: 112, h: 44 },
    cache: { w: 116, h: 48 },
    queue: { w: 116, h: 48 },
    db: { w: 124, h: 56 },
    replica: { w: 118, h: 42 },
  },
};

const TALL: Slots = {
  width: 360,
  height: 580,
  users: { x: 180, y: 38 },
  cdn: { x: 180, y: 108 },
  lb: { x: 180, y: 172 },
  app: (i, n) => {
    const row = i < 3 ? 0 : 1;
    const inRow = row === 0 ? Math.min(n, 3) : n - 3;
    const col = row === 0 ? i : i - 3;
    return { x: 180 + (col - (inRow - 1) / 2) * 114, y: 242 + row * 54 };
  },
  junction: { x: 180, y: 350 },
  cache: { x: 92, y: 410 },
  queue: { x: 268, y: 410 },
  db: { x: 112, y: 510 },
  replica: (i, n) => ({ x: 280, y: 510 + (i - (n - 1) / 2) * 42 }),
  size: {
    users: { w: 128, h: 50 },
    cdn: { w: 150, h: 44 },
    lb: { w: 150, h: 44 },
    app: { w: 104, h: 42 },
    cache: { w: 150, h: 44 },
    queue: { w: 150, h: 44 },
    db: { w: 150, h: 54 },
    replica: { w: 132, h: 36 },
  },
};

const LABEL: Record<GraphNode['kind'], string> = {
  users: 'Users',
  cdn: 'CDN',
  lb: 'Balancer',
  app: 'App',
  cache: 'Cache',
  queue: 'Queue',
  db: 'Primary',
  replica: 'Replica',
};

function node(
  s: Slots,
  id: string,
  kind: GraphNode['kind'],
  tier: TierId | null,
  at: Point,
  extra: Partial<GraphNode> = {}
): GraphNode {
  return { id, kind, tier, ...at, ...s.size[kind], label: LABEL[kind], ghost: false, idle: false, ...extra };
}

export function buildLayout(d: Design, orientation: Orientation): GraphLayout {
  const s = orientation === 'wide' ? WIDE : TALL;
  const nodes: GraphNode[] = [node(s, 'users', 'users', null, s.users)];
  const edges: GraphEdge[] = [];
  const link = (id: string, from: Point, to: Point, idle = false, replication = false) =>
    edges.push({ id, from, to, idle, replication });

  nodes.push(node(s, 'cdn', 'cdn', 'cdn', s.cdn, { ghost: d.cdn === 0 }));
  nodes.push(node(s, 'lb', 'lb', 'lb', s.lb, { ghost: d.lb === 0 }));
  let prev = s.users;
  if (d.cdn) {
    link('users-cdn', prev, s.cdn);
    prev = s.cdn;
  }
  if (d.lb) {
    link(`${d.cdn ? 'cdn' : 'users'}-lb`, prev, s.lb);
    prev = s.lb;
  }
  for (let i = 0; i < d.app; i++) {
    const at = s.app(i, d.app);
    const idle = d.lb === 0 && i > 0;
    nodes.push(node(s, `app-${i}`, 'app', 'app', at, { idle, label: `${LABEL.app} ${i + 1}` }));
    link(`in-app-${i}`, prev, at, idle);
    link(`app-${i}-out`, at, s.junction, idle);
  }
  nodes.push(node(s, 'cache', 'cache', 'cache', s.cache, { ghost: d.cache === 0 }));
  nodes.push(node(s, 'queue', 'queue', 'queue', s.queue, { ghost: d.queue === 0 }));
  if (d.cache) {
    link('j-cache', s.junction, s.cache);
    link('cache-db', s.cache, s.db);
  }
  if (d.queue) {
    link('j-queue', s.junction, s.queue);
    link('queue-db', s.queue, s.db);
  }
  if (!d.cache || !d.queue) link('j-db', s.junction, s.db);
  nodes.push(node(s, 'db', 'db', 'db', s.db));
  const replicaSlots = Math.max(1, d.replica);
  for (let i = 0; i < replicaSlots; i++) {
    const at = s.replica(i, replicaSlots);
    const ghost = d.replica === 0;
    nodes.push(node(s, `replica-${i}`, 'replica', 'db', at, { ghost }));
    if (!ghost) link(`db-replica-${i}`, s.db, at, false, true);
  }
  return { orientation, width: s.width, height: s.height, nodes, edges };
}

/** Point on the S-curve drawn for an edge (cubic Bézier, controls along the flow axis). */
export function edgePoint(e: Pick<GraphEdge, 'from' | 'to'>, t: number, orientation: Orientation): Point {
  const { from: a, to: b } = e;
  const c1 = orientation === 'wide' ? { x: (a.x + b.x) / 2, y: a.y } : { x: a.x, y: (a.y + b.y) / 2 };
  const c2 = orientation === 'wide' ? { x: (a.x + b.x) / 2, y: b.y } : { x: b.x, y: (a.y + b.y) / 2 };
  const u = 1 - t;
  return {
    x: u * u * u * a.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * b.x,
    y: u * u * u * a.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * b.y,
  };
}

export function edgePath(e: Pick<GraphEdge, 'from' | 'to'>, orientation: Orientation): string {
  const { from: a, to: b } = e;
  if (orientation === 'wide') {
    const mx = (a.x + b.x) / 2;
    return `M${a.x} ${a.y} C${mx} ${a.y} ${mx} ${b.y} ${b.x} ${b.y}`;
  }
  const my = (a.y + b.y) / 2;
  return `M${a.x} ${a.y} C${a.x} ${my} ${b.x} ${my} ${b.x} ${b.y}`;
}

export type DotFate = 'served' | 'absorbed' | 'dropped';

export interface TrafficDot {
  route: Pick<GraphEdge, 'from' | 'to'>[];
  write: boolean;
  fate: DotFate;
  offset: number;
}

/**
 * Sample traffic for the animation: each dot follows the path a real request would take,
 * stopping at the CDN / cache when absorbed or at an overloaded tier when dropped.
 */
export function trafficDots(
  d: Design,
  level: Level,
  orientation: Orientation,
  count: number,
  result: SimResult | null,
  seed = 7
): TrafficDot[] {
  const s = orientation === 'wide' ? WIDE : TALL;
  const rng = createRng(seed);
  const util = (id: TierId) => result?.tiers.find((t) => t.id === id)?.utilisation ?? 0;
  const dropAt = (id: TierId) => {
    const u = util(id);
    return u > 1 && rng() < 1 - 1 / u;
  };
  const dots: TrafficDot[] = [];
  for (let k = 0; k < count; k++) {
    const write = rng() >= level.readShare;
    const route: TrafficDot['route'] = [];
    let at = s.users;
    const hop = (to: Point) => {
      route.push({ from: at, to });
      at = to;
    };
    const done = (fate: DotFate) => dots.push({ route, write, fate, offset: rng() });
    if (d.cdn) {
      hop(s.cdn);
      if (!write && rng() < MODEL.cdnReadAbsorb) {
        done('absorbed');
        continue;
      }
    }
    if (d.lb) hop(s.lb);
    const app = d.lb ? Math.floor(rng() * d.app) : 0;
    hop(s.app(app, d.app));
    if (dropAt('app')) {
      done('dropped');
      continue;
    }
    hop(s.junction);
    if (write && d.queue) {
      hop(s.queue);
      if (dropAt('queue')) {
        done('dropped');
        continue;
      }
    }
    if (!write && d.cache) {
      hop(s.cache);
      if (rng() < MODEL.cacheReadAbsorb) {
        done('absorbed');
        continue;
      }
    }
    hop(s.db);
    if (dropAt('db')) {
      done('dropped');
      continue;
    }
    if (!write && d.replica > 0) {
      const replicaShare = (d.replica * MODEL.replicaReadCapacity) / (MODEL.primaryCapacity + d.replica * MODEL.replicaReadCapacity);
      if (rng() < replicaShare) hop(s.replica(Math.floor(rng() * d.replica), d.replica));
    }
    done('served');
  }
  return dots;
}
