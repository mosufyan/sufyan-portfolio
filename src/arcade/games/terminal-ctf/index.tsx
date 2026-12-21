import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { CornerDownLeft, Lightbulb, ShieldCheck } from 'lucide-react';
import { useCoarsePointer, useGameKeys } from '../../engine/input';
import { useI18n } from '../../../i18n/I18nProvider';
import { GameArt } from '../../GameArt';
import { readBest } from '../../engine/scores';
import { ARCADE_DEMO_RESTART_MS, ARCADE_GAME_ROOT_CLASS, type ArcadeGameProps } from '../../types';
import {
  complete,
  createCtf,
  currentMissionValue,
  DEMO_COMMANDS,
  displayPath,
  HINT_COST,
  HOST,
  MAX_LINES,
  MISSION_COUNT,
  MISSIONS,
  promptLine,
  runCommand,
  USER,
  welcomeLines,
  type CtfState,
  type Segment,
  type TermLine,
  type Tone,
} from './logic';

interface Line {
  id: number;
  parts: TermLine;
}

const TONE: Record<Tone, string> = {
  out: 'text-[var(--arcade-ink)]',
  cmd: 'text-[var(--arcade-ink)]',
  muted: 'text-[var(--arcade-muted)]',
  dir: 'text-[var(--arcade-accent)]',
  user: 'font-semibold text-[var(--arcade-good)]',
  good: 'font-semibold text-[var(--arcade-good)]',
  err: 'text-[var(--arcade-bad)]',
  warn: 'text-[var(--arcade-warn)]',
  title: 'font-bold text-[var(--arcade-accent)]',
};

/** Delay before handing over to the shell's score screen, so the last lesson can be read. */
const FINISH_DELAY_MS = 1600;
const BLINK_MS = 530;
const DEMO_FIRST_KEY_MS = 500;
const DEMO_KEY_MS = 55;
const DEMO_KEY_JITTER_MS = 60;
const DEMO_ENTER_MS = 380;
const DEMO_READ_MS = 1300;
const DEMO_READ_MISSION_MS = 2400;

const CHIPS: { label: string; run?: string; insert?: string }[] = [
  { label: 'ls -a', run: 'ls -a' },
  { label: 'cat', insert: 'cat ' },
  { label: 'grep -r', insert: 'grep -r ' },
  { label: 'cd ..', run: 'cd ..' },
  { label: 'base64 -d', insert: 'base64 -d ' },
  { label: 'hint', run: 'hint' },
];

const FOCUS_RING = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--arcade-accent)]';

/** Shell output stays English; mission text, hints and lessons are in the translation catalog. */
function SegmentText({ seg }: { seg: Segment }) {
  const { translateSource } = useI18n();
  const pieces = (seg.tone === 'cmd' ? seg.text : translateSource(seg.text)).split(/(FLAG\{[^}\s]*\})/);
  return (
    <span className={TONE[seg.tone]}>
      {pieces.map((p, i) =>
        i % 2 ? (
          <mark
            key={i}
            className="rounded-sm bg-[color-mix(in_srgb,var(--arcade-warn)_18%,transparent)] px-0.5 font-bold text-[var(--arcade-warn)] underline decoration-dotted underline-offset-2"
          >
            {p}
          </mark>
        ) : (
          <span key={i}>{p}</span>
        )
      )}
    </span>
  );
}

