import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { CircleCheck, Siren } from 'lucide-react';
import { useCoarsePointer, useGameKeys } from '../../engine/input';
import { useGameLoop } from '../../engine/useGameLoop';
import { ARCADE_DEMO_RESTART_MS, ARCADE_GAME_ROOT_CLASS, type ArcadeGameProps } from '../../types';
import {
  comboMultiplier,
  createShift,
  demoPick,
  demoTarget,
  FALSE_PAGE_PENALTY,
  formatClock,
  formatScore,
  OUTAGE_BURN,
  resolveTile,
  stepShift,
  type ShiftEvent,
  type ShiftState,
  type Tile,
} from './logic';

const COLS = 3;
const POPUP_MS = 950;
/** A keyboard resolve must not be repeated by the button's own synthetic click. */
const KEY_DEDUPE_MS = 600;
const LOW_BUDGET = 50;
const CRITICAL_BUDGET = 25;

type Tone = 'good' | 'warn' | 'bad';

interface Popup {
  id: number;
  tile: number;
  text: string;
  tone: Tone;
}

const TONE_TEXT: Record<Tone, string> = {
  good: 'text-[var(--arcade-good)]',
  warn: 'text-[var(--arcade-warn)]',
  bad: 'text-[var(--arcade-bad)]',
};
const TONE_FILL: Record<Tone, string> = {
  good: 'bg-[var(--arcade-good)]',
  warn: 'bg-[var(--arcade-warn)]',
  bad: 'bg-[var(--arcade-bad)]',
};

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

function Sparkline({ samples }: { samples: number[] }) {
  const last = samples.length - 1;
  const points = samples.map((v, i) => `${((i / last) * 100).toFixed(1)},${(29 - v * 27).toFixed(1)}`).join(' ');
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className="block h-full w-full" aria-hidden="true">
      <polygon points={`0,30 ${points} 100,30`} fill="currentColor" opacity={0.14} />
      <polyline
        points={points}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.75}
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

function PopupBadge({ popup, reducedMotion }: { popup: Popup; reducedMotion: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (reducedMotion) return;
    const anim = ref.current?.animate?.(
      [
        { transform: 'translate(-50%, 6px)', opacity: 0 },
        { transform: 'translate(-50%, -4px)', opacity: 1, offset: 0.18 },
        { transform: 'translate(-50%, -22px)', opacity: 0 },
      ],
      { duration: POPUP_MS, easing: 'ease-out', fill: 'forwards' }
    );
    return () => anim?.cancel();
  }, [reducedMotion]);
  return (
    <span
      ref={ref}
      className={`pointer-events-none absolute left-1/2 top-1/3 z-10 whitespace-nowrap rounded-full px-3 py-1 text-xs font-extrabold text-[var(--arcade-on-status)] shadow-md sm:text-sm ${TONE_FILL[popup.tone]}`}
      style={{ transform: 'translateX(-50%)' }}
      aria-hidden="true"
    >
      {popup.text}
    </span>
  );
}

/** Error budget as a half-circle gauge: it empties from green to red. */
function BudgetGauge({ value, tone }: { value: number; tone: Tone }) {
  const arc = 'M 14 92 A 78 78 0 0 1 170 92';
  const [from, to] = { good: ['#2bd48f', '#a3e635'], warn: ['#f59e0b', '#fde047'], bad: ['#e11d48', '#fb7185'] }[tone];
  return (
    <div
      role="meter"
      aria-label="Error budget"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
      aria-valuetext={`${value}%`}
      className="relative w-44 shrink-0 wide-box:w-full wide-box:max-w-64 short-box:max-w-40"
    >
      <svg viewBox="0 0 184 104" className="block w-full" aria-hidden="true">
        <defs>
          <linearGradient id="oncall-budget" x1="0" x2="1">
            <stop offset="0" stopColor={from} />
            <stop offset="1" stopColor={to} />
          </linearGradient>
        </defs>
        <g fill="none" strokeWidth={17} strokeLinecap="round">
          <path d={arc} stroke="rgb(0 0 0 / 0.3)" transform="translate(0 3)" />
          <path d={arc} className="stroke-[var(--arcade-surface-2)]" />
          {value > 0 && <path d={arc} pathLength={100} strokeDasharray={`${value} 200`} stroke="url(#oncall-budget)" />}
          {value > 8 && (
            <path d="M 14 88 A 78 78 0 0 1 170 88" pathLength={100} strokeDasharray={`${value - 3} 200`} stroke="rgb(255 255 255 / 0.4)" strokeWidth={3} />
          )}
        </g>
      </svg>
      <div className="absolute inset-x-0 bottom-0 text-center">
        <div className="text-3xl font-extrabold leading-none tabular-nums text-[var(--arcade-ink)] wide-box:text-4xl short-box:text-2xl">{value}%</div>
        <div className="truncate text-xs font-semibold text-[var(--arcade-muted)]">Error budget</div>
      </div>
    </div>
  );
}

