import { useEffect, useRef, useState } from 'react';
import { useGameKeys } from '../../engine/input';
import { ARCADE_DEMO_RESTART_MS, type ArcadeGameProps } from '../../types';
import { OptionSlab, PuzzleFrame, primaryBtn } from '../../puzzleUi';
import {
  applyRecallDemoMove,
  createRecall,
  currentRecall,
  demoRecallMove,
  nextRecall,
  ROUNDS,
  submitRecall,
  togglePassage,
  type RecallState,
} from './logic';

export default function RecallOrReject({ paused, onFinish, onRequestPause, demo = false }: ArcadeGameProps) {
  const [state, setState] = useState<RecallState>(() => createRecall());
  const [run, setRun] = useState(0);
  const finished = useRef(false);
  const round = currentRecall(state);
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
        setState(createRecall());
        setRun((prev) => prev + 1);
      }, ARCADE_DEMO_RESTART_MS);
      return () => window.clearTimeout(timer);
    }
    const move = demoRecallMove(state, run);
    if (!move) return;
    const timer = window.setTimeout(() => setState((prev) => applyRecallDemoMove(prev, move)), move.delay);
    return () => window.clearTimeout(timer);
  }, [demo, paused, state, run]);

  useGameKeys(active && !demo, (key, e) => {
    if (key === 'p' || key === 'P') onRequestPause();
    else if (/^[1-6]$/.test(key)) {
      const passage = round.passages[Number(key) - 1];
      if (passage) setState((prev) => togglePassage(prev, passage.id));
    } else if (key === 'Enter') {
      if ((e.target as HTMLElement | null)?.closest?.('button')) return;
      if (state.revealed) setState((prev) => nextRecall(prev));
      else setState((prev) => submitRecall(prev));
    }
  });

  return (
    <PuzzleFrame
      gameId="recall-or-reject"
      score={state.score}
      over={state.done}
      demo={demo}
      round={state.index + 1}
      total={ROUNDS.length}
      title={round.question}
      lesson={state.revealed && round.lesson}
      problem={state.correct === false && 'Keep every passage that supports the answer, and only those.'}
      action={
        !state.revealed ? (
          <button type="button" className={primaryBtn} disabled={!active || demo} onClick={() => setState((prev) => submitRecall(prev))}>
            Submit passages
          </button>
        ) : (
          <button type="button" className={primaryBtn} disabled={demo} onClick={() => setState((prev) => nextRecall(prev))}>
            {state.index + 1 >= ROUNDS.length ? 'See score' : 'Next question'}
          </button>
        )
      }
    >
      <ul className="flex flex-col gap-2.5">
        {round.passages.map((passage, i) => {
          const on = state.kept.includes(passage.id);
          return (
            <li key={passage.id}>
              <OptionSlab
                index={i + 1}
                pressed={on}
                mark={on ? (state.revealed ? 'good' : 'on') : undefined}
                disabled={!active || state.revealed || demo}
                onClick={() => setState((prev) => togglePassage(prev, passage.id))}
              >
                <span className="min-w-0 flex-1">{passage.text}</span>
              </OptionSlab>
            </li>
          );
        })}
      </ul>
    </PuzzleFrame>
  );
}
