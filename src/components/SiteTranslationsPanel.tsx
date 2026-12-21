import { useEffect, useMemo, useState, type KeyboardEvent } from 'react';
import { AlertTriangle, Check, Languages, Loader2, Sparkles } from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import { usePortfolioContent } from '../contexts/PortfolioContentContext';
import { collectCmsStrings, translationBatches } from '../i18n/cmsStrings';
import { Dictionary } from '../i18n/domTranslator';
import {
  DEFAULT_SITE_LOCALE,
  SITE_LOCALE_IDS,
  localeDirection,
  siteLocaleLabel,
  type SiteLocaleId,
} from '../i18n/locales';
import {
  loadBundledTranslations,
  loadOverrideTranslations,
  type TranslationEntries,
} from '../i18n/siteDictionary';

const MAX_RESULTS = 25;
const LOCALES = SITE_LOCALE_IDS.filter((id) => id !== DEFAULT_SITE_LOCALE);

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`/api/owner/i18n/${path}`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(json.error || 'Unable to reach the translation service.');
  return json;
}

type Loaded = { locale: SiteLocaleId; bundled: TranslationEntries; overrides: TranslationEntries; keep: Set<string> };

/** Owner control: how much of the current CMS text each language covers, and corrections to any text. */
export default function SiteTranslationsPanel({ isLight }: { isLight: boolean }) {
  const { announcements, effectivePortfolioSettings: settings } = useFirebase();
  const content = usePortfolioContent();
  const sources = useMemo(
    () =>
      collectCmsStrings({
        announcements,
        disciplines: content.disciplines,
        experience: content.workExperience,
        awards: content.awards,
        certifications: content.certifications,
        recommendations: content.recommendations,
        notices: [settings.availabilityText, settings.maintenanceMessage, settings.incidentMessage],
      }),
    [announcements, content, settings.availabilityText, settings.maintenanceMessage, settings.incidentMessage],
  );
  return <SiteTranslationsEditor isLight={isLight} sources={sources} />;
}

