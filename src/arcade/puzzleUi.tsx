import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Check, CircleAlert, Lightbulb } from 'lucide-react';
import type { ArcadeGameId } from './catalog';
import { GameArt } from './GameArt';
import { ARCADE_GAME_ROOT_CLASS } from './types';

export const focusRing =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--arcade-accent)]';

export const primaryBtn = `arcade-btn-primary ${focusRing}`;
export const ghostBtn = `arcade-btn-ghost ${focusRing}`;

/**
 * The round-based puzzles' screen. Upright: story, board, then a main button that stays in reach of
 * the thumb. Sideways and on desktops: story and button on one side, the board on the other.
 */
export function PuzzleFrame({
  gameId,
  score,
  over,
  demo = false,
  round,
  total,
  title,
  note,
  problem,
  lesson,
  action,
  children,
}: {
  gameId: ArcadeGameId;
  score: number;
  over: boolean;
  demo?: boolean;
  /** 1-based. */
  round: number;
  total: number;
  title: ReactNode;
  note?: ReactNode;
  /** Why the last answer was not right. */
  problem?: ReactNode;
  /** Shown once the round is solved. */
  lesson?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const feedback = useRef<HTMLDivElement>(null);
  const shown = Math.min(round, total);
  const said = Boolean(lesson || problem);

  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 });
  }, [round]);

  // On a phone the answer's explanation can land below the fold: bring it into view.
  useEffect(() => {
    const box = scroller.current;
    const el = feedback.current;
    if (!said || !box || !el) return;
    const zoom = box.offsetHeight ? box.getBoundingClientRect().height / box.offsetHeight : 1;
    const hidden = (el.getBoundingClientRect().bottom - box.getBoundingClientRect().bottom) / (zoom || 1) + 84;
    if (hidden > 0) box.scrollBy({ top: hidden });
  }, [said, lesson, problem]);

  return (
    <div
      className={`${ARCADE_GAME_ROOT_CLASS} arcade-box h-full min-h-0 w-full`}
      data-arcade-game={gameId}
      data-state={over ? 'over' : 'playing'}
      data-score={score}
      data-demo={demo ? 'true' : undefined}
    >
      <div
        ref={scroller}
        className="flex h-full w-full flex-col overflow-y-auto overscroll-contain"
        tabIndex={demo ? undefined : 0}
        role="region"
        aria-label="Game board"
      >
        <div className="mx-auto flex w-full max-w-2xl grow flex-col gap-3 px-1 [reading-flow:flex-visual] wide-box:my-auto wide-box:max-w-[1500px] wide-box:grow-0 wide-box:flex-row wide-box:items-start wide-box:gap-6">
          <div className="contents wide-box:sticky wide-box:top-0 wide-box:flex wide-box:w-[36%] wide-box:min-w-64 wide-box:shrink-0 wide-box:flex-col wide-box:gap-4">
            <div className="order-1 flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <GameArt game={gameId} className="hidden h-20 w-20 rounded-3xl wide-box:block short-box:!h-11 short-box:!w-11 short-box:!rounded-xl" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-3 text-sm font-semibold text-[var(--arcade-muted)]">
                    <span>
                      Round <span className="text-lg font-extrabold text-[var(--arcade-ink)]">{shown}</span> / {total}
                    </span>
                    <span>
                      Score <span className="text-lg font-extrabold tabular-nums text-[var(--arcade-accent)]">{score}</span>
                    </span>
                  </div>
                  <div className="mt-1.5 flex gap-1" aria-hidden="true">
                    {Array.from({ length: total }, (_, i) => (
                      <span
                        key={i}
                        className={`h-1.5 flex-1 rounded-full ${
                          i + 1 < round || over ? 'bg-[var(--arcade-good)]' : i + 1 === round ? 'bg-[var(--arcade-accent)]' : 'bg-[var(--arcade-border)]'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>
              <p className="text-balance text-lg font-bold leading-snug text-[var(--arcade-ink)] wide-box:text-2xl short-box:!text-base">{title}</p>
              {note && <p className="text-sm text-[var(--arcade-muted)]">{note}</p>}
            </div>
            {said && (
              <div ref={feedback} key={lesson ? 'lesson' : 'problem'} className="arcade-rise order-3" role="status">
                {lesson ? (
                  <p className="arcade-slab flex gap-3 p-4 text-[15px] leading-relaxed text-[var(--arcade-ink)]" data-on="good">
                    <Lightbulb className="mt-0.5 h-5 w-5 shrink-0 text-[var(--arcade-warn)]" aria-hidden="true" />
                    <span>{lesson}</span>
                  </p>
                ) : (
                  <p className="arcade-slab flex gap-3 px-4 py-3 text-sm font-semibold text-[var(--arcade-ink)]" data-on="bad">
                    <CircleAlert className="h-5 w-5 shrink-0 text-[var(--arcade-bad)]" aria-hidden="true" />
                    <span>{problem}</span>
                  </p>
                )}
              </div>
            )}
            {action && (
              <div className="sticky bottom-0 order-4 mt-auto flex gap-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 *:flex-1 *:!px-3 wide-box:static wide-box:mt-0 wide-box:pt-0">
                {action}
              </div>
            )}
          </div>
          <div className="order-2 min-w-0 wide-box:flex-1 wide-box:py-1">{children}</div>
        </div>
      </div>
    </div>
  );
}

/** A large answer card that looks pressed in when chosen. */
export function OptionSlab({
  mark,
  index,
  cued = false,
  pressed,
  className = '',
  children,
  ...button
}: {
  mark?: 'on' | 'good' | 'bad';
  index?: number;
  /** The demo is about to press it. */
  cued?: boolean;
  pressed?: boolean;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      data-on={mark === 'on' ? 'true' : mark}
      className={`arcade-slab flex min-h-14 w-full items-center gap-3 px-4 py-3 text-start text-[15px] leading-snug text-[var(--arcade-ink)] 2xl:min-h-16 2xl:px-5 2xl:text-lg ${
        cued ? 'outline outline-2 outline-offset-2 outline-[var(--arcade-accent)]' : ''
      } ${className}`}
      {...button}
    >
      {index !== undefined && (
        <span
          aria-hidden="true"
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
            mark === 'good'
              ? 'bg-[var(--arcade-good)] text-[var(--arcade-on-status)]'
              : mark
                ? 'bg-[var(--arcade-accent)] text-[var(--arcade-on-accent)]'
                : 'bg-[var(--arcade-surface-2)] text-[var(--arcade-muted)]'
          }`}
        >
          {mark === 'on' || mark === 'good' ? <Check className="h-4 w-4" strokeWidth={3} /> : index}
        </span>
      )}
      {children}
    </button>
  );
}
