import { describe, expect, it } from 'vitest';
import {
  applyPrivilegeDemoMove,
  createPrivilege,
  currentPrivilege,
  demoGrant,
  demoPrivilegeMove,
  FIRST_POINTS,
  gradeGrant,
  LATER_POINTS,
  nextPrivilege,
  ROUNDS,
  submitGrant,
  togglePermission,
  type PrivilegeState,
} from './logic';

function playDemo(run: number) {
  let state: PrivilegeState = createPrivilege();
  const moves = [];
  for (let guard = 0; guard < 200 && !state.done; guard++) {
    const move = demoPrivilegeMove(state, run)!;
    moves.push(move);
    state = applyPrivilegeDemoMove(state, move);
  }
  return { state, moves };
}

describe('least privilege demo', () => {
  it('ends every round with the exact grant the job needs', () => {
    ROUNDS.forEach((round, index) => {
      expect(gradeGrant(round.required, demoGrant(round, index, 0, 1))).toBe('exact');
    });
  });

  it('plays whole runs, slipping on some rounds and fixing the grant', () => {
    for (const run of [0, 1, 2, 3]) {
      const { state, moves } = playDemo(run);
      expect(state.done).toBe(true);
      const submits = moves.filter((move) => move.kind === 'submit').length;
      expect(submits).toBeGreaterThan(ROUNDS.length);
      expect(submits).toBeLessThanOrEqual(ROUNDS.length * 2);
      expect(moves.filter((move) => move.kind === 'next')).toHaveLength(ROUNDS.length);
      expect(state.score).toBeGreaterThan(0);
      for (const move of moves) {
        expect(move.delay).toBeGreaterThanOrEqual(800);
        expect(move.delay).toBeLessThanOrEqual(1500);
      }
    }
  });

  it('ticks a permission first, within the opening seconds', () => {
    const move = demoPrivilegeMove(createPrivilege(), 0);
    expect(move?.kind).toBe('toggle');
    expect(move!.delay).toBeLessThan(3000);
  });

  it('shows the normal feedback after a slip, then fixes it', () => {
    let state = createPrivilege();
    while (state.submits === 0) state = applyPrivilegeDemoMove(state, demoPrivilegeMove(state, 1)!);
    expect(state.verdict).toBe('extra');
    expect(state.revealed).toBe(false);
    while (!state.revealed) state = applyPrivilegeDemoMove(state, demoPrivilegeMove(state, 1)!);
    expect(state.score).toBe(LATER_POINTS);
    expect(demoPrivilegeMove({ ...state, done: true }, 1)).toBeNull();
  });
});

describe('least privilege', () => {
  it('fails missing and extra grants', () => {
    expect(gradeGrant(['read'], ['read'])).toBe('exact');
    expect(gradeGrant(['read'], [])).toBe('missing');
    expect(gradeGrant(['read'], ['read', 'write'])).toBe('extra');
    expect(gradeGrant(['read', 'write'], ['read', 'admin'])).toBe('both');
  });

  it('requires an exact grant before the round scores', () => {
    let state = createPrivilege();
    const round = currentPrivilege(state);
    state = togglePermission(state, round.permissions[1]!.id);
    state = submitGrant(state);
    expect(state.revealed).toBe(false);
    expect(state.verdict).not.toBe('exact');
    for (const id of round.required) {
      if (!state.granted.includes(id)) state = togglePermission(state, id);
    }
    for (const id of [...state.granted]) {
      if (!round.required.includes(id)) state = togglePermission(state, id);
    }
    state = submitGrant(state);
    expect(state.score).toBe(70);
    expect(nextPrivilege(state).index).toBe(1);
    const fresh = submitGrant(togglePermission(createPrivilege(), currentPrivilege(createPrivilege()).required[0]!));
    expect(fresh.score).toBe(FIRST_POINTS);
    expect(ROUNDS).toHaveLength(8);
  });
});
