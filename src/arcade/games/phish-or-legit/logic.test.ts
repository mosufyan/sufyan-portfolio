import { describe, expect, it } from 'vitest';
import {
  answerScenario,
  createRun,
  DEMO_MISS_RATE,
  demoVerdicts,
  fieldTexts,
  isLastScenario,
  nextScenario,
  pickRound,
  pointsFor,
  ROUND_SIZE,
  splitHighlights,
  type RunState,
} from './logic';
import { SCENARIOS, type Verdict } from './scenarios';

const right = (s: RunState): Verdict => s.round[s.index].verdict;
const wrong = (s: RunState): Verdict => (right(s) === 'phish' ? 'legit' : 'phish');
const play = (s: RunState, pick: (s: RunState) => Verdict) => nextScenario(answerScenario(s, pick(s)));

describe('phish-or-legit scenario bank', () => {
  it('has at least 28 scenarios with unique ids and a rough half/half split', () => {
    expect(SCENARIOS.length).toBeGreaterThanOrEqual(28);
    expect(new Set(SCENARIOS.map((s) => s.id)).size).toBe(SCENARIOS.length);
    const phish = SCENARIOS.filter((s) => s.verdict === 'phish').length;
    expect(phish / SCENARIOS.length).toBeGreaterThan(0.4);
    expect(phish / SCENARIOS.length).toBeLessThan(0.6);
  });

  it('covers every kind', () => {
    const kinds = new Set(SCENARIOS.map((s) => s.kind));
    for (const k of ['email', 'sms', 'url', 'ai-prompt', 'oauth-consent', 'qr', 'invoice', 'mfa-push']) {
      expect(kinds.has(k as never)).toBe(true);
    }
  });

  it('every tell is an exact substring of one of its scenario fields', () => {
    for (const s of SCENARIOS) {
      expect(s.tells.length, s.id).toBeGreaterThan(0);
      expect(s.lesson.length, s.id).toBeGreaterThan(10);
      const texts = fieldTexts(s.fields);
      for (const t of s.tells) {
        expect(
          texts.some((f) => f.includes(t.text)),
          `${s.id}: "${t.text}"`
        ).toBe(true);
        expect(t.reason.length, `${s.id}: reason`).toBeGreaterThan(0);
      }
    }
  });
});

describe('phish-or-legit round selection', () => {
  it('picks 10 unique scenarios with both verdicts (at least 3 each)', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const round = pickRound(SCENARIOS, seed);
      expect(round).toHaveLength(ROUND_SIZE);
      expect(new Set(round.map((s) => s.id)).size).toBe(ROUND_SIZE);
      expect(round.filter((s) => s.verdict === 'phish').length).toBeGreaterThanOrEqual(3);
      expect(round.filter((s) => s.verdict === 'legit').length).toBeGreaterThanOrEqual(3);
    }
  });

  it('is deterministic per seed and varies across seeds', () => {
    const ids = (seed: number) => pickRound(SCENARIOS, seed).map((s) => s.id);
    expect(ids(42)).toEqual(ids(42));
    expect(ids(42)).not.toEqual(ids(43));
  });
});

describe('phish-or-legit scoring', () => {
  it('awards 100 + 20 per prior streak and resets on a wrong answer', () => {
    expect(pointsFor(true, 0)).toBe(100);
    expect(pointsFor(true, 3)).toBe(160);
    expect(pointsFor(false, 5)).toBe(0);

    let s = createRun(SCENARIOS, 7);
    s = play(s, right); // +100
    s = play(s, right); // +120
    s = play(s, right); // +140
    expect(s.score).toBe(360);
    expect(s.streak).toBe(3);
    s = play(s, wrong);
    expect(s.score).toBe(360);
    expect(s.streak).toBe(0);
    s = play(s, right); // +100
    expect(s.score).toBe(460);
    expect(s.bestStreak).toBe(3);
    expect(s.results.map((r) => r.points)).toEqual([100, 120, 140, 0, 100]);
  });

  it('runs through reveal phases and ends after the 10th Next', () => {
    let s = createRun(SCENARIOS, 11);
    expect(s.phase).toBe('question');
    expect(nextScenario(s)).toBe(s);
    s = answerScenario(s, right(s));
    expect(s.phase).toBe('reveal');
    expect(answerScenario(s, 'phish')).toBe(s);
    s = nextScenario(s);
    for (let i = 1; i < ROUND_SIZE; i++) {
      expect(s.phase).toBe('question');
      expect(isLastScenario(s)).toBe(i === ROUND_SIZE - 1);
      s = answerScenario(s, right(s));
      if (i < ROUND_SIZE - 1) s = nextScenario(s);
    }
    expect(s.phase).toBe('reveal');
    s = nextScenario(s);
    expect(s.phase).toBe('done');
    // Perfect run: 100 + 120 + ... + 280.
    expect(s.score).toBe(10 * 100 + 20 * 45);
  });
});

