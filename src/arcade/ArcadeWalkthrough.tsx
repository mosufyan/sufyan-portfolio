import { useEffect, useRef, useState, type ComponentType, type KeyboardEvent } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Grab,
  Hand,
  Keyboard,
  Lightbulb,
  MousePointerClick,
  Move,
  MoveDown,
  MoveLeft,
  MoveRight,
  Play,
  Pointer,
  Target,
  Trophy,
} from 'lucide-react';
import type { HowToGesture, HowToPlay, HowToSwatch } from './howToPlay';

const SWATCH: Record<HowToSwatch, string> = {
  accent: 'border-[var(--arcade-accent)] bg-[var(--arcade-accent-soft)] text-[var(--arcade-accent)]',
  good: 'border-[var(--arcade-good)] bg-[color-mix(in_srgb,var(--arcade-good)_16%,transparent)] text-[var(--arcade-good)]',
  warn: 'border-[var(--arcade-warn)] bg-[color-mix(in_srgb,var(--arcade-warn)_16%,transparent)] text-[var(--arcade-warn)]',
  bad: 'border-[var(--arcade-bad)] bg-[color-mix(in_srgb,var(--arcade-bad)_16%,transparent)] text-[var(--arcade-bad)]',
  muted: 'border-[var(--arcade-border)] bg-[var(--arcade-surface-2)] text-[var(--arcade-muted)]',
};

const GESTURE_ICON: Record<HowToGesture, ComponentType<{ className?: string; 'aria-hidden'?: boolean | 'true' }>> = {
  tap: Pointer,
  'swipe-left': MoveLeft,
  'swipe-right': MoveRight,
  'swipe-down': MoveDown,
  swipe: Move,
  drag: Grab,
  hold: Hand,
  button: MousePointerClick,
  type: Keyboard,
};

const STEPS = [
  { title: 'The goal', icon: Target },
  { title: 'Controls', icon: Keyboard },
  { title: 'Scoring', icon: Trophy },
] as const;

/**
 * Three-step "how to play" card: goal + what's on screen, controls for this device, scoring + a tip.
 * Shown before a visitor's first run of a game, and from the header's help button at any time.
 */
