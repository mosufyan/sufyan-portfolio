import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  Bot,
  Check,
  CircleCheck,
  CircleX,
  FishingHook,
  Flame,
  Globe,
  KeyRound,
  Lightbulb,
  Lock,
  LockOpen,
  Mail,
  MessageSquareText,
  QrCode,
  Receipt,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useCoarsePointer, useGameKeys } from '../../engine/input';
import { useI18n } from '../../../i18n/I18nProvider';
import { ARCADE_DEMO_RESTART_MS, ARCADE_GAME_ROOT_CLASS, type ArcadeGameProps } from '../../types';
import {
  answerScenario,
  createRun,
  currentScenario,
  demoVerdicts,
  isLastScenario,
  nextScenario,
  splitHighlights,
  type RunState,
} from './logic';
import { SCENARIOS, type Scenario, type ScenarioKind, type Verdict } from './scenarios';

const GAME_ID = 'phish-or-legit';
const FLY_MS = 260;
const FADE_MS = 180;
const DEMO_READ_MS = 1200;
const DEMO_LEAN_MS = 750;
const DEMO_REVEAL_MS = 2800;
/** How far the demo tilts the card toward its verdict, as a share of the swipe threshold. */
const DEMO_LEAN = 0.6;

interface KindMeta {
  label: string;
  icon: LucideIcon;
  from: string;
  subject: string;
  url: string;
  /** Show `url` as a browser address bar above the content. */
  urlOnTop?: boolean;
  /** Label of the fake secondary button next to the call to action. */
  decline?: string;
}

const KIND_META: Record<ScenarioKind, KindMeta> = {
  email: { label: 'Email', icon: Mail, from: 'From', subject: 'Subject', url: 'Link goes to' },
  sms: { label: 'Text message', icon: MessageSquareText, from: 'From', subject: 'Subject', url: 'Link' },
  url: { label: 'Web page', icon: Globe, from: 'Site', subject: 'Page', url: 'Address bar', urlOnTop: true },
  'ai-prompt': { label: 'AI assistant task', icon: Bot, from: 'Assistant', subject: 'You asked', url: 'Source', urlOnTop: true },
  'oauth-consent': { label: 'App permissions', icon: KeyRound, from: 'App', subject: 'Request', url: 'Redirects to', decline: 'Cancel' },
  qr: { label: 'QR code', icon: QrCode, from: 'Found on', subject: 'Notice', url: 'Code opens' },
  invoice: { label: 'Invoice', icon: Receipt, from: 'From', subject: 'Subject', url: 'Link goes to' },
  'mfa-push': { label: 'Sign-in approval', icon: BellRing, from: 'App', subject: 'Prompt', url: 'Link', decline: 'Deny' },
};

const focusRing = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--arcade-accent)]';
const tone = (v: Verdict) => (v === 'phish' ? 'var(--arcade-bad)' : 'var(--arcade-good)');

/** Text with the scenario's tells wrapped in <mark> once revealed. Plain React nodes only. */
function Highlighted({ text, scenario, revealed }: { text: string; scenario: Scenario; revealed: boolean }) {
  if (!revealed) return <>{text}</>;
  const color = tone(scenario.verdict);
  const segments = splitHighlights(
    text,
    scenario.tells.map((t) => t.text)
  );
  return (
    <>
      {segments.map((seg, i) =>
        seg.tells.length === 0 ? (
          <span key={i}>{seg.text}</span>
        ) : (
          <mark
            key={i}
            className={`rounded-sm px-0.5 text-[var(--arcade-ink)] underline decoration-2 underline-offset-2 ${
              scenario.verdict === 'phish' ? 'decoration-wavy' : ''
            }`}
            style={{ backgroundColor: `color-mix(in srgb, ${color} 20%, transparent)`, textDecorationColor: color }}
          >
            {seg.text}
            {seg.tells.map((t) => (
              <span
                key={t}
                className="ml-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 align-text-top font-mono text-[12px] leading-none font-bold text-[var(--arcade-on-status)] no-underline"
                style={{ backgroundColor: color }}
              >
                {t + 1}
              </span>
            ))}
          </mark>
        )
      )}
    </>
  );
}