describe('phish-or-legit demo autopilot', () => {
  it('flags one verdict per scenario, mostly right, and always gets the first one right', () => {
    let total = 0;
    let wrong = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const run = createRun(SCENARIOS, seed);
      const verdicts = demoVerdicts(run.round, seed * 31);
      expect(verdicts).toHaveLength(run.round.length);
      expect(verdicts[0]).toBe(run.round[0].verdict);
      total += verdicts.length;
      wrong += verdicts.filter((v, i) => v !== run.round[i].verdict).length;
    }
    expect(wrong).toBeGreaterThan(0);
    expect(wrong / total).toBeLessThan(DEMO_MISS_RATE * 1.5);
  });

  it('is deterministic per seed', () => {
    const round = createRun(SCENARIOS, 5).round;
    expect(demoVerdicts(round, 9)).toEqual(demoVerdicts(round, 9));
  });

  it('plays a full run the game scores like a visitor run', () => {
    const run0 = createRun(SCENARIOS, 21);
    const verdicts = demoVerdicts(run0.round, 4);
    let s = run0;
    for (let i = 0; i < ROUND_SIZE; i++) s = play(s, () => verdicts[i]);
    expect(s.phase).toBe('done');
    expect(s.results.map((r) => r.correct)).toEqual(verdicts.map((v, i) => v === run0.round[i].verdict));
    expect(s.score).toBeGreaterThan(0);
  });
});

describe('phish-or-legit highlight splitting', () => {
  const join = (segs: { text: string }[]) => segs.map((x) => x.text).join('');

  it('returns the plain text when there are no matches', () => {
    expect(splitHighlights('hello', ['zzz'])).toEqual([{ text: 'hello', tells: [] }]);
    expect(splitHighlights('', ['a'])).toEqual([{ text: '', tells: [] }]);
    expect(splitHighlights('abc', [''])).toEqual([{ text: 'abc', tells: [] }]);
  });

  it('marks every occurrence and keeps the text intact', () => {
    const text = 'from c0ntoso.co, link c0ntoso.co/login';
    const segs = splitHighlights(text, ['c0ntoso.co']);
    expect(join(segs)).toBe(text);
    expect(segs.filter((x) => x.tells.length)).toEqual([
      { text: 'c0ntoso.co', tells: [0] },
      { text: 'c0ntoso.co', tells: [0] },
    ]);
  });

  it('merges overlapping tells into one segment with both indices', () => {
    const text = 'https://contoso.com.verify-login.example/signin';
    const segs = splitHighlights(text, ['verify-login.example', 'contoso.com.verify-login']);
    expect(join(segs)).toBe(text);
    expect(segs).toEqual([
      { text: 'https://', tells: [] },
      { text: 'contoso.com.verify-login.example', tells: [0, 1] },
      { text: '/signin', tells: [] },
    ]);
  });

  it('keeps adjacent tells as separate segments', () => {
    const segs = splitHighlights('urgentnow!', ['urgent', 'now']);
    expect(segs).toEqual([
      { text: 'urgent', tells: [0] },
      { text: 'now', tells: [1] },
      { text: '!', tells: [] },
    ]);
  });

  it('handles a tell nested inside another', () => {
    const segs = splitHighlights('pay within 1 hour today', ['within 1 hour', '1']);
    expect(segs).toEqual([
      { text: 'pay ', tells: [] },
      { text: 'within 1 hour', tells: [0, 1] },
      { text: ' today', tells: [] },
    ]);
  });

  it('highlights every tell of every scenario somewhere', () => {
    for (const s of SCENARIOS) {
      const hit = new Set<number>();
      for (const f of fieldTexts(s.fields)) {
        for (const seg of splitHighlights(
          f,
          s.tells.map((t) => t.text)
        )) {
          seg.tells.forEach((t) => hit.add(t));
        }
        expect(join(splitHighlights(f, s.tells.map((t) => t.text)))).toBe(f);
      }
      expect(hit.size, s.id).toBe(s.tells.length);
    }
  });
});
