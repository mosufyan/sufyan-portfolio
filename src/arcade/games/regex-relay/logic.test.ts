import { describe, expect, it } from 'vitest';
import {
  applyRelayDemoMove,
  checkPattern,
  createRelay,
  DEMO_PATTERNS,
  demoRelayMove,
  gradePattern,
  LATER_POINTS,
  matchLine,
  nextRelay,
  PATTERN_MAX,
  ROUNDS,
  setPattern,
  STEP_BUDGET,
  typingFrames,
  type RelayState,
} from './logic';

function playDemo(run: number) {
  let state: RelayState = createRelay();
  const moves = [];
  const edits: number[] = [];
  const problems: (string | null)[] = [];
  for (let guard = 0; guard < 500 && !state.done; guard++) {
    const move = demoRelayMove(state, run)!;
    moves.push(move);
    const before = state.pattern;
    state = applyRelayDemoMove(state, move);
    if (move.kind === 'type') edits.push(Math.abs(state.pattern.length - before.length));
    problems.push(state.problem);
  }
  return { state, moves, edits, problems };
}

describe('regex relay demo', () => {
  it('scripts a passing answer and a failing near miss the answer extends', () => {
    for (const round of ROUNDS) {
      const script = DEMO_PATTERNS[round.id]!;
      expect(script.answer.length).toBeLessThanOrEqual(PATTERN_MAX);
      expect(gradePattern(round, script.answer)).toMatchObject({ correct: true, problem: null });
      if (!script.slip) continue;
      expect(script.answer.startsWith(script.slip)).toBe(true);
      expect(gradePattern(round, script.slip)).toMatchObject({ correct: false, problem: null });
    }
  });

  it('types frames that are always valid patterns, ending on the target', () => {
    expect(typingFrames('id=[0-9]')).toEqual(['i', 'id', 'id=', 'id=[0]', 'id=[0-]', 'id=[0-9]']);
    expect(typingFrames('A|B')).toEqual(['A', 'A|B']);
    for (const script of Object.values(DEMO_PATTERNS)) {
      const frames = typingFrames(script.answer);
      expect(frames.at(-1)).toBe(script.answer);
      if (script.slip) expect(frames).toContain(script.slip);
      for (const frame of frames) expect(matchLine(frame, '').ok).toBe(true);
    }
  });

  it('types key by key without a syntax error and clears every round', () => {
    for (const run of [0, 1]) {
      const { state, moves, edits, problems } = playDemo(run);
      expect(state.done).toBe(true);
      expect(moves.filter((move) => move.kind === 'next')).toHaveLength(ROUNDS.length);
      expect(edits.length).toBeGreaterThan(ROUNDS.length);
      expect(edits.every((size) => size >= 1 && size <= 3)).toBe(true);
      expect(problems.every((problem) => problem === null)).toBe(true);
      for (const move of moves) {
        if (move.kind === 'type') expect(move.delay).toBeGreaterThanOrEqual(65);
        else expect(move.delay).toBeGreaterThanOrEqual(800);
        expect(move.delay).toBeLessThanOrEqual(1500);
      }
      expect(state.score).toBeGreaterThan(0);
    }
  });

  it('shows matches within the first seconds and recovers from a near miss', () => {
    let state = createRelay();
    let elapsed = 0;
    while (state.matched.length === 0) {
      const move = demoRelayMove(state, 0)!;
      elapsed += move.delay;
      state = applyRelayDemoMove(state, move);
    }
    expect(elapsed).toBeLessThan(3000);

    state = { ...createRelay(), index: 1 };
    while (state.checks === 0) state = applyRelayDemoMove(state, demoRelayMove(state, 0)!);
    expect(state.revealed).toBe(false);
    while (!state.revealed) state = applyRelayDemoMove(state, demoRelayMove(state, 0)!);
    expect(state.pattern).toBe(DEMO_PATTERNS['whole-line']!.answer);
    expect(state.score).toBe(LATER_POINTS);
    expect(demoRelayMove({ ...state, done: true }, 0)).toBeNull();
  });
});

describe('regex relay matcher', () => {
  it('matches literals, classes, anchors and alternation without RegExp', () => {
    expect(matchLine('FAIL', 'login FAIL')).toEqual({ ok: true, matched: true });
    expect(matchLine('^DENY$', 'DENY')).toEqual({ ok: true, matched: true });
    expect(matchLine('^DENY$', 'DENIED')).toEqual({ ok: true, matched: false });
    expect(matchLine('[0-9][0-9][0-9]', 'GET / 404')).toEqual({ ok: true, matched: true });
    expect(matchLine('ERROR|FATAL', 'job FATAL disk')).toEqual({ ok: true, matched: true });
    expect(matchLine('(a+)+', 'aaa')).toEqual({ ok: false, reason: 'invalid' });
  });

  it('stops a catastrophic pattern within the step budget', () => {
    const started = Date.now();
    const result = matchLine('a*a*a*a*a*a*a*b', 'aaaaaaaaaaaaaaaaaaaa');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe('budget');
    expect(Date.now() - started).toBeLessThan(1000);
    expect(STEP_BUDGET).toBeLessThanOrEqual(20_000);
  });

  it('accepts a pattern that separates bad lines from clean ones', () => {
    const round = ROUNDS[0]!;
    expect(gradePattern(round, 'FAIL').correct).toBe(true);
    expect(gradePattern(round, 'login').correct).toBe(false);
    let state = setPattern(createRelay(), 'FAIL');
    state = checkPattern(state);
    expect(state.revealed).toBe(true);
    expect(nextRelay(state).index).toBe(1);
  });
});
