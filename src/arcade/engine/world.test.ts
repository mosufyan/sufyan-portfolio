import { describe, expect, it } from 'vitest';
import { ARCADE_GAME_IDS } from '../catalog';
import { alpha, contrast, mix, parseColor, shade } from './color';
import type { ArcadePalette } from './palette';
import { worldTokens } from './world';

const base = { bg: '', surface: '', grid: '', ink: '', muted: '', accentSoft: '' };
const PALETTES: ArcadePalette[] = [
  { ...base, theme: 'dark', amber: false, glow: true, accent: '#22d3ee', good: '#34d399', warn: '#fbbf24', bad: '#f87171', onStatus: '#04130c' },
  { ...base, theme: 'dark', amber: true, glow: true, accent: '#fbbf24', good: '#34d399', warn: '#fbbf24', bad: '#f87171', onStatus: '#04130c' },
  { ...base, theme: 'light', amber: false, glow: false, accent: '#0e7490', good: '#047857', warn: '#b45309', bad: '#b91c1c', onStatus: '#ffffff' },
  { ...base, theme: 'light', amber: true, glow: false, accent: '#b45309', good: '#047857', warn: '#b45309', bad: '#b91c1c', onStatus: '#ffffff' },
];

describe('game colours', () => {
  it('parses, mixes and shades', () => {
    expect(parseColor('#fff')).toEqual([255, 255, 255]);
    expect(parseColor('rgb(1, 2, 3)')).toEqual([1, 2, 3]);
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080');
    expect(shade('#808080', -1)).toBe('#000000');
    expect(alpha('#010203', 0.5)).toBe('rgba(1, 2, 3, 0.5)');
    expect(contrast('#000', '#fff')).toBeCloseTo(21);
  });

  for (const p of PALETTES) {
    it(`keeps text readable in every game world (${p.theme}, ${p.amber ? 'amber' : 'cyan'})`, () => {
      const low: string[] = [];
      for (const id of ARCADE_GAME_IDS) {
        const t = worldTokens(id, p);
        const text = { ink: t['--arcade-ink'], muted: t['--arcade-muted'], accent: p.accent, good: t['--arcade-good'] ?? p.good, warn: t['--arcade-warn'] ?? p.warn, bad: t['--arcade-bad'] ?? p.bad };
        for (const back of ['--world-top', '--world-bottom', '--arcade-surface', '--arcade-surface-2']) {
          for (const [name, colour] of Object.entries(text)) {
            const ratio = contrast(colour, t[back]);
            if (ratio < 4.5) low.push(`${id} ${name} on ${back}: ${ratio.toFixed(2)}`);
          }
        }
      }
      expect(low).toEqual([]);
    });
  }
});
