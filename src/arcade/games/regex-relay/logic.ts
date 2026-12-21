/**
 * Regex Relay matcher. Visitor patterns are parsed by this file.
 * A JavaScript RegExp is never built from visitor input, and matching stops after a step budget.
 */

export const PATTERN_MAX = 40;
export const STEP_BUDGET = 20_000;
export const ROUND_COUNT = 6;
export const FIRST_POINTS = 150;
export const LATER_POINTS = 90;

export interface LogLine {
  id: string;
  text: string;
  bad: boolean;
}

export interface RegexRound {
  id: string;
  prompt: string;
  lines: LogLine[];
  lesson: string;
}

export const ROUNDS: RegexRound[] = [
  {
    id: 'failed-login',
    prompt: 'Catch lines that contain FAIL, and leave the OK lines alone.',
    lesson: 'FAIL is enough here. A pattern that matches every line also matches the clean logins.',
    lines: [
      { id: 'a', text: 'user=ada login OK', bad: false },
      { id: 'b', text: 'user=ben login FAIL', bad: true },
      { id: 'c', text: 'user=chen login OK', bad: false },
      { id: 'd', text: 'user=dee login FAIL', bad: true },
    ],
  },
  {
    id: 'whole-line',
    prompt: 'Catch the line that is exactly DENY.',
    lesson: 'Without ^ and $, DENY also matches DENIED and ALLOW DENY later.',
    lines: [
      { id: 'a', text: 'DENY', bad: true },
      { id: 'b', text: 'DENIED', bad: false },
      { id: 'c', text: 'ALLOW', bad: false },
      { id: 'd', text: 'DENY later', bad: false },
    ],
  },
  {
    id: 'digits',
    prompt: 'Catch lines whose status is three digits.',
    lesson: 'A status is three digits in a row. The word status by itself is not a code.',
    lines: [
      { id: 'a', text: 'GET / 200', bad: true },
      { id: 'b', text: 'GET / 404', bad: true },
      { id: 'c', text: 'GET / status', bad: false },
      { id: 'd', text: 'GET / 20', bad: false },
    ],
  },
  {
    id: 'admin-path',
    prompt: 'Catch requests for /admin, including paths under it.',
    lesson: '/admin matches /admin and /admin/users. /administrator is a different path only if you require the slash or the end.',
    lines: [
      { id: 'a', text: 'GET /admin', bad: true },
      { id: 'b', text: 'GET /admin/users', bad: true },
      { id: 'c', text: 'GET /home', bad: false },
      { id: 'd', text: 'GET /public', bad: false },
    ],
  },
  {
    id: 'hex-id',
    prompt: 'Catch ids that are four hex digits after id=.',
    lesson: 'Hex digits are 0-9 and a-f. A short id or a letter outside a-f should not match.',
    lines: [
      { id: 'a', text: 'id=1a2b', bad: true },
      { id: 'b', text: 'id=00ff', bad: true },
      { id: 'c', text: 'id=12', bad: false },
      { id: 'd', text: 'id=zzzz', bad: false },
    ],
  },
  {
    id: 'error-or-fatal',
    prompt: 'Catch lines that contain ERROR or FATAL.',
    lesson: 'Alternation catches either word. WARN is neither.',
    lines: [
      { id: 'a', text: 'job ERROR disk', bad: true },
      { id: 'b', text: 'job FATAL disk', bad: true },
      { id: 'c', text: 'job WARN disk', bad: false },
      { id: 'd', text: 'job OK', bad: false },
    ],
  },
];

type Atom =
  | { kind: 'lit'; ch: string }
  | { kind: 'any' }
  | { kind: 'class'; chars: Set<string>; negate: boolean }
  | { kind: 'start' }
  | { kind: 'end' };

interface Piece {
  atom: Atom;
  quant: '' | '*' | '+' | '?';
}

export type MatchResult = { ok: true; matched: boolean } | { ok: false; reason: 'invalid' | 'budget' | 'too-long' };

function expandClass(body: string): Set<string> | null {
  const chars = new Set<string>();
  for (let i = 0; i < body.length; i++) {
    const ch = body[i]!;
    if (body[i + 1] === '-' && body[i + 2]) {
      const end = body[i + 2]!;
      const from = ch.charCodeAt(0);
      const to = end.charCodeAt(0);
      if (to < from || to - from > 40) return null;
      for (let code = from; code <= to; code++) chars.add(String.fromCharCode(code));
      i += 2;
    } else if (ch === '\\' || ch === '[' || ch === ']') {
      return null;
    } else {
      chars.add(ch);
    }
  }
  return chars.size ? chars : null;
}

