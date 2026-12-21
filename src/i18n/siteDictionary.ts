import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { Dictionary } from './domTranslator';
import { DEFAULT_SITE_LOCALE, type SiteLocaleId } from './locales';
import { MESSAGES, type MessageKey } from './translate';

/** One lazily loaded, content-hashed chunk per language: English visitors download none. */
const BUNDLED = import.meta.glob<Record<string, string>>('./dictionaries/*.json', { import: 'default' });

export const SITE_TRANSLATIONS_COLLECTION = 'site_translations';

export type TranslationEntries = Record<string, string>;

/** The hand-translated t() messages, keyed by English text, for places that reuse the same words. */
function messageEntries(locale: SiteLocaleId): TranslationEntries {
  const out: TranslationEntries = {};
  for (const [key, english] of Object.entries(MESSAGES[DEFAULT_SITE_LOCALE])) {
    const translated = MESSAGES[locale]?.[key as MessageKey];
    if (english && translated && !english.includes('{')) out[english] = translated;
  }
  return out;
}

export async function loadBundledTranslations(locale: SiteLocaleId): Promise<TranslationEntries> {
  const bundled = (await BUNDLED[`./dictionaries/${locale}.json`]?.()) ?? {};
  return { ...messageEntries(locale), ...bundled };
}

/** Owner corrections and translations of CMS edits: { entries: { [hash]: { s: source, t: translation } } }. */
export function parseOverrideEntries(data: unknown): TranslationEntries {
  const entries = (data as { entries?: unknown } | undefined)?.entries;
  const out: TranslationEntries = {};
  if (!entries || typeof entries !== 'object') return out;
  for (const entry of Object.values(entries as Record<string, unknown>)) {
    const { s, t } = (entry ?? {}) as { s?: unknown; t?: unknown };
    if (typeof s === 'string' && typeof t === 'string' && s && t) out[s] = t;
  }
  return out;
}

export async function loadOverrideTranslations(locale: SiteLocaleId): Promise<TranslationEntries> {
  const snap = await getDoc(doc(db, SITE_TRANSLATIONS_COLLECTION, locale));
  return snap.exists() ? parseOverrideEntries(snap.data()) : {};
}

/**
 * Calls `apply` as soon as the bundled dictionary is ready, then again if the owner has overrides
 * (a slow or blocked Firestore must not delay the page). Null = English.
 */
export async function loadSiteDictionary(
  locale: SiteLocaleId,
  apply: (dict: Dictionary | null) => void,
): Promise<void> {
  if (locale === DEFAULT_SITE_LOCALE) {
    apply(null);
    return;
  }
  const overridesPromise = loadOverrideTranslations(locale).catch(() => ({}) as TranslationEntries);
  const bundled = await loadBundledTranslations(locale).catch(() => ({}) as TranslationEntries);
  apply(new Dictionary(locale, Object.entries(bundled)));
  const overrides = await overridesPromise;
  if (Object.keys(overrides).length > 0) {
    apply(new Dictionary(locale, Object.entries({ ...bundled, ...overrides })));
  }
}
