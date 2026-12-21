import { useEffect, useMemo, useRef, useState } from 'react';
import { CircleX, Keyboard, Trophy } from 'lucide-react';
import { createRng, useCoarsePointer } from '../../engine/input';
import { readBest, readGameState, writeGameState } from '../../engine/scores';
import { ARCADE_DEMO_RESTART_MS, ARCADE_GAME_ROOT_CLASS, type ArcadeGameProps } from '../../types';
import {
  accuracy,
  backspace,
  createTyper,
  demoKeystroke,
  demoPress,
  formatClock,
  isLanguage,
  selectLanguage,
  SPRINT_MS,
  tick,
  typeChar,
  typerScore,
  typeText,
  wpm,
  type TyperState,
} from './logic';
import { LANGUAGE_LABELS, LANGUAGES, SNIPPETS, type Language } from './snippets';

const LANG_KEY = 'code-typer:lang';
const CLOCK_STEP_MS = 100;
const CARET_BLINK_MS = 530;
const LOW_TIME_MS = 10_000;
/** Glow only in the dark theme. */
const DARK_GLOW = "[html:not([data-theme='light'])_&]:shadow-[0_0_10px_var(--arcade-accent)]";

function describeChar(ch: string | undefined): string {
  if (ch === '\n') return 'Enter';
  if (ch === ' ') return 'Space';
  return ch ?? '';
}

