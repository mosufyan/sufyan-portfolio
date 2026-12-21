import { useCallback, useEffect, useRef, useState } from 'react';
import { Gamepad2, X } from 'lucide-react';
import { useFocusTrap } from '../hooks/useFocusTrap';
import type { ArcadeGameId } from './catalog';
import './engine/input'; // watches for the first touch, before a game opens
import ArcadeGameShell from './ArcadeGameShell';
import ArcadeSpotlight from './ArcadeSpotlight';
import type { ArcadeEvent } from './types';
import { readBest } from './engine/scores';
import { useArcadeRecords } from './useArcadeRecords';
import type { ArcadeRecords } from './records';

export interface ArcadeLauncherProps {
  open: boolean;
  /** Playable games, featured first. */
  games: ArcadeGameId[];
  featured?: ArcadeGameId | '';
  /** Game to open straight away (deep link); null shows the picker. */
  game: ArcadeGameId | null;
  onSelectGame: (game: ArcadeGameId | null) => void;
  onClose: () => void;
  onEvent?: (event: ArcadeEvent) => void;
  showRecords?: boolean;
  records?: ArcadeRecords;
}

export default function ArcadeLauncher({
  open,
  games,
  featured,
  game,
  onSelectGame,
  onClose,
  onEvent,
  showRecords = false,
  records: seededRecords,
}: ArcadeLauncherProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const escapeRef = useRef<(() => boolean) | null>(null);
  const single = games.length === 1;
  const active: ArcadeGameId | null = game && games.includes(game) ? game : single ? games[0] : null;
  const [bests, setBests] = useState<Record<string, number>>({});
  const records = useArcadeRecords(open && showRecords, seededRecords);

  const onEscape = useCallback(() => {
    if (escapeRef.current?.()) return;
    onClose();
  }, [onClose]);
  useFocusTrap(open, panelRef, { onEscape });

  useEffect(() => {
    if (!open || active) return;
    setBests(Object.fromEntries(games.map((id) => [id, readBest(id)])));
  }, [open, active, games]);

  if (!open || games.length === 0) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-stretch justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4 print:hidden"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={active ? 'arcade-game-title' : 'arcade-title'}
        className={`arcade-panel flex h-[100dvh] w-full flex-col overflow-hidden bg-[var(--arcade-bg)] pt-[env(safe-area-inset-top)] text-[var(--arcade-ink)] shadow-2xl sm:rounded-3xl sm:border sm:border-[var(--arcade-border)] sm:pt-0 [@media(max-height:500px)]:!h-[100dvh] [@media(max-height:500px)]:!max-w-none [@media(max-height:500px)]:!rounded-none [@media(max-height:500px)]:!border-0 ${
          active ? 'sm:h-[min(96dvh,1500px)] sm:max-w-[min(96vw,2200px)]' : 'sm:h-[min(94dvh,1080px)] sm:max-w-6xl lg:max-w-7xl 2xl:max-w-[1500px]'
        }`}
        data-testid="arcade-launcher"
      >
        {active ? (
          <ArcadeGameShell
            key={active}
            game={active}
            onBack={single ? undefined : () => onSelectGame(null)}
            onClose={onClose}
            onEvent={onEvent}
            escapeRef={escapeRef}
            siteRecord={showRecords ? records[active] ?? 0 : null}
          />
        ) : (
          <>
            <header className="flex shrink-0 items-center gap-3 border-b border-[var(--arcade-border)] px-4 py-3 sm:px-6 sm:py-4">
              <span className="arcade-lit flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--arcade-accent)] text-[var(--arcade-on-accent)]">
                <Gamepad2 className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 id="arcade-title" className="text-base font-bold sm:text-lg">
                  Engineering Arcade
                </h2>
                <p className="truncate text-xs text-[var(--arcade-muted)] sm:text-sm">
                  Quick tech games. Your best scores stay in this browser.
                </p>
              </div>
              <button type="button" className="arcade-btn-icon" onClick={onClose} aria-label="Close arcade" data-testid="arcade-close">
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </header>
            <div className="flex min-h-0 flex-1 flex-col px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5 sm:py-4">
              <ArcadeSpotlight
                games={games}
                featured={featured}
                bests={bests}
                records={records}
                showRecords={showRecords}
                onSelect={onSelectGame}
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
