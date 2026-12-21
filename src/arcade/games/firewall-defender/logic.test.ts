import { describe, expect, it } from 'vitest';
import {
  beamHits,
  BREACH_DAMAGE,
  createDefender,
  demoInput,
  FALSE_POSITIVE_DAMAGE,
  FALSE_POSITIVE_PENALTY,
  fallSpeed,
  MAX_BEAMS,
  MAX_HP,
  newThreats,
  packetWidth,
  SERVED_BONUS,
  SERVER_Y,
  spawnInterval,
  stepDefender,
  threatsForWave,
  TURRET_W,
  waveQuota,
  type DefenderInput,
  type DefenderState,
  type Packet,
} from './logic';

const idle: DefenderInput = { move: 0, targetX: null, fire: false };
const fire: DefenderInput = { move: 0, targetX: null, fire: true };
const run = (s: DefenderState, ms: number, input = idle) => {
  let next = s;
  for (let t = 0; t < ms; t += 16) next = stepDefender(next, 16, input);
  return next;
};
/** No spawning and no wave changes: only the packets a test places. */
const quiet = (s: DefenderState): DefenderState => ({ ...s, waveBreak: 1e9 });
const packet = (kind: Packet['kind'], label: string, x: number, y: number, small = false): Packet => ({
  id: 900 + Math.round(y),
  kind,
  label,
  x,
  y,
  w: small ? 24 : packetWidth(label),
  h: small ? 24 : 30,
  vy: 0.05,
  small,
});

