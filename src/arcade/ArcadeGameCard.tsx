import { Clock, Sparkles, Trophy } from 'lucide-react';
import { ARCADE_GAME_LABELS, type ArcadeGameId } from './catalog';
import { GameArt } from './GameArt';

export function ArcadeGameCard({
  game,
  featured,
  best,
  record,
  showRecord = false,
  onSelect,
  compact = false,
  variant = 'row',
}: {
  game: ArcadeGameId;
  featured?: boolean;
  best: number;
  /** Site record for this game. 0 means nobody has finished a scored run yet. */
  record?: number;
  showRecord?: boolean;
  onSelect: () => void;
  compact?: boolean;
  variant?: 'row' | 'tile';
}) {
  const label = ARCADE_GAME_LABELS[game];
  const tile = variant === 'tile';
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`arcade-card group relative flex w-full rounded-2xl border border-[var(--arcade-border)] bg-[var(--arcade-surface)] text-left transition-colors hover:border-[var(--arcade-accent)] hover:bg-[var(--arcade-surface-2)] ${
        tile
          ? 'h-full min-h-[8.75rem] flex-col gap-2 p-3 sm:min-h-[9.5rem] sm:gap-2.5 sm:p-4'
          : 'items-start gap-3 p-3.5 sm:p-4'
      }`}
      data-testid={`arcade-card-${game}`}
    >
      <GameArt game={game} className={tile ? 'h-14 w-full rounded-xl sm:h-20' : 'h-12 w-12 rounded-xl'} />
      <span className={`min-w-0 flex-1 ${tile ? 'flex flex-col gap-1.5' : ''}`}>
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-[var(--arcade-ink)]" translate="no">
            {label.title}
          </span>
          {featured && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--arcade-accent)] px-2 py-0.5 text-[11px] font-semibold text-[var(--arcade-on-accent)]">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              Featured
            </span>
          )}
        </span>
        {!compact && (
          <span
            className={`block text-sm leading-snug text-[var(--arcade-muted)] ${tile ? 'line-clamp-2' : 'mt-0.5'}`}
          >
            {label.blurb}
          </span>
        )}
        <span
          className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--arcade-muted)] ${tile ? 'mt-auto pt-1' : 'mt-1.5'}`}
        >
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            {label.minutes} min
          </span>
          {best > 0 && (
            <span className="inline-flex items-center gap-1">
              <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
              Your best <span translate="no">{best.toLocaleString()}</span>
            </span>
          )}
          {showRecord && (
            <span className="basis-full" data-testid={`arcade-record-${game}`}>
              Site record:{' '}
              <span translate="no">{record && record > 0 ? record.toLocaleString() : 'No\u00a0record\u00a0yet'}</span>
            </span>
          )}
        </span>
      </span>
    </button>
  );
}
