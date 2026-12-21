import { useEffect, useRef, useState } from 'react';
import { CircleCheck, Hourglass, TriangleAlert, type LucideIcon } from 'lucide-react';
import { useGameKeys } from '../../engine/input';
import { ARCADE_DEMO_RESTART_MS, type ArcadeGameProps } from '../../types';
import { OptionSlab, PuzzleFrame, primaryBtn } from '../../puzzleUi';
import {
  createHunt,
  currentRound,
  demoAction,
  demoScript,
  nextTrace,
  pickSpan,
  ROUNDS,
  type HuntState,
  type SpanStatus,
} from './logic';

const tone: Record<SpanStatus, string> = {
  ok: 'var(--arcade-good)',
  slow: 'var(--arcade-warn)',
  error: 'var(--arcade-bad)',
};

const ICON: Record<SpanStatus, LucideIcon> = { ok: CircleCheck, slow: Hourglass, error: TriangleAlert };

const DEMO_MOVE_MS = 550;
const DEMO_PICK_MS = 800;
const DEMO_MISS_MS = 1200;
const DEMO_READ_MS = 2600;

export default function TraceHunt({ paused, onFinish, onRequestPause, demo = false }: ArcadeGameProps) {
  const [state, setState] = useState<HuntState>(() => createHunt());
  const [cursor, setCursor] = useState(0);
  const [script, setScript] = useState(() => demoScript(Date.now()));
  const finished = useRef(false);
  const round = currentRound(state);
  const active = !paused && !state.done;
  const interactive = active && !demo;

  useEffect(() => {
    if (demo || !state.done || finished.current) return;
    finished.current = true;
    onFinish(state.score);
  }, [demo, state.done, state.score, onFinish]);

  useEffect(() => {
    if (!demo || paused) return;
    if (state.done) {
      const id = window.setTimeout(() => {
        setState(createHunt());
        setCursor(0);
        setScript(demoScript(Date.now()));
      }, ARCADE_DEMO_RESTART_MS);
      return () => window.clearTimeout(id);
    }
    const action = demoAction(state, cursor, script);
    const missed = state.picked !== null && round.spans[cursor]?.id === state.picked;
    const delay =
      action.type === 'next' ? DEMO_READ_MS : action.type === 'pick' ? DEMO_PICK_MS : missed ? DEMO_MISS_MS : DEMO_MOVE_MS;
    const id = window.setTimeout(() => {
      if (action.type === 'move') setCursor(action.cursor);
      else if (action.type === 'pick') setState((prev) => pickSpan(prev, action.spanId));
      else {
        setState((prev) => nextTrace(prev));
        setCursor(0);
      }
    }, delay);
    return () => window.clearTimeout(id);
  }, [demo, paused, state, cursor, script, round]);

  const choose = (spanId: string) => {
    if (!interactive) return;
    setState((prev) => pickSpan(prev, spanId));
  };

  const advance = () => {
    if (!interactive || !state.revealed) return;
    setState((prev) => nextTrace(prev));
    setCursor(0);
  };

  useGameKeys(interactive, (key, e) => {
    if (key === 'p' || key === 'P') onRequestPause();
    else if (key === 'ArrowDown') setCursor((c) => Math.min(round.spans.length - 1, c + 1));
    else if (key === 'ArrowUp') setCursor((c) => Math.max(0, c - 1));
    else if (key === 'Enter') {
      if ((e.target as HTMLElement | null)?.closest?.('button')) return;
      if (state.revealed) advance();
      else choose(round.spans[cursor]?.id ?? '');
    }
  });

  const maxMs = Math.max(...round.spans.map((span) => span.ms), 1);

  return (
    <PuzzleFrame
      gameId="trace-hunt"
      score={state.score}
      over={state.done}
      demo={demo}
      round={state.index + 1}
      total={ROUNDS.length}
      title={round.title}
      lesson={state.revealed && round.lesson}
      problem={state.picked && !state.revealed && 'Not the cause. Try another span.'}
      action={
        state.revealed && (
          <button type="button" className={primaryBtn} tabIndex={demo ? -1 : undefined} onClick={advance}>
            {state.index + 1 >= ROUNDS.length ? 'See score' : 'Next trace'}
          </button>
        )
      }
    >
      <ul className="flex flex-col gap-2.5">
        {round.spans.map((span, i) => {
          const picked = state.picked === span.id;
          const cause = state.revealed && span.id === round.causeId;
          const Icon = ICON[span.status];
          return (
            <li key={span.id}>
              <OptionSlab
                mark={cause ? 'good' : picked ? 'bad' : i === cursor ? 'on' : undefined}
                disabled={!active || state.revealed}
                tabIndex={demo ? -1 : undefined}
                onClick={() => choose(span.id)}
                className="!flex-col !items-stretch !gap-2"
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-2 font-semibold">
                    <Icon className="h-5 w-5 shrink-0" style={{ color: tone[span.status] }} aria-hidden="true" />
                    <span>
                      {span.service} · {span.name}
                    </span>
                  </span>
                  <span className="shrink-0 font-bold tabular-nums">{span.ms} ms</span>
                </span>
                <span className="block h-3.5 overflow-hidden rounded-full bg-[var(--arcade-bg)]">
                  <span
                    className="block h-full rounded-full shadow-[inset_0_2px_0_rgb(255_255_255/0.4)]"
                    style={{
                      width: `${Math.max(6, (span.ms / maxMs) * 100)}%`,
                      background: `linear-gradient(90deg, color-mix(in srgb, ${tone[span.status]} 65%, transparent), ${tone[span.status]})`,
                    }}
                  />
                </span>
              </OptionSlab>
            </li>
          );
        })}
      </ul>
    </PuzzleFrame>
  );
}
