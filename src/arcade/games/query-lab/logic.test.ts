import { describe, expect, it } from 'vitest';
import {
  checkResult,
  createLab,
  currentPuzzle,
  demoAction,
  demoScript,
  FIRST_POINTS,
  LATER_POINTS,
  nextPuzzle,
  PUZZLES,
  runChips,
  sameIds,
  solveChips,
  toggleChip,
  type DemoAction,
  type LabState,
} from './logic';

function autoplay(seed: number) {
  const script = demoScript(seed);
  let state: LabState = createLab();
  const actions: DemoAction[] = [];
  for (let step = 0; step < 200 && !state.done; step++) {
    const action = demoAction(state, script);
    actions.push(action);
    if (action.type === 'toggle') state = toggleChip(state, action.chipId);
    else if (action.type === 'check') state = checkResult(state);
    else state = nextPuzzle(state);
  }
  return { state, actions, script };
}

describe('query lab', () => {
  it('grades by the result rows, not by one magic chip list', () => {
    for (const puzzle of PUZZLES) {
      expect(puzzle.expected.length, puzzle.id).toBeGreaterThan(0);
      expect(sameIds(runChips([]), puzzle.expected), puzzle.id).toBe(false);
    }
    const fails = PUZZLES[0]!;
    expect(sameIds(runChips(['user-ben', 'login', 'fail']), fails.expected)).toBe(true);
  });

  it('scores a first correct check and advances', () => {
    let state = createLab();
    const puzzle = currentPuzzle(state);
    for (const chip of ['user-ben', 'login', 'fail']) state = toggleChip(state, chip);
    state = checkResult(state);
    expect(state.revealed).toBe(true);
    expect(state.score).toBe(FIRST_POINTS);
    expect(puzzle.id).toBe('ben-fails');
    state = nextPuzzle(state);
    expect(state.index).toBe(1);
    expect(state.selected).toEqual([]);
  });

  it('does not score a wrong result', () => {
    let state = toggleChip(createLab(), 'user-ada');
    state = checkResult(state);
    expect(state.revealed).toBe(false);
    expect(state.lastCorrect).toBe(false);
    expect(state.score).toBe(0);
  });
});

describe('query lab demo autopilot', () => {
  it('solves every puzzle with the fewest offered chips', () => {
    for (const puzzle of PUZZLES) {
      const chips = solveChips(puzzle);
      expect(chips.length, puzzle.id).toBeGreaterThan(0);
      expect(chips.every((id) => puzzle.chips.includes(id)), puzzle.id).toBe(true);
      expect(sameIds(runChips(chips), puzzle.expected), puzzle.id).toBe(true);
      for (const id of chips) {
        expect(sameIds(runChips(chips.filter((c) => c !== id)), puzzle.expected), `${puzzle.id} without ${id}`).toBe(false);
      }
    }
    expect(solveChips(PUZZLES[0]!)).toEqual(['user-ben', 'fail']);
  });

  it('finishes the run, and only planned early checks miss', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const { state, actions, script } = autoplay(seed);
      expect(state.done, `seed ${seed}`).toBe(true);
      const early = script.filter((plan) => plan.earlyCheck).length;
      expect(state.score).toBe((PUZZLES.length - early) * FIRST_POINTS + early * LATER_POINTS);
      expect(actions.filter((a) => a.type === 'check')).toHaveLength(PUZZLES.length + early);
    }
  });

  it('only checks early when one chip cannot answer the question, and not every time', () => {
    const plans = Array.from({ length: 40 }, (_, seed) => demoScript(seed + 1)).flat();
    for (const plan of plans) if (plan.earlyCheck) expect(plan.chips.length).toBeGreaterThan(1);
    const rate = plans.filter((plan) => plan.earlyCheck).length / plans.length;
    expect(rate).toBeGreaterThan(0.05);
    expect(rate).toBeLessThan(0.5);
  });

  it('touches a chip as its very first move', () => {
    for (let seed = 1; seed <= 20; seed++) expect(autoplay(seed).actions[0]?.type).toBe('toggle');
  });
});
