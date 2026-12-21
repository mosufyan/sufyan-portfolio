import { useEffect, useState } from 'react';

/**
 * Game colours, read from the `--arcade-*` CSS variables (index.css), so dark / light and the
 * cyan / amber accent packs apply to canvas games the same way they apply to the rest of the site.
 */
export interface ArcadePalette {
  theme: 'dark' | 'light';
  /** The visitor picked the amber accent. */
  amber: boolean;
  bg: string;
  surface: string;
  grid: string;
  ink: string;
  muted: string;
  accent: string;
  accentSoft: string;
  good: string;
  warn: string;
  bad: string;
  /** Text on good / warn / bad fills. */
  onStatus: string;
  /** Neon glow is a dark-theme effect; light theme uses solid fills and outlines. */
  glow: boolean;
}

const FALLBACK: Omit<ArcadePalette, 'theme' | 'glow' | 'amber'> = {
  bg: '#070b14',
  surface: '#0f172a',
  grid: '#1e293b',
  ink: '#e2e8f0',
  muted: '#94a3b8',
  accent: '#22d3ee',
  accentSoft: 'rgba(34, 211, 238, 0.18)',
  good: '#34d399',
  warn: '#fbbf24',
  bad: '#f87171',
  onStatus: '#04130c',
};

export function readArcadePalette(root?: HTMLElement): ArcadePalette {
  const el = root ?? (typeof document !== 'undefined' ? document.documentElement : undefined);
  const theme = el?.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
  const amber = el?.getAttribute('data-accent') === 'amber';
  if (!el || typeof getComputedStyle === 'undefined') return { ...FALLBACK, theme, amber, glow: theme === 'dark' };
  const cs = getComputedStyle(el);
  const read = (name: string, fallback: string) => cs.getPropertyValue(name).trim() || fallback;
  return {
    theme,
    amber,
    bg: read('--arcade-bg', FALLBACK.bg),
    surface: read('--arcade-surface', FALLBACK.surface),
    grid: read('--arcade-grid', FALLBACK.grid),
    ink: read('--arcade-ink', FALLBACK.ink),
    muted: read('--arcade-muted', FALLBACK.muted),
    accent: read('--arcade-accent', FALLBACK.accent),
    accentSoft: read('--arcade-accent-soft', FALLBACK.accentSoft),
    good: read('--arcade-good', FALLBACK.good),
    warn: read('--arcade-warn', FALLBACK.warn),
    bad: read('--arcade-bad', FALLBACK.bad),
    onStatus: read('--arcade-on-status', FALLBACK.onStatus),
    glow: theme === 'dark',
  };
}

/**
 * Current palette, refreshed when the theme or accent attribute on <html> changes. Watching the
 * attribute (rather than ThemeProvider state) guarantees the CSS variables are already updated.
 */
export function useArcadePalette(): ArcadePalette {
  const [palette, setPalette] = useState<ArcadePalette>(() => readArcadePalette());
  useEffect(() => {
    const root = document.documentElement;
    const refresh = () => setPalette(readArcadePalette(root));
    refresh();
    const observer = new MutationObserver(refresh);
    observer.observe(root, { attributes: true, attributeFilter: ['data-theme', 'data-accent', 'class'] });
    return () => observer.disconnect();
  }, []);
  return palette;
}
