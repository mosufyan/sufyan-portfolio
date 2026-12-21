import { createRng } from '../../engine/input';

export const WORD_LENGTH = 5;
export const MAX_GUESSES = 6;
/** Puzzle #1 was on this UTC day. */
const EPOCH_UTC = Date.UTC(2026, 0, 1);
const DAY_MS = 86_400_000;
/** Prime stride so consecutive days land far apart in the list (and visit every word). */
const DAILY_STRIDE = 7919;

/** Five-letter words and terms most people in tech will recognise. A-Z only, unique. */
export const TECHLE_WORDS: readonly string[] = [
  'REDIS', 'NGINX', 'LINUX', 'REACT', 'CACHE', 'QUEUE', 'PROXY', 'SHELL', 'MUTEX', 'ASYNC',
  'AWAIT', 'FETCH', 'PARSE', 'TOKEN', 'CLOUD', 'KAFKA', 'SPARK', 'MONGO', 'REGEX', 'ARRAY',
  'STACK', 'GRAPH', 'SCALA', 'SWIFT', 'DEBUG', 'BUILD', 'MERGE', 'CLONE', 'PATCH', 'FLASK',
  'PIXEL', 'MACRO', 'MODEL', 'LAYER', 'ROUTE', 'QUERY', 'INDEX', 'TABLE', 'FLOAT', 'CONST',
  'CLASS', 'SUPER', 'YIELD', 'THROW', 'CATCH', 'WHILE', 'BREAK', 'EVENT', 'HOOKS', 'STATE',
  'PROPS', 'STORE', 'REDUX', 'TYPES', 'BYTES', 'FRAME', 'CODEC', 'LOGIN', 'ADMIN', 'CHMOD',
  'MKDIR', 'CRASH', 'ERROR', 'AGILE', 'SCRUM', 'LOGIC', 'DIGIT', 'TUPLE', 'SLICE', 'CHAIN',
  'BLOCK', 'TRACE', 'STDIN', 'LOCAL', 'FIBER', 'SETUP', 'AZURE', 'HTTPS', 'VALUE', 'SHARD',
  'SPAWN', 'SLEEP', 'RESET', 'ASSET', 'MOUSE', 'INPUT', 'STYLE', 'TIMER', 'RETRY', 'GUARD',
  'PRINT', 'ALIAS', 'EMACS', 'CARGO', 'FALSE', 'EPOCH', 'LABEL', 'BATCH', 'SCOPE', 'AUDIT',
  'EMAIL', 'WRITE', 'LINKS', 'PORTS', 'NODES', 'PIPES',
];

export type TileStatus = 'correct' | 'present' | 'absent';

const STATUS_RANK: Record<TileStatus, number> = { absent: 1, present: 2, correct: 3 };

export function isValidGuess(word: string): boolean {
  return /^[A-Z]{5}$/.test(word);
}

/**
 * Wordle scoring. Pass one marks exact hits and counts the answer's leftover letters; pass two
 * hands out "present" only while leftovers of that letter remain, so duplicates are never over-counted.
 */
export function evaluateGuess(guess: string, answer: string): TileStatus[] {
  const result: TileStatus[] = Array.from({ length: WORD_LENGTH }, () => 'absent');
  const leftover = new Map<string, number>();
  for (let i = 0; i < WORD_LENGTH; i++) {
    if (guess[i] === answer[i]) result[i] = 'correct';
    else leftover.set(answer[i], (leftover.get(answer[i]) ?? 0) + 1);
  }
  for (let i = 0; i < WORD_LENGTH; i++) {
    if (result[i] === 'correct') continue;
    const left = leftover.get(guess[i]) ?? 0;
    if (left > 0) {
      result[i] = 'present';
      leftover.set(guess[i], left - 1);
    }
  }
  return result;
}

/** Best status seen for each letter across every evaluated guess (correct > present > absent). */
export function mergeKeyStates(guesses: readonly string[], answer: string): Map<string, TileStatus> {
  const keys = new Map<string, TileStatus>();
  for (const guess of guesses) {
    evaluateGuess(guess, answer).forEach((status, i) => {
      const prev = keys.get(guess[i]);
      if (!prev || STATUS_RANK[status] > STATUS_RANK[prev]) keys.set(guess[i], status);
    });
  }
  return keys;
}

/** Puzzle number for the UTC day containing `nowMs`; #1 is 2026-01-01. Never below 1. */
export function dailyNumber(nowMs: number): number {
  const d = new Date(nowMs);
  const dayStart = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  return Math.max(1, Math.floor((dayStart - EPOCH_UTC) / DAY_MS) + 1);
}

export function dailyWord(number: number): string {
  const n = Math.max(1, Math.floor(number));
  return TECHLE_WORDS[(n * DAILY_STRIDE) % TECHLE_WORDS.length];
}

