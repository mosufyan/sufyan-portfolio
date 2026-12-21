import { useEffect, useRef, useState } from 'react';
import { Check, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useGameKeys } from '../../engine/input';
import { ARCADE_DEMO_RESTART_MS, type ArcadeGameProps } from '../../types';
import { focusRing, PuzzleFrame, primaryBtn } from '../../puzzleUi';
import {
  applyRelayDemoMove,
  checkPattern,
  createRelay,
  currentRelay,
  demoRelayMove,
  nextRelay,
  PATTERN_MAX,
  ROUNDS,
  setPattern,
  type RelayState,
} from './logic';

const PROBLEM: Record<string, string> = {
  invalid: 'That pattern uses syntax this game does not allow. Use letters, digits, ., *, +, ?, ^, $, [ ], and |.',
  budget: 'That pattern took too long to check. Try a simpler one.',
  'too-long': `Patterns can be at most ${PATTERN_MAX} characters.`,
};

export default function RegexRelay({ paused, onFinish, onRequestPause, demo = false }: ArcadeGameProps) {
  const [state, setState] = useState<RelayState>(() => createRelay());
  const [run, setRun] = useState(0);
  const finished = useRef(false);
  const round = currentRelay(state);
  const active = !paused && !state.done;
  const inputId = demo ? 'regex-pattern-demo' : 'regex-pattern';
  const problem = state.problem
    ? PROBLEM[state.problem]
    : !state.revealed && state.checks > 0 && 'The matched lines are not exactly the bad lines yet.';

  useEffect(() => {
    if (demo || !state.done || finished.current) return;
    finished.current = true;
    onFinish(state.score);
  }, [demo, state.done, state.score, onFinish]);

  useEffect(() => {
    if (!demo || paused) return;
    if (state.done) {
      const timer = window.setTimeout(() => {
        setState(createRelay());
        setRun((prev) => prev + 1);
      }, ARCADE_DEMO_RESTART_MS);
      return () => window.clearTimeout(timer);
    }
    const move = demoRelayMove(state, run);
    if (!move) return;
    const timer = window.setTimeout(() => setState((prev) => applyRelayDemoMove(prev, move)), move.delay);
    return () => window.clearTimeout(timer);
  }, [demo, paused, state, run]);

  useGameKeys(active && !demo, (key) => {
    if (key === 'p' || key === 'P') onRequestPause();
  });

  const submit = () => {
    if (!active || demo) return;
    if (state.revealed) setState((prev) => nextRelay(prev));
    else setState((prev) => checkPattern(prev));
  };

  return (
    <PuzzleFrame
      gameId="regex-relay"
      score={state.score}
      over={state.done}
      demo={demo}
      round={state.index + 1}
      total={ROUNDS.length}
      title={round.prompt}
      lesson={state.revealed && round.lesson}
      problem={problem}
      action={
        <button type="submit" form={`${inputId}-form`} className={primaryBtn} disabled={!active || demo}>
          {state.revealed ? (state.index + 1 >= ROUNDS.length ? 'See score' : 'Next set') : 'Check pattern'}
        </button>
      }
    >
      <form
        id={`${inputId}-form`}
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <label className="sr-only" htmlFor={inputId}>
          Pattern
        </label>
        <div className="relative" dir="ltr">
          <span aria-hidden="true" className="absolute inset-y-0 left-4 flex items-center font-mono text-xl font-bold text-[var(--arcade-accent)]">
            /
          </span>
          <input
            id={inputId}
            value={state.pattern}
            disabled={!active || state.revealed}
            readOnly={demo}
            tabIndex={demo ? -1 : undefined}
            maxLength={PATTERN_MAX}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            onChange={(e) => setState((prev) => setPattern(prev, e.target.value))}
            className={`arcade-slab min-h-14 w-full min-w-0 px-9 font-mono text-lg font-semibold text-[var(--arcade-ink)] placeholder:text-[var(--arcade-muted)] ${focusRing}`}
            placeholder="Type a pattern"
          />
          <span aria-hidden="true" className="absolute inset-y-0 right-4 flex items-center font-mono text-xl font-bold text-[var(--arcade-accent)]">
            /
          </span>
        </div>
      </form>
      <ul className="mt-3 flex flex-col gap-2">
        {round.lines.map((line) => {
          const hit = state.matched.includes(line.id);
          const Icon = line.bad ? ShieldAlert : ShieldCheck;
          return (
            <li
              key={line.id}
              className="arcade-slab flex items-center gap-3 px-3 py-2.5 font-mono text-[13px] text-[var(--arcade-ink)] sm:text-sm"
              data-on={hit ? (line.bad ? 'good' : 'bad') : undefined}
            >
              <span
                className={`flex w-20 shrink-0 items-center gap-1 text-xs font-bold ${line.bad ? 'text-[var(--arcade-bad)]' : 'text-[var(--arcade-good)]'}`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{line.bad ? 'catch' : 'clean'}</span>
              </span>
              <span translate="no" dir="ltr" className="min-w-0 flex-1 break-all">
                {line.text}
              </span>
              {hit && (
                <span className="flex shrink-0 items-center gap-1 text-xs font-bold text-[var(--arcade-ink)]">
                  <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" />
                  <span className="sr-only sm:not-sr-only">matched</span>
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </PuzzleFrame>
  );
}
