import type { CSSProperties } from 'react';
import type { ArcadeGameId } from '../catalog';
import { mix } from './color';
import type { ArcadePalette } from './palette';

/** The sky, floor and light colour a game is set in. */
export interface World {
  top: string;
  bottom: string;
  glow: string;
}

/** `null` glow: the world is lit by the visitor's accent colour. */
const WORLDS: Record<ArcadeGameId, { top: string; bottom: string; glow: string | null }> = {
  'packet-runner': { top: '#04101c', bottom: '#0b3550', glow: null },
  'firewall-defender': { top: '#070414', bottom: '#321463', glow: '#ff4d5e' },
  techle: { top: '#080c1a', bottom: '#14304a', glow: '#2bc48a' },
  'terminal-ctf': { top: '#030a06', bottom: '#0c3a1e', glow: '#4ade80' },
  'oncall-hero': { top: '#070b18', bottom: '#3a0f1e', glow: '#ff4d5e' },
  'container-tetris': { top: '#0b0718', bottom: '#241a52', glow: '#8b72f0' },
  'phish-or-legit': { top: '#0c1020', bottom: '#123b3a', glow: '#10b981' },
  'pipeline-snake': { top: '#02120b', bottom: '#063b22', glow: '#2bc48a' },
  'code-typer': { top: '#14081e', bottom: '#4a1647', glow: '#f9a8d4' },
  'scale-it': { top: '#04101f', bottom: '#0d315c', glow: null },
  'trace-hunt': { top: '#0b0b16', bottom: '#4a2f05', glow: '#fbbf24' },
  'query-lab': { top: '#06101c', bottom: '#10406a', glow: '#3b82f6' },
  'least-privilege': { top: '#0c0a16', bottom: '#4a3408', glow: '#fbbf24' },
  'regex-relay': { top: '#100818', bottom: '#4b1552', glow: '#e879f9' },
  'merge-conflict': { top: '#0a0d1c', bottom: '#3a1f5c', glow: '#a78bfa' },
  'recall-or-reject': { top: '#041414', bottom: '#0b4a46', glow: '#2dd4bf' },
};
/** Accent-lit worlds under the amber accent. */
const AMBER_NIGHT = { top: '#140b04', bottom: '#47280a' };

export const NIGHT = '#06121c';

/** The player's colour: the accent, kept vivid in the light theme where the text accent is darker. */
export function heroColor(p: Pick<ArcadePalette, 'theme' | 'accent' | 'amber'>): string {
  if (p.theme === 'dark') return p.accent;
  return p.amber ? '#f59e0b' : '#06a6c6';
}

export function worldOf(id: ArcadeGameId, p: Pick<ArcadePalette, 'theme' | 'accent' | 'amber'>): World {
  const w = WORLDS[id];
  const glow = w.glow ?? heroColor(p);
  if (p.theme === 'light') return { top: mix('#ffffff', glow, 0.05), bottom: mix('#ffffff', glow, 0.07), glow };
  const sky = w.glow === null && p.amber ? AMBER_NIGHT : w;
  return { top: sky.top, bottom: sky.bottom, glow };
}

/**
 * The world as CSS variables for the DOM around and inside a game. It narrows the site-wide
 * `--arcade-*` tokens, so every panel, tile and button in a game takes on that game's colours.
 * Plain hex values (no transparency) keep text contrast measurable.
 */
export function worldTokens(id: ArcadeGameId, p: ArcadePalette): Record<string, string> {
  const w = worldOf(id, p);
  const dark = p.theme === 'dark';
  const base = dark ? mix(w.bottom, w.top, 0.45) : '#ffffff';
  return {
    '--world-top': w.top,
    '--world-bottom': w.bottom,
    '--world-glow': w.glow,
    '--world-hero': heroColor(p),
    '--arcade-bg': w.top,
    '--arcade-surface': dark ? mix(base, '#ffffff', 0.06) : base,
    '--arcade-surface-2': dark ? mix(base, '#ffffff', 0.11) : mix('#ffffff', w.glow, 0.06),
    '--arcade-border': dark ? mix(base, '#ffffff', 0.26) : mix('#cbd5e1', w.glow, 0.25),
    '--arcade-grid': dark ? mix(base, '#ffffff', 0.2) : mix('#e2e8f0', w.glow, 0.14),
    '--arcade-ink': dark ? '#f4f8ff' : '#0f172a',
    '--arcade-muted': dark ? mix('#f4f8ff', base, 0.24) : '#43516a',
    ...(dark ? { '--arcade-bad': '#ff979b' } : { '--arcade-good': '#046b4c', '--arcade-warn': '#9a4a0b' }),
  };
}

export const worldStyle = (id: ArcadeGameId, p: ArcadePalette): CSSProperties => worldTokens(id, p) as CSSProperties;
