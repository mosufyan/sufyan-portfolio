import { useEffect, useRef, useState } from 'react';
import { useGameKeys } from '../../engine/input';
import { ARCADE_DEMO_RESTART_MS, type ArcadeGameProps } from '../../types';
import { OptionSlab, PuzzleFrame, primaryBtn } from '../../puzzleUi';
import {
  applyPrivilegeDemoMove,
  createPrivilege,
  currentPrivilege,
  demoPrivilegeMove,
  nextPrivilege,
  ROUNDS,
  submitGrant,
  togglePermission,
  type PrivilegeState,
} from './logic';

const VERDICT: Record<string, string> = {
  missing: 'A required permission is still off.',
  extra: 'That grant includes access the job does not need.',
  both: 'Something required is missing, and something extra is on.',
};

export default function LeastPrivilege({ paused, onFinish, onRequestPause, demo = false }: ArcadeGameProps) {
  const [state, setState] = useState<PrivilegeState>(() => createPrivilege());
  const [run, setRun] = useState(0);
  const finished = useRef(false);
  const round = currentPrivilege(state);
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
        setState(createPrivilege());
        setRun((prev) => prev + 1);
      }, ARCADE_DEMO_RESTART_MS);
      return () => window.clearTimeout(timer);
    }
    const move = demoPrivilegeMove(state, run);
    if (!move) return;
    const timer = window.setTimeout(() => setState((prev) => applyPrivilegeDemoMove(prev, move)), move.delay);
    return () => window.clearTimeout(timer);
  }, [demo, paused, state, run]);

  useGameKeys(active && !demo, (key, e) => {
    if (key === 'p' || key === 'P') onRequestPause();
    else if (/^[1-9]$/.test(key)) {
      const perm = round.permissions[Number(key) - 1];
      if (perm) setState((prev) => togglePermission(prev, perm.id));
    } else if (key === 'Enter') {
      if ((e.target as HTMLElement | null)?.closest?.('button')) return;
      if (state.revealed) setState((prev) => nextPrivilege(prev));
      else setState((prev) => submitGrant(prev));
    }
  });

  return (
    <PuzzleFrame
      gameId="least-privilege"
      score={state.score}
      over={state.done}
      demo={demo}
      round={state.index + 1}
      total={ROUNDS.length}
      title={round.job}
      lesson={state.revealed && round.lesson}
      problem={state.verdict && state.verdict !== 'exact' && VERDICT[state.verdict]}
      action={
        !state.revealed ? (
          <button type="button" className={primaryBtn} disabled={!active || demo} onClick={() => setState((prev) => submitGrant(prev))}>
            Submit grant
          </button>
        ) : (
          <button type="button" className={primaryBtn} disabled={demo} onClick={() => setState((prev) => nextPrivilege(prev))}>
            {state.index + 1 >= ROUNDS.length ? 'See score' : 'Next job'}
          </button>
        )
      }
    >
      <ul className="flex flex-col gap-2.5">
        {round.permissions.map((perm, i) => {
          const on = state.granted.includes(perm.id);
          return (
            <li key={perm.id}>
              <OptionSlab
                index={i + 1}
                pressed={on}
                mark={on ? (state.revealed ? 'good' : 'on') : undefined}
                disabled={!active || state.revealed || demo}
                onClick={() => setState((prev) => togglePermission(prev, perm.id))}
              >
                <span className="min-w-0 flex-1 font-semibold">{perm.label}</span>
                <span
                  aria-hidden="true"
                  className={`relative h-7 w-12 shrink-0 rounded-full border transition-colors ${
                    on ? 'border-transparent bg-[var(--arcade-accent)]' : 'border-transparent bg-[var(--arcade-border)]'
                  }`}
                >
                  <span className={`absolute top-[2px] h-[22px] w-[22px] rounded-full bg-white shadow transition-[inset-inline-start] ${on ? 'start-[22px]' : 'start-[3px]'}`} />
                </span>
              </OptionSlab>
            </li>
          );
        })}
      </ul>
    </PuzzleFrame>
  );
}
