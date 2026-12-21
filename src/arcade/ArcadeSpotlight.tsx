import { Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { Clock, Pause, Play, Sparkles, Trophy } from 'lucide-react';
import { ARCADE_GAME_LABELS, type ArcadeGameId } from './catalog';
import { useArcadePalette } from './engine/palette';
import { worldStyle } from './engine/world';
import { GameArt } from './GameArt';
import type { ArcadeRecords } from './records';
import { ARCADE_REGISTRY } from './registry';

/** Smallest size a demo is laid out at before it is scaled into the stage, like a small laptop's play area. */
const DEMO_MIN = { width: 940, height: 560 } as const;
/** Phones: a smaller layout, so the demo's words stay readable. */
const DEMO_MIN_NARROW = { width: 620, height: 440 } as const;
/** Idle visitors see the next game after this long. */
const CYCLE_MS = 14_000;
/** Moving the pointer down the list should not load every game it passes over. */
const HOVER_MS = 140;
const noop = () => {};

/** Layout size and scale at which the demo fills the whole stage, whatever its shape. */
function useStageFit(ref: React.RefObject<HTMLDivElement | null>) {
  const [fit, setFit] = useState({ scale: 0, width: 0, height: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const { clientWidth: width, clientHeight: height } = el;
      const min = width < 520 ? DEMO_MIN_NARROW : DEMO_MIN;
      const scale = Math.min(1, width / min.width, height / min.height);
      setFit(scale > 0 ? { scale, width: width / scale, height: height / scale } : { scale: 0, width: 0, height: 0 });
    };
    measure();
    if (typeof ResizeObserver !== 'function') return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return fit;
}

/** The arcade picker: a game list beside a live, self-playing demo of the highlighted game. */
export default function ArcadeSpotlight({
  games,
  featured,
  bests,
  records,
  showRecords,
  onSelect,
}: {
  games: ArcadeGameId[];
  featured?: ArcadeGameId | '';
  bests: Record<string, number>;
  records: ArcadeRecords;
  showRecords: boolean;
  onSelect: (game: ArcadeGameId) => void;
}) {
  const reduce = Boolean(useReducedMotion());
  const [spot, setSpot] = useState<ArcadeGameId>(() => (featured && games.includes(featured) ? featured : games[0]));
  const [held, setHeld] = useState(false);
  const [stopped, setStopped] = useState(reduce);
  const [hidden, setHidden] = useState(false);
  const hoverTimer = useRef<number | undefined>(undefined);
  const stageRef = useRef<HTMLDivElement>(null);
  const fit = useStageFit(stageRef);
  const palette = useArcadePalette();
  const active = games.includes(spot) ? spot : games[0];

  useEffect(() => {
    const onVisibility = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    if (held || stopped || games.length < 2) return;
    const id = window.setTimeout(() => {
      setSpot(games[(games.indexOf(active) + 1) % games.length]);
    }, CYCLE_MS);
    return () => window.clearTimeout(id);
  }, [active, games, held, stopped]);

  useEffect(() => () => window.clearTimeout(hoverTimer.current), []);

  const preview = useCallback((id: ArcadeGameId, delay = HOVER_MS) => {
    window.clearTimeout(hoverTimer.current);
    hoverTimer.current = window.setTimeout(() => setSpot(id), delay);
  }, []);

  const label = ARCADE_GAME_LABELS[active];
  const { component: Game, edge } = ARCADE_REGISTRY[active];
  const record = records[active] ?? 0;
  const best = bests[active] ?? 0;

  return (
    <div
      className="grid min-h-0 flex-1 grid-rows-[auto_minmax(0,1fr)] gap-3 arcade-side:grid-cols-[minmax(15rem,19rem)_minmax(0,1fr)] arcade-side:grid-rows-1 arcade-side:gap-4"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      data-testid="arcade-spotlight"
    >
      <GameList
        games={games}
        active={active}
        featured={featured}
        bests={bests}
        onSelect={onSelect}
        onPreview={preview}
      />
      <section
        className="arcade-slab order-first flex min-h-0 flex-col overflow-hidden arcade-side:order-none"
        aria-label={`${label.title} preview`}
      >
        {/* Above the stage, never over it: the games keep their round and score in the top corners. */}
        <div
          className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--arcade-border)] px-3 py-2"
          data-testid="arcade-demo-bar"
        >
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--arcade-bad)] px-2.5 py-1 text-[11px] font-bold text-[var(--arcade-on-status)]">
            <span aria-hidden="true">●</span>
            {stopped ? 'Demo paused' : 'Demo playing'}
          </span>
          <button
            type="button"
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--arcade-border)] bg-[var(--arcade-surface)] px-3 text-xs font-semibold text-[var(--arcade-ink)] hover:border-[var(--arcade-accent)]"
            onClick={() => setStopped((s) => !s)}
            aria-pressed={stopped}
            data-testid="arcade-demo-toggle"
          >
            {stopped ? <Play className="h-3.5 w-3.5" aria-hidden="true" /> : <Pause className="h-3.5 w-3.5" aria-hidden="true" />}
            {stopped ? 'Play demo' : 'Pause demo'}
          </button>
        </div>
        <div
          ref={stageRef}
          className="relative h-[clamp(11rem,34dvh,17rem)] shrink-0 overflow-hidden border-b border-[var(--arcade-border)] arcade-world arcade-side:h-auto arcade-side:min-h-0 arcade-side:flex-1"
          style={worldStyle(active, palette)}
          data-testid="arcade-spotlight-stage"
          data-game={active}
        >
          {fit.scale > 0 && (
            <div
              inert
              aria-hidden="true"
              className={`pointer-events-none absolute left-0 top-0 origin-top-left select-none ${edge ? '' : 'p-5'}`}
              style={{
                width: fit.width,
                height: fit.height,
                transform: `scale(${fit.scale})`,
              }}
            >
              <Suspense fallback={null}>
                <Game
                  key={active}
                  demo
                  paused={stopped || hidden}
                  reducedMotion={reduce}
                  onFinish={noop}
                  onRequestPause={noop}
                />
              </Suspense>
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-end gap-3 px-4 py-3 sm:px-5 sm:py-4">
          <div className="min-w-0 flex-1">
            <h3 className="text-lg font-bold sm:text-xl" translate="no">
              {label.title}
            </h3>
            <p className="text-sm text-[var(--arcade-muted)]">{label.blurb}</p>
            <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-[var(--arcade-muted)]">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                {label.minutes} min
              </span>
              {best > 0 && (
                <span>
                  Your best <span translate="no">{best.toLocaleString()}</span>
                </span>
              )}
              {showRecords && (
                <span data-testid="arcade-spotlight-record">
                  Site record{' '}
                  <span translate="no">{record > 0 ? record.toLocaleString() : 'none yet'}</span>
                </span>
              )}
            </p>
          </div>
          <button
            type="button"
            className="arcade-btn-primary"
            onClick={() => onSelect(active)}
            data-testid="arcade-spotlight-play"
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            Play now
          </button>
        </div>
      </section>
    </div>
  );
}

