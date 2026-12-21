import { describe, expect, it } from 'vitest';
import {
  applyMergeDemoMove,
  choicePasses,
  createMerge,
  currentMerge,
  demoMergeMove,
  demoPicks,
  FIRST_POINTS,
  LATER_POINTS,
  nextMerge,
  pickChoice,
  ROUNDS,
  type MergeState,
} from './logic';

describe('merge conflict demo', () => {
  it('always ends a round on a resolution that keeps the test green', () => {
    for (const run of [0, 1, 2, 3]) {
      ROUNDS.forEach((round, index) => {
        const picks = demoPicks(round, index, run);
        expect(choicePasses(round, picks.at(-1)!)).toBe(true);
        for (const id of picks.slice(0, -1)) expect(choicePasses(round, id)).toBe(false);
      });
    }
  });

  it('plays whole runs with a failing pick on some rounds', () => {
    for (const run of [0, 1, 2]) {
      let state: MergeState = createMerge();
      let slips = 0;
      for (let guard = 0; guard < 100 && !state.done; guard++) {
        const move = demoMergeMove(state, run)!;
        expect(move.delay).toBeGreaterThanOrEqual(800);
        expect(move.delay).toBeLessThanOrEqual(1500);
        state = applyMergeDemoMove(state, move);
        if (state.correct === false) slips += 1;
      }
      expect(state.done).toBe(true);
      expect(slips).toBeGreaterThan(0);
      expect(slips).toBeLessThan(ROUNDS.length);
    }
  });

  it('picks within the opening seconds and shows the failing-test feedback', () => {
    const first = demoMergeMove(createMerge(), 0)!;
    expect(first.kind).toBe('pick');
    expect(first.delay).toBeLessThan(3000);

    let state: MergeState = { ...createMerge(), index: 1 };
    state = applyMergeDemoMove(state, demoMergeMove(state, 0)!);
    expect(state.correct).toBe(false);
    state = applyMergeDemoMove(state, demoMergeMove(state, 0)!);
    expect(state.revealed).toBe(true);
    expect(state.score).toBe(LATER_POINTS);
    expect(demoMergeMove({ ...state, done: true }, 0)).toBeNull();
  });
});

describe('merge conflict', () => {
  it('accepts either wording when the test does not care', () => {
    const round = ROUNDS.find((item) => item.id === 'message')!;
    expect(choicePasses(round, 'ours')).toBe(true);
    expect(choicePasses(round, 'theirs')).toBe(true);
    expect(choicePasses(round, 'empty')).toBe(false);
  });

  it('scores the first correct resolution', () => {
    let state = createMerge();
    const round = currentMerge(state);
    const wrong = round.choices.find((choice) => !choicePasses(round, choice.id))!;
    state = pickChoice(state, wrong.id);
    expect(state.revealed).toBe(false);
    state = pickChoice(state, round.correctId === 'either' ? 'ours' : round.correctId);
    expect(state.score).toBe(80);
    state = nextMerge(state);
    state = pickChoice(state, currentMerge(state).correctId === 'either' ? 'ours' : currentMerge(state).correctId);
    expect(state.score).toBe(80 + FIRST_POINTS);
  });
});
