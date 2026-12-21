import { useEffect, useRef, useState } from 'react';
import { useGameKeys } from '../../engine/input';
import { ARCADE_DEMO_RESTART_MS, type ArcadeGameProps } from '../../types';
import { focusRing, ghostBtn, PuzzleFrame, primaryBtn } from '../../puzzleUi';
import {
  checkResult,
  chipById,
  createLab,
  currentPuzzle,
  demoAction,
  demoScript,
  nextPuzzle,
  PUZZLES,
  runChips,
  toggleChip,
  type DemoAction,
  type LabState,
} from './logic';

const DEMO_THINK_MS = 700;
const DEMO_MISS_MS = 1300;
const DEMO_CUE_MS = 500;
const DEMO_READ_MS = 2600;
const CUE_RING = 'outline outline-2 outline-offset-2 outline-[var(--arcade-accent)]';

function applyDemo(state: LabState, action: DemoAction): LabState {
  if (action.type === 'toggle') return toggleChip(state, action.chipId);
  return action.type === 'check' ? checkResult(state) : nextPuzzle(state);
}

export default function QueryLab({ paused, onFinish, onRequestPause, demo = false }: ArcadeGameProps) {
  const [state, setState] = useState<LabState>(() => createLab());
  const [script, setScript] = useState(() => demoScript(Date.now()));
  const [cue, setCue] = useState<DemoAction | null>(null);
  const finished = useRef(false);
  const puzzle = currentPuzzle(state);
  const rows = runChips(state.selected);
  const active = !paused && !state.done;
  const interactive = active && !demo;

  useEffect(() => {
    if (demo || !state.done || finished.current) return;
    finished.current = true;
    onFinish(state.score);
  }, [demo, state.done, state.score, onFinish]);

  useEffect(() => {
    if (!demo || paused) return;
    let run: () => void;
    let delay: number;
    if (state.done) {
      delay = ARCADE_DEMO_RESTART_MS;
      run = () => {
        setState(createLab());
        setScript(demoScript(Date.now()));
      };
    } else if (cue) {
      delay = DEMO_CUE_MS;
      run = () => {
        setState((prev) => applyDemo(prev, cue));
        setCue(null);
      };
    } else {
      const action = demoAction(state, script);
      delay = action.type === 'next' ? DEMO_READ_MS : state.lastCorrect === false ? DEMO_MISS_MS : DEMO_THINK_MS;
      run = () => (action.type === 'next' ? setState((prev) => nextPuzzle(prev)) : setCue(action));
    }
    const id = window.setTimeout(run, delay);
    return () => window.clearTimeout(id);
  }, [demo, paused, state, script, cue]);

  useGameKeys(interactive, (key, e) => {
    if (key === 'p' || key === 'P') onRequestPause();
    else if (key === 'Enter') {
      if ((e.target as HTMLElement | null)?.closest?.('button')) return;
      if (state.revealed) setState((prev) => nextPuzzle(prev));
      else setState((prev) => checkResult(prev));
    }
  });

  const update = (fn: (prev: LabState) => LabState) => {
    if (!demo) setState(fn);
  };
  const tab = demo ? -1 : undefined;

  return (
    <PuzzleFrame
      gameId="query-lab"
      score={state.score}
      over={state.done}
      demo={demo}
      round={state.index + 1}
      total={PUZZLES.length}
      title={puzzle.question}
      lesson={state.revealed && puzzle.lesson}
      problem={state.lastCorrect === false && 'That result is not the answer yet. Adjust the chips and check again.'}
      action={
        state.revealed ? (
          <button type="button" className={primaryBtn} tabIndex={tab} onClick={() => update((prev) => nextPuzzle(prev))}>
            {state.index + 1 >= PUZZLES.length ? 'See score' : 'Next question'}
          </button>
        ) : (
          <>
            <button
              type="button"
              className={ghostBtn}
              disabled={!active || !state.selected.length}
              tabIndex={tab}
              onClick={() => update((prev) => ({ ...prev, selected: [], lastCorrect: null }))}
            >
              Clear chips
            </button>
            <button
              type="button"
              className={`${primaryBtn} ${cue?.type === 'check' ? CUE_RING : ''}`}
              disabled={!active}
              tabIndex={tab}
              onClick={() => update((prev) => checkResult(prev))}
            >
              Check result
            </button>
          </>
        )
      }
    >
      <div className="flex flex-wrap gap-2">
        {puzzle.chips.map((id) => {
          const chip = chipById(id)!;
          const on = state.selected.includes(id);
          const cued = cue?.type === 'toggle' && cue.chipId === id;
          return (
            <button
              key={id}
              type="button"
              disabled={!active || state.revealed}
              aria-pressed={on}
              tabIndex={tab}
              onClick={() => update((prev) => toggleChip(prev, id))}
              className={`min-h-11 rounded-full border px-4 font-mono text-[13px] font-bold transition-colors ${focusRing} ${
                on
                  ? 'arcade-lit border-transparent bg-[var(--arcade-accent)] text-[var(--arcade-on-accent)]'
                  : 'border-[var(--arcade-border)] bg-[var(--arcade-surface-2)] text-[var(--arcade-ink)] hover:border-[var(--arcade-accent)]'
              } ${cued ? CUE_RING : ''}`}
            >
              {chip.label}
            </button>
          );
        })}
      </div>
      <div className="arcade-slab mt-3 overflow-x-auto" tabIndex={demo ? undefined : 0} role="region" aria-label="Event table">
        <table className="w-full text-start font-mono text-xs text-[var(--arcade-ink)] sm:text-sm">
          <thead className="bg-[var(--arcade-surface-2)] text-[var(--arcade-muted)]">
            <tr>
              {['user', 'host', 'action', 'result', 'hour'].map((col) => (
                <th key={col} className="px-2 py-2.5 text-start font-semibold sm:px-4">
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="arcade-rise border-t border-[var(--arcade-border)]">
                <td className="px-2 py-2 sm:px-4">{row.user}</td>
                <td className="px-2 py-2 sm:px-4">{row.host}</td>
                <td className="px-2 py-2 sm:px-4">{row.action}</td>
                <td className="px-2 py-2 sm:px-4">{row.result}</td>
                <td className="px-2 py-2 tabular-nums sm:px-4">{row.hour}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </PuzzleFrame>
  );
}
