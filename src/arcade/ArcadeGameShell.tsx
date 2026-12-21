import { Component, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, CircleHelp, Loader2, Pause, Play, RotateCcw, Share2, Trophy, X } from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import { ARCADE_GAME_LABELS, type ArcadeGameId } from './catalog';
import { useCoarsePointer } from './engine/input';
import { hasSeenTour, markPlayed, markTourSeen, readBest, recordScore } from './engine/scores';
import ArcadeWalkthrough from './ArcadeWalkthrough';
import { useArcadePalette } from './engine/palette';
import { worldStyle } from './engine/world';
import { GameArt } from './GameArt';
import { HOW_TO_PLAY } from './howToPlay';
import { ARCADE_REGISTRY } from './registry';
import type { ArcadeEvent, ArcadeFinishExtra } from './types';
import { matchedSiteRecord } from './records';


type Phase = 'intro' | 'playing' | 'over';

class GameErrorBoundary extends Component<{ onRetry: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-sm text-[var(--arcade-ink)]">This game couldn’t load. Check your connection and try again.</p>
        <button
          type="button"
          className="arcade-btn-primary"
          onClick={() => {
            this.setState({ failed: false });
            this.props.onRetry();
          }}
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          Retry
        </button>
      </div>
    );
  }
}

export default function ArcadeGameShell({
  game,
  onBack,
  onClose,
  onEvent,
  escapeRef,
  siteRecord = null,
}: {
  game: ArcadeGameId;
  /** Back to the game picker; absent when only one game is enabled. */
  onBack?: () => void;
  onClose: () => void;
  onEvent?: (event: ArcadeEvent) => void;
  /** The launcher routes Escape here first: return true if the shell used it. */
  escapeRef: React.MutableRefObject<(() => boolean) | null>;
  /** Published site record, or null when records are hidden. 0 means no record yet. */
  siteRecord?: number | null;
}) {
  const entry = ARCADE_REGISTRY[game];
  const label = ARCADE_GAME_LABELS[game];
  const how = HOW_TO_PLAY[game];
  const GameComponent = entry.component;
  const reducedMotion = Boolean(useReducedMotion());
  const coarse = useCoarsePointer();
  const palette = useArcadePalette();

  const [phase, setPhase] = useState<Phase>('intro');
  const [paused, setPaused] = useState(false);
  const [runId, setRunId] = useState(0);
  const [best, setBest] = useState(() => readBest(game));
  const [result, setResult] = useState<{ score: number; isNewBest: boolean; share?: string } | null>(null);
  const [copy, setCopy] = useState<'idle' | 'copied' | 'failed'>('idle');
  const copyTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(copyTimer.current), []);
  // 'intro': first-run walkthrough before Play; 'help': opened from the header mid-game.
  const [tour, setTour] = useState<'none' | 'intro' | 'help'>(() => (hasSeenTour(game) ? 'none' : 'intro'));
  const startedAt = useRef(0);
  const primaryRef = useRef<HTMLButtonElement>(null);

  const start = useCallback(() => {
    setResult(null);
    setPaused(false);
    setRunId((n) => n + 1);
    setPhase('playing');
    startedAt.current = Date.now();
    onEvent?.({ type: 'start', game, ...markPlayed(game) });
  }, [game, onEvent]);

  const finish = useCallback(
    (score: number, extra?: ArcadeFinishExtra) => {
      const saved = recordScore(game, score);
      setBest(saved.best);
      setCopy('idle');
      setResult({
        score: Math.max(0, Math.floor(score) || 0),
        isNewBest: saved.isNewBest && score > 0,
        share: extra?.share,
      });
      setPhase('over');
      onEvent?.({
        type: 'finish',
        game,
        seconds: Math.round((Date.now() - startedAt.current) / 1000),
        score: Math.max(0, Math.floor(score) || 0),
      });
    },
    [game, onEvent]
  );

  // Auto-pause when the visitor leaves: a hidden tab or a blurred window.
  useEffect(() => {
    if (phase !== 'playing') return;
    const pause = () => setPaused(true);
    const onVisibility = () => document.hidden && pause();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', pause);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', pause);
    };
  }, [phase]);

  useEffect(() => {
    escapeRef.current = () => {
      if (tour === 'help') {
        setTour('none');
        return true;
      }
      if (phase === 'playing' && !paused) {
        setPaused(true);
        return true;
      }
      return false;
    };
    return () => {
      escapeRef.current = null;
    };
  }, [escapeRef, phase, paused, tour]);

  useEffect(() => {
    if (tour === 'none' && (phase !== 'playing' || paused)) primaryRef.current?.focus({ preventScroll: true });
  }, [phase, paused, tour]);

  const finishTour = () => {
    markTourSeen(game);
    setTour('none');
  };
  const openHelp = () => {
    if (phase === 'intro') {
      setTour('intro');
      return;
    }
    if (phase === 'playing') setPaused(true);
    setTour('help');
  };

  return (
    <div className="arcade-world flex h-full min-h-0 flex-col" style={worldStyle(game, palette)} data-arcade-shell={game} data-phase={phase} data-paused={paused}>
      <header className="relative z-10 flex shrink-0 items-center gap-2 px-2 py-2 sm:px-4 [@media(max-height:480px)]:py-1">
        {onBack && (
          <button type="button" className="arcade-btn-icon" onClick={onBack} aria-label="Back to all games">
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
        <GameArt game={game} className="h-10 w-10 rounded-xl max-[359px]:hidden" />
        <div className="min-w-0 flex-1">
          <h2 id="arcade-game-title" className="truncate text-sm font-bold text-[var(--arcade-ink)] sm:text-base" translate="no">
            {label.title}
          </h2>
          <p className="truncate text-[11px] leading-snug text-[var(--arcade-muted)] sm:text-xs">
            Your best <span translate="no">{best.toLocaleString()}</span>
            {siteRecord !== null && (
              <>
                <span className="hidden sm:inline">{' · '}</span>
                <span className={`hidden truncate sm:inline ${siteRecord > 0 ? 'min-[360px]:block' : ''}`}>
                  Site record:{' '}
                  <span translate="no">{siteRecord > 0 ? siteRecord.toLocaleString() : 'No record yet'}</span>
                </span>
              </>
            )}
          </p>
        </div>
        {tour === 'none' && (
          <button type="button" className="arcade-btn-icon" onClick={openHelp} aria-label="How to play" data-testid="arcade-help">
            <CircleHelp className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
        {phase === 'playing' && (
          <button
            type="button"
            className="arcade-btn-icon"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? 'Resume game' : 'Pause game'}
            data-testid="arcade-pause"
          >
            {paused ? <Play className="h-5 w-5" aria-hidden="true" /> : <Pause className="h-5 w-5" aria-hidden="true" />}
          </button>
        )}
        <button type="button" className="arcade-btn-icon" onClick={onClose} aria-label="Close arcade" data-testid="arcade-close">
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </header>

      <div className={`relative min-h-0 flex-1 ${entry.edge && phase !== 'intro' ? '' : 'p-2 sm:p-4'}`}>
        {phase !== 'intro' && (
          <GameErrorBoundary onRetry={() => setRunId((n) => n + 1)}>
            <Suspense
              fallback={
                <div className="flex h-full items-center justify-center gap-2 text-sm text-[var(--arcade-muted)]" role="status">
                  <Loader2 className={`h-5 w-5 ${reducedMotion ? '' : 'animate-spin'}`} aria-hidden="true" />
                  Loading game…
                </div>
              }
            >
              <GameComponent
                key={runId}
                paused={paused || phase === 'over'}
                reducedMotion={reducedMotion}
                onFinish={finish}
                onRequestPause={() => setPaused(true)}
              />
            </Suspense>
          </GameErrorBoundary>
        )}

        {phase === 'intro' && tour === 'intro' && (
          <div className="flex h-full justify-center overflow-y-auto py-1">
            <div className="my-auto w-full max-w-lg">
              <ArcadeWalkthrough
                title={label.title}
                how={how}
                coarse={coarse}
                reducedMotion={reducedMotion}
                finishLabel="Play"
                onFinish={() => {
                  finishTour();
                  start();
                }}
                onSkip={finishTour}
              />
            </div>
          </div>
        )}

        {phase === 'intro' && tour !== 'intro' && (
          <div className="flex h-full justify-center overflow-y-auto py-1">
            <div className="my-auto w-full max-w-md arcade-sheet max-h-full overflow-y-auto p-5 text-center sm:p-7">
              <GameArt game={game} className="mb-4 h-32 w-full rounded-2xl sm:h-40 [@media(max-height:480px)]:h-20" />
              <p className="text-base font-semibold text-[var(--arcade-ink)]">{how.goal}</p>
              <ul className="mt-4 space-y-1.5 text-left text-sm">
                {(coarse ? how.touch.map((t) => ({ id: t.action, keys: [] as string[], action: t.action })) : how.keyboard.map((k) => ({ id: k.action, keys: k.keys, action: k.action })))
                  .slice(0, 3)
                  .map((row) => (
                    <li key={row.id} className="flex items-center gap-2.5 rounded-lg bg-[var(--arcade-surface-2)] px-3 py-2 text-[var(--arcade-ink)]">
                      {row.keys.length > 0 && (
                        <span className="flex shrink-0 gap-1" translate="no">
                          {row.keys.map((key) => (
                            <kbd
                              key={key}
                              className="inline-flex h-7 min-w-7 items-center justify-center rounded-md border border-[var(--arcade-border)] border-b-2 bg-[var(--arcade-surface)] px-1.5 font-mono text-xs font-bold"
                            >
                              {key}
                            </kbd>
                          ))}
                        </span>
                      )}
                      <span>{row.action}</span>
                    </li>
                  ))}
              </ul>
              <button ref={primaryRef} type="button" className="arcade-btn-primary mt-5 w-full" onClick={start} data-testid="arcade-start">
                <Play className="h-4 w-4" aria-hidden="true" />
                Play
              </button>
              <button type="button" className="arcade-btn-ghost mt-2 w-full" onClick={() => setTour('intro')} data-testid="arcade-howto">
                <CircleHelp className="h-4 w-4" aria-hidden="true" />
                How to play
              </button>
            </div>
          </div>
        )}

        {phase === 'playing' && paused && tour !== 'help' && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-[color-mix(in_srgb,var(--arcade-bg)_62%,transparent)] p-4 backdrop-blur-md">
            <div className="w-full max-w-xs arcade-sheet max-h-full overflow-y-auto p-5 text-center" role="dialog" aria-label="Paused">
              <p className="font-mono text-lg font-bold tracking-widest text-[var(--arcade-ink)]">PAUSED</p>
              <button ref={primaryRef} type="button" className="arcade-btn-primary mt-4 w-full" onClick={() => setPaused(false)} data-testid="arcade-resume">
                <Play className="h-4 w-4" aria-hidden="true" />
                Resume
              </button>
              <button type="button" className="arcade-btn-ghost mt-2 w-full" onClick={start}>
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Restart
              </button>
            </div>
          </div>
        )}

        {phase === 'over' && result && tour !== 'help' && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-[color-mix(in_srgb,var(--arcade-bg)_62%,transparent)] p-4 backdrop-blur-md">
            <div
              className="w-full max-w-xs arcade-sheet max-h-full overflow-y-auto p-5 text-center"
              role="dialog"
              aria-labelledby="arcade-over-title"
              data-testid="arcade-over"
            >
              <GameArt game={game} className="mx-auto mb-3 h-20 w-20 rounded-3xl [@media(max-height:480px)]:hidden" />
              <p id="arcade-over-title" className="font-mono text-sm uppercase tracking-widest text-[var(--arcade-muted)]">
                Game over
              </p>
              <p className="mt-1 font-mono text-4xl font-black text-[var(--arcade-ink)]" data-testid="arcade-final-score" translate="no">
                {result.score.toLocaleString()}
              </p>
              <p aria-live="polite" className="mt-2 flex items-center justify-center gap-1.5 text-sm text-[var(--arcade-muted)]">
                {result.isNewBest ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--arcade-warn)] px-2.5 py-0.5 font-semibold text-[var(--arcade-on-status)]">
                    <Trophy className="h-4 w-4" aria-hidden="true" />
                    New personal best!
                  </span>
                ) : (
                  <>
                    Your best <span translate="no">{best.toLocaleString()}</span>
                  </>
                )}
              </p>
              {siteRecord !== null && (
                <p className="mt-1 font-mono text-xs text-[var(--arcade-muted)]" data-testid="arcade-site-record">
                  {matchedSiteRecord(best, siteRecord)
                    ? 'You matched the site record'
                    : siteRecord > 0
                      ? `Site record ${siteRecord.toLocaleString()}`
                      : 'No site record yet'}
                </p>
              )}
              <button ref={primaryRef} type="button" className="arcade-btn-primary mt-5 w-full" onClick={start} data-testid="arcade-again">
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Play again
              </button>
              {result.share && (
                <button
                  type="button"
                  className="arcade-btn-ghost mt-2 w-full"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(result.share ?? '');
                      setCopy('copied');
                    } catch {
                      setCopy('failed');
                    }
                    window.clearTimeout(copyTimer.current);
                    copyTimer.current = window.setTimeout(() => setCopy('idle'), 2000);
                  }}
                  data-testid="arcade-share"
                >
                  <Share2 className="h-4 w-4" aria-hidden="true" />
                  <span aria-live="polite">
                    {copy === 'copied' ? 'Copied' : copy === 'failed' ? 'Copy failed' : 'Share result'}
                  </span>
                </button>
              )}
              {onBack && (
                <button type="button" className="arcade-btn-ghost mt-2 w-full" onClick={onBack}>
                  More games
                </button>
              )}
            </div>
          </div>
        )}

        {tour === 'help' && (
          <div className="absolute inset-0 z-20 flex justify-center overflow-y-auto bg-[color-mix(in_srgb,var(--arcade-bg)_82%,transparent)] p-2 backdrop-blur-sm sm:p-4">
            <div className="my-auto w-full max-w-lg">
              <ArcadeWalkthrough
                title={label.title}
                how={how}
                coarse={coarse}
                reducedMotion={reducedMotion}
                finishLabel={phase === 'playing' ? 'Back to game' : 'Close'}
                onFinish={() => setTour('none')}
                onSkip={() => setTour('none')}
                skipLabel="Close"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
