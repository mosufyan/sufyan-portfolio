import { describe, expect, it } from 'vitest';
import {
  createHunt,
  currentRound,
  decoySpan,
  demoAction,
  demoScript,
  FIRST_TRY_POINTS,
  LATER_POINTS,
  nextTrace,
  pickSpan,
  ROUNDS,
  type DemoAction,
  type HuntState,
} from './logic';

/** Drive a whole run with the autopilot, as the component does; returns the final state and every action taken. */
function autoplay(seed: number) {
  const script = demoScript(seed);
  let state: HuntState = createHunt();
  let cursor = 0;
  const actions: DemoAction[] = [];
  for (let step = 0; step < 500 && !state.done; step++) {
    const action = demoAction(state, cursor, script);
    actions.push(action);
    if (action.type === 'move') cursor = action.cursor;
    else if (action.type === 'pick') state = pickSpan(state, action.spanId);
    else {
      state = nextTrace(state);
      cursor = 0;
    }
  }
  return { state, actions, script };
}

describe('trace hunt', () => {
  it('has eight traces and every cause is a real span', () => {
    expect(ROUNDS).toHaveLength(8);
    for (const round of ROUNDS) {
      expect(round.spans.some((span) => span.id === round.causeId), round.id).toBe(true);
      expect(round.lesson.length).toBeGreaterThan(20);
    }
  });

  it('scores a first-try cause and ignores picks after the reveal', () => {
    const round = currentRound(createHunt());
    const wrong = round.spans.find((span) => span.id !== round.causeId)!;
    let state = pickSpan(createHunt(), wrong.id);
    expect(state.revealed).toBe(false);
    expect(state.score).toBe(0);
    state = pickSpan(state, round.causeId);
    expect(state.score).toBe(LATER_POINTS);
    expect(pickSpan(state, wrong.id)).toEqual(state);
  });

  it('awards the first-try bonus and finishes after the last trace', () => {
    let state = createHunt();
    for (let i = 0; i < ROUNDS.length; i++) {
      state = pickSpan(state, currentRound(state).causeId);
      expect(state.score).toBe((i + 1) * FIRST_TRY_POINTS);
      state = nextTrace(state);
    }
    expect(state.done).toBe(true);
    expect(state.score).toBe(8 * FIRST_TRY_POINTS);
  });
});

describe('trace hunt demo autopilot', () => {
  it('scripts the cause last in every round, after at most one real decoy span', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const script = demoScript(seed);
      expect(script).toHaveLength(ROUNDS.length);
      script.forEach((plan, i) => {
        const round = ROUNDS[i]!;
        expect(plan.at(-1), round.id).toBe(round.causeId);
        expect(plan.length).toBeLessThanOrEqual(2);
        if (plan.length === 2) expect(plan[0]).toBe(decoySpan(round)?.id);
      });
    }
    expect(demoScript(7)).toEqual(demoScript(7));
  });

  it('sometimes falls for a symptom so the miss feedback shows, but mostly picks the cause first', () => {
    const plans = Array.from({ length: 50 }, (_, seed) => demoScript(seed + 1)).flat();
    const missRate = plans.filter((plan) => plan.length > 1).length / plans.length;
    expect(missRate).toBeGreaterThan(0.05);
    expect(missRate).toBeLessThan(0.5);
  });

  it('every decoy is a loud non-cause span', () => {
    for (const round of ROUNDS) {
      const decoy = decoySpan(round);
      if (!decoy) continue;
      expect(decoy.id).not.toBe(round.causeId);
      expect(decoy.status).not.toBe('ok');
    }
  });

  it('walks the cursor one span at a time and solves every round the game accepts', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const { state, actions, script } = autoplay(seed);
      expect(state.done, `seed ${seed}`).toBe(true);
      const misses = script.filter((plan) => plan.length > 1).length;
      expect(state.score).toBe((ROUNDS.length - misses) * FIRST_TRY_POINTS + misses * LATER_POINTS);
      let cursor = 0;
      for (const action of actions) {
        if (action.type === 'move') {
          expect(Math.abs(action.cursor - cursor)).toBe(1);
          cursor = action.cursor;
        } else if (action.type === 'next') cursor = 0;
      }
    }
  });

  it('makes its first pick after at most a few cursor moves', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const firstPick = autoplay(seed).actions.findIndex((a) => a.type === 'pick');
      expect(firstPick).toBeGreaterThanOrEqual(0);
      expect(firstPick).toBeLessThanOrEqual(2);
    }
  });
});
