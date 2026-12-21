import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useFirebase } from '../contexts/FirebaseContext';
import {
  DEFAULT_SITE_LOCALE,
  SITE_LOCALE_STORAGE_KEY,
  localeDirection,
  localeLangTag,
  resolveSiteLocale,
  sanitizeSiteLocales,
  type SiteLocaleId,
} from './locales';
import { DomTranslator, translateText, type Dictionary } from './domTranslator';
import { loadSiteDictionary } from './siteDictionary';
import { translate, type MessageKey, type TranslateVars } from './translate';

export interface I18nContextValue {
  locale: SiteLocaleId;
  dir: 'ltr' | 'rtl';
  enabledLocales: SiteLocaleId[];
  setLocale: (locale: SiteLocaleId) => void;
  t: (key: MessageKey, vars?: TranslateVars) => string;
  /** Translate catalog English for places the page translator can't reach (text drawn on a canvas). */
  translateSource: (english: string) => string;
}

const fallback: I18nContextValue = {
  locale: DEFAULT_SITE_LOCALE,
  dir: 'ltr',
  enabledLocales: [DEFAULT_SITE_LOCALE],
  setLocale: () => {},
  t: (key, vars) => translate(DEFAULT_SITE_LOCALE, key, vars),
  translateSource: (english) => english,
};

export const I18nContext = createContext<I18nContextValue>(fallback);

function readSaved(): string | null {
  try {
    return window.localStorage.getItem(SITE_LOCALE_STORAGE_KEY);
  } catch {
    return null;
  }
}

function browserLanguages(): string[] {
  if (typeof navigator === 'undefined') return [];
  return Array.from(navigator.languages ?? [navigator.language].filter(Boolean));
}

/** `?lang=hi-IN` (from shared links / e2e) wins over the saved choice for this visit. */
function readQueryLocale(): string | null {
  try {
    return new URLSearchParams(window.location.search).get('lang');
  } catch {
    return null;
  }
}

/** Longest the page stays hidden while the first dictionary downloads; then English shows. */
const FIRST_LOAD_TIMEOUT_MS = 2500;

export function I18nProvider({ children }: { children: ReactNode }) {
  const { effectivePortfolioSettings } = useFirebase();
  const enabledLocales = useMemo(
    () => sanitizeSiteLocales(effectivePortfolioSettings.siteLocalesEnabled),
    [effectivePortfolioSettings.siteLocalesEnabled],
  );
  const [chosen, setChosen] = useState<string | null>(() => readQueryLocale() ?? readSaved());

  const locale = useMemo(
    () => resolveSiteLocale(enabledLocales, chosen, browserLanguages()),
    [enabledLocales, chosen],
  );
  const dir = localeDirection(locale);
  const firstDictionaryShown = useRef(false);
  const [dictionary, setDictionary] = useState<Dictionary | null>(null);

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.lang = localeLangTag(locale);
    root.dir = dir;
  }, [locale, dir]);

  // Content and dialogs: swap the rendered English for the visitor's language (domTranslator.ts).
  const translatorRef = useRef<DomTranslator | null>(null);
  useLayoutEffect(() => {
    translatorRef.current ??= new DomTranslator(document.body);
    const translator = translatorRef.current;
    const root = document.documentElement;
    let cancelled = false;
    let timer = 0;
    const reveal = () => {
      window.clearTimeout(timer);
      root.removeAttribute('data-i18n-loading');
    };
    if (locale !== DEFAULT_SITE_LOCALE && !firstDictionaryShown.current) {
      // First visit in another language: no flash of English.
      root.setAttribute('data-i18n-loading', '');
      timer = window.setTimeout(reveal, FIRST_LOAD_TIMEOUT_MS);
    }
    firstDictionaryShown.current = true;
    void loadSiteDictionary(locale, (dict) => {
      if (cancelled) return;
      translator.setDictionary(dict);
      setDictionary(dict);
      reveal();
    });
    return () => {
      cancelled = true;
      reveal();
    };
  }, [locale]);
  useEffect(() => () => translatorRef.current?.disconnect(), []);

  const setLocale = useCallback((next: SiteLocaleId) => {
    setChosen(next);
    try {
      window.localStorage.setItem(SITE_LOCALE_STORAGE_KEY, next);
    } catch {
      /* storage unavailable (private mode) — choice lasts for this visit */
    }
  }, []);

  const t = useCallback((key: MessageKey, vars?: TranslateVars) => translate(locale, key, vars), [locale]);

  const translateSource = useCallback(
    (english: string) => (dictionary && translateText(dictionary, english)) ?? english,
    [dictionary],
  );

  const value = useMemo<I18nContextValue>(
    () => ({ locale, dir, enabledLocales, setLocale, t, translateSource }),
    [locale, dir, enabledLocales, setLocale, t, translateSource],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