/** Parse one alternative into pieces. Returns null when the syntax is outside the allowed set. */
function parseAlt(source: string): Piece[] | null {
  const pieces: Piece[] = [];
  for (let i = 0; i < source.length; i++) {
    const ch = source[i]!;
    let atom: Atom | null = null;
    if (ch === '^') atom = { kind: 'start' };
    else if (ch === '$') atom = { kind: 'end' };
    else if (ch === '.') atom = { kind: 'any' };
    else if (ch === '[') {
      const close = source.indexOf(']', i + 1);
      if (close < 0) return null;
      let body = source.slice(i + 1, close);
      const negate = body.startsWith('^');
      if (negate) body = body.slice(1);
      const chars = expandClass(body);
      if (!chars) return null;
      atom = { kind: 'class', chars, negate };
      i = close;
    } else if ('*+?|()\\'.includes(ch)) {
      return null;
    } else {
      atom = { kind: 'lit', ch };
    }
    const next = source[i + 1];
    let quant: Piece['quant'] = '';
    if (next === '*' || next === '+' || next === '?') {
      if (atom.kind === 'start' || atom.kind === 'end') return null;
      quant = next;
      i += 1;
    }
    pieces.push({ atom, quant });
  }
  return pieces;
}

function atomMatches(atom: Atom, text: string, index: number): boolean {
  if (atom.kind === 'start') return index === 0;
  if (atom.kind === 'end') return index === text.length;
  if (index >= text.length) return false;
  const ch = text[index]!;
  if (atom.kind === 'any') return true;
  if (atom.kind === 'lit') return ch === atom.ch;
  const inside = atom.chars.has(ch);
  return atom.negate ? !inside : inside;
}

function matchPieces(pieces: readonly Piece[], text: string, pi: number, ti: number, steps: { n: number }): boolean | 'budget' {
  if (++steps.n > STEP_BUDGET) return 'budget';
  if (pi >= pieces.length) return true;
  const piece = pieces[pi]!;
  if (piece.atom.kind === 'start' || piece.atom.kind === 'end') {
    if (!atomMatches(piece.atom, text, ti)) return false;
    return matchPieces(pieces, text, pi + 1, ti, steps);
  }
  if (piece.quant === '') {
    if (!atomMatches(piece.atom, text, ti)) return false;
    return matchPieces(pieces, text, pi + 1, ti + 1, steps);
  }
  if (piece.quant === '?') {
    if (atomMatches(piece.atom, text, ti)) {
      const taken = matchPieces(pieces, text, pi + 1, ti + 1, steps);
      if (taken === 'budget' || taken) return taken;
    }
    return matchPieces(pieces, text, pi + 1, ti, steps);
  }
  // Greedy * and +, then backtrack one character at a time.
  let count = 0;
  if (piece.quant === '+') {
    if (!atomMatches(piece.atom, text, ti)) return false;
    count = 1;
  }
  while (atomMatches(piece.atom, text, ti + count)) {
    count += 1;
    if (count > text.length + 1) break;
  }
  for (let used = count; used >= (piece.quant === '+' ? 1 : 0); used--) {
    const rest = matchPieces(pieces, text, pi + 1, ti + used, steps);
    if (rest === 'budget' || rest) return rest;
  }
  return false;
}

/** True when the pattern matches anywhere in the line, unless ^ or $ anchors it. */
export function matchLine(pattern: string, text: string): MatchResult {
  if (pattern.length > PATTERN_MAX) return { ok: false, reason: 'too-long' };
  if (!pattern) return { ok: false, reason: 'invalid' };
  const alts = pattern.split('|');
  if (alts.some((alt) => alt.length === 0) || alts.length > 4) return { ok: false, reason: 'invalid' };
  const parsed = alts.map(parseAlt);
  if (parsed.some((alt) => alt === null)) return { ok: false, reason: 'invalid' };
  const steps = { n: 0 };
  for (const pieces of parsed) {
    const anchored = pieces![0]?.atom.kind === 'start';
    const starts = anchored ? [0] : Array.from({ length: text.length + 1 }, (_, i) => i);
    for (const start of starts) {
      const hit = matchPieces(pieces!, text, 0, start, steps);
      if (hit === 'budget') return { ok: false, reason: 'budget' };
      if (hit) {
        const ends = pieces!.some((piece) => piece.atom.kind === 'end');
        if (!ends || pieces!.some((piece) => piece.atom.kind === 'end')) {
          // matchPieces already requires $ only at end of text when that atom is reached.
          return { ok: true, matched: true };
        }
      }
    }
  }
  return { ok: true, matched: false };
}

export function gradePattern(round: RegexRound, pattern: string): { correct: boolean; matched: string[]; problem: string | null } {
  const matched: string[] = [];
  for (const line of round.lines) {
    const result = matchLine(pattern, line.text);
    if (!result.ok) return { correct: false, matched, problem: result.reason };
    if (result.matched) matched.push(line.id);
  }
  const want = round.lines.filter((line) => line.bad).map((line) => line.id);
  const correct = want.length === matched.length && want.every((id) => matched.includes(id));
  return { correct, matched, problem: null };
}

