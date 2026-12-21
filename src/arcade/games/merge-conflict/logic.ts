/** Merge Conflict: pick the resolution that keeps the required behaviour. */

export const ROUND_COUNT = 6;
export const FIRST_POINTS = 130;
export const LATER_POINTS = 80;

export interface MergeChoice {
  id: string;
  label: string;
  code: string;
}

export interface MergeRound {
  id: string;
  title: string;
  ours: string;
  theirs: string;
  testName: string;
  choices: MergeChoice[];
  correctId: string;
  lesson: string;
}

export const ROUNDS: MergeRound[] = [
  {
    id: 'timeout',
    title: 'Both sides changed the request timeout.',
    ours: 'timeoutMs = 2000',
    theirs: 'timeoutMs = 5000  // slow partner',
    testName: 'partner calls may take up to 5 seconds',
    correctId: 'theirs',
    lesson: 'The test requires the longer timeout. Keeping our 2 second value fails the partner call.',
    choices: [
      { id: 'ours', label: 'Keep ours', code: 'timeoutMs = 2000' },
      { id: 'theirs', label: 'Keep theirs', code: 'timeoutMs = 5000' },
      { id: 'both', label: 'Keep both lines', code: 'timeoutMs = 2000\ntimeoutMs = 5000' },
    ],
  },
  {
    id: 'rename',
    title: 'One side renamed a function; the other fixed a bug inside it.',
    ours: 'function loadUser() { return readCache() ?? readDb() }',
    theirs: 'function fetchUser() { return readCache() }',
    testName: 'a cache miss falls back to the database',
    correctId: 'merged',
    lesson: 'The new name and the fallback both have to survive. Taking only one side drops the other change.',
    choices: [
      { id: 'ours', label: 'Keep ours', code: 'function loadUser() { return readCache() ?? readDb() }' },
      { id: 'theirs', label: 'Keep theirs', code: 'function fetchUser() { return readCache() }' },
      { id: 'merged', label: 'Keep the new name and the fallback', code: 'function fetchUser() { return readCache() ?? readDb() }' },
    ],
  },
  {
    id: 'flag',
    title: 'A feature flag default changed on both branches.',
    ours: 'searchV2 = false',
    theirs: 'searchV2 = true',
    testName: 'search v2 stays off until the owner turns it on',
    correctId: 'ours',
    lesson: 'The test says the flag stays off by default. Their change turns it on for everyone.',
    choices: [
      { id: 'ours', label: 'Keep ours', code: 'searchV2 = false' },
      { id: 'theirs', label: 'Keep theirs', code: 'searchV2 = true' },
      { id: 'drop', label: 'Remove the flag', code: '// flag removed' },
    ],
  },
  {
    id: 'import',
    title: 'Each branch added a different import.',
    ours: 'import { audit } from "./audit"',
    theirs: 'import { limit } from "./limit"',
    testName: 'the handler writes an audit line and applies the rate limit',
    correctId: 'both',
    lesson: 'The two imports do not conflict in meaning. The handler needs both.',
    choices: [
      { id: 'ours', label: 'Keep only the audit import', code: 'import { audit } from "./audit"' },
      { id: 'theirs', label: 'Keep only the limit import', code: 'import { limit } from "./limit"' },
      { id: 'both', label: 'Keep both imports', code: 'import { audit } from "./audit"\nimport { limit } from "./limit"' },
    ],
  },
  {
    id: 'guard',
    title: 'One branch added an auth check; the other reordered the handler.',
    ours: 'if (!user) return 401\nreturn save(body)',
    theirs: 'return save(body)',
    testName: 'a missing user is rejected before save',
    correctId: 'ours',
    lesson: 'The auth check has to stay in front of save. Their version saves without a user.',
    choices: [
      { id: 'ours', label: 'Keep the auth check', code: 'if (!user) return 401\nreturn save(body)' },
      { id: 'theirs', label: 'Keep their shorter handler', code: 'return save(body)' },
      { id: 'after', label: 'Save first, then check', code: 'const result = save(body)\nif (!user) return 401\nreturn result' },
    ],
  },
  {
    id: 'message',
    title: 'Both sides edited the same error message.',
    ours: 'return "Sign in to continue"',
    theirs: 'return "Sign in to continue."',
    testName: 'the message asks the visitor to sign in',
    correctId: 'either',
    lesson: 'Both messages pass the test. The period does not change the meaning, so either side is fine.',
    choices: [
      { id: 'ours', label: 'Keep ours', code: 'return "Sign in to continue"' },
      { id: 'theirs', label: 'Keep theirs', code: 'return "Sign in to continue."' },
      { id: 'either', label: 'Either message is fine', code: 'return "Sign in to continue"' },
      { id: 'empty', label: 'Return an empty message', code: 'return ""' },
    ],
  },
];