function Caret({ blink }: { blink: boolean }) {
  const [on, setOn] = useState(true);
  useEffect(() => {
    if (!blink) return;
    const id = window.setInterval(() => setOn((v) => !v), CARET_BLINK_MS);
    return () => window.clearInterval(id);
  }, [blink]);
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute inset-y-[0.15em] left-0 w-[2px] -translate-x-1/2 rounded-full bg-[var(--arcade-accent)] ${DARK_GLOW} ${
        !blink || on ? 'opacity-100' : 'opacity-0'
      }`}
    />
  );
}

/** Scrolls only `panel` so `el` is in view; scrollIntoView would also scroll the arcade picker around a demo. */
function revealWithin(panel: HTMLElement, el: HTMLElement) {
  const p = panel.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  const margin = 12;
  const gutter = 64;
  if (r.bottom > p.bottom - margin) panel.scrollTop += r.bottom - p.bottom + margin;
  else if (r.top < p.top + margin) panel.scrollTop -= p.top + margin - r.top;
  if (r.right > p.right - margin) panel.scrollLeft += r.right - p.right + gutter;
  else if (r.left < p.left + gutter) panel.scrollLeft -= p.left + gutter - r.left;
}

function Fact({ value, label, className }: { value: string; label: string; className: string }) {
  return (
    <div className="arcade-slab flex min-w-0 flex-1 flex-col items-center justify-center px-2 py-2 short-box:py-1">
      <span className={`text-2xl font-extrabold leading-none tabular-nums sm:text-4xl short-box:text-xl ${className}`}>{value}</span>
      <span className="mt-1 text-xs font-semibold text-[var(--arcade-muted)]">{label}</span>
    </div>
  );
}

const RING = 2 * Math.PI * 44;

/** Time left as a ring that empties. */
function ClockRing({ msLeft, low }: { msLeft: number; low: boolean }) {
  const clock = formatClock(msLeft);
  return (
    <div className="relative h-24 w-24 shrink-0 sm:h-32 sm:w-32 wide-box:h-44 wide-box:w-44 short-box:!h-24 short-box:!w-24" role="timer" aria-label={`Time left ${clock}`}>
      <svg viewBox="0 0 108 108" className="block h-full w-full" aria-hidden="true">
        <defs>
          <linearGradient id="typer-ring" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={low ? '#fb7185' : '#f472b6'} />
            <stop offset="1" stopColor={low ? '#e11d48' : '#f59e0b'} />
          </linearGradient>
        </defs>
        <g fill="none" strokeWidth={11} transform="rotate(-90 54 54)">
          <circle cx={54} cy={54} r={44} className="stroke-[var(--arcade-surface-2)]" />
          <circle
            cx={54}
            cy={54}
            r={44}
            stroke="url(#typer-ring)"
            strokeLinecap="round"
            strokeDasharray={`${(Math.max(0, msLeft) / SPRINT_MS) * RING} ${RING * 2}`}
          />
        </g>
      </svg>
      <span
        className={`absolute inset-0 flex items-center justify-center text-xl font-extrabold tabular-nums sm:text-3xl wide-box:text-4xl short-box:!text-xl ${
          low ? 'text-[var(--arcade-bad)]' : 'text-[var(--arcade-ink)]'
        }`}
        data-testid="code-typer-clock"
      >
        {clock}
      </span>
    </div>
  );
}

export default function CodeTyper({ paused, reducedMotion, onFinish, demo = false }: ArcadeGameProps) {
  const coarse = useCoarsePointer();
  const [state, setState] = useState<TyperState>(() =>
    createTyper({
      lang: demo ? LANGUAGES[0] : (readGameState<Language>(LANG_KEY, (raw) => (isLanguage(raw) ? raw : null)) ?? 'python'),
    })
  );
  const [focused, setFocused] = useState(false);
  const [best] = useState(() => readBest('code-typer'));
  const [demoRng] = useState(() => createRng(Date.now()));
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const caretRef = useRef<HTMLSpanElement>(null);
  const finished = useRef(false);
  const consumed = useRef(0);
  const composing = useRef(false);
  const stateRef = useRef(state);
  stateRef.current = state;
  const demoRuns = useRef(0);

  const accepting = !paused && !state.over && !demo;
  const running = state.started && !state.over && !paused;

  useEffect(() => {
    if (!running) return;
    let last = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      const dt = Math.min(1000, now - last);
      last = now;
      setState((s) => tick(s, dt));
    }, CLOCK_STEP_MS);
    return () => window.clearInterval(id);
  }, [running]);

  useEffect(() => {
    if (demo || !state.over || finished.current) return;
    finished.current = true;
    inputRef.current?.blur();
    onFinish(typerScore(state));
  }, [demo, state, onFinish]);

  useEffect(() => {
    if (!demo && !paused && !coarse && !state.over) inputRef.current?.focus({ preventScroll: true });
  }, [demo, paused, coarse, state.over]);

  useEffect(() => {
    if (state.pos === 0) panelRef.current?.scrollTo({ top: 0, left: 0 });
    if (!demo) caretRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    else if (panelRef.current && caretRef.current) revealWithin(panelRef.current, caretRef.current);
  }, [demo, state.pos, state.snippetsDone]);

  // Demo typist: `typed` mirrors the keys pressed so far, so each delay is picked for the right key.
  useEffect(() => {
    if (!demo || paused || state.over) return;
    let typed = stateRef.current;
    let timer = 0;
    const pressNext = () => {
      const { key, delayMs } = demoKeystroke(typed, demoRng);
      timer = window.setTimeout(() => {
        typed = demoPress(typed, key);
        setState((s) => demoPress(s, key));
        pressNext();
      }, delayMs);
    };
    pressNext();
    return () => window.clearTimeout(timer);
  }, [demo, paused, state.over, demoRng]);

  useEffect(() => {
    if (!demo || paused || !state.over) return;
    const t = window.setTimeout(() => {
      demoRuns.current += 1;
      setState(createTyper({ lang: LANGUAGES[demoRuns.current % LANGUAGES.length] }));
    }, ARCADE_DEMO_RESTART_MS);
    return () => window.clearTimeout(t);
  }, [demo, paused, state.over]);

  const clearField = (el: HTMLTextAreaElement) => {
    el.value = '';
    consumed.current = 0;
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.nativeEvent.isComposing) return;
    if (e.key === 'Tab') {
      if (!e.shiftKey) e.preventDefault();
    } else if (e.key === 'Backspace') {
      e.preventDefault();
      if (accepting) setState(backspace);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (accepting) setState((s) => typeChar(s, '\n'));
    }
  };

  // Characters come from the input event, not keydown: mobile keyboards report most keys as
  // "Unidentified". Only the part of the value not seen yet is typed; the field is emptied
  // whenever no IME composition is in progress.
  const onInput = (e: React.FormEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget;
    const value = el.value;
    if (accepting) {
      if (value.length > consumed.current) {
        const added = value.slice(consumed.current);
        setState((s) => typeText(s, added));
      } else if (value.length < consumed.current) {
        const removed = consumed.current - value.length;
        setState((s) => {
          let next = s;
          for (let i = 0; i < removed; i++) next = backspace(next);
          return next;
        });
      }
    }
    consumed.current = value.length;
    if (!composing.current) clearField(el);
  };

  const focusInput = () => {
    if (!state.over && !demo) inputRef.current?.focus({ preventScroll: true });
  };

  const chooseLanguage = (lang: Language) => {
    if (state.started || demo) return;
    writeGameState(LANG_KEY, lang);
    setState((s) => selectLanguage(s, lang));
    if (!coarse) focusInput();
  };

  const lines = useMemo(() => {
    let start = 0;
    return state.text.split('\n').map((text) => {
      const line = { start, text };
      start += text.length + 1;
      return line;
    });
  }, [state.text]);

  const liveWpm = Math.round(wpm(state.correctChars, state.elapsedMs));
  const accPct = Math.round(accuracy(state.correctKeystrokes, state.keystrokes) * 100);
  const score = typerScore(state);
  const msLeft = SPRINT_MS - state.elapsedMs;
  const lowTime = state.started && msLeft <= LOW_TIME_MS;
  const snippet = SNIPPETS[state.lang][state.snippetIndex];
  const expected = state.text[state.pos];
  const hasError = state.errorAt !== null;
  const blink = !reducedMotion && !paused && (focused || demo) && !state.over;

  let announcement = '';
  if (state.over) announcement = `Time! ${liveWpm} WPM at ${accPct}% accuracy.`;
  else if (hasError) announcement = `Wrong key. Expected ${describeChar(expected)}.`;
  else if (state.snippetsDone > 0 && state.pos === 0) announcement = `Snippet ${state.snippetsDone} done. Next snippet loaded.`;

  const renderChar = (idx: number, ch: string) => {
    const isNewline = ch === '\n';
    if (idx < state.pos) {
      return isNewline ? null : (
        <span key={idx} className="text-[var(--arcade-good)]">
          {ch}
        </span>
      );
    }
    if (idx === state.pos) {
      const glyph = isNewline ? '\u21b5' : hasError && ch === ' ' ? '\u00b7' : ch;
      return (
        <span
          key={idx}
          ref={caretRef}
          data-testid="code-typer-caret"
          className={`relative scroll-my-3 scroll-ml-[6ch] scroll-mr-[4ch] rounded-sm ${
            hasError
              ? 'bg-[color-mix(in_srgb,var(--arcade-bad)_22%,transparent)] text-[var(--arcade-bad)] underline decoration-[var(--arcade-bad)] decoration-wavy decoration-2 underline-offset-4'
              : `bg-[color-mix(in_srgb,var(--arcade-accent)_14%,transparent)] ${isNewline ? 'text-[var(--arcade-accent)]' : 'text-[var(--arcade-muted)]'}`
          }`}
        >
          <Caret key={`${state.snippetsDone}:${idx}`} blink={blink} />
          {glyph}
        </span>
      );
    }
    return isNewline ? null : (
      <span key={idx} className="text-[var(--arcade-muted)]">
        {ch}
      </span>
    );
  };

  return (
    <div
      className={`${ARCADE_GAME_ROOT_CLASS} arcade-box h-full min-h-0 w-full`}
      data-arcade-game="code-typer"
      data-state={state.over ? 'over' : 'playing'}
      data-score={score}
      data-lang={state.lang}
      data-demo={demo ? 'true' : undefined}
    >
      <div className="mx-auto flex h-full w-full max-w-[1600px] flex-col gap-3 wide-box:flex-row wide-box:gap-6">
      <div className="flex shrink-0 flex-col items-center gap-3 wide-box:w-[24%] wide-box:min-w-48 wide-box:justify-center wide-box:gap-5 short-box:gap-2">
        <div className="flex w-full items-center justify-center gap-3 wide-box:flex-col wide-box:gap-5 short-box:wide-box:flex-row short-box:gap-2">
          <ClockRing msLeft={msLeft} low={lowTime} />
          <div className="flex min-w-0 flex-1 gap-2 wide-box:w-full wide-box:flex-none short-box:wide-box:w-auto short-box:wide-box:flex-1 short-box:wide-box:flex-col">
            <Fact value={String(liveWpm)} label="WPM" className="text-[var(--arcade-accent)]" />
            <Fact value={`${accPct}%`} label="accuracy" className="text-[var(--arcade-ink)]" />
          </div>
        </div>
        {best > 0 && (
          <span className="hidden items-center gap-1.5 text-sm font-semibold text-[var(--arcade-muted)] wide-box:flex short-box:hidden">
            <Trophy className="h-4 w-4" aria-hidden="true" />
            BEST {best}
          </span>
        )}
        <div
          role="radiogroup"
          aria-label="Snippet language"
          className={`flex flex-wrap justify-center gap-2 ${state.started ? 'hidden wide-box:flex' : ''}`}
          title={state.started ? 'Language is locked once the clock starts' : undefined}
        >
          {LANGUAGES.map((lang) => {
            const active = lang === state.lang;
            return (
              <button
                key={lang}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={(state.started || demo) && !active}
                tabIndex={demo ? -1 : undefined}
                onClick={() => chooseLanguage(lang)}
                translate="no"
                data-testid={`code-typer-lang-${lang}`}
                className={`rounded-full border px-4 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--arcade-accent)] disabled:cursor-not-allowed disabled:opacity-50 ${
                  coarse ? 'min-h-11 short-box:min-h-9' : 'min-h-9'
                } ${
                  active
                    ? 'border-[var(--arcade-accent)] bg-[var(--arcade-accent)] text-[var(--arcade-on-accent)]'
                    : 'border-[var(--arcade-border)] bg-[var(--arcade-surface)] text-[var(--arcade-ink)] enabled:hover:border-[var(--arcade-accent)]'
                }`}
              >
                {LANGUAGE_LABELS[lang]}
              </button>
            );
          })}
        </div>
      </div>

      <div
        className="arcade-slab relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden focus-within:border-[var(--arcade-accent)] focus-within:ring-2 focus-within:ring-[var(--arcade-accent-soft)]"
        onClick={focusInput}
      >
        {!demo && (
          <textarea
            ref={inputRef}
            className="pointer-events-none absolute left-3 top-12 h-8 w-8 resize-none overflow-hidden border-0 bg-transparent p-0 text-base text-transparent caret-transparent opacity-0 outline-none"
            aria-label="Type the code snippet"
            aria-describedby="code-typer-help"
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="enter"
            rows={1}
            readOnly={state.over}
            onKeyDown={onKeyDown}
            onInput={onInput}
            onCompositionStart={() => (composing.current = true)}
            onCompositionEnd={(e) => {
              composing.current = false;
              clearField(e.currentTarget);
            }}
            onPaste={(e) => e.preventDefault()}
            onDrop={(e) => e.preventDefault()}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            data-testid="code-typer-input"
          />
        )}

        <div className="flex shrink-0 items-center gap-2 border-b border-[var(--arcade-border)] bg-[var(--arcade-surface-2)] px-4 py-2.5 font-mono text-xs text-[var(--arcade-muted)]">
          <span className="flex gap-1.5 pe-1" aria-hidden="true">
            {['#ff5f57', '#febc2e', '#28c840'].map((c) => (
              <span key={c} className="h-3 w-3 rounded-full" style={{ background: c }} />
            ))}
          </span>
          <span translate="no" className="font-semibold text-[var(--arcade-ink)]">
            {snippet.file}
          </span>
          <span className="ml-auto tabular-nums">
            Snippet {state.snippetsDone + 1}
          </span>
        </div>

        <div
          ref={panelRef}
          tabIndex={demo ? -1 : 0}
          role="region"
          aria-label="Code to type"
          className="min-h-0 flex-1 cursor-text overflow-auto py-3 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--arcade-accent)] font-mono text-[clamp(14px,1.1vw+9px,24px)] leading-[1.75]"
          translate="no"
          data-testid="code-typer-code"
        >
          <div className="min-w-max pr-6">
            {lines.map((line, i) => {
              const end = line.start + line.text.length;
              const current = !state.over && state.pos >= line.start && state.pos <= end;
              const isLast = i === lines.length - 1;
              return (
                <div
                  key={`${state.snippetsDone}:${i}`}
                  className={`flex whitespace-pre ${current ? 'bg-[var(--arcade-surface-2)]' : ''}`}
                >
                  <span
                    aria-hidden="true"
                    className={`sticky left-0 w-[3.5ch] shrink-0 select-none border-r border-[var(--arcade-border)] bg-[var(--arcade-surface)] pr-[1ch] text-right tabular-nums ${
                      current ? 'text-[var(--arcade-ink)]' : 'text-[var(--arcade-muted)]'
                    }`}
                  >
                    {i + 1}
                  </span>
                  <span className="pl-[1.5ch]">
                    {Array.from(line.text, (ch, j) => renderChar(line.start + j, ch))}
                    {!isLast && renderChar(end, '\n')}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-t border-[var(--arcade-border)] px-3 py-1.5 text-xs text-[var(--arcade-muted)]">
          {hasError ? (
            <span className="flex items-center gap-1.5 font-semibold text-[var(--arcade-bad)]">
              <CircleX className="h-4 w-4" aria-hidden="true" />
              Expected{' '}
              <kbd translate="no" className="rounded border border-[var(--arcade-bad)] px-1 font-mono">
                {describeChar(expected)}
              </kbd>
            </span>
          ) : !focused && !state.over && !demo ? (
            <span className="flex items-center gap-1.5 font-semibold text-[var(--arcade-accent)]">
              <Keyboard className="h-4 w-4" aria-hidden="true" />
              {coarse
                ? state.started
                  ? 'Tap the code to keep typing'
                  : 'Tap to start typing'
                : state.started
                  ? 'Click the code to keep typing'
                  : 'Click the code to start typing'}
            </span>
          ) : (
            <span>
              {state.started
                ? 'Enter for new lines. Indentation fills in for you.'
                : 'The 60-second clock starts on your first key.'}
            </span>
          )}
        </div>
      </div>

      </div>
      <p id="code-typer-help" className="sr-only">
        Type the code shown. Press Enter for new lines; indentation fills in for you. The 60-second clock starts
        on your first key.
      </p>
      <p className="sr-only" aria-live={demo ? 'off' : 'polite'}>
        {announcement}
      </p>
    </div>
  );
}