export default function ArcadeWalkthrough({
  title,
  how,
  coarse,
  reducedMotion,
  finishLabel,
  onFinish,
  onSkip,
  skipLabel = 'Skip',
}: {
  title: string;
  how: HowToPlay;
  /** Touch device: show gestures first instead of keys. */
  coarse: boolean;
  reducedMotion: boolean;
  /** Label of the last step's button ("Play", "Back to game"). */
  finishLabel: string;
  onFinish: () => void;
  /** Absent hides the Skip link. */
  onSkip?: () => void;
  skipLabel?: string;
}) {
  const [step, setStep] = useState(0);
  const [showTouch, setShowTouch] = useState(coarse);
  const nextRef = useRef<HTMLButtonElement>(null);
  const last = step === STEPS.length - 1;

  useEffect(() => {
    nextRef.current?.focus({ preventScroll: true });
  }, [step]);

  const go = (to: number) => setStep(Math.max(0, Math.min(STEPS.length - 1, to)));
  const next = () => (last ? onFinish() : go(step + 1));
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    // Games listen on window; keep the walkthrough's keys to itself. Escape still reaches the launcher.
    if (e.key === 'Escape') return;
    e.stopPropagation();
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      next();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      go(step - 1);
    }
  };

  const StepIcon = STEPS[step].icon;
  const fade = reducedMotion ? '' : 'transition-opacity duration-200 starting:opacity-0';

  return (
    <div
      className="arcade-sheet w-full max-w-lg"
      role="dialog"
      aria-labelledby="arcade-tour-title"
      aria-describedby="arcade-tour-step"
      onKeyDown={onKeyDown}
      data-testid="arcade-tour"
      data-step={step}
    >
      <div className="flex items-center justify-between gap-2 px-5 pt-4 sm:px-6">
        <p className="font-mono text-xs uppercase tracking-widest text-[var(--arcade-muted)]">
          How to play · <span translate="no">{title}</span>
        </p>
        {onSkip && (
          <button
            type="button"
            className="min-h-9 rounded-lg px-2 text-xs font-semibold text-[var(--arcade-muted)] underline-offset-2 hover:text-[var(--arcade-ink)] hover:underline"
            onClick={onSkip}
            data-testid="arcade-tour-skip"
          >
            {skipLabel}
          </button>
        )}
      </div>
      <div className="mt-2 flex gap-1.5 px-5 sm:px-6" aria-hidden="true">
        {STEPS.map((s, i) => (
          <span
            key={s.title}
            className={`h-1 flex-1 rounded-full ${i <= step ? 'bg-[var(--arcade-accent)]' : 'bg-[var(--arcade-grid)]'} ${
              reducedMotion ? '' : 'transition-colors duration-300'
            }`}
          />
        ))}
      </div>

      <div key={step} className={`px-5 pb-2 pt-4 sm:px-6 ${fade}`}>
        <h3 id="arcade-tour-title" className="flex items-center gap-2 text-lg font-bold text-[var(--arcade-ink)]">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--arcade-accent-soft)] text-[var(--arcade-accent)]">
            <StepIcon className="h-4 w-4" aria-hidden="true" />
          </span>
          {STEPS[step].title}
          <span id="arcade-tour-step" className="ml-auto font-mono text-xs font-normal text-[var(--arcade-muted)]">
            Step {step + 1} of {STEPS.length}
          </span>
        </h3>

        {step === 0 && (
          <>
            <p className="mt-3 text-base font-medium leading-snug text-[var(--arcade-ink)]">{how.goal}</p>
            <p className="mt-4 flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider text-[var(--arcade-muted)]">
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              What you’ll see
            </p>
            <ul className="mt-2 grid gap-2 sm:grid-cols-2">
              {how.legend.map((item) => (
                <li key={item.label} className="flex items-center gap-2.5 rounded-xl bg-[var(--arcade-surface-2)] px-2.5 py-2">
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 font-mono text-sm font-black ${SWATCH[item.swatch]}`}
                    aria-hidden="true"
                    translate="no"
                  >
                    {item.glyph}
                  </span>
                  <span className="text-sm leading-tight text-[var(--arcade-ink)]">{item.label}</span>
                </li>
              ))}
            </ul>
          </>
        )}

        {step === 1 && (
          <>
            <div className="mt-3 inline-flex rounded-lg border border-[var(--arcade-border)] p-0.5 text-xs font-semibold" role="group" aria-label="Controls for">
              {[
                { touch: false, label: 'Keyboard' },
                { touch: true, label: 'Touch' },
              ].map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  aria-pressed={showTouch === opt.touch}
                  className={`min-h-9 rounded-md px-3 ${
                    showTouch === opt.touch
                      ? 'bg-[var(--arcade-accent)] text-[var(--arcade-on-accent)]'
                      : 'text-[var(--arcade-muted)] hover:text-[var(--arcade-ink)]'
                  }`}
                  onClick={() => setShowTouch(opt.touch)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {showTouch ? (
              <ul className="mt-3 space-y-2" data-testid="arcade-tour-touch">
                {how.touch.map((t) => {
                  const GestureIcon = GESTURE_ICON[t.gesture];
                  return (
                    <li key={t.action} className="flex items-center gap-3 rounded-xl bg-[var(--arcade-surface-2)] px-3 py-2.5">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--arcade-accent-soft)] text-[var(--arcade-accent)]">
                        <GestureIcon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span className="text-sm text-[var(--arcade-ink)]">{t.action}</span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <ul className="mt-3 space-y-2" data-testid="arcade-tour-keys">
                {how.keyboard.map((k) => (
                  <li key={k.action} className="flex items-center gap-3 rounded-xl bg-[var(--arcade-surface-2)] px-3 py-2">
                    <span className="flex min-w-[6.5rem] flex-wrap gap-1" translate="no">
                      {k.keys.map((key) => (
                        <kbd
                          key={key}
                          className="inline-flex h-8 min-w-8 items-center justify-center rounded-md border border-[var(--arcade-border)] border-b-[3px] bg-[var(--arcade-surface)] px-2 font-mono text-xs font-bold text-[var(--arcade-ink)]"
                        >
                          {key}
                        </kbd>
                      ))}
                    </span>
                    <span className="text-sm text-[var(--arcade-ink)]">{k.action}</span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}

        {step === 2 && (
          <>
            <ul className="mt-3 space-y-2">
              {how.scoring.map((line) => (
                <li key={line} className="flex gap-2.5 text-sm leading-snug text-[var(--arcade-ink)]">
                  <Trophy className="mt-0.5 h-4 w-4 shrink-0 text-[var(--arcade-accent)]" aria-hidden="true" />
                  {line}
                </li>
              ))}
            </ul>
            <p className="mt-4 flex gap-2.5 rounded-xl border border-[var(--arcade-warn)] bg-[color-mix(in_srgb,var(--arcade-warn)_10%,transparent)] px-3 py-2.5 text-sm leading-snug text-[var(--arcade-ink)]">
              <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-[var(--arcade-warn)]" aria-hidden="true" />
              <span>
                <span className="font-semibold">Tip: </span>
                {how.tip}
              </span>
            </p>
            <p className="mt-3 text-xs text-[var(--arcade-muted)]">
              Your best score stays on this device. Press the ? button any time to see this again.
            </p>
          </>
        )}
      </div>

      <div className="flex items-center gap-2 border-t border-[var(--arcade-border)] px-5 py-3 sm:px-6">
        <button
          type="button"
          className="arcade-btn-ghost"
          onClick={() => go(step - 1)}
          disabled={step === 0}
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          Back
        </button>
        <button ref={nextRef} type="button" className="arcade-btn-primary ml-auto min-w-[8rem]" onClick={next} data-testid="arcade-tour-next">
          {last ? (
            <>
              <Play className="h-4 w-4" aria-hidden="true" />
              {finishLabel}
            </>
          ) : (
            <>
              Next
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </>
          )}
        </button>
      </div>
    </div>
  );
}
