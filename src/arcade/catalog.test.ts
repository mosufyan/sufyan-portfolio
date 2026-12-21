import { describe, expect, it } from 'vitest';
import {
  ARCADE_GAME_IDS,
  ARCADE_GAME_LABELS,
  parseArcadeHash,
  playableArcadeGames,
  sanitizeArcadeFeaturedGame,
  sanitizeArcadeGames,
} from './catalog';

describe('arcade catalog', () => {
  it('labels every game', () => {
    expect(Object.keys(ARCADE_GAME_LABELS).sort()).toEqual([...ARCADE_GAME_IDS].sort());
  });

  it('sanitizes the enabled list to known ids in catalog order', () => {
    expect(sanitizeArcadeGames(['techle', 'nope', 'packet-runner', 'techle'])).toEqual(['packet-runner', 'techle']);
    expect(sanitizeArcadeGames([])).toEqual([]);
    expect(sanitizeArcadeGames('techle')).toEqual([...ARCADE_GAME_IDS]);
    expect(sanitizeArcadeGames(undefined)).toEqual([...ARCADE_GAME_IDS]);
  });

  it('keeps the featured game only when it is enabled', () => {
    expect(sanitizeArcadeFeaturedGame('techle', ['techle'])).toBe('techle');
    expect(sanitizeArcadeFeaturedGame('techle', ['packet-runner'])).toBe('');
    expect(sanitizeArcadeFeaturedGame('<script>', ['techle'])).toBe('');
  });

  it('lists playable games with the featured one first', () => {
    const base = { enableArcade: true, arcadeGamesEnabled: ['techle', 'packet-runner'], arcadeFeaturedGame: '' };
    expect(playableArcadeGames(base)).toEqual(['packet-runner', 'techle']);
    expect(playableArcadeGames({ ...base, arcadeFeaturedGame: 'techle' })).toEqual(['techle', 'packet-runner']);
    expect(playableArcadeGames({ ...base, arcadeFeaturedGame: 'scale-it' })).toEqual(['packet-runner', 'techle']);
    expect(playableArcadeGames({ ...base, enableArcade: false })).toEqual([]);
    expect(playableArcadeGames({ ...base, arcadeGamesEnabled: [] })).toEqual([]);
  });

  it('parses arcade deep links', () => {
    expect(parseArcadeHash('#arcade')).toEqual({ open: true, game: null });
    expect(parseArcadeHash('#arcade/techle')).toEqual({ open: true, game: 'techle' });
    expect(parseArcadeHash('#arcade/evil')).toEqual({ open: true, game: null });
    expect(parseArcadeHash('#skills')).toEqual({ open: false, game: null });
    expect(parseArcadeHash('')).toEqual({ open: false, game: null });
  });
});