function FieldRow({ label, children, mono }: { label: string; children: ReactNode; mono?: boolean }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-xs font-semibold text-[var(--arcade-muted)]">{label}</span>
      <span translate="no" className={`break-words text-[var(--arcade-ink)] ${mono ? 'font-mono text-[13px] sm:text-sm' : ''}`}>
        {children}
      </span>
    </div>
  );
}

function AddressBar({ url, children }: { url: string; children: ReactNode }) {
  const secure = url.startsWith('https://');
  const Icon = secure ? Lock : LockOpen;
  return (
    <div className="flex items-start gap-2 rounded-full border border-[var(--arcade-border)] bg-[var(--arcade-surface-2)] px-3 py-1.5">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[var(--arcade-muted)]" aria-label={secure ? 'Secure connection' : 'Not secure'} />
      <span translate="no" className="min-w-0 font-mono text-[13px] break-all text-[var(--arcade-ink)] sm:text-sm">
        {children}
      </span>
    </div>
  );
}

function ScenarioBody({ scenario, revealed }: { scenario: Scenario; revealed: boolean }) {
  const { translateSource } = useI18n();
  const meta = KIND_META[scenario.kind];
  const f = scenario.fields;
  const hl = (text: string) => <Highlighted text={text} scenario={scenario} revealed={revealed} />;
  const isDoc = scenario.kind === 'ai-prompt';
  return (
    <div className="flex flex-col gap-3 text-sm leading-relaxed sm:text-[15px]">
      {f.context && (
        <p className="rounded-lg border border-dashed border-[var(--arcade-border)] bg-[var(--arcade-surface-2)] px-3 py-2 text-[13px] text-[var(--arcade-muted)] sm:text-sm">
          <span className="font-semibold">Context: </span>
          <span translate="no">{hl(translateSource(f.context))}</span>
        </p>
      )}
      {f.url && meta.urlOnTop && <AddressBar url={f.url}>{hl(f.url)}</AddressBar>}
      {f.from && <FieldRow label={meta.from}>{hl(f.from)}</FieldRow>}
      {f.subject && (
        <p translate="no" className="text-base font-semibold text-[var(--arcade-ink)]">
          {hl(f.subject)}
        </p>
      )}
      {f.body && (
        <p
          translate="no"
          className={`whitespace-pre-line break-words text-[var(--arcade-ink)] ${
            isDoc ? 'rounded-lg border border-[var(--arcade-border)] bg-[var(--arcade-surface-2)] p-3 font-mono text-[13px] sm:text-sm' : ''
          } ${scenario.kind === 'sms' ? 'rounded-2xl rounded-bl-sm bg-[var(--arcade-surface-2)] p-3' : ''}`}
        >
          {hl(f.body)}
        </p>
      )}
      {f.scopes && (
        <ul className="flex flex-col gap-1.5" aria-label="Requested permissions">
          {f.scopes.map((scope) => (
            <li key={scope} className="flex items-start gap-2 rounded-lg bg-[var(--arcade-surface-2)] px-3 py-2">
              <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-[var(--arcade-muted)]" aria-hidden="true" />
              <span translate="no" className="text-[var(--arcade-ink)]">
                {hl(scope)}
              </span>
            </li>
          ))}
        </ul>
      )}
      {scenario.kind === 'qr' && (
        <div className="flex justify-center py-1" aria-hidden="true">
          <QrCode className="h-16 w-16 text-[var(--arcade-ink)]" strokeWidth={1.5} />
        </div>
      )}
      {f.cta && (
        <div className="flex flex-wrap gap-2" aria-label="Buttons shown in the message (not clickable)">
          {meta.decline && (
            <span className="rounded-full border border-[var(--arcade-border)] px-5 py-2 font-semibold text-[var(--arcade-muted)]">{meta.decline}</span>
          )}
          <span translate="no" className="rounded-full bg-[var(--arcade-accent)] px-5 py-2 font-semibold text-[var(--arcade-on-accent)]">
            {hl(f.cta)}
          </span>
        </div>
      )}
      {f.url && !meta.urlOnTop && (
        <FieldRow label={meta.url} mono>
          <span className="break-all">{hl(f.url)}</span>
        </FieldRow>
      )}
    </div>
  );
}