export interface RelayState {
  index: number;
  score: number;
  checks: number;
  pattern: string;
  matched: string[];
  revealed: boolean;
  problem: string | null;
  done: boolean;
}

export function createRelay(): RelayState {
  return { index: 0, score: 0, checks: 0, pattern: '', matched: [], revealed: false, problem: null, done: false };
}

export function currentRelay(state: RelayState): RegexRound {
  return ROUNDS[Math.min(state.index, ROUNDS.length - 1)]!;
}

export function setPattern(state: RelayState, pattern: string): RelayState {
  if (state.done || state.revealed) return state;
  const clipped = pattern.slice(0, PATTERN_MAX + 8);
  const preview = gradePattern(currentRelay(state), clipped);
  return { ...state, pattern: clipped, matched: preview.problem ? [] : preview.matched, problem: preview.problem };
}

export function checkPattern(state: RelayState): RelayState {
  if (state.done || state.revealed) return state;
  const checks = state.checks + 1;
  const graded = gradePattern(currentRelay(state), state.pattern);
  if (!graded.correct) return { ...state, checks, matched: graded.matched, problem: graded.problem };
  const points = checks === 1 ? FIRST_POINTS : LATER_POINTS;
  return { ...state, checks, matched: graded.matched, problem: null, revealed: true, score: state.score + points };
}

export function nextRelay(state: RelayState): RelayState {
  if (!state.revealed || state.done) return state;
  if (state.index + 1 >= ROUNDS.length) return { ...state, done: true };
  return { index: state.index + 1, score: state.score, checks: 0, pattern: '', matched: [], revealed: false, problem: null, done: false };
}

/** Attract-mode script: an optional near miss that the answer extends, then a pattern that passes. */
export const DEMO_PATTERNS: Record<string, { slip?: string; answer: string }> = {
  'failed-login': { answer: 'FAIL' },
  'whole-line': { slip: '^DENY', answer: '^DENY$' },
  digits: { slip: '[0-9][0-9]', answer: '[0-9][0-9][0-9]' },
  'admin-path': { answer: '/admin' },
  'hex-id': { slip: 'id=[0-9a-f]', answer: 'id=[0-9a-f][0-9a-f][0-9a-f][0-9a-f]' },
  'error-or-fatal': { slip: 'ERROR', answer: 'ERROR|FATAL' },
};

export const DEMO_THINK_MS = 900;
export const DEMO_KEY_MS = 80;
export const DEMO_RETHINK_MS = 1400;
export const DEMO_READ_MS = 1500;

export type RelayDemoMove = { kind: 'type'; pattern: string; delay: number } | { kind: 'check'; delay: number } | { kind: 'next'; delay: number };

/** Patterns the autopilot checks in order for a round; the slip is skipped on alternate runs. */
export function demoAttempts(round: RegexRound, index: number, run: number): string[] {
  const script = DEMO_PATTERNS[round.id]!;
  return script.slip && (index + run) % 2 === 1 ? [script.slip, script.answer] : [script.answer];
}

/**
 * What the field shows as `text` is typed one key at a time, with `[` auto-closed like an editor.
 * Frames the matcher would reject (an open class, a trailing `|`) are skipped so no syntax error flashes.
 */
export function typingFrames(text: string): string[] {
  const frames: string[] = [];
  for (let i = 1; i <= text.length; i++) {
    let frame = text.slice(0, i);
    if (frame.lastIndexOf('[') > frame.lastIndexOf(']')) frame += ']';
    if (frames.at(-1) !== frame && matchLine(frame, '').ok) frames.push(frame);
  }
  return frames;
}

/** Attract-mode autopilot: types one key (or backspaces one) per call, then checks. */
export function demoRelayMove(state: RelayState, run: number): RelayDemoMove | null {
  if (state.done) return null;
  if (state.revealed) return { kind: 'next', delay: DEMO_READ_MS };
  const attempts = demoAttempts(currentRelay(state), state.index, run);
  const target = attempts[Math.min(state.checks, attempts.length - 1)]!;
  const { pattern } = state;
  if (pattern === target) return { kind: 'check', delay: DEMO_THINK_MS };
  const delay = state.checks > 0 && pattern === attempts[state.checks - 1] ? DEMO_RETHINK_MS : pattern ? DEMO_KEY_MS : DEMO_THINK_MS;
  const frames = typingFrames(target);
  const at = pattern ? frames.indexOf(pattern) : -1;
  const next = !pattern || at >= 0 ? frames[at + 1]! : pattern.slice(0, -1);
  return { kind: 'type', pattern: next, delay };
}

export function applyRelayDemoMove(state: RelayState, move: RelayDemoMove): RelayState {
  if (move.kind === 'type') return setPattern(state, move.pattern);
  if (move.kind === 'check') return checkPattern(state);
  return nextRelay(state);
}
