/** Query Lab: filter an in-memory event table with chips. Nothing the visitor types is executed. */

import { createRng } from '../../engine/input';

export const PUZZLE_COUNT = 6;
export const FIRST_POINTS = 150;
export const LATER_POINTS = 90;

export interface EventRow {
  id: string;
  user: string;
  host: string;
  action: string;
  result: 'ok' | 'fail';
  hour: number;
}

export const EVENTS: EventRow[] = [
  { id: 'e1', user: 'ada', host: 'vpn-1', action: 'login', result: 'ok', hour: 1 },
  { id: 'e2', user: 'ada', host: 'db-1', action: 'query', result: 'ok', hour: 2 },
  { id: 'e3', user: 'ben', host: 'vpn-1', action: 'login', result: 'fail', hour: 2 },
  { id: 'e4', user: 'ben', host: 'vpn-1', action: 'login', result: 'fail', hour: 3 },
  { id: 'e5', user: 'chen', host: 'app-2', action: 'deploy', result: 'ok', hour: 3 },
  { id: 'e6', user: 'ada', host: 'db-1', action: 'export', result: 'ok', hour: 4 },
  { id: 'e7', user: 'ben', host: 'db-1', action: 'login', result: 'ok', hour: 4 },
  { id: 'e8', user: 'chen', host: 'vpn-1', action: 'login', result: 'ok', hour: 5 },
  { id: 'e9', user: 'ada', host: 'app-2', action: 'login', result: 'fail', hour: 5 },
  { id: 'e10', user: 'dee', host: 'db-1', action: 'query', result: 'fail', hour: 6 },
];

export interface QueryChip {
  id: string;
  label: string;
  match: (row: EventRow) => boolean;
}

export const CHIPS: QueryChip[] = [
  { id: 'user-ada', label: 'user = ada', match: (row) => row.user === 'ada' },
  { id: 'user-ben', label: 'user = ben', match: (row) => row.user === 'ben' },
  { id: 'host-vpn', label: 'host = vpn-1', match: (row) => row.host === 'vpn-1' },
  { id: 'host-db', label: 'host = db-1', match: (row) => row.host === 'db-1' },
  { id: 'login', label: 'action = login', match: (row) => row.action === 'login' },
  { id: 'fail', label: 'result = fail', match: (row) => row.result === 'fail' },
  { id: 'after-3', label: 'hour ≥ 4', match: (row) => row.hour >= 4 },
  { id: 'export', label: 'action = export', match: (row) => row.action === 'export' },
];

export interface QueryPuzzle {
  id: string;
  question: string;
  /** Chip ids offered for this puzzle. */
  chips: string[];
  expected: string[];
  lesson: string;
}

function idsWhere(pred: (row: EventRow) => boolean): string[] {
  return EVENTS.filter(pred).map((row) => row.id);
}

export const PUZZLES: QueryPuzzle[] = [
  {
    id: 'ben-fails',
    question: 'Which rows are failed logins by ben?',
    chips: ['user-ben', 'user-ada', 'login', 'fail', 'host-vpn'],
    expected: idsWhere((row) => row.user === 'ben' && row.action === 'login' && row.result === 'fail'),
    lesson: 'A failed login is action login and result fail. Ben also has a successful login later, so result matters.',
  },
  {
    id: 'ada-db',
    question: 'Which rows show ada on db-1?',
    chips: ['user-ada', 'user-ben', 'host-db', 'host-vpn', 'login'],
    expected: idsWhere((row) => row.user === 'ada' && row.host === 'db-1'),
    lesson: 'Two filters together: the user and the host. Either one alone leaves extra rows.',
  },
  {
    id: 'late',
    question: 'Which rows happened at hour 4 or later?',
    chips: ['after-3', 'fail', 'login', 'host-db'],
    expected: idsWhere((row) => row.hour >= 4),
    lesson: 'The time filter is enough. Adding action or host would hide rows the question asked for.',
  },
  {
    id: 'vpn-fails',
    question: 'Which failed events happened on vpn-1?',
    chips: ['host-vpn', 'host-db', 'fail', 'login', 'user-ben'],
    expected: idsWhere((row) => row.host === 'vpn-1' && row.result === 'fail'),
    lesson: 'The question asks for failed events, not only failed logins. Both of ben’s failures are on vpn-1.',
  },
  {
    id: 'exports',
    question: 'Which rows are exports?',
    chips: ['export', 'user-ada', 'host-db', 'fail', 'after-3'],
    expected: idsWhere((row) => row.action === 'export'),
    lesson: 'Only one export exists. Extra chips that happen to be true for that row still work, but the action chip is the direct answer.',
  },
  {
    id: 'ada-fail',
    question: 'Which row is ada’s failed login?',
    chips: ['user-ada', 'login', 'fail', 'host-vpn', 'after-3'],
    expected: idsWhere((row) => row.user === 'ada' && row.action === 'login' && row.result === 'fail'),
    lesson: 'Ada has a successful VPN login and a failed app login. User plus fail is enough here; login alone is not.',
  },
];