/** Objective text with `inline code` spans. */
function RichText({ text }: { text: string }): ReactNode {
  const { translateSource } = useI18n();
  // Translated whole, so the code words land where each language needs them.
  return translateSource(text).split(/`([^`]+)`/).map((p, i) =>
    i % 2 ? (
      <code key={i} translate="no" className="rounded bg-[var(--arcade-surface-2)] px-1 font-mono text-[var(--arcade-accent)]">
        {p}
      </code>
    ) : (
      <span key={i} translate="no">{p}</span>
    )
  );
}

function MissionBar({ solved, current, over }: { solved: number; current: number; over: boolean }) {
  return (
    <div
      role="progressbar"
      aria-label="Missions cleared"
      aria-valuemin={0}
      aria-valuemax={MISSION_COUNT}
      aria-valuenow={solved}
      aria-valuetext={`${solved} of ${MISSION_COUNT} missions cleared`}
      className="flex w-full gap-1"
    >
      {Array.from({ length: MISSION_COUNT }, (_, i) => (
        <span
          key={i}
          className={`h-2 flex-1 rounded-full ${
            i < solved
              ? 'bg-[var(--arcade-good)]'
              : i === current && !over
                ? 'bg-[var(--arcade-accent)]'
                : 'bg-[var(--arcade-grid)]'
          }`}
        />
      ))}
    </div>
  );
}

function HintButton({ used, total, disabled, onHint, compact }: { used: number; total: number; disabled: boolean; onHint: () => void; compact?: boolean }) {
  return (
    <button
      type="button"
      onClick={onHint}
      disabled={disabled}
      title={`Reveal a hint (-${HINT_COST} points)`}
      data-testid="ctf-hint"
      className={`arcade-btn-ghost shrink-0 ${FOCUS_RING} ${
        compact ? '!min-h-11 !px-4 text-xs' : 'w-full text-sm'
      }`}
    >
      <Lightbulb className="h-4 w-4 text-[var(--arcade-warn)]" aria-hidden="true" />
      Hint
      <span translate="no" className="font-mono text-xs text-[var(--arcade-muted)]">
        {used}/{total}
      </span>
    </button>
  );
}

const clock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

export default function TerminalCtf({ paused, reducedMotion, onFinish, onRequestPause, demo = false }: ArcadeGameProps) {
  const coarse = useCoarsePointer();
  const [ctf, setCtf] = useState<CtfState>(() => createCtf(0));
  const ctfRef = useRef(ctf);
  const [lines, setLines] = useState<Line[]>(() => welcomeLines().map((parts, id) => ({ id, parts })));
  const nextId = useRef(10_000);
  const [seconds, setSeconds] = useState(0);
  const secondsRef = useRef(0);
  const [value, setValue] = useState('');
  const [caret, setCaret] = useState(0);
  const [nativeCaret, setNativeCaret] = useState(false);
  const [focused, setFocused] = useState(false);
  const [blinkOn, setBlinkOn] = useState(true);
  const historyIdx = useRef<number | null>(null);
  const draft = useRef('');
  const moveCaretToEnd = useRef(false);
  const finished = useRef(false);
  const finishTimer = useRef<number | undefined>(undefined);
  const bestRef = useRef(readBest('terminal-ctf'));
  const inputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [demoIdx, setDemoIdx] = useState(0);

  const over = ctf.over;
  const mission = MISSIONS[ctf.mission];
  const missionSeconds = Math.max(0, seconds - ctf.missionStartSec);

  const append = useCallback((parts: TermLine[], clear = false) => {
    const added = parts.map((p) => ({ id: nextId.current++, parts: p }));
    setLines((prev) => {
      const next = clear ? added : [...prev, ...added];
      return next.length > MAX_LINES ? next.slice(-MAX_LINES) : next;
    });
  }, []);

  const run = useCallback(
    (raw: string) => {
      if (paused || finished.current) return;
      const res = runCommand(ctfRef.current, raw, secondsRef.current);
      ctfRef.current = res.state;
      setCtf(res.state);
      append(res.lines, res.clear);
      if (res.event === 'exit' || res.event === 'finished') {
        finished.current = true;
        if (demo) return;
        const score = res.state.total;
        if (res.event === 'exit') onFinish(score);
        else finishTimer.current = window.setTimeout(() => onFinish(score), FINISH_DELAY_MS);
      }
    },
    [append, demo, onFinish, paused]
  );
  const runRef = useRef(run);
  runRef.current = run;

  useEffect(() => () => window.clearTimeout(finishTimer.current), []);

  // Demo autopilot: types each scripted command a key at a time, runs it, then "reads" the output.
  useEffect(() => {
    const cmd = DEMO_COMMANDS[demoIdx];
    if (!demo || paused || over || cmd === undefined) return;
    const typing = value.length < cmd.length;
    let delay = DEMO_ENTER_MS;
    if (typing && value) delay = DEMO_KEY_MS + Math.random() * DEMO_KEY_JITTER_MS;
    else if (typing && demoIdx === 0) delay = DEMO_FIRST_KEY_MS;
    else if (typing) delay = DEMO_COMMANDS[demoIdx - 1].startsWith('submit') ? DEMO_READ_MISSION_MS : DEMO_READ_MS;
    const t = window.setTimeout(() => {
      if (typing) {
        setValue(cmd.slice(0, value.length + 1));
        return;
      }
      runRef.current(cmd);
      setValue('');
      setDemoIdx((i) => i + 1);
    }, delay);
    return () => window.clearTimeout(t);
  }, [demo, paused, over, demoIdx, value]);

  useEffect(() => {
    if (!demo || paused || !over) return;
    const t = window.setTimeout(() => {
      const fresh = createCtf(0);
      ctfRef.current = fresh;
      setCtf(fresh);
      secondsRef.current = 0;
      setSeconds(0);
      setLines(welcomeLines().map((parts, id) => ({ id, parts })));
      setValue('');
      setDemoIdx(0);
      finished.current = false;
    }, ARCADE_DEMO_RESTART_MS);
    return () => window.clearTimeout(t);
  }, [demo, paused, over]);

  // Mission clock: game seconds, frozen while the shell is paused.
  useEffect(() => {
    if (paused || over) return;
    const id = window.setInterval(() => {
      secondsRef.current += 1;
      setSeconds(secondsRef.current);
    }, 1000);
    return () => window.clearInterval(id);
  }, [paused, over]);

  // P pauses only when the prompt is not focused (useGameKeys ignores typing in fields).
  useGameKeys(!paused && !over && !demo, (key) => {
    if (key === 'p' || key === 'P') onRequestPause();
  });

  const focusInput = useCallback(() => inputRef.current?.focus({ preventScroll: true }), []);

  useEffect(() => {
    if (!demo && !paused && !over && !coarse) focusInput();
  }, [demo, paused, over, coarse, focusInput]);

  const scrollToBottom = useCallback(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, []);

  useLayoutEffect(scrollToBottom, [lines, scrollToBottom]);

  // The on-screen keyboard shrinks the visual viewport: keep the prompt in view.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv || !focused) return;
    const onResize = () => scrollToBottom();
    vv.addEventListener('resize', onResize);
    return () => vv.removeEventListener('resize', onResize);
  }, [focused, scrollToBottom]);

  const syncCaret = useCallback(() => {
    const el = inputRef.current;
    if (!el) return;
    setCaret(el.selectionStart ?? el.value.length);
    // Our block cursor can't follow a scrolled or selected input; fall back to the native caret.
    setNativeCaret(el.scrollWidth > el.clientWidth + 1 || el.selectionStart !== el.selectionEnd);
    setBlinkOn(true);
  }, []);

  useLayoutEffect(() => {
    const el = inputRef.current;
    if (el && moveCaretToEnd.current) {
      moveCaretToEnd.current = false;
      el.setSelectionRange(el.value.length, el.value.length);
    }
    syncCaret();
  }, [value, syncCaret]);

  const solidCursor = (!focused && !demo) || reducedMotion || paused || over;
  useEffect(() => {
    if (solidCursor) return;
    const id = window.setInterval(() => setBlinkOn((b) => !b), BLINK_MS);
    return () => window.clearInterval(id);
  }, [solidCursor, value, caret]);

  useLayoutEffect(() => {
    if (demo) setBlinkOn(true);
  }, [demo, value]);

  const setInput = (next: string) => {
    moveCaretToEnd.current = true;
    setValue(next);
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (paused || over) return;
    run(value);
    historyIdx.current = null;
    setInput('');
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    const history = ctfRef.current.history;
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!history.length) return;
      if (historyIdx.current === null) draft.current = value;
      const idx = historyIdx.current === null ? history.length - 1 : Math.max(0, historyIdx.current - 1);
      historyIdx.current = idx;
      setInput(history[idx]);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (historyIdx.current === null) return;
      const idx = historyIdx.current + 1;
      if (idx >= history.length) {
        historyIdx.current = null;
        setInput(draft.current);
      } else {
        historyIdx.current = idx;
        setInput(history[idx]);
      }
    } else if (e.key === 'Tab' && !e.shiftKey && value !== '') {
      // An empty prompt lets Tab move focus on, so keyboard users are never trapped.
      e.preventDefault();
      tabComplete();
    } else if (e.ctrlKey && (e.key === 'c' || e.key === 'C') && e.currentTarget.selectionStart === e.currentTarget.selectionEnd) {
      e.preventDefault();
      append([promptLine(ctfRef.current.cwd, `${value}^C`)]);
      historyIdx.current = null;
      setInput('');
    } else if (e.ctrlKey && (e.key === 'l' || e.key === 'L')) {
      e.preventDefault();
      append([], true);
    }
  };

  const tabComplete = () => {
    const res = complete(ctfRef.current, value);
    if (res.options.length > 1) {
      append([promptLine(ctfRef.current.cwd, value), res.options.flatMap((o, i) => [...(i ? [{ text: '  ', tone: 'out' as const }] : []), { text: o, tone: o.endsWith('/') ? ('dir' as const) : ('out' as const) }])]);
    }
    setInput(res.value);
  };

  const onChip = (chip: (typeof CHIPS)[number]) => {
    if (paused || over) return;
    if (chip.run) run(chip.run);
    else if (chip.insert) setInput(chip.insert);
    focusInput();
  };

  const onTerminalClick = () => {
    if (demo || window.getSelection()?.toString()) return;
    focusInput();
  };

  const hint = () => {
    run('hint');
    if (!coarse) focusInput();
  };

  const inputText = coarse ? 'text-base' : 'text-[13px] @2xl:text-sm';
  const cwdLabel = displayPath(ctf.cwd);
  const hintsTotal = mission.hints.length;
  const worth = over ? 0 : currentMissionValue(ctf, seconds);
  const cursorClass = !focused && !demo
    ? 'outline outline-1 -outline-offset-1 outline-[var(--arcade-accent)] text-transparent'
    : blinkOn || solidCursor
      ? 'bg-[var(--arcade-accent)] text-[var(--arcade-on-accent)]'
      : 'text-transparent';

  return (
    <div
      className={`${ARCADE_GAME_ROOT_CLASS} @container flex h-full min-h-0 w-full flex-col`}
      data-arcade-game="terminal-ctf"
      data-state={over ? 'over' : 'playing'}
      data-score={ctf.total}
      data-demo={demo ? 'true' : undefined}
    >
      <div className="flex min-h-0 w-full flex-1 flex-col gap-2 @2xl:flex-row-reverse @2xl:gap-3">
        {/* Phone strip: mission, progress, score, hint. */}
        <div className="flex shrink-0 flex-col arcade-slab gap-2 px-4 py-2.5 @2xl:hidden">
          <div className="flex items-center gap-3">
            <span className="shrink-0 font-mono text-xs font-bold uppercase tracking-wide text-[var(--arcade-accent)]">
              Mission {Math.min(ctf.mission + 1, MISSION_COUNT)}/{MISSION_COUNT}
            </span>
            <div className="min-w-0 flex-1">
              <MissionBar solved={ctf.solved} current={ctf.mission} over={over} />
            </div>
            <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-[var(--arcade-ink)]" aria-label={`Score ${ctf.total}`}>
              {ctf.total}
            </span>
            <HintButton used={ctf.hintsUsed} total={hintsTotal} disabled={paused || over || demo} onHint={hint} compact />
          </div>
          <p className="line-clamp-2 text-xs leading-snug text-[var(--arcade-muted)]">
            <span className="font-semibold text-[var(--arcade-ink)]">{mission.title}: </span>
            <RichText text={mission.objective} />
          </p>
        </div>

        {/* Wide side panel. */}
        <aside
          tabIndex={demo ? -1 : 0}
          className="hidden w-64 shrink-0 flex-col gap-4 overflow-y-auto focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--arcade-accent)] arcade-slab p-5 @2xl:flex @4xl:w-80 @7xl:w-96"
          aria-label="Mission"
        >
          <GameArt game="terminal-ctf" className="h-28 w-full rounded-2xl [@media(max-height:500px)]:hidden" />
          <div className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between font-mono text-xs uppercase tracking-wider text-[var(--arcade-muted)]">
              <span>
                Mission{' '}
                <span className="text-base font-bold text-[var(--arcade-accent)]">
                  {Math.min(ctf.mission + 1, MISSION_COUNT)}/{MISSION_COUNT}
                </span>
              </span>
              <span>
                {ctf.solved}/{MISSION_COUNT} cleared
              </span>
            </div>
            <MissionBar solved={ctf.solved} current={ctf.mission} over={over} />
          </div>
          <div className="flex flex-col gap-1.5">
            <h3 className="font-mono text-base font-bold text-[var(--arcade-ink)]">{mission.title}</h3>
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--arcade-muted)]">Objective</p>
            <p className="text-sm leading-relaxed text-[var(--arcade-ink)]">
              <RichText text={mission.objective} />
            </p>
          </div>
          <dl className="grid grid-cols-2 gap-2 text-xs">
            {[
              ['Score', ctf.total],
              ['Best', Math.max(bestRef.current, ctf.total)],
              ['Time', clock(missionSeconds)],
              ['Worth', worth],
            ].map(([label, val]) => (
              <div key={label} className="rounded-2xl bg-[var(--arcade-surface-2)] px-3 py-2">
                <dt className="font-semibold text-[var(--arcade-muted)]">{label}</dt>
                <dd className="text-lg font-bold tabular-nums text-[var(--arcade-ink)]">{val}</dd>
              </div>
            ))}
          </dl>
          <HintButton used={ctf.hintsUsed} total={hintsTotal} disabled={paused || over || demo} onHint={hint} />
          {ctf.lastLesson && (
            <div className="flex gap-2 rounded-lg border border-[color-mix(in_srgb,var(--arcade-good)_45%,transparent)] bg-[color-mix(in_srgb,var(--arcade-good)_10%,transparent)] p-3 text-xs leading-relaxed text-[var(--arcade-ink)]">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--arcade-good)]" aria-hidden="true" />
              <p>
                <span className="font-semibold">Lesson: </span>
                {ctf.lastLesson}
              </p>
            </div>
          )}
          <p className="mt-auto text-xs leading-relaxed text-[var(--arcade-muted)]">
            <kbd translate="no" className="font-mono">Tab</kbd> completes, <kbd translate="no" className="font-mono">↑ ↓</kbd> recall history, type{' '}
            <code translate="no" className="font-mono text-[var(--arcade-accent)]">help</code> for commands.
          </p>
        </aside>

        {/* Terminal window. */}
        <div
          translate="no"
          dir="ltr"
          onClick={onTerminalClick}
          className={`flex min-h-0 min-w-0 flex-1 flex-col arcade-slab overflow-hidden !bg-[var(--arcade-bg)] focus-within:!border-[var(--arcade-accent)]`}
        >
          <div className="flex shrink-0 items-center gap-2 border-b border-[var(--arcade-border)] bg-[var(--arcade-surface)] px-3 py-2">
            <span className="flex gap-1.5" aria-hidden="true">
              <span className="h-3 w-3 rounded-full bg-[#ff5f57]" />
              <span className="h-3 w-3 rounded-full bg-[#febc2e]" />
              <span className="h-3 w-3 rounded-full bg-[#28c840]" />
            </span>
            <span className="min-w-0 flex-1 truncate text-center font-mono text-xs text-[var(--arcade-muted)]">
              {USER}@{HOST}: {cwdLabel}
            </span>
            <span className="w-12" aria-hidden="true" />
          </div>

          <div ref={scrollRef} tabIndex={demo ? -1 : 0} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-2 font-mono leading-relaxed focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--arcade-accent)]">
            <div role="log" aria-label="Terminal output" aria-live={demo ? 'off' : 'polite'} className={`${coarse ? 'text-[13px]' : 'text-[13px] @2xl:text-sm'}`}>
              {lines.map((l) => (
                <div key={l.id} dir="auto" className="min-h-[1.625em] whitespace-pre-wrap [overflow-wrap:anywhere]">
                  {l.parts.map((s, i) => (
                    <SegmentText key={i} seg={s} />
                  ))}
                </div>
              ))}
            </div>
            {!over && (
              <form onSubmit={onSubmit} className={`flex items-center ${inputText}`}>
                <span className="shrink-0 whitespace-pre" aria-hidden="true">
                  <span className={`hidden @md:inline ${TONE.user}`}>
                    {USER}@{HOST}
                  </span>
                  <span className={`hidden @md:inline ${TONE.out}`}>:</span>
                  <span className={TONE.dir}>{cwdLabel}</span>
                  <span className={TONE.out}>$ </span>
                </span>
                {demo ? (
                  <div
                    aria-hidden="true"
                    className={`flex h-[1.625em] min-w-0 flex-1 justify-end overflow-hidden whitespace-pre font-mono leading-[1.625em] text-[var(--arcade-ink)] ${inputText}`}
                  >
                    {/* min-w-full + justify-end: short commands sit left, long ones keep their tail and cursor in view. */}
                    <span className="min-w-full shrink-0">
                      {value}
                      <span className={cursorClass}> </span>
                    </span>
                  </div>
                ) : (
                  <div className="relative min-w-0 flex-1">
                    <input
                      ref={inputRef}
                      value={value}
                      onChange={(e) => {
                        historyIdx.current = null;
                        setValue(e.target.value);
                      }}
                      onKeyDown={onKeyDown}
                      onSelect={syncCaret}
                      onFocus={() => {
                        setFocused(true);
                        requestAnimationFrame(scrollToBottom);
                      }}
                      onBlur={() => setFocused(false)}
                      disabled={paused}
                      type="text"
                      autoComplete="off"
                      autoCapitalize="off"
                      autoCorrect="off"
                      spellCheck={false}
                      enterKeyHint="send"
                      aria-label="Terminal command"
                      data-testid="ctf-input"
                      className={`block h-[1.625em] w-full border-0 bg-transparent p-0 font-mono leading-[1.625em] text-[var(--arcade-ink)] outline-none ${inputText} ${
                        nativeCaret ? 'caret-[var(--arcade-accent)]' : 'caret-transparent'
                      }`}
                    />
                    {!nativeCaret && (
                      <div
                        aria-hidden="true"
                        className={`pointer-events-none absolute inset-0 overflow-hidden whitespace-pre font-mono leading-[1.625em] ${inputText}`}
                      >
                        <span className="invisible">{value.slice(0, caret)}</span>
                        <span className={cursorClass}>{value[caret] ?? ' '}</span>
                      </div>
                    )}
                  </div>
                )}
                {coarse && !demo && (
                  <button
                    type="submit"
                    aria-label="Run command"
                    disabled={paused}
                    className={`ml-2 inline-flex min-h-11 min-w-11 items-center justify-center rounded-full bg-[var(--arcade-accent)] text-[var(--arcade-on-accent)] ${FOCUS_RING}`}
                  >
                    <CornerDownLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </form>
            )}
          </div>

          {coarse && !over && !demo && (
            <div className="flex shrink-0 gap-2 overflow-x-auto border-t border-[var(--arcade-border)] bg-[var(--arcade-surface)] px-2 py-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))]">
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  if (!paused) tabComplete();
                  focusInput();
                }}
                className={`min-h-11 shrink-0 rounded-full border border-[var(--arcade-border)] bg-[var(--arcade-surface-2)] px-3 text-xs font-semibold text-[var(--arcade-muted)] ${FOCUS_RING}`}
              >
                Tab
              </button>
              {CHIPS.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onChip(chip)}
                  className={`min-h-11 shrink-0 rounded-full border border-[var(--arcade-border)] bg-[var(--arcade-surface-2)] px-4 font-mono text-[13px] text-[var(--arcade-accent)] ${FOCUS_RING}`}
                >
                  {chip.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
