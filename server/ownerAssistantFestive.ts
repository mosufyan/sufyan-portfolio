/**
 * Festive themes for the Owner Assistant. Same document and validation as
 * Owner Console → Governance → Festive Themes (primary owner only).
 */
import {
  DEFAULT_FESTIVE_SETTINGS,
  FESTIVALS,
  FESTIVAL_IDS,
  FESTIVE_SUBTITLE_MAX,
  FESTIVE_TITLE_MAX,
  activeFestival,
  isFestivalId,
  sanitizeFestiveSettings,
  type FestivalId,
  type FestiveSettings,
} from '../src/utils/festiveCalendar.ts';
import { adminGetFirestoreDocument, adminSetFirestoreDocument, isFirebaseAdminConfigured } from './firebaseAdmin.ts';

type Fields = Record<string, unknown>;

const FESTIVAL_KEYS = new Set(['mode', 'banner', 'title', 'subtitle']);

/** Saved festive themes; defaults when never saved; null when they could not be read. */
export async function readOwnerFestive(): Promise<FestiveSettings | null> {
  if (!isFirebaseAdminConfigured()) return DEFAULT_FESTIVE_SETTINGS;
  const saved = await adminGetFirestoreDocument('portfolio_settings', 'festive');
  return saved ? sanitizeFestiveSettings(saved) : DEFAULT_FESTIVE_SETTINGS;
}

/** What festive.get returns: the settings plus what visitors see right now. */
export function describeFestive(settings: FestiveSettings, now = new Date()) {
  const active = activeFestival(settings, now);
  return {
    enabled: settings.enabled,
    showingNow: active ? FESTIVALS[active].name : 'none',
    festivals: Object.fromEntries(
      FESTIVAL_IDS.map((id) => [id, { name: FESTIVALS[id].name, ...settings.festivals[id] }])
    ),
  };
}

export function festivePatchSchema(): Record<string, unknown> {
  const festival = {
    type: 'object',
    additionalProperties: false,
    properties: {
      mode: { type: 'string', enum: ['auto', 'on', 'off'], description: 'auto follows the dates, on shows it now, off hides it' },
      banner: { type: 'boolean', description: 'Show the greeting banner' },
      title: { type: 'string', description: `Banner title, up to ${FESTIVE_TITLE_MAX} characters; empty uses the default greeting` },
      subtitle: { type: 'string', description: `Banner subtitle, up to ${FESTIVE_SUBTITLE_MAX} characters` },
    },
  };
  return {
    type: 'object',
    additionalProperties: false,
    properties: {
      enabled: { type: 'boolean', description: 'Master switch for every festive theme' },
      festivals: {
        type: 'object',
        additionalProperties: false,
        description: 'Only the festivals that change',
        properties: Object.fromEntries(FESTIVAL_IDS.map((id) => [id, { ...festival, description: FESTIVALS[id].name }])),
      },
    },
  };
}

/**
 * Merge a requested change into the current settings. Returns only what changes, or null when
 * nothing valid was sent. Turning a festival on sets any other forced-on festival back to auto.
 */
export function sanitizeFestivePatch(
  input: unknown,
  current: FestiveSettings
): { before: Fields; after: Fields; next: FestiveSettings } | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const raw = input as Fields;
  const draft: FestiveSettings = { enabled: current.enabled, festivals: { ...current.festivals } };
  let valid = false;
  if (typeof raw.enabled === 'boolean') {
    draft.enabled = raw.enabled;
    valid = true;
  }
  const festivals = raw.festivals && typeof raw.festivals === 'object' ? (raw.festivals as Fields) : {};
  let forced: FestivalId | null = null;
  for (const [id, value] of Object.entries(festivals)) {
    if (!isFestivalId(id) || !value || typeof value !== 'object') continue;
    const change = value as Fields;
    const entry = { ...draft.festivals[id] };
    if (change.mode === 'auto' || change.mode === 'on' || change.mode === 'off') entry.mode = change.mode;
    else if ('mode' in change) continue;
    if (typeof change.banner === 'boolean') entry.banner = change.banner;
    if (typeof change.title === 'string') entry.title = change.title;
    if (typeof change.subtitle === 'string') entry.subtitle = change.subtitle;
    if (!Object.keys(change).some((key) => FESTIVAL_KEYS.has(key))) continue;
    draft.festivals[id] = entry;
    if (entry.mode === 'on') forced = id;
    valid = true;
  }
  if (!valid) return null;
  if (forced) {
    for (const id of FESTIVAL_IDS) {
      if (id !== forced && draft.festivals[id].mode === 'on') draft.festivals[id] = { ...draft.festivals[id], mode: 'auto' };
    }
  }
  const next = sanitizeFestiveSettings(draft);
  const before: Fields = {};
  const after: Fields = {};
  if (next.enabled !== current.enabled) {
    before['Festive themes'] = current.enabled;
    after['Festive themes'] = next.enabled;
  }
  for (const id of FESTIVAL_IDS) {
    const was = current.festivals[id];
    const now = next.festivals[id];
    const name = FESTIVALS[id].name;
    if (was.mode !== now.mode) {
      before[name] = was.mode;
      after[name] = now.mode;
    }
    if (was.banner !== now.banner) {
      before[`${name} banner`] = was.banner;
      after[`${name} banner`] = now.banner;
    }
    if (was.title !== now.title) {
      before[`${name} title`] = was.title;
      after[`${name} title`] = now.title;
    }
    if (was.subtitle !== now.subtitle) {
      before[`${name} subtitle`] = was.subtitle;
      after[`${name} subtitle`] = now.subtitle;
    }
  }
  return { before, after, next };
}

/** Full write, the same as Save in the Festive Themes panel. */
export async function saveOwnerFestive(
  actorUid: string,
  next: FestiveSettings
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isFirebaseAdminConfigured()) return { ok: false, error: 'Festive themes can only be saved when the site database is connected.' };
  const clean = sanitizeFestiveSettings(next);
  const saved = await adminSetFirestoreDocument('portfolio_settings', 'festive', { ...clean, updatedByUid: actorUid });
  return saved ? { ok: true } : { ok: false, error: 'Unable to save festive themes.' };
}
