import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CircleCheck, CircleX, CornerDownLeft, Delete } from 'lucide-react';
import { useGameKeys } from '../../engine/input';
import { readGameState, writeGameState } from '../../engine/scores';
import { ARCADE_DEMO_RESTART_MS, ARCADE_GAME_ROOT_CLASS, type ArcadeGameProps } from '../../types';
import {
  dailyNumber,
  dailyWord,
  demoGuesses,
  demoScript,
  evaluateGuess,
  MAX_GUESSES,
  mergeKeyStates,
  outcome,
  practiceWord,
  scoreFor,
  shareText,
  validateDailySave,
  WORD_LENGTH,
  type DemoStep,
  type TileStatus,
} from './logic';

const SAVE_KEY = 'techle:daily';
const REVEAL_STEP_MS = 260;
const REVEAL_SETTLE_MS = 350;
const FINISH_DELAY_MS = 1200;
const MESSAGE_MS = 1600;
const KEY_ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'] as const;

type CellState = TileStatus | 'filled' | 'empty';

interface Board {
  practice: boolean;
  number: number;
  answer: string;
  label: string;
  guesses: string[];
  /** Autopilot keys; empty unless this is a demo board. */
  demoSteps: DemoStep[];
}

function createBoard(now: number): Board {
  const number = dailyNumber(now);
  const answer = dailyWord(number);
  const saved = readGameState(SAVE_KEY, validateDailySave);
  const today = saved?.number === number ? saved : null;
  if (today?.done) {
    return { practice: true, number, answer: practiceWord(now, answer), label: 'TECHLE Practice', guesses: [], demoSteps: [] };
  }
  return { practice: false, number, answer, label: `TECHLE #${number}`, guesses: today?.guesses ?? [], demoSteps: [] };
}

/** A practice word that never touches the visitor's daily save. */
function createDemoBoard(seed: number): Board {
  const answer = practiceWord(seed);
  return { practice: true, number: 0, answer, label: 'TECHLE Practice', guesses: [], demoSteps: demoScript(demoGuesses(answer, seed)) };
}

const STATUS_WORDS: Record<TileStatus, string> = {
  correct: 'correct spot',
  present: 'present elsewhere',
  absent: 'not in word',
};

const TONES: Record<TileStatus, string> = { correct: '#15803d', present: '#b45309', absent: '#46546e' };

const isStatus = (state: CellState): state is TileStatus => state in TONES;

function cellClasses(state: CellState): string {
  if (isStatus(state)) return 'arcade-tile3d';
  return state === 'filled'
    ? 'border-2 border-[var(--arcade-muted)] bg-[var(--arcade-surface-2)] text-[var(--arcade-ink)]'
    : 'border-2 border-[var(--arcade-border)] bg-[var(--arcade-surface)]';
}

const toneStyle = (state: CellState | undefined) => (state && isStatus(state) ? ({ '--tone': TONES[state] } as React.CSSProperties) : undefined);

/** Shape cue so status never relies on colour: bar = correct spot, dot = elsewhere. */
function StatusMark({ state }: { state: CellState }) {
  if (state === 'correct') {
    return <span aria-hidden="true" className="absolute bottom-[12%] left-1/2 h-[3px] w-[38%] -translate-x-1/2 rounded-full bg-current opacity-80" />;
  }
  if (state === 'present') {
    return <span aria-hidden="true" className="absolute right-[10%] top-[10%] h-[5px] w-[5px] rounded-full bg-current opacity-80" />;
  }
  return null;
}

