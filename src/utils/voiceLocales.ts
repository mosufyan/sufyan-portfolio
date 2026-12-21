/**
 * Shared voice/chat locale catalog for multilingual replies (text + PTT + S2S).
 * Also the catalog for site-text languages (src/i18n); these packs control reply language + accent hints.
 */

export const VOICE_LOCALE_IDS = [
  'en-US',
  'en-GB',
  'hi-IN',
  'te-IN',
  'kn-IN',
  'ta-IN',
  'ur-IN',
  'ar-SA',
] as const;

export type VoiceLocaleId = (typeof VOICE_LOCALE_IDS)[number];

export const DEFAULT_VOICE_LOCALE_ID: VoiceLocaleId = 'en-US';

export interface VoiceLocaleProfile {
  id: VoiceLocaleId;
  /** Short English label for owner console / analytics. */
  label: string;
  /** Native / visitor-facing label. */
  nativeLabel: string;
  /** Human reply language name for LLM/S2S instructions. */
  replyLanguage: string;
  /** Accent hint for spoken English or regional speech. */
  accent: string;
  /** Grok STT language hint. */
  sttLanguage: string;
  /** Grok TTS language code. */
  ttsLanguage: string;
}

export interface PublicVoiceLocaleOption {
  id: VoiceLocaleId;
  label: string;
  nativeLabel: string;
}

const CATALOG: Record<VoiceLocaleId, VoiceLocaleProfile> = {
  'en-US': {
    id: 'en-US',
    label: 'English (US)',
    nativeLabel: 'English (US)',
    replyLanguage: 'English',
    accent: 'clear American (USA) accent',
    sttLanguage: 'en',
    ttsLanguage: 'en',
  },
  'en-GB': {
    id: 'en-GB',
    label: 'English (UK)',
    nativeLabel: 'English (UK)',
    replyLanguage: 'English',
    accent: 'clear British (UK) accent',
    sttLanguage: 'en',
    ttsLanguage: 'en',
  },
  'hi-IN': {
    id: 'hi-IN',
    label: 'Hindi',
    nativeLabel: 'हिन्दी',
    replyLanguage: 'Hindi',
    accent: 'natural Indian Hindi accent',
    sttLanguage: 'hi',
    ttsLanguage: 'hi',
  },
  'te-IN': {
    id: 'te-IN',
    label: 'Telugu',
    nativeLabel: 'తెలుగు',
    replyLanguage: 'Telugu',
    accent: 'natural Indian Telugu accent',
    sttLanguage: 'te',
    ttsLanguage: 'te',
  },
  'kn-IN': {
    id: 'kn-IN',
    label: 'Kannada',
    nativeLabel: 'ಕನ್ನಡ',
    replyLanguage: 'Kannada',
    accent: 'natural Indian Kannada accent',
    sttLanguage: 'kn',
    ttsLanguage: 'kn',
  },
  'ta-IN': {
    id: 'ta-IN',
    label: 'Tamil',
    nativeLabel: 'தமிழ்',
    replyLanguage: 'Tamil',
    accent: 'natural Indian Tamil accent',
    sttLanguage: 'ta',
    ttsLanguage: 'ta',
  },
  'ur-IN': {
    id: 'ur-IN',
    label: 'Urdu',
    nativeLabel: 'اردو',
    replyLanguage: 'Urdu',
    accent: 'natural Indian Urdu accent',
    sttLanguage: 'ur',
    ttsLanguage: 'ur',
  },
  'ar-SA': {
    id: 'ar-SA',
    label: 'Arabic',
    nativeLabel: 'العربية',
    replyLanguage: 'Arabic',
    accent: 'clear Modern Standard Arabic accent',
    sttLanguage: 'ar',
    ttsLanguage: 'ar',
  },
};

export function isVoiceLocaleId(value: unknown): value is VoiceLocaleId {
  return typeof value === 'string' && (VOICE_LOCALE_IDS as readonly string[]).includes(value);
}

export function getVoiceLocale(id: VoiceLocaleId | string | null | undefined): VoiceLocaleProfile {
  if (isVoiceLocaleId(id)) return CATALOG[id];
  return CATALOG[DEFAULT_VOICE_LOCALE_ID];
}

/** Owner-enabled list; empty/invalid → `[en-US]`. Missing input → full catalog. */
export function sanitizeEnabledVoiceLocales(input: unknown): VoiceLocaleId[] {
  if (input === undefined || input === null) return [...VOICE_LOCALE_IDS];
  if (!Array.isArray(input)) return [DEFAULT_VOICE_LOCALE_ID];
  const seen = new Set<VoiceLocaleId>();
  const out: VoiceLocaleId[] = [];
  for (const item of input) {
    if (!isVoiceLocaleId(item) || seen.has(item)) continue;
    seen.add(item);
    out.push(item);
  }
  return out.length > 0 ? out : [DEFAULT_VOICE_LOCALE_ID];
}

export function sanitizeVoiceLocaleDefault(
  input: unknown,
  enabled: readonly VoiceLocaleId[]
): VoiceLocaleId {
  const list = enabled.length > 0 ? enabled : [DEFAULT_VOICE_LOCALE_ID];
  if (isVoiceLocaleId(input) && list.includes(input)) return input;
  if (list.includes(DEFAULT_VOICE_LOCALE_ID)) return DEFAULT_VOICE_LOCALE_ID;
  return list[0];
}

export function resolveVoiceLocaleId(
  requested: unknown,
  enabled: readonly VoiceLocaleId[],
  fallback: VoiceLocaleId = DEFAULT_VOICE_LOCALE_ID
): VoiceLocaleId {
  const list = enabled.length > 0 ? enabled : [DEFAULT_VOICE_LOCALE_ID];
  const defaultId = list.includes(fallback)
    ? fallback
    : list.includes(DEFAULT_VOICE_LOCALE_ID)
      ? DEFAULT_VOICE_LOCALE_ID
      : list[0];
  if (isVoiceLocaleId(requested) && list.includes(requested)) return requested;
  return defaultId;
}

export function listPublicVoiceLocales(
  enabled: readonly VoiceLocaleId[]
): PublicVoiceLocaleOption[] {
  return sanitizeEnabledVoiceLocales([...enabled]).map((id) => {
    const locale = CATALOG[id];
    return { id: locale.id, label: locale.label, nativeLabel: locale.nativeLabel };
  });
}

/** Instruction fragment for LLM / realtime voice system prompts. */
export function voiceLocaleReplyInstruction(id: VoiceLocaleId | string | null | undefined): string {
  const locale = getVoiceLocale(id);
  if (locale.id === 'en-US' || locale.id === 'en-GB') {
    return `Reply in ${locale.replyLanguage} using a ${locale.accent}. Keep proper nouns (names, employers, product names) accurate.`;
  }
  return `Reply in ${locale.replyLanguage} (${locale.nativeLabel}) using a ${locale.accent}. Keep English proper nouns (names, employers, certifications) accurate; do not invent translations for brand names.`;
}

export function voiceLocaleNeedsTranslation(id: VoiceLocaleId | string | null | undefined): boolean {
  const locale = getVoiceLocale(id);
  return locale.id !== 'en-US' && locale.id !== 'en-GB';
}
