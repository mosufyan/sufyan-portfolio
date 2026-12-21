/** Recall or Reject: keep only the passages that support the answer. */

export const ROUND_COUNT = 6;
export const FIRST_POINTS = 140;
export const LATER_POINTS = 80;

export interface Passage {
  id: string;
  text: string;
  support: boolean;
}

export interface RecallRound {
  id: string;
  question: string;
  passages: Passage[];
  lesson: string;
}

export const ROUNDS: RecallRound[] = [
  {
    id: 'cache',
    question: 'Why did checkout slow down?',
    lesson: 'The supporting passage names the cache miss. A passage about a different service does not explain this slowdown.',
    passages: [
      { id: 'a', text: 'Checkout waited 360 ms on a Redis cache miss for the cart.', support: true },
      { id: 'b', text: 'The image CDN had a normal hit rate that afternoon.', support: false },
      { id: 'c', text: 'Cart reads fall back to the database when Redis misses.', support: true },
      { id: 'd', text: 'Checkout is the page customers use to pay.', support: false },
    ],
  },
  {
    id: 'token',
    question: 'Why was the export rejected?',
    lesson: 'The identity check denied the token. A later database note never ran.',
    passages: [
      { id: 'a', text: 'The identity service rejected the token before the export started.', support: true },
      { id: 'b', text: 'The export database was healthy and accepted other jobs.', support: false },
      { id: 'c', text: 'Exports write a file to object storage after auth succeeds.', support: false },
      { id: 'd', text: 'The token had expired two hours earlier.', support: true },
    ],
  },
  {
    id: 'flag',
    question: 'Should search v2 be on for every visitor?',
    lesson: 'The runbook keeps the flag off until the owner enables it. A design note about v2 is not the rollout rule.',
    passages: [
      { id: 'a', text: 'Search v2 stays off until the owner turns the flag on.', support: true },
      { id: 'b', text: 'Search v2 adds typo tolerance and a new ranking model.', support: false },
      { id: 'c', text: 'The default in the current release is searchV2 = false.', support: true },
      { id: 'd', text: 'Visitors can already use classic search.', support: false },
    ],
  },
  {
    id: 'backup',
    question: 'What must the nightly backup be allowed to do?',
    lesson: 'A copy reads the audit bucket and writes the archive. Delete is not required.',
    passages: [
      { id: 'a', text: 'The backup reads the audit bucket and writes the archive bucket.', support: true },
      { id: 'b', text: 'Deleting old audit objects is a separate retention job.', support: false },
      { id: 'c', text: 'The archive bucket stores last night’s copy.', support: true },
      { id: 'd', text: 'Backups run at 02:00 in the primary region.', support: false },
    ],
  },
  {
    id: 'retry',
    question: 'What made the payment trace longer?',
    lesson: 'Retries after a slow authorize call added time. The ledger write stayed fast.',
    passages: [
      { id: 'a', text: 'The payment service retried the bank authorize call three times.', support: true },
      { id: 'b', text: 'The ledger write finished in 12 ms.', support: false },
      { id: 'c', text: 'Each retry waited on the same slow bank API.', support: true },
      { id: 'd', text: 'Payments is the service that charges a card.', support: false },
    ],
  },
  {
    id: 'region',
    question: 'Why could the new region not reach the API?',
    lesson: 'Name lookup failed, so the connection never started. The API itself was not the failing span.',
    passages: [
      { id: 'a', text: 'DNS lookup for the API name timed out in the new region.', support: true },
      { id: 'b', text: 'The events API accepted traffic from the old region.', support: false },
      { id: 'c', text: 'No connection was opened because the name never resolved.', support: true },
      { id: 'd', text: 'The new region has three availability zones.', support: false },
    ],
  },
];

export function supportingIds(round: RecallRound): string[] {
  return round.passages.filter((passage) => passage.support).map((passage) => passage.id);
}

export function sameSet(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const set = new Set(a);
  return b.every((id) => set.has(id));
}

export interface RecallState {
  index: number;
  score: number;
  submits: number;
  kept: string[];
  revealed: boolean;
  correct: boolean | null;
  done: boolean;
}

export function createRecall(): RecallState {
  return { index: 0, score: 0, submits: 0, kept: [], revealed: false, correct: null, done: false };
}

export function currentRecall(state: RecallState): RecallRound {
  return ROUNDS[Math.min(state.index, ROUNDS.length - 1)]!;
}

export function togglePassage(state: RecallState, id: string): RecallState {
  if (state.done || state.revealed) return state;
  const round = currentRecall(state);
  if (!round.passages.some((passage) => passage.id === id)) return state;
  const kept = state.kept.includes(id) ? state.kept.filter((item) => item !== id) : [...state.kept, id];
  return { ...state, kept, correct: null };
}

export function submitRecall(state: RecallState): RecallState {
  if (state.done || state.revealed) return state;
  const submits = state.submits + 1;
  const correct = sameSet(state.kept, supportingIds(currentRecall(state)));
  if (!correct) return { ...state, submits, correct: false };
  const points = submits === 1 ? FIRST_POINTS : LATER_POINTS;
  return { ...state, submits, correct: true, revealed: true, score: state.score + points };
}

export function nextRecall(state: RecallState): RecallState {
  if (!state.revealed || state.done) return state;
  if (state.index + 1 >= ROUNDS.length) return { ...state, done: true };
  return { index: state.index + 1, score: state.score, submits: 0, kept: [], revealed: false, correct: null, done: false };
}

export const DEMO_STEP_MS = 1000;
export const DEMO_RETHINK_MS = 1400;
export const DEMO_READ_MS = 1500;

export type RecallDemoMove =
  | { kind: 'toggle'; id: string; delay: number }
  | { kind: 'submit'; delay: number }
  | { kind: 'next'; delay: number };

/** Passages the autopilot keeps: the supporting set, except a first-try slip on some rounds (varied by `run`). */
export function demoKept(round: RecallRound, index: number, run: number, submits: number): string[] {
  const support = supportingIds(round);
  if (submits > 0 || (index + run) % 3 !== 1) return support;
  if (run % 2 === 0) return support.slice(0, -1);
  const distractors = round.passages.filter((passage) => !passage.support);
  return [...support, distractors[run % distractors.length]!.id];
}

/** Attract-mode autopilot: one visible decision per call, reading passages top to bottom. */
export function demoRecallMove(state: RecallState, run: number): RecallDemoMove | null {
  if (state.done) return null;
  if (state.revealed) return { kind: 'next', delay: DEMO_READ_MS };
  const round = currentRecall(state);
  const want = demoKept(round, state.index, run, state.submits);
  const flip = round.passages.find((passage) => want.includes(passage.id) !== state.kept.includes(passage.id));
  if (flip) return { kind: 'toggle', id: flip.id, delay: state.correct === false ? DEMO_RETHINK_MS : DEMO_STEP_MS };
  return { kind: 'submit', delay: DEMO_STEP_MS };
}

export function applyRecallDemoMove(state: RecallState, move: RecallDemoMove): RecallState {
  if (move.kind === 'toggle') return togglePassage(state, move.id);
  if (move.kind === 'submit') return submitRecall(state);
  return nextRecall(state);
}
