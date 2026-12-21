/**
 * Dev-only preview (arcade-preview.html, not part of the production build): the real Arcade
 * section, launcher and Site Controls arcade field with the arcade switched on, so every game can
 * be played and tested in each theme / accent / viewport. No Firebase: the arcade never needs it.
 * Used by e2e-arcade.
 *
 * Query: ?lang=hi-IN (any site language) &games=techle,code-typer (default: all) &featured=<id> &owner=1 (console field + sample Insights)
 * Hash:  #arcade or #arcade/<game> opens the launcher, like the live site.
 * Events the live site sends to the insights beacon are collected in `window.__arcadeEvents`.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import ArcadeLauncher from './arcade/ArcadeLauncher';
import { parseArcadeHash, playableArcadeGames, sanitizeArcadeGames, type ArcadeGameId } from './arcade/catalog';
import type { ArcadeEvent } from './arcade/types';
import ArcadeSection from './components/ArcadeSection';
import OwnerArcadeField, { type ArcadeSettingsValue } from './components/OwnerArcadeField';
import OwnerArcadeInsights from './components/OwnerArcadeInsights';
import type { InsightsSummary } from './utils/siteInsights';
import { FirebaseContext, type FirebaseContextValue } from './contexts/FirebaseContext';
import { I18nProvider } from './i18n/I18nProvider';
import { SITE_LOCALE_IDS } from './i18n/locales';
import { DEFAULT_PORTFOLIO_SETTINGS } from './utils/ownerGovernance';
import { ThemeProvider, useTheme } from './theme/ThemeProvider';
import './index.css';
import './theme/lightTheme.css';
import './theme/accentThemes.css';

const params = new URLSearchParams(window.location.search);
const events: ArcadeEvent[] = [];
(window as unknown as { __arcadeEvents: ArcadeEvent[] }).__arcadeEvents = events;
const initial: ArcadeSettingsValue = {
  enableArcade: true,
  arcadeGamesEnabled: params.get('games') ? sanitizeArcadeGames(params.get('games')!.split(',')) : sanitizeArcadeGames(null),
  arcadeFeaturedGame: params.get('featured') || '',
  showArcadeRecords: params.get('records') !== '0',
};
const PREVIEW_RECORDS = {
  techle: 600,
  'packet-runner': 18_240,
  'phish-or-legit': 1_900,
  'scale-it': 14_365,
  'code-typer': 92,
} as const;
/** Sample numbers so the Owner Insights arcade card can be reviewed without a backend. */
const SAMPLE_INSIGHTS: InsightsSummary['arcade'] = {
  opens: 214,
  plays: 391,
  players: 128,
  games: [
    { id: 'techle', label: 'Techle', players: 74, plays: 102, finishes: 97, avgSeconds: 141, topScore: 600 },
    { id: 'packet-runner', label: 'Packet Runner', players: 61, plays: 158, finishes: 158, avgSeconds: 48, topScore: 18_240 },
    { id: 'phish-or-legit', label: 'Phish or Legit?', players: 39, plays: 52, finishes: 44, avgSeconds: 118, topScore: 1_900 },
    { id: 'scale-it', label: 'Scale It!', players: 22, plays: 31, finishes: 12, avgSeconds: 412, topScore: 14_365 },
    { id: 'code-typer', label: 'Code Typer', players: 18, plays: 48, finishes: 46, avgSeconds: 60, topScore: 92 },
  ],
};

function ThemeSwitch() {
  const { isLight, toggleTheme } = useTheme();
  return (
    <button
      type="button"
      className="fixed bottom-3 left-3 z-[70] rounded-lg border border-[var(--arcade-border)] bg-[var(--arcade-surface)] px-3 py-2 text-xs text-[var(--arcade-ink)]"
      onClick={toggleTheme}
      data-testid="preview-theme-toggle"
    >
      {isLight ? 'Dark' : 'Light'} theme
    </button>
  );
}

function ArcadePreviewApp() {
  const { isLight } = useTheme();
  const [value, setValue] = useState(initial);
  const [arcade, setArcade] = useState(() => parseArcadeHash(window.location.hash));
  const games = useMemo(() => playableArcadeGames(value), [value]);
  const featured = games.find((id) => id === value.arcadeFeaturedGame) ?? '';

  useEffect(() => {
    const onHash = () => setArcade(parseArcadeHash(window.location.hash));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const setHash = (game: ArcadeGameId | null | false) =>
    window.history.replaceState({}, '', `${window.location.pathname}${window.location.search}${game === false ? '' : `#arcade${game ? `/${game}` : ''}`}`);
  const open = useCallback((game: ArcadeGameId | null) => {
    setArcade({ open: true, game });
    setHash(game);
  }, []);

  const rowCard = isLight ? 'border-slate-200 bg-slate-50/70' : 'border-slate-800/80 bg-[#070b14]';
  return (
    <div className={`site-theme min-h-screen ${isLight ? 'bg-slate-100 text-slate-900' : 'bg-[#06080d] text-slate-200'}`}>
      <main>
        <ArcadeSection
          games={games}
          featured={featured}
          onOpen={open}
          showRecords={value.showArcadeRecords}
          records={PREVIEW_RECORDS}
        />
        {params.get('owner') === '1' && (
          <div className="page-shell py-8">
            <OwnerArcadeField
              value={value}
              onChange={setValue}
              className={`rounded-xl border p-3.5 ${rowCard}`}
              titleClassName={isLight ? 'text-slate-900' : 'text-white'}
              mutedClassName={isLight ? 'text-slate-500' : 'text-slate-400'}
              optionClassName={rowCard}
              inputClassName={isLight ? 'border-slate-300 bg-white text-slate-900' : 'border-slate-700 bg-[#070b14] text-slate-100'}
            />
            <div className="mt-4">
              <OwnerArcadeInsights isLight={isLight} arcade={SAMPLE_INSIGHTS} />
            </div>
          </div>
        )}
      </main>
      <div className="site-overlay">
        {arcade.open && games.length > 0 && (
          <ArcadeLauncher
            open
            games={games}
            featured={featured}
            game={arcade.game}
            onSelectGame={open}
            onEvent={(event) => events.push(event)}
            showRecords={value.showArcadeRecords}
            records={PREVIEW_RECORDS}
            onClose={() => {
              setArcade({ open: false, game: null });
              setHash(false);
            }}
          />
        )}
      </div>
      {!arcade.open && <ThemeSwitch />}
    </div>
  );
}

/** Only the settings matter here (they enable every site language); the rest is never called. */
const mockFirebase = {
  effectivePortfolioSettings: { ...DEFAULT_PORTFOLIO_SETTINGS, siteLocalesEnabled: [...SITE_LOCALE_IDS] },
} as unknown as FirebaseContextValue;

createRoot(document.getElementById('root')!).render(
  <FirebaseContext.Provider value={mockFirebase}>
    <I18nProvider>
      <ThemeProvider>
        <ArcadePreviewApp />
      </ThemeProvider>
    </I18nProvider>
  </FirebaseContext.Provider>
);