function Tile({ letter, state, reducedMotion }: { letter: string; state: CellState; reducedMotion: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const prev = useRef(state);
  useEffect(() => {
    const was = prev.current;
    prev.current = state;
    const el = ref.current;
    if (reducedMotion || !el?.animate || was === state) return;
    if (was === 'empty' && state === 'filled') {
      el.animate([{ transform: 'scale(1.1)' }, { transform: 'scale(1)' }], { duration: 110, easing: 'ease-out' });
    } else if (was === 'filled' && state !== 'empty') {
      el.animate([{ transform: 'rotateX(90deg)' }, { transform: 'rotateX(0deg)' }], { duration: 240, easing: 'ease-out' });
    }
  }, [state, reducedMotion]);
  const label =
    state === 'empty' ? 'empty' : state === 'filled' ? letter : `${letter}, ${STATUS_WORDS[state]}`;
  return (
    <div
      ref={ref}
      role="img"
      aria-label={label}
      className={`relative flex min-h-0 min-w-0 items-center justify-center rounded-[20%] font-extrabold uppercase leading-none text-[clamp(14px,min(7.5cqh,9cqw),52px)] ${cellClasses(state)}`}
      style={toneStyle(state)}
    >
      {letter}
      <StatusMark state={state} />
    </div>
  );
}

const keyClasses = (state: TileStatus | undefined): string =>
  state ? `arcade-tile3d ${state === 'absent' ? 'opacity-70' : ''}` : 'arcade-key !min-h-0 !rounded-[10px] hover:brightness-110';

const KEY_BASE =
  'relative flex h-[clamp(2.75rem,7.5cqh,4.5rem)] min-w-0 flex-1 items-center justify-center rounded-[10px] text-base font-bold sm:text-lg short-box:h-11 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--arcade-accent)] disabled:cursor-default';

interface KeyboardProps {
  keyStates: Map<string, TileStatus>;
  disabled: boolean;
  onLetter: (letter: string) => void;
  onEnter: () => void;
  onBackspace: () => void;
}

function Keyboard({ keyStates, disabled, onLetter, onEnter, onBackspace }: KeyboardProps) {
  // Mouse/touch presses must not move focus onto a key, or a later physical Enter would click it.
  const keepFocus = (e: React.MouseEvent) => e.preventDefault();
  return (
    <div
      className="arcade-surface flex w-full max-w-[620px] shrink-0 flex-col gap-2 short-box:wide-box:w-[56%]"
      role="group"
      aria-label="Keyboard"
      translate="no"
    >
      {KEY_ROWS.map((row, r) => (
        <div key={row} className={`flex gap-1 sm:gap-1.5 ${r === 1 ? 'px-[5%]' : ''}`}>
          {r === 2 && (
            <button type="button" className={`${KEY_BASE} flex-[1.5] !text-xs ${keyClasses(undefined)}`} onMouseDown={keepFocus} onClick={onEnter} disabled={disabled} aria-label="Enter" data-testid="techle-enter">
              <CornerDownLeft className="h-4 w-4 sm:hidden" aria-hidden="true" />
              <span className="hidden sm:inline">ENTER</span>
            </button>
          )}
          {row.split('').map((k) => {
            const state = keyStates.get(k);
            return (
              <button
                key={k}
                type="button"
                className={`${KEY_BASE} ${keyClasses(state)}`}
                style={toneStyle(state)}
                onMouseDown={keepFocus}
                onClick={() => onLetter(k)}
                disabled={disabled}
                aria-label={state ? `${k}, ${STATUS_WORDS[state]}` : k}
                data-key={k}
              >
                {k}
                {state && <StatusMark state={state} />}
              </button>
            );
          })}
          {r === 2 && (
            <button type="button" className={`${KEY_BASE} flex-[1.5] ${keyClasses(undefined)}`} onMouseDown={keepFocus} onClick={onBackspace} disabled={disabled} aria-label="Backspace" data-testid="techle-backspace">
              <Delete className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

function describeRow(guess: string, answer: string): string {
  return evaluateGuess(guess, answer)
    .map((s, i) => `${guess[i]} ${STATUS_WORDS[s]}`)
    .join(', ');
}

export default function Techle({ paused, reducedMotion, onFinish, demo = false }: ArcadeGameProps) {
  const [board, setBoard] = useState(() => (demo ? createDemoBoard(Date.now()) : createBoard(Date.now())));
  const [demoStep, setDemoStep] = useState(0);
  const { answer, practice, number, label } = board;
  const [guesses, setGuesses] = useState<string[]>(board.guesses);
  const [current, setCurrent] = useState('');
  const [revealRow, setRevealRow] = useState<number | null>(null);
  const [revealCount, setRevealCount] = useState(0);
  const [message, setMessage] = useState('');
  const [announce, setAnnounce] = useState('');
  const rowRefs = useRef<(HTMLDivElement | null)[]>([]);
  const messageTimer = useRef<number | undefined>(undefined);
  const finished = useRef(false);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  const { over, solved } = outcome(guesses, answer);
  const revealing = revealRow !== null;
  const ended = over && !revealing;
  const score = scoreFor(solved, guesses.length);
  const shownRows = revealing ? revealRow : guesses.length;
  const keyStates = useMemo(() => mergeKeyStates(guesses.slice(0, shownRows), answer), [guesses, shownRows, answer]);

  useEffect(
    () => () => {
      window.clearTimeout(messageTimer.current);
    },
    []
  );

  const flash = useCallback((text: string) => {
    setMessage(text);
    setAnnounce(text);
    window.clearTimeout(messageTimer.current);
    messageTimer.current = window.setTimeout(() => setMessage(''), MESSAGE_MS);
  }, []);

  // Step the tile flips of the newest row; holds while paused.
  useEffect(() => {
    if (revealRow === null || paused) return;
    const done = revealCount >= WORD_LENGTH;
    const t = window.setTimeout(() => {
      if (done) setRevealRow(null);
      else setRevealCount((c) => c + 1);
    }, done ? REVEAL_SETTLE_MS : REVEAL_STEP_MS);
    return () => window.clearTimeout(t);
  }, [revealRow, revealCount, paused]);

  // Announce each row once its tiles are visible, then the result.
  const announcedRows = useRef(board.guesses.length);
  useEffect(() => {
    if (shownRows <= announcedRows.current) return;
    announcedRows.current = shownRows;
    const row = describeRow(guesses[shownRows - 1], answer);
    const end = ended ? (solved ? ` Solved in ${guesses.length}!` : ` Out of guesses. The word was ${answer}.`) : '';
    setAnnounce(`${row}.${end}`);
  }, [shownRows, guesses, answer, ended, solved]);

  useEffect(() => {
    if (demo || !ended || paused || finished.current) return;
    const t = window.setTimeout(() => {
      if (finished.current) return;
      finished.current = true;
      onFinishRef.current(score, { share: shareText(label, guesses, answer) });
    }, FINISH_DELAY_MS);
    return () => window.clearTimeout(t);
  }, [demo, ended, paused, score, label, guesses, answer]);

  useEffect(() => {
    if (!demo || !ended || paused) return;
    const t = window.setTimeout(() => {
      announcedRows.current = 0;
      setBoard(createDemoBoard(Date.now()));
      setGuesses([]);
      setCurrent('');
      setRevealRow(null);
      setRevealCount(0);
      setDemoStep(0);
    }, ARCADE_DEMO_RESTART_MS);
    return () => window.clearTimeout(t);
  }, [demo, ended, paused]);

  const busy = paused || over || revealing;

  const addLetter = (letter: string) => {
    if (busy) return;
    setCurrent((c) => (c.length < WORD_LENGTH ? c + letter : c));
  };
  const removeLetter = () => {
    if (busy) return;
    setCurrent((c) => c.slice(0, -1));
  };
  const submit = () => {
    if (busy) return;
    if (current.length < WORD_LENGTH) {
      flash('Not enough letters');
      const row = rowRefs.current[guesses.length];
      if (!reducedMotion && row?.animate) {
        row.animate(
          [0, -6, 6, -5, 5, -3, 0].map((x) => ({ transform: `translateX(${x}px)` })),
          { duration: 320, easing: 'ease-in-out' }
        );
      }
      return;
    }
    const next = [...guesses, current];
    setGuesses(next);
    setCurrent('');
    if (!practice) writeGameState(SAVE_KEY, { number, guesses: next, done: outcome(next, answer).over });
    if (!reducedMotion) {
      setRevealRow(next.length - 1);
      setRevealCount(0);
    }
  };

  // Demo autopilot: one scripted key at a time, waiting out tile reveals like a visitor would.
  useEffect(() => {
    const step = board.demoSteps[demoStep];
    if (!demo || busy || !step) return;
    const t = window.setTimeout(() => {
      if (step.key === 'Enter') submit();
      else addLetter(step.key);
      setDemoStep((i) => i + 1);
    }, step.delayMs);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- every key bumps demoStep, so the handlers are fresh
  }, [demo, busy, board, demoStep]);

  useGameKeys(!paused && !ended && !demo, (key, e) => {
    if ((key === 'Enter' || key === ' ') && e.target instanceof HTMLButtonElement) return;
    if (key === 'Enter') {
      e.preventDefault();
      if (!e.repeat) submit();
    } else if (key === 'Backspace') {
      e.preventDefault();
      removeLetter();
    } else if (/^[a-z]$/i.test(key)) {
      addLetter(key.toUpperCase());
    }
  });

  const cellState = (r: number, c: number): CellState => {
    if (r < guesses.length) {
      if (revealing && r === revealRow && c >= revealCount) return 'filled';
      return evaluateGuess(guesses[r], answer)[c];
    }
    if (r === guesses.length && c < current.length) return 'filled';
    return 'empty';
  };
  const rowLetters = (r: number) => (r < guesses.length ? guesses[r] : r === guesses.length ? current : '');

  return (
    <div
      className={`${ARCADE_GAME_ROOT_CLASS} arcade-box h-full min-h-0 w-full text-[var(--arcade-ink)]`}
      data-arcade-game="techle"
      data-state={ended ? 'over' : 'playing'}
      data-score={ended ? score : 0}
      data-mode={practice ? 'practice' : 'daily'}
      data-demo={demo ? 'true' : undefined}
    >
      <div className="flex h-full w-full flex-col items-center gap-3 pb-[max(0.25rem,env(safe-area-inset-bottom))] short-box:wide-box:flex-row short-box:wide-box:gap-5">
      <section className="flex min-h-0 w-full flex-1 flex-col items-center gap-2 short-box:wide-box:h-full">
        <header className="shrink-0 text-center">
          <p translate="no" className="text-lg font-extrabold tracking-[0.14em] text-[var(--arcade-accent)] sm:text-2xl short-box:!text-sm">
            {practice ? 'TECHLE PRACTICE' : `TECHLE #${number}`}
          </p>
          <p className="text-sm text-[var(--arcade-muted)] short-box:hidden">Guess the tech word</p>
          {practice && !demo && (
            <p className="mt-1 rounded-full bg-[var(--arcade-surface-2)] px-3 py-0.5 text-xs text-[var(--arcade-muted)]" data-testid="techle-practice-note">
              Today's Techle is done. Practice round.
            </p>
          )}
        </header>

        <div className="relative min-h-0 w-full flex-1 [container-type:size]">
          <div className="absolute inset-0 flex items-center justify-center">
            <div
              role="group"
              aria-label="Guesses"
              translate="no"
              className="grid aspect-[5/6] w-[min(100cqw,calc(100cqh*5/6),600px)] grid-rows-6 gap-[clamp(4px,1.2cqh,8px)] [perspective:600px]"
            >
              {Array.from({ length: MAX_GUESSES }, (_, r) => {
                const letters = rowLetters(r);
                return (
                  <div
                    key={r}
                    ref={(el) => {
                      rowRefs.current[r] = el;
                    }}
                    role="group"
                    aria-label={`Guess ${r + 1}`}
                    className="grid grid-cols-5 gap-[clamp(4px,1.2cqh,8px)]"
                    data-row={r}
                  >
                    {Array.from({ length: WORD_LENGTH }, (_, c) => (
                      <Tile key={c} letter={letters[c] ?? ''} state={cellState(r, c)} reducedMotion={reducedMotion} />
                    ))}
                  </div>
                );
              })}
            </div>
          </div>

          {message && (
            <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1 -translate-x-1/2 rounded-full bg-[var(--arcade-ink)] px-4 py-2 text-sm font-bold text-[var(--arcade-bg)] shadow-lg">
              {message}
            </div>
          )}

          {ended && (
            <div
              className="absolute bottom-1 left-1/2 flex w-max max-w-full -translate-x-1/2 items-center arcade-slab arcade-rise gap-2 !rounded-full px-4 py-2 text-base"
              data-testid="techle-toast"
            >
              {solved ? (
                <CircleCheck className="h-4 w-4 shrink-0 text-[var(--arcade-good)]" aria-hidden="true" />
              ) : (
                <CircleX className="h-4 w-4 shrink-0 text-[var(--arcade-bad)]" aria-hidden="true" />
              )}
              <span className="font-semibold">
                {solved ? (
                  `Solved in ${guesses.length}!`
                ) : (
                  <>
                    The word was{' '}
                    <span translate="no" className="text-[var(--arcade-accent)]">
                      {answer}
                    </span>
                  </>
                )}
              </span>
            </div>
          )}
        </div>
      </section>

      <Keyboard keyStates={keyStates} disabled={busy || demo} onLetter={addLetter} onEnter={submit} onBackspace={removeLetter} />
      </div>

      <p className="sr-only" aria-live={demo ? 'off' : 'polite'} role="status">
        {announce}
      </p>
    </div>
  );
}
