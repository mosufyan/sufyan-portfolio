/**
 * The arcade's game list. Pure data shared by Site Controls, the visitor arcade and the
 * telemetry sanitizer on the server, so it must not import React or browser APIs.
 */

export const ARCADE_GAME_IDS = [
  'packet-runner',
  'firewall-defender',
  'techle',
  'terminal-ctf',
  'oncall-hero',
  'container-tetris',
  'phish-or-legit',
  'pipeline-snake',
  'code-typer',
  'scale-it',
  'trace-hunt',
  'query-lab',
  'least-privilege',
  'regex-relay',
  'merge-conflict',
  'recall-or-reject',
] as const;
export type ArcadeGameId = (typeof ARCADE_GAME_IDS)[number];

/** English names for Site Controls and Owner Insights (the console is English-only). */
export const ARCADE_GAME_LABELS: Record<ArcadeGameId, { title: string; blurb: string; minutes: string }> = {
  'packet-runner': { title: 'Packet Runner', blurb: 'Endless runner: jump firewalls, duck timeout drones.', minutes: '1–3' },
  'firewall-defender': { title: 'Firewall Defender', blurb: 'Shoot attack packets, let real users through.', minutes: '2–4' },
  techle: { title: 'Techle', blurb: 'Daily five-letter tech word in six guesses.', minutes: '2–5' },
  'terminal-ctf': { title: 'Terminal CTF', blurb: 'Simulated shell capture-the-flag in five missions.', minutes: '5–15' },
  'oncall-hero': { title: 'On-Call Hero', blurb: 'Fix alerting services before the error budget burns.', minutes: '1' },
  'container-tetris': { title: 'Container Tetris', blurb: 'Pack pods onto nodes and clear full rows.', minutes: '2–10' },
  'phish-or-legit': { title: 'Phish or Legit?', blurb: 'Spot the phishing email or poisoned AI prompt.', minutes: '2–3' },
  'pipeline-snake': { title: 'Pipeline Snake', blurb: 'Eat commits, avoid failing tests.', minutes: '1–5' },
  'code-typer': { title: 'Code Typer', blurb: 'Type real code snippets against the clock.', minutes: '1' },
  'scale-it': { title: 'Scale It!', blurb: 'Design a system that survives a traffic spike.', minutes: '5–10' },
  'trace-hunt': { title: 'Trace Hunt', blurb: 'Find the span that caused the slowdown or error.', minutes: '2–4' },
  'query-lab': { title: 'Query Lab', blurb: 'Filter security events until the result answers the question.', minutes: '3–6' },
  'least-privilege': { title: 'Least Privilege', blurb: 'Grant only the permissions the job needs.', minutes: '2–3' },
  'regex-relay': { title: 'Regex Relay', blurb: 'Write a pattern that catches bad log lines only.', minutes: '3–5' },
  'merge-conflict': { title: 'Merge Conflict', blurb: 'Resolve the conflict so the tests stay green.', minutes: '3–5' },
  'recall-or-reject': { title: 'Recall or Reject', blurb: 'Keep the passages that support the answer.', minutes: '2–4' },
};

/**
 * Highest score a fair run can reach, used to cap scores reported to Owner Insights so a forged
 * beacon cannot plant an impossible top score. Endless games get a generous ceiling.
 */
export const ARCADE_SCORE_CAP: Record<ArcadeGameId, number> = {
  'packet-runner': 999_999,
  'firewall-defender': 999_999,
  techle: 600,
  'terminal-ctf': 6_000,
  // ≤113 incidents × (100 + 50) × 2 combo.
  'oncall-hero': 34_000,
  'container-tetris': 999_999,
  'phish-or-legit': 1_900,
  // 300 cells, at most 10 × level 15 per commit.
  'pipeline-snake': 45_000,
  'code-typer': 300,
  // Σ per level of 1000 + 5 × budget + target p99.
  'scale-it': 13_800,
  // 8 rounds × (100 + 40 first-try bonus).
  'trace-hunt': 1_120,
  // 6 puzzles × 150.
  'query-lab': 900,
  // 8 rounds × 120.
  'least-privilege': 960,
  // 6 rounds × 150.
  'regex-relay': 900,
  // 6 rounds × 130.
  'merge-conflict': 780,
  // 6 rounds × 140.
  'recall-or-reject': 840,
};

export function isArcadeGameId(value: unknown): value is ArcadeGameId {
  return typeof value === 'string' && (ARCADE_GAME_IDS as readonly string[]).includes(value);
}

/** Known ids only, no duplicates, in catalog order. A non-list falls back to every game. */
export function sanitizeArcadeGames(value: unknown): ArcadeGameId[] {
  if (!Array.isArray(value)) return [...ARCADE_GAME_IDS];
  const wanted = new Set(value.filter(isArcadeGameId));
  return ARCADE_GAME_IDS.filter((id) => wanted.has(id));
}

/** The featured game must be one of the enabled games; otherwise there is none (''). */
export function sanitizeArcadeFeaturedGame(value: unknown, enabled: readonly string[]): ArcadeGameId | '' {
  return isArcadeGameId(value) && enabled.includes(value) ? value : '';
}

/**
 * Games a visitor can open: the arcade is on and the owner ticked the game.
 * The featured game comes first; the rest keep catalog order.
 */
export function playableArcadeGames(settings: {
  enableArcade: boolean;
  arcadeGamesEnabled: readonly string[];
  arcadeFeaturedGame: string;
}): ArcadeGameId[] {
  if (!settings.enableArcade) return [];
  const enabled = new Set(settings.arcadeGamesEnabled);
  const games = ARCADE_GAME_IDS.filter((id) => enabled.has(id));
  const featured = games.find((id) => id === settings.arcadeFeaturedGame);
  return featured ? [featured, ...games.filter((id) => id !== featured)] : games;
}

/** `#arcade` opens the picker, `#arcade/<game>` a game. Anything else is not an arcade link. */
export function parseArcadeHash(hash: string): { open: boolean; game: ArcadeGameId | null } {
  const raw = hash.replace(/^#/, '').split('?')[0] ?? '';
  if (raw === 'arcade') return { open: true, game: null };
  if (!raw.startsWith('arcade/')) return { open: false, game: null };
  const id = raw.slice('arcade/'.length);
  return { open: true, game: isArcadeGameId(id) ? id : null };
}