function VerdictTag({ verdict }: { verdict: Verdict }) {
  const Icon = verdict === 'phish' ? FishingHook : Check;
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-xs font-bold tracking-wide text-[var(--arcade-on-status)] uppercase"
      style={{ backgroundColor: tone(verdict) }}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {verdict}
    </span>
  );
}

function Stamp({ verdict, opacity, side }: { verdict: Verdict; opacity: number; side: 'left' | 'right' }) {
  const Icon = verdict === 'phish' ? FishingHook : Check;
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute top-14 z-10 flex items-center gap-1.5 rounded-xl border-4 bg-[var(--arcade-surface)] px-3 py-1 text-2xl font-black tracking-widest uppercase ${
        side === 'left' ? 'left-4 -rotate-12' : 'right-4 rotate-12'
      }`}
      style={{ opacity, color: tone(verdict), borderColor: tone(verdict) }}
    >
      <Icon className="h-6 w-6" strokeWidth={2.75} />
      {verdict}
    </div>
  );
}

interface CardProps {
  scenario: Scenario;
  number: number;
  revealed: boolean;
  className?: string;
  bodyScroll: boolean;
  demo?: boolean;
}

function CardShell({
  scenario,
  number,
  revealed,
  className = '',
  bodyScroll,
  demo = false,
  children,
}: CardProps & { children?: ReactNode }) {
  const meta = KIND_META[scenario.kind];
  const Icon = meta.icon;
  return (
    <article
      aria-label={`Scenario ${number}: ${meta.label}`}
      className={`arcade-paper relative flex flex-col overflow-hidden rounded-3xl shadow-[0_18px_40px_-18px_rgb(0_0_0/0.65)] ${className}`}
    >
      <header className="flex items-center gap-2 border-b border-[var(--arcade-border)] bg-[var(--arcade-surface-2)] px-5 py-3 text-xs font-semibold text-[var(--arcade-muted)]">
        <Icon className="h-4 w-4 text-[var(--arcade-accent)]" aria-hidden="true" />
        <span>{meta.label}</span>
        <span className="ml-auto">{revealed ? <VerdictTag verdict={scenario.verdict} /> : `#${String(number).padStart(2, '0')}`}</span>
      </header>
      <div
        tabIndex={bodyScroll && !demo ? 0 : undefined}
        className={`px-5 py-4 ${bodyScroll ? 'min-h-0 flex-1 overflow-y-auto overscroll-contain focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--arcade-accent)]' : ''}`}
      >
        <ScenarioBody scenario={scenario} revealed={revealed} />
      </div>
      {children}
    </article>
  );
}

