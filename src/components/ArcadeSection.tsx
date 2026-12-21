import { useEffect, useState } from 'react';
import { Gamepad2, Play } from 'lucide-react';
import type { ArcadeGameId } from '../arcade/catalog';
import { ArcadeGameCard } from '../arcade/ArcadeGameCard';
import { readBest } from '../arcade/engine/scores';
import { useArcadeRecords } from '../arcade/useArcadeRecords';
import type { ArcadeRecords } from '../arcade/records';
import HeaderSpotlight from './HeaderSpotlight';
import { Reveal } from './MotionPrimitives';
import SectionScanLine from './SectionScanLine';

const PREVIEW_COUNT = 3;

export default function ArcadeSection({
  games,
  featured,
  onOpen,
  showRecords = false,
  records: seededRecords,
}: {
  games: ArcadeGameId[];
  featured: ArcadeGameId | '';
  onOpen: (game: ArcadeGameId | null) => void;
  showRecords?: boolean;
  records?: ArcadeRecords;
}) {
  const [bests, setBests] = useState<Record<string, number>>({});
  const records = useArcadeRecords(showRecords, seededRecords);
  useEffect(() => {
    setBests(Object.fromEntries(games.map((id) => [id, readBest(id)])));
  }, [games]);

  if (games.length === 0) return null;
  const preview = games.slice(0, PREVIEW_COUNT);

  return (
    <section id="arcade" className="relative py-16 lg:py-24 border-b border-slate-800/80 bg-[#06080d]" data-testid="arcade-section">
      <SectionScanLine />
      <div className="page-shell">
        <Reveal className="mb-8 lg:mb-10">
          <HeaderSpotlight>
            <div className="inline-flex items-center gap-1.5 text-xs font-mono font-medium text-cyan-400 tracking-wider uppercase mb-2">
              <Gamepad2 className="w-3.5 h-3.5" />
              <span>Arcade</span>
            </div>
            <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between lg:gap-8">
              <div className="min-w-0 max-w-3xl">
                <h2 className="fluid-title font-display font-bold text-white tracking-tight">Take a quick break</h2>
                <p className="mt-2 text-sm sm:text-base text-slate-400">
                  Small engineering games: networking, security, Kubernetes and system design. One to five minutes
                  each, no sign-up, and your best scores stay in this browser.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpen(null)}
                className="inline-flex w-full min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-cyan-500 px-5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 sm:w-auto lg:justify-start"
                data-testid="arcade-section-open"
              >
                <Play className="h-4 w-4" aria-hidden="true" />
                {games.length > 1 ? `Open the arcade (${games.length} games)` : 'Play now'}
              </button>
            </div>
          </HeaderSpotlight>
        </Reveal>
        <ul
          className={`grid grid-cols-1 gap-4 ${
            preview.length >= 3 ? 'sm:grid-cols-2 xl:grid-cols-3' : preview.length === 2 ? 'sm:grid-cols-2' : 'max-w-md'
          }`}
        >
          {preview.map((id) => (
            <li key={id} className="min-w-0 h-full">
              <ArcadeGameCard
                game={id}
                variant="tile"
                featured={featured === id}
                best={bests[id] ?? 0}
                record={records[id] ?? 0}
                showRecord={showRecords}
                onSelect={() => onOpen(id)}
              />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
