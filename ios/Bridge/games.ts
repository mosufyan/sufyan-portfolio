/** One adapter per game: holds the rules' state and returns a plain view for the native screens. */
import * as runner from '../../src/arcade/games/packet-runner/logic';
import * as defender from '../../src/arcade/games/firewall-defender/logic';
import * as tetris from '../../src/arcade/games/container-tetris/logic';
import * as snake from '../../src/arcade/games/pipeline-snake/logic';
import * as oncall from '../../src/arcade/games/oncall-hero/logic';
import * as scale from '../../src/arcade/games/scale-it/logic';
import * as typer from '../../src/arcade/games/code-typer/logic';
import { LANGUAGES, LANGUAGE_LABELS, SNIPPETS } from '../../src/arcade/games/code-typer/snippets';
import * as techle from '../../src/arcade/games/techle/logic';
import * as phish from '../../src/arcade/games/phish-or-legit/logic';
import { SCENARIOS } from '../../src/arcade/games/phish-or-legit/scenarios';
import * as trace from '../../src/arcade/games/trace-hunt/logic';
import * as lab from '../../src/arcade/games/query-lab/logic';
import * as priv from '../../src/arcade/games/least-privilege/logic';
import * as relay from '../../src/arcade/games/regex-relay/logic';
import * as mc from '../../src/arcade/games/merge-conflict/logic';
import * as recall from '../../src/arcade/games/recall-or-reject/logic';
import * as ctf from '../../src/arcade/games/terminal-ctf/logic';

type P = Record<string, any>;
interface Adapter { start(seed: number, reduced: boolean, extra: P): unknown; act(action: string, p: P): unknown }

/** Turn-based rounds all share this: a state, a view, and named moves. */
function rounds<S>(create: (seed: number, x: P) => S, view: (s: S) => unknown, moves: Record<string, (s: S, p: P) => S>, auto?: (s: S, memo: P) => S): Adapter {
  let s: S;
  let memo: P = {};
  return {
    start(seed, _r, x) { s = create(seed, x); memo = { seed, run: seed % 5 }; return view(s); },
    act(a, p) {
      if (a === 'auto' && auto) { delete memo.delay; s = auto(s, memo); return { ...(view(s) as P), delay: memo.delay }; }
      const m = moves[a]; if (m) s = m(s, p); return view(s);
    },
  };
}
const MAX_STEP = 50;
/** Long frames are split so a hiccup cannot tunnel through a wall. */
function substeps(dt: number, step: (dt: number) => void) {
  let left = Math.min(250, Math.max(0, dt));
  while (left > 0) { const d = Math.min(MAX_STEP, left); step(d); left -= d; }
}

let rs: runner.RunnerState;
const runnerView = () => ({ ...rs, player: runner.playerRect(rs), rng: undefined });
let ds: defender.DefenderState;
const defenderView = (events = ds.events) => ({ ...ds, events, newThreats: defender.newThreats(ds.wave), rng: undefined });
let ts: tetris.TetrisState;
const tetrisView = () => ({
  ...ts, rng: undefined, queue: ts.queue.slice(0, 3),
  cells: ts.over ? [] : tetris.pieceCells(ts.piece),
  ghost: ts.over ? [] : tetris.pieceCells(tetris.ghostPiece(ts.board, ts.piece)),
  next: ts.queue.slice(0, 3).map((k) => ({ kind: k, cells: tetris.shapeCells(k, 0) })),
  danger: tetris.isDanger(ts.board),
});
let ss: snake.SnakeState;
const snakeView = () => ({ ...ss, rng: undefined, level: snake.levelFor(ss.commits, ss.maxSpeed), speed: snake.speedFor(ss.commits, ss.maxSpeed) });
let os: oncall.ShiftState;
let oncallIdle = 0;
const oncallView = (events = os.events, outcome: unknown = null) => ({ ...os, rng: undefined, noise: undefined, events, outcome, multiplier: oncall.comboMultiplier(os.combo) });
let cs: ctf.CtfState;
let ctfDemo = 0;
const ctfView = (lines: unknown, clear: boolean, event: string, now: number) => ({
  mission: cs.mission, title: ctf.MISSIONS[cs.mission]!.title, objective: ctf.MISSIONS[cs.mission]!.objective, missions: ctf.MISSION_COUNT,
  cwd: ctf.displayPath(cs.cwd), history: cs.history, total: cs.total, hintsUsed: cs.hintsUsed, solved: cs.solved,
  lastLesson: cs.lastLesson, over: cs.over, value: cs.over ? 0 : ctf.currentMissionValue(cs, now), lines, clear, event,
});