function RevealPanel({ run }: { run: RunState }) {
  const { translateSource } = useI18n();
  const scenario = currentScenario(run);
  const result = run.results[run.results.length - 1];
  if (!scenario || !result) return null;
  const ResultIcon = result.correct ? CircleCheck : CircleX;
  const resultColor = result.correct ? 'var(--arcade-good)' : 'var(--arcade-bad)';
  const TellIcon = scenario.verdict === 'phish' ? AlertTriangle : Check;
  return (
    <section
      aria-label="Answer explanation"
      className="arcade-slab flex flex-col gap-4 p-5 transition-opacity duration-300 starting:opacity-0"
    >
      <div className="flex items-center gap-3">
        <span
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--arcade-on-status)]"
          style={{ backgroundColor: resultColor }}
        >
          <ResultIcon className="h-6 w-6" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-lg font-bold text-[var(--arcade-ink)]">{result.correct ? 'Correct!' : 'Not quite'}</p>
          <p className="flex flex-wrap items-center gap-1.5 text-sm text-[var(--arcade-muted)]">
            It was <VerdictTag verdict={scenario.verdict} />
            <span className="font-mono">
              {result.correct ? `+${result.points}${result.streakBefore > 0 ? ` (streak +${result.points - 100})` : ''}` : 'Streak reset'}
            </span>
          </p>
        </div>
      </div>
      <div>
        <h3 className="mb-2 text-xs font-semibold text-[var(--arcade-muted)]">
          {scenario.verdict === 'phish' ? 'Red flags' : 'Good signs'}
        </h3>
        <ol className="flex flex-col gap-2.5">
          {scenario.tells.map((t, i) => (
            <li key={t.text} className="flex gap-2.5 text-sm leading-snug text-[var(--arcade-ink)]">
              <span
                className="mt-0.5 flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full font-mono text-xs font-bold text-[var(--arcade-on-status)]"
                style={{ backgroundColor: tone(scenario.verdict) }}
              >
                {i + 1}
              </span>
              <span className="min-w-0">
                <span className="mr-1 inline-flex items-baseline gap-1">
                  <TellIcon className="h-3.5 w-3.5 shrink-0 self-center" style={{ color: tone(scenario.verdict) }} aria-hidden="true" />
                  <q translate="no" className="font-mono text-[13px] break-all">
                    {translateSource(t.text)}
                  </q>
                </span>
                <span className="text-[var(--arcade-muted)]">{t.reason}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>
      <div className="flex gap-2.5 rounded-2xl bg-[var(--arcade-surface-2)] p-4 text-[15px] leading-relaxed text-[var(--arcade-ink)]">
        <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-[var(--arcade-warn)]" aria-hidden="true" />
        <p>{scenario.lesson}</p>
      </div>
    </section>
  );
}

function ChoiceButton({
  verdict,
  onClick,
  disabled,
  showKey,
  demo = false,
  cued = false,
}: {
  verdict: Verdict;
  onClick: () => void;
  disabled: boolean;
  showKey: boolean;
  demo?: boolean;
  /** The demo autopilot is about to choose this verdict. */
  cued?: boolean;
}) {
  const phish = verdict === 'phish';
  const Icon = phish ? FishingHook : Check;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      tabIndex={demo ? -1 : undefined}
      data-testid={`pol-${verdict}`}
      className={`group flex flex-col items-center gap-1.5 rounded-2xl p-1 disabled:opacity-50 ${focusRing} ${
        cued ? 'outline outline-2 outline-offset-2 outline-[var(--arcade-accent)]' : ''
      }`}
    >
      <span
        className="arcade-tile3d flex h-16 w-28 items-center justify-center rounded-full transition-transform group-active:scale-95 sm:h-20 sm:w-36 wide-box:h-24 wide-box:w-24 short-box:!h-16 short-box:!w-16"
        style={{ '--tone': phish ? '#e11d48' : '#0f8a5f' } as React.CSSProperties}
      >
        <Icon className="h-8 w-8" strokeWidth={2.5} aria-hidden="true" />
      </span>
      <span className="flex items-center gap-1.5 text-base font-bold text-[var(--arcade-ink)]">
        {phish ? 'Phish' : 'Legit'}
        {showKey && (
          <kbd className="rounded border border-[var(--arcade-border)] px-1 font-mono text-xs text-[var(--arcade-muted)]" aria-hidden="true">
            {phish ? '←' : '→'}
          </kbd>
        )}
      </span>
    </button>
  );
}

