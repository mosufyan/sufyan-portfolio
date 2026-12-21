import { describe, expect, it } from 'vitest';
import {
  dailyNumber,
  dailyWord,
  DEMO_MAX_GUESSES,
  demoGuesses,
  demoScript,
  evaluateGuess,
  isValidGuess,
  mergeKeyStates,
  outcome,
  practiceWord,
  scoreFor,
  shareText,
  TECHLE_WORDS,
  validateDailySave,
} from './logic';

const C = 'correct';
const P = 'present';
const A = 'absent';

describe('techle word list', () => {
  it('has at least 80 unique five-letter A-Z words', () => {
    expect(TECHLE_WORDS.length).toBeGreaterThanOrEqual(80);
    expect(new Set(TECHLE_WORDS).size).toBe(TECHLE_WORDS.length);
    for (const w of TECHLE_WORDS) expect(w).toMatch(/^[A-Z]{5}$/);
  });

  it('accepts any five A-Z letters and nothing else', () => {
    expect(isValidGuess('QWXYZ')).toBe(true);
    expect(isValidGuess('REDI')).toBe(false);
    expect(isValidGuess('redis')).toBe(false);
    expect(isValidGuess('RED1S')).toBe(false);
  });
});

describe('techle evaluation', () => {
  it('scores the concept board', () => {
    expect(evaluateGuess('NGINX', 'REDIS')).toEqual([A, A, P, A, A]);
    expect(evaluateGuess('LINUX', 'REDIS')).toEqual([A, P, A, A, A]);
    expect(evaluateGuess('REDIS', 'REDIS')).toEqual([C, C, C, C, C]);
  });

  it('marks a repeated guess letter present only as often as the answer has it', () => {
    // CACHE has one E and the last guess E takes it, so the earlier Es are absent.
    expect(evaluateGuess('EERIE', 'CACHE')).toEqual([A, A, A, A, C]);
    expect(evaluateGuess('GEESE', 'REDIS')).toEqual([A, C, A, P, A]);
    expect(evaluateGuess('SPEED', 'ABIDE')).toEqual([A, A, P, A, P]);
  });

  it('prefers the exact hit over an earlier misplaced duplicate', () => {
    // Answer QUEUE: guess UUUUU -> U at index 1 and 3 correct, others absent.
    expect(evaluateGuess('UUUUU', 'QUEUE')).toEqual([A, C, A, C, A]);
    // ALPHA has one L; the misplaced L before the exact L gets nothing.
    expect(evaluateGuess('LLAMA', 'ALPHA')).toEqual([A, C, P, A, C]);
  });

  it('gives both duplicates when the answer has both', () => {
    expect(evaluateGuess('ESSAY', 'ASSET')).toEqual([P, C, C, P, A]);
    expect(evaluateGuess('TTXXX', 'XXXTT')).toEqual([P, P, C, P, P]);
  });

  it('leaves letters not in the answer absent', () => {
    expect(evaluateGuess('ZZZZZ', 'REDIS')).toEqual([A, A, A, A, A]);
  });
});

describe('techle keyboard', () => {
  it('keeps the best status seen for each letter', () => {
    const keys = mergeKeyStates(['SPEED', 'REDIS'], 'REDIS');
    expect(keys.get('S')).toBe(C);
    expect(keys.get('E')).toBe(C);
    expect(keys.get('P')).toBe(A);
    const early = mergeKeyStates(['LINUX', 'NGINX'], 'REDIS');
    expect(early.get('I')).toBe(P);
    expect(early.get('N')).toBe(A);
    expect(early.has('R')).toBe(false);
  });

  it('never downgrades a correct letter after a later miss', () => {
    expect(mergeKeyStates(['REACT', 'ERROR'], 'REDIS').get('R')).toBe(C);
  });
});