export interface MergeState {
  index: number;
  score: number;
  picks: number;
  choice: string | null;
  revealed: boolean;
  correct: boolean | null;
  done: boolean;
}

export function createMerge(): MergeState {
  return { index: 0, score: 0, picks: 0, choice: null, revealed: false, correct: null, done: false };
}

export function currentMerge(state: MergeState): MergeRound {
  return ROUNDS[Math.min(state.index, ROUNDS.length - 1)]!;
}

export function choicePasses(round: MergeRound, choiceId: string): boolean {
  if (round.correctId === 'either') return choiceId === 'ours' || choiceId === 'theirs' || choiceId === 'either';
  return choiceId === round.correctId;
}

export function pickChoice(state: MergeState, choiceId: string): MergeState {
  if (state.done || state.revealed) return state;
  const round = currentMerge(state);
  if (!round.choices.some((choice) => choice.id === choiceId)) return state;
  const picks = state.picks + 1;
  const correct = choicePasses(round, choiceId);
  if (!correct) return { ...state, picks, choice: choiceId, correct: false };
  const points = picks === 1 ? FIRST_POINTS : LATER_POINTS;
  return { ...state, picks, choice: choiceId, correct: true, revealed: true, score: state.score + points };
}

export function nextMerge(state: MergeState): MergeState {
  if (!state.revealed || state.done) return state;
  if (state.index + 1 >= ROUNDS.length) return { ...state, done: true };
  return { index: state.index + 1, score: state.score, picks: 0, choice: null, revealed: false, correct: null, done: false };
}

export const DEMO_READ_DIFF_MS = 1200;
export const DEMO_RETHINK_MS = 1400;
export const DEMO_READ_MS = 1500;

export type MergeDemoMove = { kind: 'pick'; choiceId: string; delay: number } | { kind: 'next'; delay: number };

/** Choices the autopilot picks in order for a round: a failing one first on some rounds (varied by `run`). */
export function demoPicks(round: MergeRound, index: number, run: number): string[] {
  const passing = round.choices.filter((choice) => choicePasses(round, choice.id));
  const failing = round.choices.filter((choice) => !choicePasses(round, choice.id));
  const answer = passing[run % passing.length]!.id;
  if ((index + run) % 2 === 0 || !failing.length) return [answer];
  return [failing[run % failing.length]!.id, answer];
}

/** Attract-mode autopilot: one pick per call after reading the diff, then on to the next pull request. */
export function demoMergeMove(state: MergeState, run: number): MergeDemoMove | null {
  if (state.done) return null;
  if (state.revealed) return { kind: 'next', delay: DEMO_READ_MS };
  const picks = demoPicks(currentMerge(state), state.index, run);
  const choiceId = picks[Math.min(state.picks, picks.length - 1)]!;
  return { kind: 'pick', choiceId, delay: state.picks > 0 ? DEMO_RETHINK_MS : DEMO_READ_DIFF_MS };
}

export function applyMergeDemoMove(state: MergeState, move: MergeDemoMove): MergeState {
  return move.kind === 'pick' ? pickChoice(state, move.choiceId) : nextMerge(state);
}
