import { lazy, Suspense, useState } from 'react';
import { Eye, Gamepad2, Play } from 'lucide-react';
import {
  ARCADE_GAME_IDS,
  ARCADE_GAME_LABELS,
  playableArcadeGames,
  sanitizeArcadeFeaturedGame,
  type ArcadeGameId,
} from '../arcade/catalog';
import { ArcadeGameCard } from '../arcade/ArcadeGameCard';

const ArcadeLauncher = lazy(() => import('../arcade/ArcadeLauncher'));

export interface ArcadeSettingsValue {
  enableArcade: boolean;
  arcadeGamesEnabled: string[];
  arcadeFeaturedGame: string;
  showArcadeRecords: boolean;
}

interface OwnerArcadeFieldProps {
  value: ArcadeSettingsValue;
  onChange: (next: ArcadeSettingsValue) => void;
  className?: string;
  titleClassName?: string;
  mutedClassName?: string;
  optionClassName?: string;
  inputClassName?: string;
}

/**
 * Owner control for the visitor arcade: on/off, which games, which one is featured, plus a live
 * preview of the picker and a "try it" launcher that runs the draft selection before saving.
 */
export default function OwnerArcadeField({
  value,
  onChange,
  className = '',
  titleClassName = '',
  mutedClassName = '',
  optionClassName = '',
  inputClassName = '',
}: OwnerArcadeFieldProps) {
  const [tryOpen, setTryOpen] = useState(false);
  const [tryGame, setTryGame] = useState<ArcadeGameId | null>(null);
  const enabled = new Set(value.arcadeGamesEnabled);
  const selected = ARCADE_GAME_IDS.filter((id) => enabled.has(id));
  const preview = playableArcadeGames({ ...value, enableArcade: true });

  const setGames = (games: ArcadeGameId[]) =>
    onChange({
      ...value,
      arcadeGamesEnabled: games,
      arcadeFeaturedGame: sanitizeArcadeFeaturedGame(value.arcadeFeaturedGame, games),
    });
  const toggle = (id: ArcadeGameId) => {
    const next = new Set(enabled);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setGames(ARCADE_GAME_IDS.filter((g) => next.has(g)));
  };

  return (
    <fieldset className={className} data-testid="owner-arcade-field">
      <legend className={`flex items-center gap-1.5 text-[10px] font-mono uppercase ${mutedClassName}`}>
        <Gamepad2 className="w-3.5 h-3.5" aria-hidden="true" />
        Arcade ({value.enableArcade ? `${selected.length}/${ARCADE_GAME_IDS.length} games` : 'off'})
      </legend>
      <p className={`mt-1 text-[11px] leading-relaxed ${mutedClassName}`}>
        Tech mini-games for visitors: a Play button in the navbar, an Arcade section above Contact, command
        palette entries and <code>#arcade</code> links. Personal bests stay in the visitor&apos;s browser. Owner
        Insights → Arcade shows players, plays, finished runs, average run time and the top score for each game,
        with no visitor ids. Each game loads only when a visitor opens it.
      </p>

      <label className={`mt-2.5 flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 cursor-pointer ${optionClassName}`}>
        <span>
          <span className={`block text-xs font-semibold ${titleClassName}`}>Show the arcade to visitors</span>
          <span className={`block text-[10px] ${mutedClassName}`}>
            {value.enableArcade
              ? selected.length
                ? 'On. Save to publish your game selection.'
                : 'On, but no games are ticked, so visitors see nothing.'
              : 'Off. You can still pick games and try them below.'}
          </span>
        </span>
        <input
          type="checkbox"
          className="h-4 w-4 shrink-0"
          checked={value.enableArcade}
          onChange={(e) => onChange({ ...value, enableArcade: e.target.checked })}
          data-testid="owner-arcade-toggle"
        />
      </label>

      <label className={`mt-2 flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 cursor-pointer ${optionClassName}`}>
        <span>
          <span className={`block text-xs font-semibold ${titleClassName}`}>Show arcade site records</span>
          <span className={`block text-[10px] ${mutedClassName}`}>
            Visitors see each game&apos;s highest finished score. No names or visitor ids. Turn this off to keep only each person&apos;s own best.
          </span>
        </span>
        <input
          type="checkbox"
          className="h-4 w-4 shrink-0"
          checked={value.showArcadeRecords}
          onChange={(e) => onChange({ ...value, showArcadeRecords: e.target.checked })}
          data-testid="owner-arcade-records-toggle"
        />
      </label>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <span className={`text-[10px] font-mono uppercase ${mutedClassName}`}>Games</span>
        <span className="flex gap-2 text-[11px]">
          <button type="button" className="underline underline-offset-2" onClick={() => setGames([...ARCADE_GAME_IDS])}>
            Select all
          </button>
          <button type="button" className="underline underline-offset-2" onClick={() => setGames([])}>
            Clear
          </button>
        </span>
      </div>
      <div className="mt-1.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
        {ARCADE_GAME_IDS.map((id) => {
          const label = ARCADE_GAME_LABELS[id];
          return (
            <label key={id} className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-xs cursor-pointer ${optionClassName}`}>
              <input
                type="checkbox"
                className="mt-0.5"
                checked={enabled.has(id)}
                onChange={() => toggle(id)}
                data-testid={`owner-arcade-game-${id}`}
              />
              <span className="min-w-0">
                <span className={`block font-medium ${titleClassName}`}>{label.title}</span>
                <span className={`block text-[10px] leading-snug ${mutedClassName}`}>
                  {label.blurb} · {label.minutes} min
                </span>
              </span>
            </label>
          );
        })}
      </div>

      <label className={`mt-3 block text-[10px] font-mono uppercase ${mutedClassName}`} htmlFor="owner-arcade-featured">
        Featured game (shown first)
      </label>
      <select
        id="owner-arcade-featured"
        className={`mt-1 w-full rounded-lg border px-2.5 py-2 text-xs ${inputClassName}`}
        value={sanitizeArcadeFeaturedGame(value.arcadeFeaturedGame, selected)}
        onChange={(e) => onChange({ ...value, arcadeFeaturedGame: e.target.value })}
        disabled={selected.length === 0}
        data-testid="owner-arcade-featured"
      >
        <option value="">None (catalog order)</option>
        {selected.map((id) => (
          <option key={id} value={id}>
            {ARCADE_GAME_LABELS[id].title}
          </option>
        ))}
      </select>

      <div className="mt-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className={`flex items-center gap-1.5 text-[10px] font-mono uppercase ${mutedClassName}`}>
            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
            Visitor preview
          </span>
          <button
            type="button"
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold disabled:opacity-50 ${optionClassName} ${titleClassName}`}
            disabled={preview.length === 0}
            onClick={() => {
              setTryGame(null);
              setTryOpen(true);
            }}
            data-testid="owner-arcade-try"
          >
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
            Try it
          </button>
        </div>
        <div
          className="mt-1.5 rounded-xl border border-[var(--arcade-border)] bg-[var(--arcade-bg)] p-2.5"
          data-testid="owner-arcade-preview"
          aria-label="Preview of the arcade picker"
        >
          {preview.length ? (
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {preview.slice(0, 4).map((id) => (
                <li key={id}>
                  <ArcadeGameCard
                    game={id}
                    featured={value.arcadeFeaturedGame === id}
                    best={0}
                    compact
                    onSelect={() => {
                      setTryGame(id);
                      setTryOpen(true);
                    }}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-1 py-3 text-center text-[11px] text-[var(--arcade-muted)]">Tick at least one game to preview it.</p>
          )}
          {preview.length > 4 && (
            <p className="mt-2 text-center font-mono text-[10px] text-[var(--arcade-muted)]">+{preview.length - 4} more in the arcade</p>
          )}
        </div>
      </div>

      {tryOpen && preview.length > 0 && (
        <Suspense fallback={null}>
          <ArcadeLauncher
            open
            games={preview}
            featured={sanitizeArcadeFeaturedGame(value.arcadeFeaturedGame, selected)}
            game={tryGame}
            onSelectGame={setTryGame}
            onClose={() => setTryOpen(false)}
            showRecords={value.showArcadeRecords}
          />
        </Suspense>
      )}
    </fieldset>
  );
}