interface ScaleState { level: number; design: scale.Design; fails: number; score: number; result: scale.SimResult | null; gained: number; done: boolean }
const scaleView = (s: ScaleState) => {
  const level = scale.LEVELS[s.level]!;
  return { ...s, info: level, levels: scale.LEVELS.length, cost: scale.designCost(s.design),
    parts: scale.COMPONENTS.map((c) => ({ ...c, count: s.design[c.kind], add: scale.addBlock(s.design, c.kind, level.budget), remove: scale.removeBlock(s.design, c.kind) })) };
};

interface TechleState { number: number; daily: boolean; answer: string; guesses: string[] }
const techleView = (s: TechleState) => {
  const o = techle.outcome(s.guesses, s.answer);
  return { number: s.number, daily: s.daily, guesses: s.guesses, rows: s.guesses.map((g) => techle.evaluateGuess(g, s.answer)),
    keys: Object.fromEntries(techle.mergeKeyStates(s.guesses, s.answer)), over: o.over, solved: o.solved,
    score: techle.scoreFor(o.solved, s.guesses.length), answer: o.over ? s.answer : null,
    share: o.over ? techle.shareText(s.daily ? `Techle #${s.number}` : 'Techle practice', s.guesses, s.answer) : null };
};

/** Demo player for Container Tetris: try every landing, keep the flattest, then make one move at a time. */
let tetrisPlan: { key: string; rot: number; x: number } | null = null;
let tetrisIdle = 0;
function autoTetris(s: tetris.TetrisState, dt: number): tetris.TetrisState {
  tetrisIdle += dt;
  if (s.over || tetrisIdle < 110) return s;
  tetrisIdle = 0;
  const key = `${s.score}:${s.lines}:${s.piece.kind}:${s.board.flat().filter(Boolean).length}`;
  if (tetrisPlan?.key !== key) {
    let best = -Infinity;
    for (let rot = 0; rot < 4; rot++) for (let x = -2; x < tetris.COLS; x++) {
      const p = { ...s.piece, rot, x };
      if (tetris.collides(s.board, p)) continue;
      const cells = tetris.pieceCells(tetris.ghostPiece(s.board, p));
      const board = s.board.map((r) => [...r]);
      for (const c of cells) if (c.y >= 0) board[c.y]![c.x] = s.piece.kind;
      const cleared = tetris.clearLines(board);
      let holes = 0;
      const tops: number[] = [];
      for (let cx = 0; cx < tetris.COLS; cx++) {
        const top = cleared.board.findIndex((r) => r[cx]);
        tops.push(top < 0 ? 0 : tetris.ROWS - top);
        if (top >= 0) for (let y = top; y < tetris.ROWS; y++) if (!cleared.board[y]![cx]) holes++;
      }
      const bumps = tops.reduce((n, t, i) => n + (i % tetris.NODE_COLS ? Math.abs(t - tops[i - 1]!) : 0), 0);
      const value = cleared.rows.length * 12 - holes * 7 - bumps * 1.2 - tops.reduce((a, b) => a + b, 0) * 0.5;
      if (value > best) { best = value; tetrisPlan = { key, rot, x }; }
    }
  }
  const plan = tetrisPlan;
  if (!plan) return tetris.hardDrop(s);
  if (s.piece.rot !== plan.rot) { const r = tetris.rotatePiece(s, 1); if (r.piece.rot !== s.piece.rot) return r; }
  if (s.piece.x !== plan.x) { const r = tetris.movePiece(s, Math.sign(plan.x - s.piece.x)); if (r.piece.x !== s.piece.x) return r; }
  return tetris.hardDrop(s);
}