function Fact({ label, value, className = '' }: { label: string; value: ReactNode; className?: string }) {
  return (
    <div className="arcade-slab flex min-w-0 flex-1 flex-col items-center justify-center px-2 py-1.5 sm:px-4" role="group" aria-label={label}>
      <span className="text-[11px] font-semibold text-[var(--arcade-muted)] sm:text-xs">{label}</span>
      <span className={`flex items-center gap-1.5 text-lg font-bold leading-tight tabular-nums sm:text-2xl ${className}`}>{value}</span>
    </div>
  );
}

function ServiceTile({
  tile,
  index,
  focused,
  showKey,
  aimed,
  reducedMotion,
  popups,
  buttonRef,
  onPress,
  onKeyboardClick,
  onFocus,
}: {
  tile: Tile;
  index: number;
  focused: boolean;
  showKey: boolean;
  /** Demo autopilot is about to resolve this tile. */
  aimed: boolean;
  reducedMotion: boolean;
  popups: Popup[];
  buttonRef: (el: HTMLButtonElement | null) => void;
  onPress: (index: number) => void;
  onKeyboardClick: (index: number) => void;
  onFocus: (index: number) => void;
}) {
  const inc = tile.incident;
  const firing = inc !== null;
  const leftPct = inc ? Math.max(0, 100 - (inc.age / inc.life) * 100) : 0;
  return (
    <button
      ref={buttonRef}
      type="button"
      tabIndex={focused ? 0 : -1}
      data-tile={index}
      data-firing={firing ? 'true' : 'false'}
      className={`arcade-slab @container relative flex min-h-11 min-w-0 flex-col justify-between gap-1 overflow-hidden p-2.5 text-start sm:p-4 short-box:gap-0.5 short-box:p-2 ${
        firing ? 'arcade-hot' : 'text-[var(--arcade-ink)]'
      } ${aimed ? 'outline outline-2 outline-offset-2 outline-[var(--arcade-accent)]' : ''}`}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        onPress(index);
      }}
      onClick={(e) => {
        // Pointer presses already resolved on pointerdown; detail 0 is Enter or assistive tech.
        if (e.detail === 0) onKeyboardClick(index);
      }}
      onFocus={() => onFocus(index)}
    >
      <span className="flex w-full items-start justify-between gap-1">
        <span translate="no" className="min-w-0 truncate text-xs font-bold @min-[9rem]:text-base">
          {tile.service}
        </span>
        {showKey && (
          <kbd
            aria-hidden="true"
            className={`shrink-0 rounded-md px-1.5 text-xs font-bold leading-5 ${firing ? 'bg-white text-[#9f0f26]' : 'bg-[var(--arcade-surface-2)] text-[var(--arcade-muted)]'}`}
          >
            {index + 1}
          </kbd>
        )}
      </span>
      <span className={`block min-h-0 w-full flex-1 short-box:hidden ${firing ? '' : TONE_TEXT.good}`}>
        <Sparkline samples={tile.samples} />
      </span>
      <span className={`flex min-w-0 items-center gap-1.5 ${firing ? '' : TONE_TEXT.good}`}>
        {firing ? (
          <Siren className="h-4 w-4 shrink-0 @min-[9rem]:h-5 @min-[9rem]:w-5" aria-hidden="true" />
        ) : (
          <CircleCheck className="h-4 w-4 shrink-0 @min-[9rem]:h-5 @min-[9rem]:w-5" aria-hidden="true" />
        )}
        <span translate="no" className="min-w-0 text-xs font-bold leading-tight @min-[9rem]:text-base">
          {firing ? inc.type : 'OK'}
        </span>
        <span className="sr-only">{firing ? ', firing. Resolve' : ', healthy'}</span>
      </span>
      <span className={`h-1.5 w-full overflow-hidden rounded-full ${firing ? 'bg-white/30' : ''}`}>
        {firing && <span className="block h-full rounded-full bg-white" style={{ width: `${leftPct}%` }} />}
      </span>
      {popups.map((p) => (
        <PopupBadge key={p.id} popup={p} reducedMotion={reducedMotion} />
      ))}
    </button>
  );
}

