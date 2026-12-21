import { ARCADE_SCORE_CAP, isArcadeGameId, type ArcadeGameId } from './catalog';

export type ArcadeRecords = Partial<Record<ArcadeGameId, number>>;

/** Public site records: known games only, scores clamped to each game's cap. */
export function parseArcadeRecords(raw: unknown): ArcadeRecords {
  const source =
    raw && typeof raw === 'object' && 'records' in raw
      ? (raw as { records: unknown }).records
      : raw;
  if (!source || typeof source !== 'object' || Array.isArray(source)) return {};
  const out: ArcadeRecords = {};
  for (const [id, value] of Object.entries(source as Record<string, unknown>)) {
    if (!isArcadeGameId(id)) continue;
    const score = Math.floor(Number(value));
    if (!Number.isFinite(score) || score <= 0) continue;
    out[id] = Math.min(score, ARCADE_SCORE_CAP[id]);
  }
  return out;
}

export function matchedSiteRecord(best: number, record: number): boolean {
  return best > 0 && record > 0 && best === record;
}

/** Build the public map from stored per-game top scores. Zero means no finished run yet. */
export function publicArcadeRecords(
  games: Partial<Record<ArcadeGameId, { topScore: number }>>,
  enabled: readonly string[] | null
): ArcadeRecords {
  const allow = enabled ? new Set(enabled) : null;
  const out: ArcadeRecords = {};
  for (const [id, stats] of Object.entries(games)) {
    if (!isArcadeGameId(id) || (allow && !allow.has(id))) continue;
    const score = Math.floor(Number(stats?.topScore));
    if (!Number.isFinite(score) || score <= 0) continue;
    out[id] = Math.min(score, ARCADE_SCORE_CAP[id]);
  }
  return out;
}
