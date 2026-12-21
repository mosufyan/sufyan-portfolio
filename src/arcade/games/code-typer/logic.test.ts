import { describe, expect, it } from 'vitest';
import { createRng } from '../../engine/input';
import {
  accuracy,
  backspace,
  computeScore,
  createTyper,
  demoKeystroke,
  demoPress,
  formatClock,
  normalizeTyped,
  pickSnippet,
  selectLanguage,
  SPRINT_MS,
  tick,
  typeChar,
  typerScore,
  typeText,
  wpm,
  type TyperState,
} from './logic';
import { LANGUAGES, SNIPPETS } from './snippets';

const withText = (text: string, over: Partial<TyperState> = {}): TyperState => ({
  ...createTyper({ seed: 1 }),
  text,
  ...over,
});

describe('code typer keystrokes', () => {
  it('advances on a correct key and starts the clock', () => {
    const s = typeChar(withText('abc'), 'a');
    expect(s).toMatchObject({ pos: 1, correctChars: 1, keystrokes: 1, correctKeystrokes: 1, started: true, errorAt: null });
  });

  it('a wrong key counts an error, holds the cursor and flags the expected char', () => {
    const s = typeChar(withText('abc'), 'x');
    expect(s).toMatchObject({ pos: 0, correctChars: 0, keystrokes: 1, correctKeystrokes: 0, errorAt: 0, started: true });
    const fixed = typeChar(s, 'a');
    expect(fixed).toMatchObject({ pos: 1, keystrokes: 2, correctKeystrokes: 1, errorAt: null });
  });

  it('backspace is a no-op with nothing to delete, clears an error, else steps back', () => {
    const start = withText('abc');
    expect(backspace(start)).toBe(start);
    const wrong = typeChar(typeChar(start, 'a'), 'z');
    const cleared = backspace(wrong);
    expect(cleared).toMatchObject({ pos: 1, errorAt: null, keystrokes: 2 });
    expect(backspace(cleared)).toMatchObject({ pos: 0, correctChars: 0 });
  });

  it('Enter matches a newline and auto-fills indentation as correct chars, not keystrokes', () => {
    let s = typeText(withText('a:\n    b\nc'), 'a:');
    s = typeChar(s, '\n');
    expect(s).toMatchObject({ pos: 7, correctChars: 7, keystrokes: 3, correctKeystrokes: 3 });
    expect(typeChar(s, ' ')).toMatchObject({ pos: 7, errorAt: 7 });
    s = typeText(s, 'b\n');
    expect(s.pos).toBe(9);
  });

  it('a space where Enter is expected is wrong', () => {
    expect(typeChar(withText('a\nb', { pos: 1 }), ' ').errorAt).toBe(1);
  });

  it('loads a different seeded snippet of the same language after finishing one', () => {
    const base = createTyper({ lang: 'bash', seed: 42 });
    const done = typeText(base, base.text);
    expect(done.snippetsDone).toBe(1);
    expect(done.pos).toBe(0);
    expect(done.lang).toBe('bash');
    expect(done.snippetIndex).not.toBe(base.snippetIndex);
    expect(done.text).toBe(SNIPPETS.bash[done.snippetIndex].code);
    const again = typeText(createTyper({ lang: 'bash', seed: 42 }), base.text);
    expect(again.snippetIndex).toBe(done.snippetIndex);
  });

  it('typing all of a snippet costs fewer keystrokes than characters thanks to auto-indent', () => {
    const base = createTyper({ lang: 'python', seed: 3 });
    const typed = base.text.replace(/\n +/g, '\n');
    const done = typeText(base, typed);
    expect(done.snippetsDone).toBe(1);
    expect(done.correctChars).toBe(base.text.length);
    expect(done.keystrokes).toBe(typed.length);
  });

  it('normalizes smart quotes, CRLF and non-breaking spaces from mobile keyboards', () => {
    expect(normalizeTyped('\u201cok\u201d \u2018x\u2019\r\n\u00a0\t')).toBe('"ok" \'x\'\n ');
  });

  it('ignores input after the sprint is over', () => {
    const over = withText('abc', { over: true });
    expect(typeChar(over, 'a')).toBe(over);
    expect(backspace(over)).toBe(over);
  });
});

