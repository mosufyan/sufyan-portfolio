import { useEffect, useRef, useState } from 'react';
import { useGameKeys } from '../../engine/input';
import { ARCADE_DEMO_RESTART_MS, type ArcadeGameProps } from '../../types';
import { focusRing, OptionSlab, PuzzleFrame, primaryBtn } from '../../puzzleUi';
import { applyMergeDemoMove, createMerge, currentMerge, demoMergeMove, nextMerge, pickChoice, ROUNDS, type MergeState } from './logic';

export default function MergeConflict({ paused, onFinish, onRequestPause, demo = false }: ArcadeGameProps) {
  const [state, setState] = useState<MergeState>(() => createMerge());
  const [run, setRun] = useState(0);
  const finished = useRef(false);
  const round = currentMerge(state);
  const active = !paused && !state.done;

  useEffect(() => {
    if (demo || !state.done || finished.current) return;
    finished.current = true;
    onFinish(state.score);
  }, [demo, state.done, state.score, onFinish]);

  useEffect(() => {
    if (!demo || paused) return;
    if (state.done) {
      const timer = window.setTimeout(() => {
        setState(createMerge());
        setRun((prev) => prev + 1);
      }, ARCADE_DEMO_RESTART_MS);
      return () => window.clearTimeout(timer);
    }
    const move = demoMergeMove(state, run);
    if (!move) return;
    const timer = window.setTimeout(() => setState((prev) => applyMergeDemoMove(prev, move)), move.delay);
    return () => window.clearTimeout(timer);
  }, [demo, paused, state, run]);

  useGameKeys(active && !demo, (key, e) => {
    if (key === 'p' || key === 'P') onRequestPause();
    else if (/^[1-4]$/.test(key)) {
      const choice = round.choices[Number(key) - 1];
      if (choice) setState((prev) => pickChoice(prev, choice.id));
    } else if (key === 'Enter' && state.revealed) {
      if ((e.target as HTMLElement | null)?.closest?.('button')) return;
      setState((prev) => nextMerge(prev));
    }
  });

  return (
    <PuzzleFrame
      gameId="merge-conflict"
      score={state.score}
      over={state.done}
      demo={demo}
      round={state.index + 1}
      total={ROUNDS.length}
      title={round.title}
      note={<>Failing test: {round.testName}</>}
      lesson={state.revealed && round.lesson}
      problem={state.correct === false && <>That resolution fails {round.testName}.</>}
      action={
        state.revealed && (
          <button type="button" className={primaryBtn} disabled={demo} onClick={() => setState((prev) => nextMerge(prev))}>
            {state.index + 1 >= ROUNDS.length ? 'See score' : 'Next pull request'}
          </button>
        )
      }
    >
      <div className="grid gap-2.5 sm:grid-cols-2">
        {(
          [
            ['Ours', round.ours, 'var(--arcade-accent)'],
            ['Theirs', round.theirs, 'color-mix(in srgb, #a855f7 60%, var(--arcade-ink))'],
          ] as const
        ).map(([side, code, color]) => (
          <section key={side} className="arcade-slab overflow-hidden" style={{ borderTop: `4px solid ${color}` }}>
            <h3 className="px-4 pt-2 text-sm font-bold" style={{ color }}>
              {side}
            </h3>
            <pre
              tabIndex={demo ? -1 : 0}
              dir="ltr"
              className={`overflow-x-auto px-4 pb-3 pt-1 font-mono text-[13px] leading-relaxed text-[var(--arcade-ink)] sm:text-sm ${focusRing}`}
            >
              {code}
            </pre>
          </section>
        ))}
      </div>
      <ul className="mt-3 flex flex-col gap-2.5">
        {round.choices.map((choice, i) => {
          const picked = state.choice === choice.id;
          return (
            <li key={choice.id}>
              <OptionSlab
                index={i + 1}
                mark={picked ? (state.revealed ? 'good' : 'bad') : undefined}
                disabled={!active || state.revealed || demo}
                onClick={() => setState((prev) => pickChoice(prev, choice.id))}
              >
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="font-semibold">{choice.label}</span>
                  <span dir="ltr" className="whitespace-pre-wrap break-words font-mono text-[13px] text-[var(--arcade-muted)]">
                    {choice.code}
                  </span>
                </span>
              </OptionSlab>
            </li>
          );
        })}
      </ul>
    </PuzzleFrame>
  );
}
