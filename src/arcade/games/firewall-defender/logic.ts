import { createRng } from '../../engine/input';

/** Logical play area (portrait); the canvas scales it to fit any screen. */
export const DEFENDER_AREA = { width: 480, height: 640 } as const;
const W = DEFENDER_AREA.width;
/** Centre of the shield turret. */
export const TURRET_Y = 548;
export const TURRET_W = 52;
/** Beams leave the barrel tip. */
export const MUZZLE_Y = TURRET_Y - 32;
/** A packet whose bottom edge crosses this line has reached the server. */
export const SERVER_Y = 584;
export const MAX_HP = 100;
export const FIRE_COOLDOWN_MS = 250;
export const MAX_BEAMS = 3;
export const BEAM_W = 4;
export const BEAM_H = 18;
export const PACKET_H = 30;
export const SMALL_PACKET = 24;
export const WAVE_BREAK_MS = 1800;
const FIRST_BREAK_MS = 1400;
/** px per ms */
const BEAM_SPEED = 0.8;
const TURRET_SPEED = 0.42;
const FOLLOW_SPEED = 1.6;

export const BREACH_DAMAGE = 12;
export const SMALL_BREACH_DAMAGE = 5;
export const FALSE_POSITIVE_DAMAGE = 4;
export const FALSE_POSITIVE_PENALTY = 100;
export const SERVED_BONUS = 10;

export type PacketKind = 'malicious' | 'legit';

export const LEGIT_LABELS = ['GET /home', 'user', 'POST /login', 'GET /api', 'health'] as const;
/** Attack types unlock wave by wave, so later waves bring more variety. */
const THREAT_UNLOCKS: readonly (readonly string[])[] = [['SQLi', 'XSS', 'bot'], ['brute-force', 'RCE'], ['DDoS']];

export interface Packet {
  id: number;
  kind: PacketKind;
  label: string;
  /** Centre. */
  x: number;
  y: number;
  w: number;
  h: number;
  vy: number;
  /** A DDoS swarm node: small, unlabelled, worth less. */
  small: boolean;
}

export interface Beam {
  id: number;
  x: number;
  /** Top edge. */
  y: number;
}

export type DefenderEventKind = 'blocked' | 'false-positive' | 'breach' | 'served' | 'wave';

/** What happened during one step, for effects and HUD feedback. Not part of the rules. */
export interface DefenderEvent {
  kind: DefenderEventKind;
  x: number;
  y: number;
  /** Score change (or HP lost for a breach). */
  amount: number;
  small: boolean;
}

export interface DefenderState {
  elapsed: number;
  score: number;
  hp: number;
  wave: number;
  blocked: number;
  falsePositives: number;
  breaches: number;
  served: number;
  turretX: number;
  cooldown: number;
  beams: Beam[];
  packets: Packet[];
  spawnedInWave: number;
  waveQuota: number;
  spawnTimer: number;
  /** Quiet time before a wave starts (the "WAVE n" banner shows meanwhile). */
  waveBreak: number;
  nextId: number;
  over: boolean;
  /** Reduced motion: gentler speed curve. */
  slow: boolean;
  events: DefenderEvent[];
  rng: () => number;
}

export interface DefenderInput {
  /** Keyboard direction. */
  move: -1 | 0 | 1;
  /** Pointer / finger x in logical units; overrides `move` while set. */
  targetX: number | null;
  fire: boolean;
}

export function createDefender(options: { seed?: number; reducedMotion?: boolean } = {}): DefenderState {
  return {
    elapsed: 0,
    score: 0,
    hp: MAX_HP,
    wave: 1,
    blocked: 0,
    falsePositives: 0,
    breaches: 0,
    served: 0,
    turretX: W / 2,
    cooldown: 0,
    beams: [],
    packets: [],
    spawnedInWave: 0,
    waveQuota: waveQuota(1),
    spawnTimer: 0,
    waveBreak: FIRST_BREAK_MS,
    nextId: 1,
    over: false,
    slow: Boolean(options.reducedMotion),
    events: [],
    rng: createRng(options.seed ?? Date.now()),
  };
}

/** Packets (a DDoS swarm counts once) spawned before the wave ends. */
export function waveQuota(wave: number): number {
  return 8 + wave * 4;
}

export function threatsForWave(wave: number): string[] {
  return THREAT_UNLOCKS.slice(0, Math.max(1, wave)).flat();
}

/** Attack types first seen in this wave (for the wave banner). */
export function newThreats(wave: number): string[] {
  return wave <= 1 ? [] : [...(THREAT_UNLOCKS[wave - 1] ?? [])];
}