export default function OncallHero({ paused, reducedMotion, onFinish, onRequestPause, demo = false }: ArcadeGameProps) {
  const coarse = useCoarsePointer();
  const [initial] = useState(() => createShift({ reducedMotion }));
  const stateRef = useRef<ShiftState>(initial);
  const [view, setView] = useState<ShiftState>(initial);
  const [focusIdx, setFocusIdx] = useState(0);
  const [popups, setPopups] = useState<Popup[]>([]);
  const [announce, setAnnounce] = useState('');
  const tileRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const finished = useRef(false);
  const keyResolvedAt = useRef(-Infinity);
  const popupId = useRef(0);
  const timers = useRef(new Set<number>());
  const sinceDemoFix = useRef(0);

  const over = view.over;
  const active = !paused && !over;
  const activeRef = useRef(active);
  activeRef.current = active;

  useEffect(() => {
    const pending = timers.current;
    return () => {
      pending.forEach((t) => window.clearTimeout(t));
      pending.clear();
    };
  }, []);

  const addPopup = useCallback((tile: number, text: string, tone: Tone) => {
    popupId.current += 1;
    const id = popupId.current;
    setPopups((list) => [...list.slice(-8), { id, tile, text, tone }]);
    const timer = window.setTimeout(() => {
      timers.current.delete(timer);
      setPopups((list) => list.filter((p) => p.id !== id));
    }, POPUP_MS);
    timers.current.add(timer);
  }, []);

  const resolve = useCallback(
    (index: number) => {
      if (!activeRef.current) return;
      const { state, outcome } = resolveTile(stateRef.current, index);
      if (outcome.kind === 'ignored') return;
      stateRef.current = state;
      setView(state);
      const service = state.tiles[index].service;
      if (outcome.kind === 'resolved') {
        addPopup(index, `Resolved +${outcome.points}`, 'good');
        setAnnounce(`${service} resolved, plus ${outcome.points}`);
      } else {
        addPopup(index, `False page −${FALSE_PAGE_PENALTY}`, 'warn');
        setAnnounce(`False page on ${service}, minus ${FALSE_PAGE_PENALTY}`);
      }
    },
    [addPopup]
  );

  const onEvents = (s: ShiftState, events: ShiftEvent[]) => {
    const firing: string[] = [];
    const down: string[] = [];
    for (const e of events) {
      const service = s.tiles[e.tile].service;
      if (e.kind === 'spawn') firing.push(service);
      else {
        down.push(service);
        addPopup(e.tile, `Outage −${OUTAGE_BURN}%`, 'bad');
      }
    }
    const parts = [firing.length ? `${firing.join(', ')} firing` : '', down.length ? `${down.join(', ')} outage` : ''];
    setAnnounce(parts.filter(Boolean).join('. '));
  };

  useGameLoop(active, {
    update: (dt) => {
      const next = stepShift(stateRef.current, dt);
      stateRef.current = next;
      if (next.events.length) onEvents(next, next.events);
      if (demo) {
        sinceDemoFix.current += dt;
        const pick = demoPick(next, sinceDemoFix.current);
        if (pick !== null) {
          sinceDemoFix.current = 0;
          resolve(pick);
        }
        return;
      }
      if (next.over && !finished.current) {
        finished.current = true;
        onFinish(next.score);
      }
    },
    render: () => setView(stateRef.current),
  });

  useEffect(() => {
    if (!demo || !over || paused) return;
    const t = window.setTimeout(() => {
      const fresh = createShift({ reducedMotion });
      stateRef.current = fresh;
      sinceDemoFix.current = 0;
      setView(fresh);
      setPopups([]);
    }, ARCADE_DEMO_RESTART_MS);
    return () => window.clearTimeout(t);
  }, [demo, over, paused, reducedMotion]);

  const focusTile = (index: number) => {
    setFocusIdx(index);
    tileRefs.current[index]?.focus();
  };

  useGameKeys(active && !demo, (key, e) => {
    if (key === 'p' || key === 'P') {
      onRequestPause();
      return;
    }
    if (/^[1-9]$/.test(key)) {
      resolve(Number(key) - 1);
      return;
    }
    const focused = tileRefs.current.findIndex((el) => el !== null && el === document.activeElement);
    const move = ARROWS[key];
    if (move) {
      if (focused < 0) {
        focusTile(focusIdx);
        return;
      }
      const col = Math.min(COLS - 1, Math.max(0, (focused % COLS) + move[0]));
      const row = Math.min(COLS - 1, Math.max(0, Math.floor(focused / COLS) + move[1]));
      focusTile(row * COLS + col);
      return;
    }
    if ((key === 'Enter' || key === ' ') && focused >= 0) {
      e.preventDefault();
      keyResolvedAt.current = performance.now();
      resolve(focused);
    }
  });

  const onKeyboardClick = useCallback(
    (index: number) => {
      if (demo || performance.now() - keyResolvedAt.current < KEY_DEDUPE_MS) return;
      resolve(index);
    },
    [demo, resolve]
  );
  const aimedTile = demo && !over ? demoTarget(view) : null;

  const budget = Math.ceil(view.budget);
  const budgetTone: Tone = view.budget > LOW_BUDGET ? 'good' : view.budget > CRITICAL_BUDGET ? 'warn' : 'bad';
  const clock = formatClock(view.timeLeft);
  const hurry = view.timeLeft <= 10_000;
  const multiplier = comboMultiplier(view.combo);

  return (
    <div
      className={`${ARCADE_GAME_ROOT_CLASS} arcade-box h-full min-h-0 w-full`}
      data-arcade-game="oncall-hero"
      data-state={over ? 'over' : 'playing'}
      data-score={view.score}
      data-demo={demo ? 'true' : undefined}
    >
      <div className="mx-auto flex h-full w-full max-w-[1500px] flex-col gap-3 wide-box:flex-row wide-box:gap-6">
      <div className="flex shrink-0 items-center gap-3 wide-box:w-[26%] wide-box:min-w-44 wide-box:flex-col wide-box:justify-center wide-box:gap-5 short-box:gap-2">
        <BudgetGauge value={budget} tone={budgetTone} />
        <div className="flex min-w-0 flex-1 flex-col gap-2 wide-box:w-full wide-box:flex-none wide-box:flex-row">
          <Fact label="Time left" value={clock} className={hurry ? TONE_TEXT.bad : 'text-[var(--arcade-ink)]'} />
          <Fact
            label="Score"
            className="text-[var(--arcade-accent)]"
            value={
              <>
                {formatScore(view.score)}
                {view.combo > 1 && (
                  <span className="rounded-full bg-[var(--arcade-accent)] px-1.5 text-xs font-bold leading-5 text-[var(--arcade-on-accent)]">×{multiplier}</span>
                )}
              </>
            }
          />
        </div>
      </div>

      <div
        role="group"
        aria-label="Service dashboard: resolve firing services, leave healthy ones alone"
        className="arcade-surface grid min-h-0 min-w-0 w-full flex-1 grid-cols-3 grid-rows-[repeat(3,minmax(2.75rem,1fr))] gap-2 pb-[max(0.25rem,env(safe-area-inset-bottom))] sm:gap-3"
      >
        {view.tiles.map((tile, i) => (
          <ServiceTile
            key={tile.service}
            tile={tile}
            index={i}
            focused={!demo && i === focusIdx}
            showKey={!coarse && !demo}
            aimed={i === aimedTile}
            reducedMotion={reducedMotion}
            popups={popups.filter((p) => p.tile === i)}
            buttonRef={(el) => {
              tileRefs.current[i] = el;
            }}
            onPress={(index) => {
              if (demo) return;
              setFocusIdx(index);
              resolve(index);
            }}
            onKeyboardClick={onKeyboardClick}
            onFocus={setFocusIdx}
          />
        ))}
      </div>
      </div>

      <p className="sr-only" aria-live={demo ? 'off' : 'polite'}>
        {announce}
      </p>
    </div>
  );
}