describe('techle daily puzzle', () => {
  it('numbers days from 2026-01-01 UTC', () => {
    expect(dailyNumber(Date.UTC(2026, 0, 1, 0, 0, 0))).toBe(1);
    expect(dailyNumber(Date.UTC(2026, 0, 1, 23, 59, 59))).toBe(1);
    expect(dailyNumber(Date.UTC(2026, 0, 2))).toBe(2);
    expect(dailyNumber(Date.UTC(2026, 4, 22, 12))).toBe(142);
    expect(dailyNumber(Date.UTC(2025, 5, 1))).toBe(1);
  });

  it('picks the same word for the same number and varies by day', () => {
    expect(dailyWord(142)).toBe(dailyWord(142));
    expect(TECHLE_WORDS).toContain(dailyWord(142));
    const week = new Set(Array.from({ length: 7 }, (_, i) => dailyWord(100 + i)));
    expect(week.size).toBe(7);
    const cycle = new Set(Array.from({ length: TECHLE_WORDS.length }, (_, i) => dailyWord(i + 1)));
    expect(cycle.size).toBe(TECHLE_WORDS.length);
  });

  it('practice words are seeded and avoid today', () => {
    expect(practiceWord(123)).toBe(practiceWord(123));
    for (let seed = 0; seed < 200; seed++) expect(practiceWord(seed, 'REDIS')).not.toBe('REDIS');
  });

  it('validates the saved board strictly', () => {
    const n = 142;
    const answer = dailyWord(n);
    const miss = answer === 'ZZZZZ' ? 'YYYYY' : 'ZZZZZ';
    expect(validateDailySave({ number: n, guesses: [], done: false })).toEqual({ number: n, guesses: [], done: false });
    expect(validateDailySave({ number: n, guesses: [miss, answer], done: true })).not.toBeNull();
    expect(validateDailySave({ number: n, guesses: Array(6).fill(miss), done: true })).not.toBeNull();
    expect(validateDailySave({ number: n, guesses: [miss, answer], done: false })).toBeNull();
    expect(validateDailySave({ number: n, guesses: [answer, miss], done: true })).toBeNull();
    expect(validateDailySave({ number: n, guesses: [miss], done: true })).toBeNull();
    expect(validateDailySave({ number: n, guesses: Array(7).fill(miss), done: true })).toBeNull();
    expect(validateDailySave({ number: n, guesses: ['abcde'], done: false })).toBeNull();
    expect(validateDailySave({ number: 1.5, guesses: [], done: false })).toBeNull();
    expect(validateDailySave({ number: '142', guesses: [], done: false })).toBeNull();
    expect(validateDailySave({ number: n, guesses: 'REDIS', done: false })).toBeNull();
    expect(validateDailySave(null)).toBeNull();
    expect(validateDailySave([])).toBeNull();
  });
});

describe('techle scoring and sharing', () => {
  it('scores (7 - guesses) * 100 when solved, 0 when failed', () => {
    expect(scoreFor(true, 1)).toBe(600);
    expect(scoreFor(true, 3)).toBe(400);
    expect(scoreFor(true, 6)).toBe(100);
    expect(scoreFor(false, 6)).toBe(0);
    expect(scoreFor(true, 0)).toBe(0);
  });

  it('knows when the board is over', () => {
    expect(outcome(['NGINX'], 'REDIS')).toEqual({ over: false, solved: false });
    expect(outcome(['NGINX', 'REDIS'], 'REDIS')).toEqual({ over: true, solved: true });
    expect(outcome(Array(6).fill('NGINX'), 'REDIS')).toEqual({ over: true, solved: false });
  });

  it('builds a spoiler-free share grid', () => {
    const text = shareText('TECHLE #142', ['NGINX', 'LINUX', 'REDIS'], 'REDIS');
    expect(text).toBe('TECHLE #142 3/6\n\n⬛⬛🟨⬛⬛\n⬛🟨⬛⬛⬛\n🟩🟩🟩🟩🟩');
    expect(text).not.toContain('REDIS');
    expect(shareText('TECHLE #1', Array(6).fill('NGINX'), 'REDIS').split('\n')[0]).toBe('TECHLE #1 X/6');
  });
});

describe('techle demo autopilot', () => {
  it('solves every word within the cap, guessing only words that fit the clues so far', () => {
    let total = 0;
    for (const [n, answer] of TECHLE_WORDS.entries()) {
      for (const seed of [1, 99, 20_261_220 + n]) {
        const guesses = demoGuesses(answer, seed);
        expect(outcome(guesses, answer)).toEqual({ over: true, solved: true });
        expect(guesses.length).toBeGreaterThanOrEqual(2);
        expect(guesses.length).toBeLessThanOrEqual(DEMO_MAX_GUESSES);
        expect(guesses.at(-1)).toBe(answer);
        expect(new Set(guesses).size).toBe(guesses.length);
        guesses.forEach((g, i) => {
          expect(TECHLE_WORDS).toContain(g);
          for (const earlier of guesses.slice(0, i)) {
            expect(evaluateGuess(earlier, g)).toEqual(evaluateGuess(earlier, answer));
          }
        });
        total += guesses.length;
      }
    }
    expect(total / (TECHLE_WORDS.length * 3)).toBeLessThan(4);
  });

  it('is reproducible for a seed', () => {
    expect(demoGuesses('REDIS', 5)).toEqual(demoGuesses('REDIS', 5));
  });

  it('types each guess letter by letter at about four letters a second, then submits', () => {
    const guesses = demoGuesses('KAFKA', 3);
    const steps = demoScript(guesses);
    expect(steps).toHaveLength(guesses.length * 6);
    expect(steps.map((s) => s.key).join('')).toBe(guesses.map((g) => `${g}Enter`).join(''));
    for (const s of steps) expect(s.key === 'Enter' || /^[A-Z]$/.test(s.key)).toBe(true);
    const firstRow = steps.slice(0, 6).reduce((ms, s) => ms + s.delayMs, 0);
    expect(firstRow).toBeLessThan(2500);
    const letters = steps.filter((s, i) => s.key !== 'Enter' && i % 6 !== 0);
    for (const s of letters) expect(1000 / s.delayMs).toBeGreaterThan(3);
    for (const s of letters) expect(1000 / s.delayMs).toBeLessThan(6);
  });
});
