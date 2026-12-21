import type { ArcadeGameId } from '../catalog';

/** Personal bests live only in this browser; the insights beacon gets run scores via `ArcadeEvent`. */
const PREFIX = 'arcade:best:';
export const MAX_ARCADE_SCORE = 9_999_999;

type ScoreStorage = Pick<Storage, 'getItem' | 'setItem'>;

function safeStorage(): ScoreStorage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function clampScore(value: unknown): number {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n > 0 ? Math.min(n, MAX_ARCADE_SCORE) : 0;
}

export function readBest(id: ArcadeGameId, storage: ScoreStorage | null = safeStorage()): number {
  try {
    return clampScore(storage?.getItem(PREFIX + id));
  } catch {
    return 0;
  }
}

/** Save `score` if it beats the stored best. */
export function recordScore(
  id: ArcadeGameId,
  score: number,
  storage: ScoreStorage | null = safeStorage()
): { best: number; isNewBest: boolean } {
  const clean = clampScore(score);
  const previous = readBest(id, storage);
  if (clean <= previous) return { best: previous, isNewBest: false };
  try {
    storage?.setItem(PREFIX + id, String(clean));
  } catch {
    /* storage full or blocked: the best still shows for this visit */
  }
  return { best: clean, isNewBest: true };
}

/**
 * Mark `id` as played in this browser. True only the first time, so Owner Insights can count
 * players without any visitor identifier. Blocked storage counts every visit as a first play.
 */
export function markPlayed(
  id: ArcadeGameId,
  storage: ScoreStorage | null = safeStorage()
): { firstPlay: boolean; firstArcadePlay: boolean } {
  const mark = (key: string): boolean => {
    try {
      if (storage?.getItem(key)) return false;
      storage?.setItem(key, '1');
    } catch {
      /* ignore */
    }
    return true;
  };
  const firstArcadePlay = mark('arcade:played');
  return { firstPlay: mark(`arcade:played:${id}`), firstArcadePlay };
}

/** Whether this browser has seen (or skipped) the game's how-to-play walkthrough. */
export function hasSeenTour(id: ArcadeGameId, storage: ScoreStorage | null = safeStorage()): boolean {
  try {
    return storage?.getItem(`arcade:tour:${id}`) === '1';
  } catch {
    return false;
  }
}

export function markTourSeen(id: ArcadeGameId, storage: ScoreStorage | null = safeStorage()): void {
  try {
    storage?.setItem(`arcade:tour:${id}`, '1');
  } catch {
    /* ignore */
  }
}

/** Small JSON state a game keeps between visits (e.g. today's Techle board). */
export function readGameState<T>(key: string, validate: (raw: unknown) => T | null): T | null {
  const storage = safeStorage();
  try {
    const raw = storage?.getItem(`arcade:state:${key}`);
    return raw ? validate(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function writeGameState(key: string, value: unknown): void {
  try {
    safeStorage()?.setItem(`arcade:state:${key}`, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}