export function SiteTranslationsEditor({ isLight, sources }: { isLight: boolean; sources: readonly string[] }) {
  const [locale, setLocale] = useState<SiteLocaleId>('hi-IN');
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [query, setQuery] = useState('');
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [drafts, setDrafts] = useState<TranslationEntries>({});
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const rowCard = isLight ? 'border-slate-200 bg-slate-50/70' : 'border-slate-800/80 bg-[#070b14]';
  const titleCls = isLight ? 'text-slate-900' : 'text-white';
  const mutedCls = isLight ? 'text-slate-600' : 'text-slate-400';
  const fieldCls = `w-full rounded-lg border px-3 py-2 text-xs focus:outline-none ${
    isLight
      ? 'border-slate-300 bg-white text-slate-900 placeholder-slate-500 focus:border-sky-500'
      : 'border-slate-700 bg-[#070b14] text-slate-100 placeholder-slate-400 focus:border-cyan-500'
  }`;
  const buttonCls = `rounded-lg border px-3 py-2 text-xs font-medium disabled:opacity-60 ${
    isLight
      ? 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
      : 'border-slate-700 bg-slate-900 text-slate-100 hover:bg-slate-800'
  }`;
  const labelCls = `block text-[10px] font-mono uppercase mb-1 ${mutedCls}`;

  useEffect(() => {
    let cancelled = false;
    setLoaded(null);
    setDrafts({});
    setMessage(null);
    void (async () => {
      const [bundled, keep, overrides] = await Promise.all([
        loadBundledTranslations(locale),
        import('../i18n/keepEnglish.json').then((m) => new Set<string>(m.default)),
        loadOverrideTranslations(locale).catch(() => null),
      ]);
      if (cancelled) return;
      setLoaded({ locale, bundled, keep, overrides: overrides ?? {} });
      if (!overrides) setMessage({ ok: false, text: 'Saved corrections could not be loaded; showing the built-in text.' });
    })().catch(() => {
      if (!cancelled) setMessage({ ok: false, text: 'Unable to load this language. Please reload the page.' });
    });
    return () => {
      cancelled = true;
    };
  }, [locale]);

  const dictionary = useMemo(
    () => (loaded ? new Dictionary(loaded.locale, Object.entries({ ...loaded.bundled, ...loaded.overrides })) : null),
    [loaded],
  );
  // British English only stores spelling changes, so "not in the dictionary" is not a gap there.
  const missing = useMemo(
    () =>
      dictionary && loaded && locale !== 'en-GB'
        ? sources.filter((s) => !loaded.keep.has(s) && dictionary.lookup(s) === null)
        : [],
    [dictionary, loaded, locale, sources],
  );
  const missingSet = useMemo(() => new Set(missing), [missing]);

  const results = useMemo(() => {
    if (!loaded || !dictionary) return [];
    if (onlyMissing) return missing;
    const needle = query.trim().toLowerCase();
    if (needle.length < 2) return [];
    const all = new Set([...sources, ...Object.keys(loaded.overrides), ...Object.keys(loaded.bundled)]);
    return [...all].filter(
      (s) => s.toLowerCase().includes(needle) || (dictionary.lookup(s) ?? '').toLowerCase().includes(needle),
    );
  }, [loaded, dictionary, onlyMissing, missing, query, sources]);

  const addOverrides = (entries: TranslationEntries) =>
    setLoaded((prev) => {
      if (!prev || prev.locale !== locale) return prev;
      const overrides = { ...prev.overrides, ...entries };
      for (const [s, t] of Object.entries(entries)) if (!t) delete overrides[s];
      return { ...prev, overrides };
    });

  const save = async (source: string, translation: string) => {
    if (busy) return;
    setBusy(source);
    setMessage(null);
    try {
      await post('override', { locale, source, translation });
      addOverrides({ [source]: translation.trim() });
      setDrafts(({ [source]: _saved, ...rest }) => rest);
      setMessage({
        ok: true,
        text: translation.trim() ? 'Saved. Visitors see it the next time they open the site.' : 'Built-in text restored.',
      });
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error ? error.message : 'Unable to save.' });
    } finally {
      setBusy('');
    }
  };

  const translateMissing = async () => {
    if (busy || missing.length === 0) return;
    setBusy('translate');
    setMessage(null);
    let done = 0;
    try {
      for (const strings of translationBatches(missing)) {
        const { translations } = await post<{ translations: TranslationEntries }>('translate', { locale, strings });
        addOverrides(translations);
        done += Object.keys(translations).length;
      }
      setMessage({ ok: true, text: `Translated ${done} of ${missing.length} texts. Search below to review them.` });
    } catch (error) {
      const why = error instanceof Error ? error.message : 'Unable to translate.';
      setMessage({ ok: false, text: done ? `${why} ${done} texts were translated before that.` : why });
    } finally {
      setBusy('');
    }
  };

  // This panel sits inside the Site Controls form: Enter must not submit that form.
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Enter' && event.target instanceof HTMLInputElement) event.preventDefault();
  };

  const covered = sources.length - missing.length;

  return (
    <section
      aria-labelledby="site-translations-title"
      data-testid="site-translations-panel"
      onKeyDown={onKeyDown}
      className={`rounded-xl border p-3.5 space-y-3 ${rowCard}`}
    >
      <div>
        <h4 id="site-translations-title" className={`flex items-center gap-1.5 text-xs font-semibold ${titleCls}`}>
          <Languages className="w-3.5 h-3.5" aria-hidden="true" />
          Site translations
        </h4>
        <p className={`mt-1 text-[11px] leading-relaxed ${mutedCls}`}>
          Text you add or edit in the console shows in English until it is translated here. Names of people,
          companies, certificates, awards and technologies stay in English.
        </p>
      </div>

      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end">
        <label className="flex-1">
          <span className={labelCls}>Language</span>
          <select
            value={locale}
            disabled={Boolean(busy)}
            onChange={(e) => setLocale(e.target.value as SiteLocaleId)}
            className={fieldCls}
          >
            {LOCALES.map((id) => (
              <option key={id} value={id}>
                {siteLocaleLabel(id).label}
              </option>
            ))}
          </select>
        </label>
        {locale !== 'en-GB' && (
          <button
            type="button"
            onClick={() => void translateMissing()}
            disabled={Boolean(busy) || missing.length === 0}
            className={`inline-flex items-center justify-center gap-1.5 ${buttonCls}`}
          >
            {busy === 'translate' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            {busy === 'translate' ? 'Translating…' : `Translate missing (${missing.length})`}
          </button>
        )}
      </div>

      <p className={`text-[11px] ${mutedCls}`} data-testid="site-translations-coverage">
        {!loaded
          ? 'Loading…'
          : locale === 'en-GB'
            ? 'British English follows the US text; only spelling differs.'
            : `${covered} of ${sources.length} of your current texts are translated.`}
        {loaded && Object.keys(loaded.overrides).length > 0 && ` ${Object.keys(loaded.overrides).length} changed by you.`}
      </p>

      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end">
        <label className="flex-1">
          <span className={labelCls}>Find a text (English or translated)</span>
          <input
            type="search"
            value={query}
            disabled={onlyMissing}
            placeholder="At least 2 letters"
            onChange={(e) => setQuery(e.target.value)}
            className={fieldCls}
          />
        </label>
        <label className={`flex items-center gap-2 py-2 text-xs cursor-pointer ${titleCls}`}>
          <input type="checkbox" checked={onlyMissing} onChange={(e) => setOnlyMissing(e.target.checked)} />
          Only missing
        </label>
      </div>

      {results.length > 0 && (
        <ul className="space-y-2">
          {results.slice(0, MAX_RESULTS).map((source) => {
            const current = dictionary?.lookup(source) ?? '';
            const value = drafts[source] ?? current;
            const changed = value.trim() !== '' && value.trim() !== current;
            const edited = loaded?.overrides[source] !== undefined;
            return (
              <li key={source} className={`rounded-lg border p-3 ${rowCard}`}>
                <p className={`text-xs whitespace-pre-line ${titleCls}`}>{source}</p>
                <textarea
                  aria-label={`Translation of: ${source.slice(0, 80)}`}
                  lang={locale}
                  dir={localeDirection(locale)}
                  rows={Math.min(8, Math.max(2, Math.ceil(source.length / 70)))}
                  maxLength={6000}
                  value={value}
                  placeholder={missingSet.has(source) ? 'Not translated yet' : ''}
                  onChange={(e) => setDrafts((prev) => ({ ...prev, [source]: e.target.value }))}
                  className={`mt-2 resize-y ${fieldCls}`}
                />
                <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
                  {edited && (
                    <button
                      type="button"
                      onClick={() => void save(source, '')}
                      disabled={Boolean(busy)}
                      className={buttonCls}
                    >
                      {loaded?.bundled[source] ? 'Restore built-in text' : 'Remove translation'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void save(source, value)}
                    disabled={Boolean(busy) || !changed}
                    className={buttonCls}
                  >
                    {busy === source ? 'Saving…' : 'Save'}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {results.length > MAX_RESULTS && (
        <p className={`text-[11px] ${mutedCls}`}>
          Showing {MAX_RESULTS} of {results.length}. Type more letters to narrow it down.
        </p>
      )}
      {loaded && !onlyMissing && query.trim().length >= 2 && results.length === 0 && (
        <p className={`text-[11px] ${mutedCls}`}>No text matches “{query.trim()}”.</p>
      )}

      {message && (
        <p
          role={message.ok ? 'status' : 'alert'}
          className={`flex items-start gap-1.5 text-[11px] ${
            message.ok
              ? isLight ? 'text-emerald-700' : 'text-emerald-300'
              : isLight ? 'text-rose-700' : 'text-rose-300'
          }`}
        >
          {message.ok ? (
            <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          )}
          {message.text}
        </p>
      )}
    </section>
  );
}
