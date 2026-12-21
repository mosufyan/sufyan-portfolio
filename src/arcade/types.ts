import type { ArcadeGameId } from './catalog';

/** What the arcade shell gives every game. A game owns its own HUD and in-game screens. */
export interface ArcadeGameProps {
  /** Shell overlay is showing (tab hidden, window blurred, or the visitor paused). Stop the loop. */
  paused: boolean;
  /** Visitor asked for less motion: no shake, particles or glow pulses, gentler speed curve. */
  reducedMotion: boolean;
  /** The run is over; the shell shows the score screen. Call once per run. */
  onFinish: (score: number, extra?: ArcadeFinishExtra) => void;
  /** The game wants the pause overlay (e.g. the P key). */
  onRequestPause: () => void;
  /**
   * Self-playing preview in the arcade picker's spotlight. The game drives itself with an
   * autopilot, ignores keyboard / pointer input, never focuses anything, never writes saved
   * progress, never calls `onFinish` / `onRequestPause`, and starts a fresh run after a short
   * beat when a run or puzzle ends.
   */
  demo?: boolean;
}

/** Pause between a demo run ending and the next one starting, so the end state is visible. */
export const ARCADE_DEMO_RESTART_MS = 1600;

export interface ArcadeFinishExtra {
  /** Plain text the score screen offers to copy (no answers that spoil a shared daily puzzle). */
  share?: string;
}

/**
 * Every game's root element carries these so tests and the shell can read state without
 * reaching into the game: `data-arcade-game`, `data-state` ('playing' | 'over'), `data-score`.
 */
export const ARCADE_GAME_ROOT_CLASS = 'arcade-game-root';

/** What the arcade reports to the anonymous insights beacon. */
export type ArcadeEvent =
  | { type: 'open' }
  /** First start of this game / of any arcade game in this browser (counts unique players). */
  | { type: 'start'; game: ArcadeGameId; firstPlay: boolean; firstArcadePlay: boolean }
  | { type: 'finish'; game: ArcadeGameId; seconds: number; score: number };