function GameList({
  games,
  active,
  featured,
  bests,
  onSelect,
  onPreview,
}: {
  games: ArcadeGameId[];
  active: ArcadeGameId;
  featured?: ArcadeGameId | '';
  bests: Record<string, number>;
  onSelect: (game: ArcadeGameId) => void;
  onPreview: (game: ArcadeGameId, delay?: number) => void;
}) {
  return (
    <ul className="min-h-0 space-y-1.5 overflow-y-auto overscroll-contain pe-1" aria-label="Games">
      {games.map((id) => {
        const on = id === active;
        return (
          <li key={id}>
            <button
              type="button"
              className={`group flex w-full items-center gap-3 rounded-2xl border p-2 text-start transition-colors ${
                on
                  ? 'border-[var(--arcade-accent)] bg-[var(--arcade-accent-soft)]'
                  : 'border-[var(--arcade-border)] bg-[var(--arcade-surface)] hover:border-[var(--arcade-accent)]'
              }`}
              onClick={() => onSelect(id)}
              onMouseEnter={() => onPreview(id)}
              onFocus={() => onPreview(id, 0)}
              aria-current={on ? 'true' : undefined}
              data-testid={`arcade-card-${id}`}
            >
              <GameArt game={id} className="h-11 w-11 rounded-xl" />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5">
                  <span className="truncate text-sm font-semibold text-[var(--arcade-ink)]" translate="no">
                    {ARCADE_GAME_LABELS[id].title}
                  </span>
                  {featured === id && (
                    <Sparkles className="h-3.5 w-3.5 shrink-0 text-[var(--arcade-accent)]" aria-label="Featured" />
                  )}
                </span>
                <span className="flex gap-2 text-[11px] text-[var(--arcade-muted)]">
                  <span>{ARCADE_GAME_LABELS[id].minutes} min</span>
                  {(bests[id] ?? 0) > 0 && (
                    <span className="inline-flex items-center gap-0.5">
                      <Trophy className="h-3 w-3" aria-hidden="true" />
                      <span translate="no">{bests[id].toLocaleString()}</span>
                    </span>
                  )}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
