import {
  VOICE_LOCALE_IDS,
  getVoiceLocale,
  isVoiceLocaleId,
  type VoiceLocaleId,
} from '../utils/voiceLocales';

/** Site text uses the same 8 locales as the voice agent. */
export const SITE_LOCALE_IDS = VOICE_LOCALE_IDS;
export type SiteLocaleId = VoiceLocaleId;
export const DEFAULT_SITE_LOCALE: SiteLocaleId = 'en-US';
export const SITE_LOCALE_STORAGE_KEY = 'portfolio-site-locale';

const RTL_LOCALES: ReadonlySet<SiteLocaleId> = new Set(['ur-IN', 'ar-SA']);

export function isSiteLocaleId(value: unknown): value is SiteLocaleId {
  return isVoiceLocaleId(value);
}

export function localeDirection(locale: SiteLocaleId): 'rtl' | 'ltr' {
  return RTL_LOCALES.has(locale) ? 'rtl' : 'ltr';
}

/** BCP-47 tag for <html lang>. */
export function localeLangTag(locale: SiteLocaleId): string {
  return locale;
}

export function siteLocaleLabel(locale: SiteLocaleId): { label: string; nativeLabel: string } {
  const profile = getVoiceLocale(locale);
  return { label: profile.label, nativeLabel: profile.nativeLabel };
}

/**
 * Owner-enabled site languages. Missing/invalid → all locales; en-US is always kept
 * (it is the fallback for every untranslated string), and catalog order is preserved.
 */
export function sanitizeSiteLocales(input: unknown): SiteLocaleId[] {
  if (!Array.isArray(input)) return [...SITE_LOCALE_IDS];
  const wanted = new Set(input.filter(isSiteLocaleId));
  wanted.add(DEFAULT_SITE_LOCALE);
  return SITE_LOCALE_IDS.filter((id) => wanted.has(id));
}

/**
 * Pick the visitor's locale: saved choice, then browser languages (exact tag, then
 * language prefix), then en-US — always restricted to the enabled list.
 */
export function resolveSiteLocale(
  enabled: readonly SiteLocaleId[],
  saved: string | null | undefined,
  browserLanguages: readonly string[] = [],
): SiteLocaleId {
  const allowed = new Set(enabled);
  if (saved && isSiteLocaleId(saved) && allowed.has(saved)) return saved;
  for (const raw of browserLanguages) {
    const tag = raw.trim();
    if (!tag) continue;
    const exact = enabled.find((id) => id.toLowerCase() === tag.toLowerCase());
    if (exact) return exact;
    const prefix = tag.split('-')[0].toLowerCase();
    const byPrefix = enabled.find((id) => id.split('-')[0].toLowerCase() === prefix);
    if (byPrefix) return byPrefix;
  }
  return DEFAULT_SITE_LOCALE;
}

/**
 * RTL pages take each text's direction from its first letter (src/index.css), so an Urdu or Arabic
 * sentence that opens with an English word ("OTP سے…") would be laid out left to right. An invisible
 * right-to-left mark at the start fixes the order.
 */
export function markRtlText(locale: SiteLocaleId, text: string): string {
  if (localeDirection(locale) !== 'rtl' || !/\p{Script=Arabic}/u.test(text)) return text;
  const first = /\p{L}/u.exec(text)![0];
  return /\p{Script=Arabic}/u.test(first) ? text : `\u200F${text}`;
}
