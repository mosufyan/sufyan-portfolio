import { createRng } from '../../engine/input';
import type { Scenario, ScenarioFields, Verdict } from './scenarios';

export const ROUND_SIZE = 10;
/** Each run has at least this many phish and this many legit items. */
export const MIN_PER_VERDICT = 3;
export const BASE_POINTS = 100;
export const STREAK_BONUS = 20;

export type RunPhase = 'question' | 'reveal' | 'done';

export interface AnswerResult {
  choice: Verdict;
  correct: boolean;
  points: number;
  /** Consecutive correct answers before this one. */
  streakBefore: number;
}

export interface RunState {
  round: Scenario[];
  index: number;
  score: number;
  streak: number;
  bestStreak: number;
  phase: RunPhase;
  results: AnswerResult[];
}

export interface Segment {
  text: string;
  /** Indices of the tells covering this segment; empty for plain text. */
  tells: number[];
}

function shuffle<T>(items: readonly T[], rng: () => number): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** A seeded pick of `size` unique scenarios with at least `minEach` of each verdict (when the bank allows). */
export function pickRound(bank: readonly Scenario[], seed: number, size = ROUND_SIZE, minEach = MIN_PER_VERDICT): Scenario[] {
  const rng = createRng(seed);
  const phish = shuffle(
    bank.filter((s) => s.verdict === 'phish'),
    rng
  );
  const legit = shuffle(
    bank.filter((s) => s.verdict === 'legit'),
    rng
  );
  const each = Math.min(minEach, Math.floor(size / 2));
  const chosen = [...phish.slice(0, each), ...legit.slice(0, each)];
  const rest = shuffle([...phish.slice(each), ...legit.slice(each)], rng);
  chosen.push(...rest.slice(0, Math.max(0, size - chosen.length)));
  return shuffle(chosen, rng);
}

export function createRun(bank: readonly Scenario[], seed: number, size = ROUND_SIZE): RunState {
  return { round: pickRound(bank, seed, size), index: 0, score: 0, streak: 0, bestStreak: 0, phase: 'question', results: [] };
}

export function pointsFor(correct: boolean, streakBefore: number): number {
  return correct ? BASE_POINTS + STREAK_BONUS * streakBefore : 0;
}

export function currentScenario(s: RunState): Scenario | undefined {
  return s.round[s.index];
}

/** Lock in an answer for the current scenario. Ignored outside the question phase. */
export function answerScenario(s: RunState, choice: Verdict): RunState {
  const scenario = currentScenario(s);
  if (s.phase !== 'question' || !scenario) return s;
  const correct = scenario.verdict === choice;
  const points = pointsFor(correct, s.streak);
  const streak = correct ? s.streak + 1 : 0;
  return {
    ...s,
    score: s.score + points,
    streak,
    bestStreak: Math.max(s.bestStreak, streak),
    phase: 'reveal',
    results: [...s.results, { choice, correct, points, streakBefore: s.streak }],
  };
}

/** Leave the reveal: on to the next scenario, or `done` after the last one. */
export function nextScenario(s: RunState): RunState {
  if (s.phase !== 'reveal') return s;
  const index = s.index + 1;
  return index >= s.round.length ? { ...s, phase: 'done' } : { ...s, index, phase: 'question' };
}

export function isLastScenario(s: RunState): boolean {
  return s.index >= s.round.length - 1;
}

/** Share of scenarios the demo autopilot gets wrong, so the "Not quite" reveal shows up too. */
export const DEMO_MISS_RATE = 0.15;

/** The demo autopilot's verdict for each scenario of a round: the right one, except for a seeded few. */
export function demoVerdicts(round: readonly Scenario[], seed: number): Verdict[] {
  const rng = createRng(seed);
  return round.map((s, i) => {
    const miss = i > 0 && rng() < DEMO_MISS_RATE;
    return miss ? (s.verdict === 'phish' ? 'legit' : 'phish') : s.verdict;
  });
}

/** Every string of a scenario that can be shown (and therefore highlighted). */
export function fieldTexts(fields: ScenarioFields): string[] {
  const out: string[] = [];
  for (const key of ['context', 'from', 'subject', 'body', 'cta', 'url'] as const) {
    const v = fields[key];
    if (v) out.push(v);
  }
  return out.concat(fields.scopes ?? []);
}

/**
 * Split `text` into plain and highlighted segments for the given tell strings (all occurrences).
 * Overlapping matches merge into one segment carrying every tell index involved; touching
 * (adjacent) matches stay separate. Concatenating the segments always gives back `text`.
 */
export function splitHighlights(text: string, tells: readonly string[]): Segment[] {
  const ranges: Array<{ start: number; end: number; tells: number[] }> = [];
  tells.forEach((needle, tell) => {
    if (!needle) return;
    let from = 0;
    for (;;) {
      const at = text.indexOf(needle, from);
      if (at < 0) break;
      ranges.push({ start: at, end: at + needle.length, tells: [tell] });
      from = at + needle.length;
    }
  });
  ranges.sort((a, b) => a.start - b.start || b.end - a.end);

  const merged: typeof ranges = [];
  for (const r of ranges) {
    const last = merged[merged.length - 1];
    if (last && r.start < last.end) {
      last.end = Math.max(last.end, r.end);
      for (const t of r.tells) if (!last.tells.includes(t)) last.tells.push(t);
    } else {
      merged.push({ ...r, tells: [...r.tells] });
    }
  }

  const segments: Segment[] = [];
  let pos = 0;
  for (const r of merged) {
    if (r.start > pos) segments.push({ text: text.slice(pos, r.start), tells: [] });
    segments.push({ text: text.slice(r.start, r.end), tells: r.tells.sort((a, b) => a - b) });
    pos = r.end;
  }
  if (pos < text.length || segments.length === 0) segments.push({ text: text.slice(pos), tells: [] });
  return segments;
}