export default function PhishOrLegit({ paused, reducedMotion, onFinish, onRequestPause, demo = false }: ArcadeGameProps) {
  const coarse = useCoarsePointer();
  const [run, setRun] = useState<RunState>(() => createRun(SCENARIOS, Date.now()));
  const [leaving, setLeaving] = useState<Verdict | null>(null);
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [demoSeed, setDemoSeed] = useState(() => Date.now());
  const [lean, setLean] = useState<Verdict | null>(null);
  const verdicts = useMemo(() => demoVerdicts(run.round, demoSeed), [run.round, demoSeed]);
  const drag = useRef<{ id: number; x: number } | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const finished = useRef(false);

  const scenario = currentScenario(run);
  const over = run.phase === 'done';
  const showReveal = (run.phase === 'reveal' || over) && leaving === null;
  const canAnswer = !paused && !over && run.phase === 'question' && leaving === null;

  const answer = useCallback(
    (choice: Verdict) => {
      if (!canAnswer) return;
      const next = answerScenario(run, choice);
      const result = next.results[next.results.length - 1];
      setRun(next);
      setLeaving(choice);
      setDragging(false);
      drag.current = null;
      if (demo) return;
      setAnnouncement(
        result.correct
          ? `Correct. It was ${run.round[run.index].verdict}. Plus ${result.points} points.`
          : `Wrong. It was ${run.round[run.index].verdict}. Streak reset.`
      );
    },
    [canAnswer, run, demo]
  );

  const advance = useCallback(() => {
    if (paused || run.phase !== 'reveal' || leaving) return;
    const next = nextScenario(run);
    setRun(next);
    setDx(0);
    if (next.phase === 'done' && !finished.current && !demo) {
      finished.current = true;
      onFinish(next.score);
    }
  }, [paused, run, leaving, onFinish, demo]);

  useEffect(() => {
    if (!leaving || paused) return;
    const t = window.setTimeout(() => setLeaving(null), reducedMotion ? FADE_MS : FLY_MS);
    return () => window.clearTimeout(t);
  }, [leaving, paused, reducedMotion]);

  useEffect(() => {
    if (showReveal && !demo) nextRef.current?.focus({ preventScroll: true });
  }, [showReveal, demo]);

  useEffect(() => {
    if (!demo || paused || leaving) return;
    let act: () => void;
    let delay: number;
    if (over) {
      delay = ARCADE_DEMO_RESTART_MS;
      act = () => {
        const seed = demoSeed + 1;
        setDemoSeed(seed);
        setRun(createRun(SCENARIOS, seed));
        setDx(0);
        setLean(null);
      };
    } else if (run.phase === 'reveal') {
      delay = DEMO_REVEAL_MS;
      act = advance;
    } else if (lean) {
      delay = DEMO_LEAN_MS;
      act = () => {
        answer(lean);
        setLean(null);
      };
    } else {
      delay = DEMO_READ_MS;
      act = () => {
        const verdict = verdicts[run.index] ?? 'phish';
        setLean(verdict);
        setDx((verdict === 'phish' ? -1 : 1) * threshold() * DEMO_LEAN);
      };
    }
    const id = window.setTimeout(act, delay);
    return () => window.clearTimeout(id);
  }, [demo, paused, leaving, over, run, lean, verdicts, demoSeed, advance, answer]);

  useGameKeys(!paused && !over && !demo, (key, e) => {
    if (key === 'p' || key === 'P') onRequestPause();
    else if (key === 'ArrowLeft') answer('phish');
    else if (key === 'ArrowRight') answer('legit');
    else if (key === 'Enter') {
      if ((e.target as HTMLElement | null)?.closest?.('button')) return;
      e.preventDefault();
      advance();
    }
  });

  const threshold = () => Math.min(140, Math.max(80, (cardRef.current?.offsetWidth ?? 320) * 0.3));

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (demo || !canAnswer || (e.pointerType === 'mouse' && e.button !== 0)) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* synthetic or already-released pointer: dragging still works without capture */
    }
    drag.current = { id: e.pointerId, x: e.clientX };
    setDragging(true);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag.current || drag.current.id !== e.pointerId) return;
    setDx(e.clientX - drag.current.x);
  };
  const endDrag = (e: React.PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    if (!drag.current || drag.current.id !== e.pointerId) return;
    const moved = e.clientX - drag.current.x;
    drag.current = null;
    setDragging(false);
    if (!cancelled && canAnswer && Math.abs(moved) >= threshold()) answer(moved < 0 ? 'phish' : 'legit');
    else setDx(0);
  };

  const strength = Math.min(1, Math.abs(dx) / threshold());
  const shownDx = demo && reducedMotion ? 0 : dx;
  let transform = `translateX(${shownDx}px)${reducedMotion ? '' : ` rotate(${shownDx / 20}deg)`}`;
  let opacity = 1;
  if (leaving) {
    opacity = 0;
    if (!reducedMotion) transform = `translateX(${leaving === 'phish' ? -130 : 130}%) rotate(${leaving === 'phish' ? -18 : 18}deg)`;
  }
  const transition = dragging
    ? 'none'
    : reducedMotion
      ? `opacity ${FADE_MS}ms ease-out`
      : `transform ${FLY_MS}ms ease-out, opacity ${FLY_MS}ms ease-out`;

  const answered = run.results.length;
  const roundNumber = Math.min(run.index + 1, run.round.length);

  return (
    <div
      className={`${ARCADE_GAME_ROOT_CLASS} arcade-box h-full min-h-0 w-full`}
      data-arcade-game={GAME_ID}
      data-state={over ? 'over' : 'playing'}
      data-score={run.score}
      data-phase={run.phase}
      data-demo={demo ? 'true' : undefined}
    >
      <div className="flex h-full w-full flex-col gap-4 short-box:gap-2">
      <div className="mx-auto flex w-full max-w-xl flex-col gap-2 wide-box:max-w-5xl">
        <div className="flex items-center justify-between gap-2 text-sm font-semibold text-[var(--arcade-muted)]">
          <span>
            Round <strong className="text-lg text-[var(--arcade-ink)]">{roundNumber}</strong>/{run.round.length}
          </span>
          <span className="flex items-center gap-1" aria-label={`Streak ${run.streak}`}>
            <Flame
              className="h-5 w-5"
              style={{ color: run.streak > 0 ? 'var(--arcade-warn)' : 'var(--arcade-muted)' }}
              fill={run.streak > 0 ? 'currentColor' : 'none'}
              aria-hidden="true"
            />
            <strong className="text-lg text-[var(--arcade-ink)]">{run.streak}</strong>
          </span>
          <span>
            Score <strong className="text-lg tabular-nums text-[var(--arcade-accent)]">{run.score}</strong>
          </span>
        </div>
        <ol className="flex gap-1 short-box:hidden" aria-label={`${answered} of ${run.round.length} answered`}>
          {run.round.map((s, i) => {
            const r = run.results[i];
            const Icon = r ? (r.correct ? Check : X) : null;
            return (
              <li
                key={s.id}
                aria-hidden="true"
                className={`flex h-4 flex-1 items-center justify-center rounded-full ${
                  r ? '' : i === run.index ? 'bg-[var(--arcade-accent)]' : 'bg-[var(--arcade-grid)]'
                }`}
                style={r ? { backgroundColor: r.correct ? 'var(--arcade-good)' : 'var(--arcade-bad)' } : undefined}
              >
                {Icon && <Icon className="h-3 w-3 text-[var(--arcade-on-status)]" strokeWidth={3} />}
              </li>
            );
          })}
        </ol>
      </div>

      {scenario && showReveal ? (
        <>
          <div className="mx-auto flex min-h-0 w-full flex-1 flex-col gap-3 overflow-y-auto overscroll-contain wide-box:grid wide-box:max-w-6xl wide-box:grid-cols-2 wide-box:gap-5 wide-box:overflow-hidden">
            <div className="mx-auto w-full max-w-xl shrink-0 transition-opacity duration-300 starting:opacity-0 wide-box:min-h-0 wide-box:overflow-y-auto">
              <CardShell scenario={scenario} number={run.index + 1} revealed bodyScroll={false} />
            </div>
            <div className="mx-auto w-full max-w-xl shrink-0 wide-box:min-h-0 wide-box:overflow-y-auto">
              <RevealPanel run={run} />
            </div>
          </div>
          <div className="flex items-center justify-center gap-3 pb-[max(0.25rem,env(safe-area-inset-bottom))]">
            <button
              ref={nextRef}
              type="button"
              onClick={demo ? undefined : advance}
              disabled={over}
              tabIndex={demo ? -1 : undefined}
              data-testid="pol-next"
              className={`arcade-btn-primary w-full max-w-md wide-box:w-auto wide-box:min-w-64 ${focusRing}`}
            >
              {isLastScenario(run) ? 'See results' : 'Next'}
              <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </button>
            {!coarse && (
              <kbd className="rounded border border-[var(--arcade-border)] px-1.5 py-0.5 font-mono text-xs text-[var(--arcade-muted)]">Enter</kbd>
            )}
          </div>
        </>
      ) : (
        scenario && (
          <div className="mx-auto grid min-h-0 w-full max-w-xl flex-1 grid-cols-2 grid-rows-[minmax(0,1fr)_auto_auto] gap-x-8 gap-y-3 pb-[max(0.25rem,env(safe-area-inset-bottom))] wide-box:max-w-5xl wide-box:grid-cols-[auto_minmax(0,1fr)_auto] wide-box:grid-rows-[minmax(0,1fr)] wide-box:gap-x-10 short-box:!gap-x-4">
            <div className="relative col-span-2 row-start-1 flex min-h-0 wide-box:col-span-1 wide-box:col-start-2">
              <span aria-hidden="true" className="arcade-paper absolute inset-x-6 -bottom-2 top-6 rounded-3xl opacity-35" />
              <span aria-hidden="true" className="arcade-paper absolute inset-x-3 -bottom-1 top-3 rounded-3xl opacity-60" />
              <div
                ref={cardRef}
                className={`relative flex min-h-0 w-full flex-1 select-none ${dragging ? 'arcade-surface cursor-grabbing' : demo ? '' : 'cursor-grab'}`}
                style={{ transform, opacity, transition, touchAction: 'pan-y' }}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={(e) => endDrag(e, false)}
                onPointerCancel={(e) => endDrag(e, true)}
                data-testid="pol-card"
              >
                <CardShell
                  key={scenario.id}
                  scenario={scenario}
                  number={run.index + 1}
                  revealed={false}
                  bodyScroll
                    demo={demo}
                  className="min-h-0 w-full flex-1 transition-opacity duration-300 starting:opacity-0"
                >
                  <Stamp verdict="legit" side="left" opacity={dx > 0 ? strength : 0} />
                  <Stamp verdict="phish" side="right" opacity={dx < 0 ? strength : 0} />
                </CardShell>
              </div>
            </div>
            <p className="col-span-2 row-start-2 text-center text-xs text-[var(--arcade-muted)] wide-box:hidden">
              {coarse ? 'Swipe left for phish, right for legit' : 'Drag the card, use the buttons, or press ← / →'}
            </p>
            <div className="row-start-3 justify-self-end wide-box:col-start-1 wide-box:row-start-1 wide-box:self-center">
              <ChoiceButton
                verdict="phish"
                onClick={() => !demo && answer('phish')}
                disabled={!canAnswer}
                showKey={!coarse}
                demo={demo}
                cued={lean === 'phish'}
              />
            </div>
            <div className="row-start-3 justify-self-start wide-box:col-start-3 wide-box:row-start-1 wide-box:self-center">
              <ChoiceButton
                verdict="legit"
                onClick={() => !demo && answer('legit')}
                disabled={!canAnswer}
                showKey={!coarse}
                demo={demo}
                cued={lean === 'legit'}
              />
            </div>
          </div>
        )
      )}
      </div>
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
    </div>
  );
}