export function chipById(id: string): QueryChip | undefined {
  return CHIPS.find((chip) => chip.id === id);
}

/** Rows that match every selected chip. No chips means every row. */
export function runChips(selected: readonly string[]): EventRow[] {
  const chips = selected.map(chipById).filter((chip): chip is QueryChip => Boolean(chip));
  return EVENTS.filter((row) => chips.every((chip) => chip.match(row)));
}

export function sameIds(rows: readonly EventRow[], expected: readonly string[]): boolean {
  if (rows.length !== expected.length) return false;
  const got = new Set(rows.map((row) => row.id));
  return expected.every((id) => got.has(id));
}

export interface LabState {
  index: number;
  score: number;
  checks: number;
  selected: string[];
  revealed: boolean;
  lastCorrect: boolean | null;
  done: boolean;
}

export function createLab(): LabState {
  return { index: 0, score: 0, checks: 0, selected: [], revealed: false, lastCorrect: null, done: false };
}

export function currentPuzzle(state: LabState): QueryPuzzle {
  return PUZZLES[Math.min(state.index, PUZZLES.length - 1)]!;
}

export function toggleChip(state: LabState, chipId: string): LabState {
  if (state.done || state.revealed) return state;
  const puzzle = currentPuzzle(state);
  if (!puzzle.chips.includes(chipId)) return state;
  const selected = state.selected.includes(chipId)
    ? state.selected.filter((id) => id !== chipId)
    : [...state.selected, chipId];
  return { ...state, selected, lastCorrect: null };
}

export function checkResult(state: LabState): LabState {
  if (state.done || state.revealed) return state;
  const puzzle = currentPuzzle(state);
  const checks = state.checks + 1;
  const correct = sameIds(runChips(state.selected), puzzle.expected);
  if (!correct) return { ...state, checks, lastCorrect: false };
  const points = checks === 1 ? FIRST_POINTS : LATER_POINTS;
  return { ...state, checks, lastCorrect: true, revealed: true, score: state.score + points };
}

export function nextPuzzle(state: LabState): LabState {
  if (!state.revealed || state.done) return state;
  if (state.index + 1 >= PUZZLES.length) return { ...state, done: true };
  return { index: state.index + 1, score: state.score, checks: 0, selected: [], revealed: false, lastCorrect: null, done: false };
}

/** Fewest offered chips (earliest in the chip row on ties) whose result is the answer. */
export function solveChips(puzzle: QueryPuzzle): string[] {
  let best: string[] | null = null;
  for (let mask = 1; mask < 1 << puzzle.chips.length; mask++) {
    const chips = puzzle.chips.filter((_, i) => mask & (1 << i));
    if ((!best || chips.length < best.length) && sameIds(runChips(chips), puzzle.expected)) best = chips;
  }
  return best ?? [];
}

/** Share of multi-chip demo puzzles where the autopilot checks too early and gets it wrong. */
export const DEMO_EARLY_CHECK_RATE = 0.35;

export interface DemoPlan {
  chips: string[];
  /** Check after the first chip, before the result answers the question. */
  earlyCheck: boolean;
}

export function demoScript(seed: number): DemoPlan[] {
  const rng = createRng(seed);
  return PUZZLES.map((puzzle) => {
    const chips = solveChips(puzzle);
    return { chips, earlyCheck: chips.length > 1 && rng() < DEMO_EARLY_CHECK_RATE };
  });
}

export type DemoAction = { type: 'toggle'; chipId: string } | { type: 'check' } | { type: 'next' };

/** Next autopilot move: add the planned chips one by one, then check; after the reveal, move on. */
export function demoAction(state: LabState, script: readonly DemoPlan[]): DemoAction {
  if (state.revealed) return { type: 'next' };
  const plan = script[state.index] ?? { chips: solveChips(currentPuzzle(state)), earlyCheck: false };
  const added = plan.chips.filter((id) => state.selected.includes(id)).length;
  if (plan.earlyCheck && added === 1 && state.checks === 0) return { type: 'check' };
  const chipId = plan.chips.find((id) => !state.selected.includes(id));
  return chipId ? { type: 'toggle', chipId } : { type: 'check' };
}
