import { describe, expect, it } from 'vitest';
import {
  applyRecallDemoMove,
  createRecall,
  currentRecall,
  demoKept,
  demoRecallMove,
  FIRST_POINTS,
  LATER_POINTS,
  nextRecall,
  ROUNDS,
  sameSet,
  submitRecall,
  supportingIds,
  togglePassage,
  type RecallState,
} from './logic';

describe('recall or reject demo', () => {
  it('finally keeps exactly the supporting passages in every round', () => {
    for (const run of [0, 1, 2, 3]) {
      ROUNDS.forEach((round, index) => {
        expect(sameSet(demoKept(round, index, run, 1), supportingIds(round))).toBe(true);
      });
    }
  });

  it('plays whole runs, slipping on some rounds with both kinds of mistake', () => {
    for (const run of [0, 1, 2, 3]) {
      let state: RecallState = createRecall();
      let slips = 0;
      for (let guard = 0; guard < 200 && !state.done; guard++) {
        const move = demoRecallMove(state, run)!;
        expect(move.delay).toBeGreaterThanOrEqual(800);
        expect(move.delay).toBeLessThanOrEqual(1500);
        state = applyRecallDemoMove(state, move);
        if (move.kind === 'submit' && state.correct === false) slips += 1;
      }
      expect(state.done).toBe(true);
      expect(slips).toBeGreaterThan(0);
      expect(slips).toBeLessThan(ROUNDS.length);
    }
    const round = ROUNDS[0]!;
    expect(demoKept(round, 0, 1, 0).length).toBeGreaterThan(supportingIds(round).length);
    expect(demoKept(round, 1, 0, 0).length).toBeLessThan(supportingIds(round).length);
  });

  it('keeps a passage within the opening seconds and recovers from a slip', () => {
    const first = demoRecallMove(createRecall(), 0)!;
    expect(first.kind).toBe('toggle');
    expect(first.delay).toBeLessThan(3000);

    let state = createRecall();
    while (state.submits === 0) state = applyRecallDemoMove(state, demoRecallMove(state, 1)!);
    expect(state.correct).toBe(false);
    while (!state.revealed) state = applyRecallDemoMove(state, demoRecallMove(state, 1)!);
    expect(state.score).toBe(LATER_POINTS);
    expect(demoRecallMove({ ...state, done: true }, 1)).toBeNull();
  });
});

describe('recall or reject', () => {
  it('scores only an exact set of supporting passages', () => {
    let state = createRecall();
    const round = currentRecall(state);
    const support = supportingIds(round);
    state = togglePassage(state, support[0]!);
    state = submitRecall(state);
    expect(state.revealed).toBe(false);
    for (const id of support) {
      if (!state.kept.includes(id)) state = togglePassage(state, id);
    }
    state = submitRecall(state);
    expect(state.score).toBe(80);
    state = nextRecall(state);
    expect(state.index).toBe(1);
    state = submitRecall(
      supportingIds(currentRecall(state)).reduce((next, id) => togglePassage(next, id), state)
    );
    expect(state.score).toBe(80 + FIRST_POINTS);
  });
});