describe('firewall defender', () => {
  it('spawns the same packets for the same seed and different ones for another seed', () => {
    const snapshot = (s: DefenderState) => s.packets.map((p) => [p.kind, p.label, Math.round(p.x), Math.round(p.y)]);
    const a = run(createDefender({ seed: 7 }), 8000);
    const b = run(createDefender({ seed: 7 }), 8000);
    const c = run(createDefender({ seed: 8 }), 8000);
    expect(a.packets.length).toBeGreaterThan(2);
    expect(snapshot(a)).toEqual(snapshot(b));
    expect(snapshot(c)).not.toEqual(snapshot(a));
    expect(a.packets.every((p) => p.x - p.w / 2 >= 0 && p.x + p.w / 2 <= 480)).toBe(true);
  });

  it('detects beam hits only when the beam overlaps the packet', () => {
    const p = packet('malicious', 'SQLi', 200, 300);
    expect(beamHits({ id: 1, x: 200, y: 290 }, p)).toBe(true);
    expect(beamHits({ id: 1, x: 200 + p.w / 2 + 5, y: 290 }, p)).toBe(false);
    expect(beamHits({ id: 1, x: 200, y: 340 }, p)).toBe(false);
  });

  it('fires with a cooldown and caps beams on screen', () => {
    let s = quiet(createDefender({ seed: 1 }));
    s = stepDefender(s, 16, fire);
    expect(s.beams).toHaveLength(1);
    s = run(s, 160, fire);
    expect(s.beams).toHaveLength(1);
    s = run(s, 3000, fire);
    expect(s.beams.length).toBeLessThanOrEqual(MAX_BEAMS);
  });

  it('shooting a malicious packet blocks it and scores more in later waves', () => {
    const base = quiet(createDefender({ seed: 2 }));
    const target = packet('malicious', 'XSS', 240, 300);
    const w1 = run({ ...base, packets: [target] }, 800, fire);
    expect(w1.blocked).toBe(1);
    expect(w1.packets).toHaveLength(0);
    expect(w1.hp).toBe(MAX_HP);
    const w3 = run({ ...base, wave: 3, packets: [target] }, 800, fire);
    expect(w3.score).toBeGreaterThan(w1.score);
  });

  it('shooting a legit packet is a false positive: score penalty and small HP loss', () => {
    const base = quiet(createDefender({ seed: 3 }));
    const s = run({ ...base, score: 500, packets: [packet('legit', 'GET /home', 240, 300)] }, 800, fire);
    expect(s.falsePositives).toBe(1);
    expect(s.score).toBe(500 - FALSE_POSITIVE_PENALTY);
    expect(s.hp).toBe(MAX_HP - FALSE_POSITIVE_DAMAGE);
    const broke = run({ ...base, score: 30, packets: [packet('legit', 'user', 240, 300)] }, 800, fire);
    expect(broke.score).toBe(0);
  });

  it('legit traffic reaching the server earns a bonus; attacks cost HP and can end the game', () => {
    const base = quiet(createDefender({ seed: 4 }));
    const nearServer = SERVER_Y - 20;
    const served = run({ ...base, packets: [packet('legit', 'health', 100, nearServer)] }, 200);
    expect(served.score).toBe(SERVED_BONUS);
    expect(served.served).toBe(1);
    const hit = run({ ...base, packets: [packet('malicious', 'RCE', 100, nearServer)] }, 200);
    expect(hit.hp).toBe(MAX_HP - BREACH_DAMAGE);
    expect(hit.over).toBe(false);
    const dead = run({ ...base, hp: 10, score: 1234, packets: [packet('malicious', 'bot', 100, nearServer)] }, 200);
    expect(dead.hp).toBe(0);
    expect(dead.over).toBe(true);
    expect(stepDefender(dead, 16, fire)).toBe(dead);
    expect(dead.score).toBe(1234);
  });

  it('moves the turret by keys or toward a pointer, inside the play area', () => {
    const s = quiet(createDefender({ seed: 5 }));
    expect(run(s, 500, { move: -1, targetX: null, fire: false }).turretX).toBeLessThan(s.turretX);
    expect(run(s, 5000, { move: 1, targetX: null, fire: false }).turretX).toBeLessThanOrEqual(480 - TURRET_W / 2);
    expect(run(s, 400, { move: 0, targetX: 100, fire: false }).turretX).toBeCloseTo(100);
  });

  it('starts a faster, busier wave with more attack variety after the quota', () => {
    const s = createDefender({ seed: 6 });
    const ended = stepDefender({ ...s, waveBreak: 0, spawnedInWave: s.waveQuota, packets: [] }, 16, idle);
    expect(ended.wave).toBe(2);
    expect(ended.spawnedInWave).toBe(0);
    expect(ended.waveBreak).toBeGreaterThan(0);
    expect(ended.events.some((e) => e.kind === 'wave')).toBe(true);
    expect(waveQuota(3)).toBeGreaterThan(waveQuota(1));
    expect(spawnInterval(3)).toBeLessThan(spawnInterval(1));
    expect(fallSpeed(3)).toBeGreaterThan(fallSpeed(1));
    expect(fallSpeed(3, true)).toBeLessThan(fallSpeed(3));
    expect(threatsForWave(1)).not.toContain('DDoS');
    expect(threatsForWave(3)).toEqual(expect.arrayContaining(['DDoS', 'RCE', 'brute-force', 'SQLi']));
    expect(newThreats(3)).toEqual(['DDoS']);
    const waiting = stepDefender({ ...s, waveBreak: 0, spawnedInWave: s.waveQuota, packets: [packet('legit', 'user', 50, 100)] }, 16, idle);
    expect(waiting.wave).toBe(1);
  });

  it('the demo autopilot blocks attacks, lets users through and survives two minutes', () => {
    for (let seed = 1; seed <= 8; seed++) {
      let s = createDefender({ seed });
      while (!s.over && s.elapsed < 120_000) s = stepDefender(s, 1000 / 60, demoInput(s));
      expect(s.over).toBe(false);
      expect(s.wave).toBeGreaterThanOrEqual(4);
      expect(s.blocked).toBeGreaterThan(50);
      expect(s.served).toBeGreaterThan(20);
      expect(s.falsePositives).toBeLessThanOrEqual(3);
    }
  });

  it('the demo autopilot holds fire when user traffic is in the line of fire', () => {
    const base = quiet(createDefender({ seed: 12 }));
    const attack = packet('malicious', 'brute-force', 240, 200);
    const user = packet('legit', 'user', 240, 380);
    expect(demoInput({ ...base, packets: [attack] })).toMatchObject({ targetX: 240, fire: true });
    const aside = demoInput({ ...base, packets: [attack, user] });
    expect(aside.fire).toBe(false);
    expect(Math.abs((aside.targetX ?? 240) - 240)).toBeGreaterThan(user.w / 2);
    const lined = { ...base, turretX: aside.targetX ?? 240, packets: [attack, user] };
    expect(demoInput(lined).fire).toBe(true);
    const hidden = { ...base, packets: [packet('malicious', 'SQLi', 240, 200), user] };
    expect(demoInput(hidden).fire).toBe(false);
    expect(demoInput({ ...base, packets: [user] })).toMatchObject({ targetX: null, fire: false });
  });

  it('a DDoS spawns a swarm of small malicious packets', () => {
    let s: DefenderState = { ...createDefender({ seed: 11 }), wave: 3, waveBreak: 0, waveQuota: 1000 };
    let swarm: Packet[] = [];
    for (let i = 0; i < 4000 && swarm.length === 0; i++) {
      s = stepDefender({ ...s, hp: MAX_HP }, 16, idle);
      swarm = s.packets.filter((p) => p.small);
    }
    expect(swarm.length).toBeGreaterThanOrEqual(4);
    expect(swarm.every((p) => p.kind === 'malicious' && p.label === 'DDoS')).toBe(true);
  });
});
