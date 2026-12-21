/**
 * Site Controls for the Owner Assistant. The list comes from PortfolioSettings itself and changes
 * are saved the way the console saves them, so a new control is available here automatically.
 */
import { buildOwnerPolicySyncPayload } from '../src/utils/ownerPolicySync.ts';
import {
  DEFAULT_PORTFOLIO_SETTINGS,
  portfolioSettingLabel,
  sanitizePortfolioSettings,
  toPublicPortfolioSettings,
  type PortfolioSettings,
} from '../src/utils/ownerGovernance.ts';
import { ARCADE_GAME_IDS, ARCADE_GAME_LABELS } from '../src/arcade/catalog.ts';
import { CASE_STUDIES } from '../src/data/caseStudies.ts';
import {
  adminGetFirestoreDocument,
  adminSetFirestoreDocument,
  isFirebaseAdminConfigured,
} from './firebaseAdmin.ts';

const ALL_KEYS = Object.keys(DEFAULT_PORTFOLIO_SETTINGS);

/** Readable, but set by hand: a made-up model or voice ID would break chat or voice. */
const MODEL_ID_KEYS = new Set(['chatLlmModel', 'voiceSttModel', 'voiceTtsVoiceId', 'voiceRealtimeModel']);

export const OWNER_ASSISTANT_READABLE_SETTINGS_KEYS = new Set<string>(ALL_KEYS);

/** Alert routing has its own tool (alerts.patchConfig). */
export const OWNER_ASSISTANT_PATCHABLE_SETTINGS_KEYS = new Set<string>(
  ALL_KEYS.filter((key) => !MODEL_ID_KEYS.has(key) && !key.startsWith('alert'))
);

/** Everything else is for the primary owner only, as in the console. */
const DELEGATE_SETTINGS_KEYS = new Set<string>([
  'enablePortfolioChat',
  'enableLiveChat',
  'enableChatLlm',
  'enableVoiceAgent',
  'enableVoiceRealtime',
  'enableContactForm',
  'enableCvDownloads',
  'enablePwaInstall',
  'enablePortfolioArchitecture',
  'enableSiteTelemetry',
  'enableRoleFit',
  'notifyOnNewInquiry',
  'chatShowSuggestions',
  'chatOfferLiveAgent',
  'requireOtpForChat',
  'requireOtpForContact',
  'requireOtpForCv',
  'requireOtpForArchitecture',
  'requireOtpForCaseStudies',
  'requireOtpForRoleFit',
]);

export const PRIMARY_OWNER_ONLY_SETTINGS_KEYS = new Set<string>(
  [...OWNER_ASSISTANT_PATCHABLE_SETTINGS_KEYS].filter((key) => !DELEGATE_SETTINGS_KEYS.has(key))
);

/** JSON schema so the model sees every control by key, type and console label. */
export function settingsPatchSchema(): Record<string, unknown> {
  const properties: Record<string, unknown> = {};
  for (const key of OWNER_ASSISTANT_PATCHABLE_SETTINGS_KEYS) {
    const sample = DEFAULT_PORTFOLIO_SETTINGS[key as keyof PortfolioSettings];
    const description = portfolioSettingLabel(key);
    properties[key] = Array.isArray(sample)
      ? { type: 'array', items: { type: 'string' }, description }
      : key === 'availabilityStatus'
        ? { type: 'string', enum: ['open', 'advisory', 'unavailable'], description }
        : { type: typeof sample, description };
  }
  return { type: 'object', properties, additionalProperties: false };
}

/** A game id, or the id whose title matches (case and punctuation ignored); otherwise the input unchanged. */
function arcadeGameId(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const wanted = norm(value);
  return ARCADE_GAME_IDS.find((id) => norm(id) === wanted || norm(ARCADE_GAME_LABELS[id].title) === wanted) ?? value;
}

function caseStudyId(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const wanted = norm(value);
  return CASE_STUDIES.find((study) => norm(study.id) === wanted || norm(study.title) === wanted)?.id ?? value;
}