export const games: Record<string, Adapter> = {
  'packet-runner': {
    start(seed, reducedMotion) { rs = runner.createRunner({ seed, reducedMotion }); return runnerView(); },
    act(a, p) {
      if (a === 'auto') { substeps(p.dt, (d) => { rs = runner.stepRunner(rs, d, runner.demoInput(rs)); }); return runnerView(); }
      let jump = Boolean(p.jump);
      substeps(p.dt, (d) => { rs = runner.stepRunner(rs, d, { jump, duck: Boolean(p.duck) }); jump = false; });
      return runnerView();
    },
  },
  'firewall-defender': {
    start(seed, reducedMotion) { ds = defender.createDefender({ seed, reducedMotion }); return defenderView(); },
    act(a, p) {
      const events: defender.DefenderEvent[] = [];
      substeps(p.dt, (d) => {
        ds = defender.stepDefender(ds, d, a === 'auto' ? defender.demoInput(ds) : { move: p.move ?? 0, targetX: typeof p.targetX === 'number' ? p.targetX : null, fire: Boolean(p.fire) });
        events.push(...ds.events);
      });
      return defenderView(events);
    },
  },
  'container-tetris': {
    start(seed, reducedMotion) { ts = tetris.createTetris({ seed, reducedMotion }); return tetrisView(); },
    act(a, p) {
      if (a === 'auto') { ts = tetris.stepTetris(autoTetris(ts, p.dt), Math.min(250, p.dt)); return tetrisView(); }
      if (a === 'step') ts = tetris.stepTetris(ts, Math.min(250, p.dt));
      else if (a === 'move') ts = tetris.movePiece(ts, p.dx);
      else if (a === 'rotate') ts = tetris.rotatePiece(ts, p.dir ?? 1);
      else if (a === 'soft') ts = tetris.softDrop(ts);
      else if (a === 'hard') ts = tetris.hardDrop(ts);
      return tetrisView();
    },
  },
  'pipeline-snake': {
    start(seed, reducedMotion) { ss = snake.createSnake({ seed, reducedMotion }); return snakeView(); },
    act(a, p) { if (a === 'auto') ss = snake.queueTurn({ ...ss, queue: [] }, snake.demoTurn(ss)); ss = a === 'turn' ? snake.queueTurn(ss, p.dir) : snake.stepSnake(ss, Math.min(250, p.dt)); return snakeView(); },
  },
  'oncall-hero': {
    start(seed, reducedMotion) { os = oncall.createShift({ seed, reducedMotion }); return oncallView(); },
    act(a, p) {
      if (a === 'resolve') { const r = oncall.resolveTile(os, p.tile); os = r.state; return oncallView([], r.outcome); }
      if (a === 'auto') {
        oncallIdle += p.dt;
        const tile = oncall.demoPick(os, oncallIdle);
        if (tile !== null) { oncallIdle = 0; os = oncall.resolveTile(os, tile).state; }
      }
      const events: oncall.ShiftEvent[] = [];
      substeps(p.dt, (d) => { os = oncall.stepShift(os, d); events.push(...os.events); });
      return oncallView(events);
    },
  },
  'scale-it': rounds<ScaleState>(
    () => ({ level: 0, design: { ...scale.START_DESIGN }, fails: 0, score: 0, result: null, gained: 0, done: false }), scaleView, {
      add: (s, p) => ({ ...s, design: scale.addComponent(s.design, p.kind, scale.LEVELS[s.level]!.budget), result: null }),
      remove: (s, p) => ({ ...s, design: scale.removeComponent(s.design, p.kind), result: null }),
      run: (s) => {
        if (s.result?.passed) return s;
        const level = scale.LEVELS[s.level]!;
        const result = scale.simulate(s.design, level);
        const gained = scale.levelScore(result, level, s.fails);
        return { ...s, result, gained, score: s.score + gained, fails: result.passed ? s.fails : s.fails + 1 };
      },
      next: (s) => !s.result?.passed ? s : s.level + 1 >= scale.LEVELS.length ? { ...s, done: true }
        : { ...s, level: s.level + 1, design: { ...scale.START_DESIGN }, fails: 0, result: null, gained: 0 },
    }, (s, memo) => {
      const level = scale.LEVELS[s.level]!;
      if (s.result?.passed) { memo.delay = 900; return s.level + 1 >= scale.LEVELS.length ? { ...s, done: true } : { ...s, level: s.level + 1, design: { ...scale.START_DESIGN }, fails: 0, result: null, gained: 0 }; }
      memo.targets ??= {};
      const move = scale.demoMove(s.design, (memo.targets[s.level] ??= scale.demoDesign(level)));
      memo.delay = move.type === 'run' ? 2600 : 700;
      if (move.type === 'run') { const result = scale.simulate(s.design, level); const gained = scale.levelScore(result, level, s.fails); return { ...s, result, gained, score: s.score + gained }; }
      return { ...s, result: null, design: move.type === 'add' ? scale.addComponent(s.design, move.kind, level.budget) : scale.removeComponent(s.design, move.kind) };
    }),
  'code-typer': rounds<typer.TyperState>(
    (seed, x) => typer.createTyper({ seed, lang: typer.isLanguage(x.lang) ? x.lang : 'python' }),
    (s) => ({ ...s, file: (SNIPPETS[s.lang][s.snippetIndex] as P).file ?? (SNIPPETS[s.lang][s.snippetIndex] as P).name ?? '', wpm: typer.wpm(s.correctChars, s.elapsedMs),
      accuracy: typer.accuracy(s.correctKeystrokes, s.keystrokes), score: typer.typerScore(s), left: typer.SPRINT_MS - s.elapsedMs,
      languages: LANGUAGES.map((id) => ({ id, label: LANGUAGE_LABELS[id] })) }), {
      type: (s, p) => typer.typeText(s, p.text), back: (s) => typer.backspace(s), step: (s, p) => typer.tick(s, p.dt), lang: (s, p) => typer.selectLanguage(s, p.lang),
    }, (s, memo) => {
      memo.rng ??= Math.random;
      const k = typer.demoKeystroke(s, memo.rng);
      memo.delay = k.delayMs;
      return typer.tick(typer.demoPress(s, k.key), k.delayMs);
    }),
  techle: rounds<TechleState>(
    (seed, x) => {
      const number = techle.dailyNumber(x.now);
      if (x.practice) return { number, daily: false, answer: techle.practiceWord(seed, techle.dailyWord(number)), guesses: [] };
      const saved = techle.validateDailySave(x.save);
      return { number, daily: true, answer: techle.dailyWord(number), guesses: saved && saved.number === number ? saved.guesses : [] };
    }, techleView, {
      guess: (s, p) => techle.isValidGuess(p.word) && !techle.outcome(s.guesses, s.answer).over ? { ...s, guesses: [...s.guesses, p.word] } : s,
    }, (s, memo) => {
      memo.plan ??= techle.demoGuesses(s.answer, memo.seed);
      memo.delay = 1700;
      return techle.outcome(s.guesses, s.answer).over ? s : { ...s, guesses: [...s.guesses, memo.plan[s.guesses.length] ?? s.answer] };
    }),
  'phish-or-legit': rounds<phish.RunState>((seed) => phish.createRun(SCENARIOS, seed),
    (s) => {
      const c = phish.currentScenario(s)!;
      const marks = s.phase === 'question' ? [] : c.tells.map((t) => t.text);
      const split = Object.fromEntries((['context', 'from', 'subject', 'body', 'cta', 'url'] as const).filter((k) => c.fields[k]).map((k) => [k, phish.splitHighlights(c.fields[k]!, marks)]));
      const reveal = s.phase === 'question' ? null : { verdict: c.verdict, tells: c.tells, lesson: c.lesson };
      return { id: c.id, kind: c.kind, fields: split, scopes: (c.fields.scopes ?? []).map((x) => phish.splitHighlights(x, marks)), reveal,
        index: s.index, total: s.round.length, score: s.score, streak: s.streak, bestStreak: s.bestStreak, phase: s.phase, results: s.results };
    }, { answer: (s, p) => phish.answerScenario(s, p.choice), next: (s) => phish.nextScenario(s) }, (s, memo) => {
      memo.plan ??= phish.demoVerdicts(s.round, memo.seed);
      memo.delay = s.phase === 'question' ? 3600 : 2600;
      return s.phase === 'question' ? phish.answerScenario(s, memo.plan[s.index]) : phish.nextScenario(s);
    }),
  'trace-hunt': rounds<trace.HuntState>(() => trace.createHunt(), (s) => {
    const r = trace.currentRound(s);
    return { ...s, total: trace.ROUNDS.length, title: r.title, spans: r.spans, causeId: s.revealed ? r.causeId : null, lesson: s.revealed ? r.lesson : null };
  }, { pick: (s, p) => trace.pickSpan(s, p.id), next: (s) => trace.nextTrace(s) }, (s, memo) => {
      memo.plan ??= trace.demoScript(memo.seed);
      let cursor = memo.cursor ?? 0;
      for (let i = 0; i < 12; i++) {
        const a = trace.demoAction(s, cursor, memo.plan);
        if (a.type === 'move') { cursor = memo.cursor = a.cursor; continue; }
        if (a.type === 'next') { memo.cursor = 0; memo.delay = 1800; return trace.nextTrace(s); }
        memo.delay = 2800;
        return trace.pickSpan(s, a.spanId);
      }
      return s;
    }),
  'query-lab': rounds<lab.LabState>(() => lab.createLab(), (s) => {
    const q = lab.currentPuzzle(s);
    const hit = new Set(lab.runChips(s.selected).map((r) => r.id));
    return { ...s, total: lab.PUZZLES.length, question: q.question, lesson: s.revealed ? q.lesson : null, chips: q.chips.map((id) => ({ id, label: lab.chipById(id)!.label })),
      rows: lab.EVENTS.map((r) => ({ ...r, match: hit.has(r.id) })) };
  }, { toggle: (s, p) => lab.toggleChip(s, p.id), check: (s) => lab.checkResult(s), next: (s) => lab.nextPuzzle(s) }, (s, memo) => {
      memo.plan ??= lab.demoScript(memo.seed);
      const a = lab.demoAction(s, memo.plan);
      memo.delay = a.type === 'check' ? 2600 : 1100;
      return a.type === 'toggle' ? lab.toggleChip(s, a.chipId) : a.type === 'check' ? lab.checkResult(s) : lab.nextPuzzle(s);
    }),
  'least-privilege': rounds<priv.PrivilegeState>(() => priv.createPrivilege(), (s) => {
    const r = priv.currentPrivilege(s);
    return { ...s, total: priv.ROUNDS.length, job: r.job, permissions: r.permissions, lesson: s.revealed ? r.lesson : null };
  }, { toggle: (s, p) => priv.togglePermission(s, p.id), submit: (s) => priv.submitGrant(s), next: (s) => priv.nextPrivilege(s) }, (s, memo) => {
      const move = priv.demoPrivilegeMove(s, memo.run);
      if (!move) return s;
      memo.delay = Math.max(700, move.delay);
      return priv.applyPrivilegeDemoMove(s, move);
    }),
  'regex-relay': rounds<relay.RelayState>(() => relay.createRelay(), (s) => {
    const r = relay.currentRelay(s);
    return { ...s, total: relay.ROUNDS.length, prompt: r.prompt, lines: r.lines, lesson: s.revealed ? r.lesson : null, max: relay.PATTERN_MAX };
  }, { pattern: (s, p) => relay.setPattern(s, p.text), check: (s) => relay.checkPattern(s), next: (s) => relay.nextRelay(s) }, (s, memo) => {
      const move = relay.demoRelayMove(s, memo.run);
      if (!move) return s;
      memo.delay = Math.max(700, move.delay);
      return relay.applyRelayDemoMove(s, move);
    }),
  'merge-conflict': rounds<mc.MergeState>(() => mc.createMerge(), (s) => {
    const r = mc.currentMerge(s);
    return { ...s, total: mc.ROUNDS.length, title: r.title, ours: r.ours, theirs: r.theirs, testName: r.testName, choices: r.choices, lesson: s.revealed ? r.lesson : null };
  }, { pick: (s, p) => mc.pickChoice(s, p.id), next: (s) => mc.nextMerge(s) }, (s, memo) => {
      const move = mc.demoMergeMove(s, memo.run);
      if (!move) return s;
      memo.delay = Math.max(700, move.delay);
      return mc.applyMergeDemoMove(s, move);
    }),
  'recall-or-reject': rounds<recall.RecallState>(() => recall.createRecall(), (s) => {
    const r = recall.currentRecall(s);
    return { ...s, total: recall.ROUNDS.length, question: r.question, passages: r.passages.map((p) => ({ id: p.id, text: p.text, support: s.revealed ? p.support : null })), lesson: s.revealed ? r.lesson : null };
  }, { toggle: (s, p) => recall.togglePassage(s, p.id), submit: (s) => recall.submitRecall(s), next: (s) => recall.nextRecall(s) }, (s, memo) => {
      const move = recall.demoRecallMove(s, memo.run);
      if (!move) return s;
      memo.delay = Math.max(700, move.delay);
      return recall.applyRecallDemoMove(s, move);
    }),
  'terminal-ctf': {
    start(_s, _r, x) { ctfDemo = 0; cs = ctf.createCtf(x.now ?? 0); return ctfView(ctf.welcomeLines(), true, 'none', x.now ?? 0); },
    act(a, p) {
      if (a === 'complete') return ctf.complete(cs, p.text);
      if (a === 'auto') p = { text: ctf.DEMO_COMMANDS[ctfDemo++ % ctf.DEMO_COMMANDS.length], now: p.now / 1 };
      const r = ctf.runCommand(cs, p.text, p.now);
      cs = r.state;
      return ctfView(r.lines, r.clear, r.event, p.now);
    },
  },
};
