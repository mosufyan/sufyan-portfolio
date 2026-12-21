import { createRng } from '../../engine/input';
import { LANGUAGES, SNIPPETS, type Language } from './snippets';

/** One sprint. The clock starts on the first keystroke. */
export const SPRINT_MS = 60_000;
/** Live WPM never divides by less than this, so the first key doesn't read as 600 WPM. */
const MIN_WPM_WINDOW_MS = 1000;

export interface TyperState {
  lang: Language;
  snippetIndex: number;
  text: string;
  /** Index of the next character to type in `text`. */
  pos: number;
  /** Seed for the next snippet pick (kept as a number so every step stays pure). */
  seed: number;
  /** Characters typed correctly, plus auto-filled indentation. Drives WPM. */
  correctChars: number;
  keystrokes: number;
  correctKeystrokes: number;
  /** Set after a wrong key: the expected character at `pos` shows as an error until it is typed. */
  errorAt: number | null;
  snippetsDone: number;
  started: boolean;
  elapsedMs: number;
  over: boolean;
}

export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && (LANGUAGES as readonly string[]).includes(value);
}

/** Seeded pick of a snippet index that differs from `avoid` when the bank allows it. */
export function pickSnippet(lang: Language, seed: number, avoid = -1): { index: number; seed: number } {
  const roll = createRng(seed)();
  const count = SNIPPETS[lang].length;
  let index = Math.min(count - 1, Math.floor(roll * count));
  if (index === avoid && count > 1) index = (index + 1) % count;
  return { index, seed: Math.floor(roll * 0xffffffff) + 1 };
}

export function createTyper(options: { lang?: Language; seed?: number } = {}): TyperState {
  const lang = options.lang ?? 'python';
  const pick = pickSnippet(lang, options.seed ?? Date.now());
  return {
    lang,
    snippetIndex: pick.index,
    text: SNIPPETS[lang][pick.index].code,
    pos: 0,
    seed: pick.seed,
    correctChars: 0,
    keystrokes: 0,
    correctKeystrokes: 0,
    errorAt: null,
    snippetsDone: 0,
    started: false,
    elapsedMs: 0,
    over: false,
  };
}

/** Switch language; only allowed before the clock starts. */
export function selectLanguage(s: TyperState, lang: Language): TyperState {
  if (s.started || s.lang === lang) return s;
  return createTyper({ lang, seed: s.seed });
}

/** Mobile keyboards can still send typographic quotes or non-breaking spaces; map them to ASCII. */
export function normalizeTyped(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[\u2018\u2019\u201a\u2032]/g, "'")
    .replace(/[\u201c\u201d\u201e\u2033]/g, '"')
    .replace(/\u00a0/g, ' ')
    .replace(/\t/g, '');
}

function skipIndent(text: string, pos: number): number {
  let p = pos;
  while (text[p] === ' ') p++;
  return p;
}

/** One key: the cursor only advances on the expected character ('\n' for Enter). */
export function typeChar(s: TyperState, ch: string): TyperState {
  if (s.over || ch.length !== 1) return s;
  const expected = s.text[s.pos];
  const keystrokes = s.keystrokes + 1;
  if (ch !== expected) {
    return { ...s, started: true, keystrokes, errorAt: s.pos };
  }
  let pos = s.pos + 1;
  let correctChars = s.correctChars + 1;
  if (ch === '\n') {
    const indented = skipIndent(s.text, pos);
    correctChars += indented - pos;
    pos = indented;
  }
  const next: TyperState = {
    ...s,
    started: true,
    keystrokes,
    correctKeystrokes: s.correctKeystrokes + 1,
    correctChars,
    pos,
    errorAt: null,
  };
  if (pos < s.text.length) return next;
  const pick = pickSnippet(s.lang, s.seed, s.snippetIndex);
  return {
    ...next,
    snippetIndex: pick.index,
    text: SNIPPETS[s.lang][pick.index].code,
    seed: pick.seed,
    pos: 0,
    snippetsDone: s.snippetsDone + 1,
  };
}

/** Text from an input event (may hold several characters on mobile). */
export function typeText(s: TyperState, text: string): TyperState {
  let next = s;
  for (const ch of normalizeTyped(text)) next = typeChar(next, ch);
  return next;
}

/**
 * Clears a pending error; otherwise steps back one character within the current snippet
 * (un-earning it). Nothing to delete at the start of a snippet: returns the same state.
 */
export function backspace(s: TyperState): TyperState {
  if (s.over) return s;
  if (s.errorAt !== null) return { ...s, errorAt: null };
  if (s.pos === 0) return s;
  return { ...s, pos: s.pos - 1, correctChars: Math.max(0, s.correctChars - 1) };
}

/** Advance the sprint clock (only once started). */
export function tick(s: TyperState, dtMs: number): TyperState {
  if (!s.started || s.over || dtMs <= 0) return s;
  const elapsedMs = Math.min(SPRINT_MS, s.elapsedMs + dtMs);
  return { ...s, elapsedMs, over: elapsedMs >= SPRINT_MS };
}

/** (correct chars / 5) / minutes elapsed. */
export function wpm(correctChars: number, elapsedMs: number): number {
  if (correctChars <= 0 || elapsedMs <= 0) return 0;
  return correctChars / 5 / (Math.max(elapsedMs, MIN_WPM_WINDOW_MS) / 60_000);
}

/** Correct keystrokes / total keystrokes, 1 before any key. */
export function accuracy(correctKeystrokes: number, keystrokes: number): number {
  return keystrokes > 0 ? Math.min(1, correctKeystrokes / keystrokes) : 1;
}

/** round(WPM × accuracy), e.g. 87 WPM at 96% → 84. */
export function computeScore(wordsPerMinute: number, acc: number): number {
  return Math.max(0, Math.round(wordsPerMinute * acc));
}

export function typerScore(s: TyperState): number {
  return computeScore(wpm(s.correctChars, s.elapsedMs), accuracy(s.correctKeystrokes, s.keystrokes));
}

/** Attract mode: roughly one key in 35 is a typo. */
export const DEMO_TYPO_RATE = 1 / 35;
const DEMO_TYPO_KEYS = 'etaoinshrdlu';

export interface DemoKey {
  /** A character for `typeChar`, or 'Backspace'. */
  key: string;
  /** How long the typist takes before pressing it. */
  delayMs: number;
}

/**
 * Attract-mode typist at about 60-70 WPM: the next key and its delay. A typo is noticed after a
 * beat and fixed with Backspace. `rng` is the only source of variation.
 */
export function demoKeystroke(s: TyperState, rng: () => number): DemoKey {
  if (s.errorAt !== null) return { key: 'Backspace', delayMs: 280 + rng() * 200 };
  const expected = s.text[s.pos];
  if (expected === '\n') return { key: '\n', delayMs: 300 + rng() * 220 };
  const delayMs = 130 + rng() * 90;
  if (rng() < DEMO_TYPO_RATE) {
    const i = Math.floor(rng() * DEMO_TYPO_KEYS.length);
    const wrong = DEMO_TYPO_KEYS[i] === expected ? DEMO_TYPO_KEYS[(i + 1) % DEMO_TYPO_KEYS.length] : DEMO_TYPO_KEYS[i];
    return { key: wrong, delayMs };
  }
  return { key: expected, delayMs };
}

export function demoPress(s: TyperState, key: string): TyperState {
  return key === 'Backspace' ? backspace(s) : typeChar(s, key);
}

/** "0:23" for the time left, rounded up so the clock shows 0:00 only at the end. */
export function formatClock(msLeft: number): string {
  const secs = Math.max(0, Math.ceil(msLeft / 1000));
  return `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
}