describe('code typer clock and stats', () => {
  it('only ticks after the first keystroke and ends at 60 seconds', () => {
    const idle = withText('abc');
    expect(tick(idle, 5000)).toBe(idle);
    let s = typeChar(idle, 'a');
    s = tick(s, 59_000);
    expect(s.over).toBe(false);
    s = tick(s, 5000);
    expect(s).toMatchObject({ elapsedMs: SPRINT_MS, over: true });
  });

  it('computes WPM, accuracy and the rounded score', () => {
    expect(wpm(435, 60_000)).toBeCloseTo(87);
    expect(wpm(50, 30_000)).toBeCloseTo(20);
    expect(wpm(0, 10_000)).toBe(0);
    expect(wpm(5, 10)).toBeCloseTo(60);
    expect(accuracy(96, 100)).toBeCloseTo(0.96);
    expect(accuracy(0, 0)).toBe(1);
    expect(computeScore(87, 0.96)).toBe(84);
    expect(computeScore(10.4, 1)).toBe(10);
    expect(computeScore(0, 0)).toBe(0);
    expect(typerScore(withText('x', { correctChars: 435, elapsedMs: 60_000, keystrokes: 100, correctKeystrokes: 96 }))).toBe(84);
  });

  it('formats the countdown', () => {
    expect(formatClock(SPRINT_MS)).toBe('1:00');
    expect(formatClock(22_100)).toBe('0:23');
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(-5)).toBe('0:00');
  });

  it('lets the language change only before the clock starts', () => {
    const s = createTyper({ seed: 7 });
    expect(s.lang).toBe('python');
    const yaml = selectLanguage(s, 'yaml');
    expect(yaml.lang).toBe('yaml');
    expect(yaml.text).toBe(SNIPPETS.yaml[yaml.snippetIndex].code);
    const started = typeChar(yaml, yaml.text[0]);
    expect(selectLanguage(started, 'bash')).toBe(started);
  });

  it('picks deterministically and avoids repeating the previous snippet', () => {
    expect(pickSnippet('python', 5)).toEqual(pickSnippet('python', 5));
    for (let seed = 1; seed < 200; seed++) {
      const first = pickSnippet('yaml', seed);
      expect(pickSnippet('yaml', first.seed, first.index).index).not.toBe(first.index);
    }
  });
});

describe('snippet bank', () => {
  it.each(LANGUAGES)('%s has at least 6 valid snippets', (lang) => {
    const bank = SNIPPETS[lang];
    expect(bank.length).toBeGreaterThanOrEqual(6);
    expect(new Set(bank.map((x) => x.code)).size).toBe(bank.length);
    for (const { file, code } of bank) {
      expect(file).toMatch(/^[\w.-]+$/);
      expect(code).toMatch(/^[\x20-\x7e\n]+$/);
      expect(code).not.toContain('\t');
      const lines = code.split('\n');
      expect(lines.length).toBeGreaterThanOrEqual(2);
      expect(lines.length).toBeLessThanOrEqual(6);
      expect(lines[0]).not.toMatch(/^ /);
      for (const line of lines) {
        expect(line.length, `${file}: ${line}`).toBeLessThanOrEqual(60);
        expect(line.trim().length, `${file}: blank line`).toBeGreaterThan(0);
        expect(line, `${file}: trailing space`).toBe(line.trimEnd());
      }
    }
  });
});

describe('code typer demo typist', () => {
  /** Plays a sprint with the autopilot, advancing the clock by each key's delay. */
  const sprint = (lang: (typeof LANGUAGES)[number], seed: number) => {
    const rng = createRng(seed);
    let s = createTyper({ lang, seed });
    let typos = 0;
    let firstKeyMs = -1;
    while (!s.over) {
      const { key, delayMs } = demoKeystroke(s, rng);
      expect(delayMs).toBeGreaterThan(0);
      if (firstKeyMs < 0) firstKeyMs = delayMs;
      s = tick(s, delayMs);
      if (s.over) break;
      const next = demoPress(s, key);
      if (next.errorAt !== null && s.errorAt === null) typos += 1;
      s = next;
    }
    return { s, typos, firstKeyMs };
  };

  it('always offers the expected key unless it rolls a typo', () => {
    const s = createTyper({ lang: 'python', seed: 3 });
    expect(demoKeystroke(s, () => 0.99).key).toBe(s.text[0]);
    const typo = demoKeystroke(s, () => 0);
    expect(typo.key).toHaveLength(1);
    expect(typo.key).not.toBe(s.text[0]);
  });

  it('fixes a typo with Backspace, then types the expected key', () => {
    const s = typeChar(withText('abc'), 'x');
    expect(demoKeystroke(s, () => 0.5).key).toBe('Backspace');
    const fixed = demoPress(s, 'Backspace');
    expect(fixed.errorAt).toBeNull();
    expect(demoKeystroke(fixed, () => 0.99).key).toBe('a');
  });

  it('completes a snippet on its own', () => {
    const rng = createRng(11);
    let s = createTyper({ lang: 'typescript', seed: 11 });
    for (let i = 0; i < 2000 && s.snippetsDone === 0; i++) s = demoPress(s, demoKeystroke(s, rng).key);
    expect(s.snippetsDone).toBe(1);
  });

  it.each(LANGUAGES)('types a whole %s sprint at a human pace with a few corrected typos', (lang) => {
    const { s, typos, firstKeyMs } = sprint(lang, 2026);
    expect(firstKeyMs).toBeLessThan(1000);
    expect(s.snippetsDone).toBeGreaterThanOrEqual(2);
    const speed = wpm(s.correctChars, s.elapsedMs);
    expect(speed).toBeGreaterThan(45);
    expect(speed).toBeLessThan(95);
    expect(typos).toBeGreaterThan(0);
    expect(accuracy(s.correctKeystrokes, s.keystrokes)).toBeGreaterThan(0.9);
  });
});