export function spawnInterval(wave: number, slow = false): number {
  return Math.max(380, 1150 - 100 * (wave - 1)) * (slow ? 1.15 : 1);
}

export function fallSpeed(wave: number, slow = false): number {
  return Math.min(0.12, 0.05 + 0.007 * (wave - 1)) * (slow ? 0.8 : 1);
}

export function maliciousChance(wave: number): number {
  return Math.min(0.72, 0.5 + 0.04 * wave);
}

export function blockPoints(wave: number, small: boolean): number {
  return small ? 20 + 10 * (wave - 1) : 50 + 25 * (wave - 1);
}

/** Room for the glyph, the label (14-unit monospace) and the shape's ends. */
export function packetWidth(label: string): number {
  return Math.round(52 + label.length * 8.5);
}

export function beamHits(b: Beam, p: Packet): boolean {
  return (
    b.x + BEAM_W / 2 > p.x - p.w / 2 &&
    b.x - BEAM_W / 2 < p.x + p.w / 2 &&
    b.y < p.y + p.h / 2 &&
    b.y + BEAM_H > p.y - p.h / 2
  );
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function pick<T>(s: DefenderState, list: readonly T[]): T {
  return list[Math.floor(s.rng() * list.length)] ?? list[0];
}

function makePacket(s: DefenderState, kind: PacketKind, label: string, x: number, y: number, vy: number, small = false): Packet {
  const w = small ? SMALL_PACKET : packetWidth(label);
  const h = small ? SMALL_PACKET : PACKET_H;
  const packet: Packet = { id: s.nextId, kind, label, x: clamp(x, w / 2 + 4, W - w / 2 - 4), y, w, h, vy, small };
  s.nextId += 1;
  return packet;
}

const SWARM_OFFSETS = [
  [-1, -30],
  [1, -30],
  [-0.5, -58],
  [0.5, -58],
  [0, -86],
  [-1, -86],
] as const;

function spawnPackets(s: DefenderState): Packet[] {
  const vy = fallSpeed(s.wave, s.slow) * (0.9 + s.rng() * 0.2);
  const malicious = s.rng() < maliciousChance(s.wave);
  const label = malicious ? pick(s, threatsForWave(s.wave)) : pick(s, LEGIT_LABELS);
  const w = packetWidth(label);
  const margin = label === 'DDoS' ? 44 : 6;
  const x = w / 2 + margin + s.rng() * (W - w - margin * 2);
  const y = -PACKET_H / 2;
  const lead = makePacket(s, malicious ? 'malicious' : 'legit', label, x, y, vy);
  if (label !== 'DDoS') return [lead];
  const nodes = 4 + Math.floor(s.rng() * 3);
  const swarm = [lead];
  for (let i = 0; i < nodes; i++) {
    const [fx, dy] = SWARM_OFFSETS[i];
    swarm.push(makePacket(s, 'malicious', 'DDoS', x + fx * (w / 2 + 14), y + dy, vy, true));
  }
  return swarm;
}

function shoot(s: DefenderState, p: Packet) {
  if (p.kind === 'malicious') {
    const points = blockPoints(s.wave, p.small);
    s.score += points;
    s.blocked += 1;
    s.events.push({ kind: 'blocked', x: p.x, y: p.y, amount: points, small: p.small });
  } else {
    const lost = Math.min(s.score, FALSE_POSITIVE_PENALTY);
    s.score -= lost;
    s.hp -= FALSE_POSITIVE_DAMAGE;
    s.falsePositives += 1;
    s.events.push({ kind: 'false-positive', x: p.x, y: p.y, amount: -lost, small: false });
  }
}

function arrive(s: DefenderState, p: Packet) {
  if (p.kind === 'malicious') {
    const damage = p.small ? SMALL_BREACH_DAMAGE : BREACH_DAMAGE;
    s.hp -= damage;
    s.breaches += 1;
    s.events.push({ kind: 'breach', x: p.x, y: SERVER_Y, amount: damage, small: p.small });
  } else {
    s.score += SERVED_BONUS;
    s.served += 1;
    s.events.push({ kind: 'served', x: p.x, y: SERVER_Y, amount: SERVED_BONUS, small: false });
  }
}

/** Advance the game by `dt` ms. Pure apart from the state's own seeded RNG. */
export function stepDefender(prev: DefenderState, dt: number, input: DefenderInput): DefenderState {
  if (prev.over) return prev;
  const s: DefenderState = { ...prev, events: [] };
  s.elapsed += dt;

  const half = TURRET_W / 2 + 4;
  if (input.targetX !== null) {
    const reach = FOLLOW_SPEED * dt;
    s.turretX += clamp(clamp(input.targetX, half, W - half) - s.turretX, -reach, reach);
  } else {
    s.turretX += input.move * TURRET_SPEED * dt;
  }
  s.turretX = clamp(s.turretX, half, W - half);

  s.cooldown = Math.max(0, s.cooldown - dt);
  let beams = prev.beams.map((b) => ({ ...b, y: b.y - BEAM_SPEED * dt })).filter((b) => b.y + BEAM_H > 0);
  if (input.fire && s.cooldown === 0 && beams.length < MAX_BEAMS) {
    beams.push({ id: s.nextId, x: s.turretX, y: MUZZLE_Y - BEAM_H });
    s.nextId += 1;
    s.cooldown = FIRE_COOLDOWN_MS;
  }

  const spent = new Set<number>();
  const packets: Packet[] = [];
  for (const old of prev.packets) {
    const p = { ...old, y: old.y + old.vy * dt };
    const beam = beams.find((b) => !spent.has(b.id) && beamHits(b, p));
    if (beam) {
      spent.add(beam.id);
      shoot(s, p);
    } else if (p.y + p.h / 2 >= SERVER_Y) {
      arrive(s, p);
    } else {
      packets.push(p);
    }
  }
  beams = beams.filter((b) => !spent.has(b.id));

  if (s.waveBreak > 0) {
    s.waveBreak = Math.max(0, s.waveBreak - dt);
  } else if (s.spawnedInWave < s.waveQuota) {
    s.spawnTimer -= dt;
    if (s.spawnTimer <= 0) {
      packets.push(...spawnPackets(s));
      s.spawnedInWave += 1;
      s.spawnTimer += spawnInterval(s.wave, s.slow) * (0.75 + s.rng() * 0.5);
    }
  } else if (packets.length === 0) {
    s.wave += 1;
    s.spawnedInWave = 0;
    s.waveQuota = waveQuota(s.wave);
    s.waveBreak = WAVE_BREAK_MS;
    s.spawnTimer = 0;
    s.events.push({ kind: 'wave', x: W / 2, y: 0, amount: s.wave, small: false });
  }

  s.beams = beams;
  s.packets = packets;
  if (s.hp <= 0) {
    s.hp = 0;
    s.over = true;
  }
  return s;
}

/** The demo ignores packets until they are this far down, like a player noticing them. */
const DEMO_NOTICE_Y = 24;
const DEMO_AIM_STEP = 6;

/** A fresh beam can still reach it before it slips under the muzzle. */
const inReach = (p: Packet) => p.y - p.h / 2 < MUZZLE_Y - 4;

/** The lowest packet a beam whose bottom edge is at `bottom` would hit travelling up from `x`. */
function firstInLine(packets: readonly Packet[], x: number, bottom = MUZZLE_Y): Packet | undefined {
  let first: Packet | undefined;
  for (const p of packets) {
    if (p.y - p.h / 2 >= bottom + 2 || Math.abs(p.x - x) > p.w / 2 + BEAM_W / 2 + 2) continue;
    if (!first || p.y + p.h / 2 > first.y + first.h / 2) first = p;
  }
  return first;
}

/**
 * Attract-mode autopilot: aim like a pointer at the lowest attack that a beam can reach without
 * crossing user traffic, fire once lined up, and drift back to the middle when the sky is clear.
 */
export function demoInput(s: DefenderState): DefenderInput {
  const claimed = new Set<Packet>();
  for (const b of s.beams) {
    const hit = firstInLine(s.packets, b.x, b.y + BEAM_H);
    if (hit) claimed.add(hit);
  }
  const open = s.packets.filter((p) => !claimed.has(p));
  const targets = open
    .filter((p) => p.kind === 'malicious' && p.y > DEMO_NOTICE_Y && inReach(p))
    .sort((a, b) => b.y - a.y);
  const half = TURRET_W / 2 + 4;
  for (const target of targets) {
    let aim: number | null = null;
    for (let off = 0; off <= target.w / 2 - 4; off += DEMO_AIM_STEP) {
      for (const x of off ? [target.x - off, target.x + off] : [target.x]) {
        if (x < half || x > W - half || firstInLine(open, x) !== target) continue;
        if (aim === null || Math.abs(x - s.turretX) < Math.abs(aim - s.turretX)) aim = x;
      }
    }
    if (aim === null) continue;
    return { move: 0, targetX: aim, fire: Math.abs(aim - s.turretX) < 2 && firstInLine(open, s.turretX) === target };
  }
  const drift = s.turretX < W / 2 - 40 ? 1 : s.turretX > W / 2 + 40 ? -1 : 0;
  return { move: drift, targetX: null, fire: false };
}