/** Keep known keys with values the console itself would accept; drop the rest. */
export function sanitizeSettingsPatch(
  input: unknown,
  current: Record<string, unknown> = {}
): Record<string, unknown> | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const raw = { ...(input as Record<string, unknown>) };
  // Older name for the CV gate; on its own it has no effect.
  if ('strictOtpForAll' in raw) {
    raw.requireOtpForCv ??= raw.strictOtpForAll;
    delete raw.strictOtpForAll;
  }
  const out: Record<string, unknown> = {};
  for (const [key, given] of Object.entries(raw)) {
    if (!OWNER_ASSISTANT_PATCHABLE_SETTINGS_KEYS.has(key)) continue;
    // The model may name a game by its title ("Scale It!") instead of its id.
    const value =
      key === 'arcadeGamesEnabled' && Array.isArray(given)
        ? given.map(arcadeGameId)
        : key === 'arcadeFeaturedGame' && typeof given === 'string' && given.trim()
          ? arcadeGameId(given)
          : key === 'caseStudiesEnabled' && Array.isArray(given)
            ? given.map(caseStudyId)
            : given;
    const sample = DEFAULT_PORTFOLIO_SETTINGS[key as keyof PortfolioSettings];
    const allowEmpty = key === 'caseStudiesEnabled';
    if (Array.isArray(sample) ? !Array.isArray(value) || (!allowEmpty && !value.length) : typeof value !== typeof sample) continue;
    if (typeof value === 'number' && !Number.isFinite(value)) continue;
    const clean = sanitizePortfolioSettings({ ...current, ...raw, [key]: value } as Partial<PortfolioSettings>)[
      key as keyof PortfolioSettings
    ];
    // A rejected choice or link falls back to another value: do not propose that instead.
    if ((key === 'availabilityStatus' || key === 'chatVoiceLocaleDefault') && clean !== value) continue;
    if (key === 'bookingUrl' && !clean && String(value).trim()) continue;
    if (key === 'arcadeFeaturedGame' && clean !== value) continue;
    if (Array.isArray(value) && !value.every((item) => (clean as string[]).includes(item as string))) continue;
    out[key] = clean;
  }
  return Object.keys(out).length ? out : null;
}

/** Saved Site Controls, or null when they have never been saved or could not be read. */
async function loadSavedSettings(): Promise<PortfolioSettings | null> {
  if (!isFirebaseAdminConfigured()) return null;
  const saved = await adminGetFirestoreDocument('portfolio_settings', 'global');
  return saved ? sanitizePortfolioSettings(saved as Partial<PortfolioSettings>) : null;
}

export async function readOwnerSettings(runtimePolicy: object): Promise<PortfolioSettings> {
  return (await loadSavedSettings()) ?? sanitizePortfolioSettings(runtimePolicy as Partial<PortfolioSettings>);
}

/** Same three writes as Save in Site Controls: full settings, visitor settings, server policy. */
export async function saveOwnerSettingsPatch(
  actorUid: string,
  patch: Record<string, unknown>,
  runtimePolicy: object,
  saveRuntimePolicy: (next: Record<string, unknown>) => Promise<boolean>
): Promise<{ ok: true; before: PortfolioSettings; after: PortfolioSettings } | { ok: false; error: string }> {
  const durable = isFirebaseAdminConfigured();
  const saved = await loadSavedSettings();
  // Never build on defaults when the saved settings are unreadable: that would overwrite them.
  if (durable && !saved) {
    return {
      ok: false,
      error: 'Your saved settings could not be loaded, so nothing was changed. If you have never saved Site Controls, save them once first.',
    };
  }
  const before = saved ?? sanitizePortfolioSettings(runtimePolicy as Partial<PortfolioSettings>);
  const after = sanitizePortfolioSettings({ ...before, ...patch });
  if (durable) {
    if (!(await adminSetFirestoreDocument('portfolio_settings', 'global', { ...after, updatedByUid: actorUid }))) {
      return { ok: false, error: 'Unable to save settings.' };
    }
    if (
      !(await adminSetFirestoreDocument('portfolio_settings', 'public', {
        ...toPublicPortfolioSettings(after),
        updatedByUid: actorUid,
      }))
    ) {
      return { ok: false, error: 'Settings were saved, but the visitor site could not be updated. Open Site Controls and press Save.' };
    }
  }
  // Access rules are stored separately and must not be replaced from here.
  const { rules: _rules, ...policy } = buildOwnerPolicySyncPayload([], after);
  if (!(await saveRuntimePolicy(policy))) {
    return { ok: false, error: 'Settings were saved, but the server could not be updated. Open Site Controls and press Save.' };
  }
  return { ok: true, before, after };
}