/** A random practice word, reproducible for a seed, never equal to `avoid` (today's answer). */
export function practiceWord(seed: number, avoid = ''): string {
  const rng = createRng(seed);
  for (let i = 0; i < 8; i++) {
    const word = TECHLE_WORDS[Math.floor(rng() * TECHLE_WORDS.length)];
    if (word !== avoid) return word;
  }
  return TECHLE_WORDS.find((w) => w !== avoid) ?? TECHLE_WORDS[0];
}

/** Attract mode: the autopilot always solves by this guess. */
export const DEMO_MAX_GUESSES = 5;
const DEMO_FIRST_KEY_MS = 350;
const DEMO_THINK_MS = 850;
const DEMO_LETTER_MS = 240;
const DEMO_SUBMIT_MS = 450;

const sameStatuses = (a: TileStatus[], b: TileStatus[]) => a.every((s, i) => s === b[i]);

/**
 * Attract-mode solver: each guess agrees with every clue so far, ending on `answer` within
 * DEMO_MAX_GUESSES. The opener is never the answer, so the demo always shows some clues.
 */
export function demoGuesses(answer: string, seed: number): string[] {
  const rng = createRng(seed);
  const pick = (list: readonly string[]) => list[Math.floor(rng() * list.length)];
  const guesses = [pick(TECHLE_WORDS.filter((w) => w !== answer))];
  while (guesses[guesses.length - 1] !== answer) {
    if (guesses.length >= DEMO_MAX_GUESSES - 1) {
      guesses.push(answer);
      break;
    }
    const clues = guesses.map((g) => evaluateGuess(g, answer));
    const consistent = TECHLE_WORDS.filter(
      (w) => !guesses.includes(w) && guesses.every((g, i) => sameStatuses(evaluateGuess(g, w), clues[i]))
    );
    guesses.push(pick(consistent));
  }
  return guesses;
}

export interface DemoStep {
  /** A letter A-Z, or 'Enter' to submit the row. */
  key: string;
  /** Wait before pressing it, counted from when the board accepts input again. */
  delayMs: number;
}

/** Keys for typing `guesses` at about four letters a second, pausing to "think" before each row. */
export function demoScript(guesses: readonly string[]): DemoStep[] {
  return guesses.flatMap((guess, row) => [
    ...Array.from(guess, (key, i) => ({
      key,
      delayMs: i > 0 ? DEMO_LETTER_MS : row > 0 ? DEMO_THINK_MS : DEMO_FIRST_KEY_MS,
    })),
    { key: 'Enter', delayMs: DEMO_SUBMIT_MS },
  ]);
}

export interface Outcome {
  over: boolean;
  solved: boolean;
}

export function outcome(guesses: readonly string[], answer: string): Outcome {
  const solved = guesses.includes(answer);
  return { solved, over: solved || guesses.length >= MAX_GUESSES };
}

/** Solved in n guesses: (7 - n) * 100, so a first-try solve is 600. Failed: 0. */
export function scoreFor(solved: boolean, guessesUsed: number): number {
  if (!solved || guessesUsed < 1 || guessesUsed > MAX_GUESSES) return 0;
  return (MAX_GUESSES + 1 - guessesUsed) * 100;
}

const SHARE_SQUARE: Record<TileStatus, string> = { correct: '🟩', present: '🟨', absent: '⬛' };

export function shareText(label: string, guesses: readonly string[], answer: string): string {
  const { solved } = outcome(guesses, answer);
  const rows = guesses.map((g) => evaluateGuess(g, answer).map((s) => SHARE_SQUARE[s]).join(''));
  return [`${label} ${solved ? guesses.length : 'X'}/${MAX_GUESSES}`, '', ...rows].join('\n');
}

export interface DailySave {
  number: number;
  guesses: string[];
  done: boolean;
}

/**
 * Strict check of the saved daily board: right types, valid words, no guesses after a solve,
 * and `done` must agree with the guesses for that puzzle's answer.
 */
export function validateDailySave(raw: unknown): DailySave | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const { number, guesses, done } = raw as Record<string, unknown>;
  if (typeof number !== 'number' || !Number.isInteger(number) || number < 1 || number > 1_000_000) return null;
  if (typeof done !== 'boolean' || !Array.isArray(guesses) || guesses.length > MAX_GUESSES) return null;
  if (!guesses.every((g): g is string => typeof g === 'string' && isValidGuess(g))) return null;
  const answer = dailyWord(number);
  const solvedAt = guesses.indexOf(answer);
  if (solvedAt !== -1 && solvedAt !== guesses.length - 1) return null;
  if (done !== outcome(guesses, answer).over) return null;
  return { number, guesses: [...guesses], done };
}
