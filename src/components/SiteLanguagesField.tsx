import { Languages } from 'lucide-react';
import { DEFAULT_SITE_LOCALE, SITE_LOCALE_IDS, localeDirection, siteLocaleLabel, type SiteLocaleId } from '../i18n/locales';

interface SiteLanguagesFieldProps {
  value: readonly string[];
  onChange: (next: SiteLocaleId[]) => void;
  className?: string;
  titleClassName?: string;
  mutedClassName?: string;
  optionClassName?: string;
}

/**
 * Owner control: which site-text languages visitors may pick. English (US) is the
 * fallback for every string, so it is always on and cannot be unticked.
 */
export default function SiteLanguagesField({
  value,
  onChange,
  className = '',
  titleClassName = '',
  mutedClassName = '',
  optionClassName = '',
}: SiteLanguagesFieldProps) {
  const enabled = new Set(value);
  const count = SITE_LOCALE_IDS.filter((id) => id === DEFAULT_SITE_LOCALE || enabled.has(id)).length;

  const toggle = (id: SiteLocaleId) => {
    if (id === DEFAULT_SITE_LOCALE) return;
    const next = new Set(enabled);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    next.add(DEFAULT_SITE_LOCALE);
    onChange(SITE_LOCALE_IDS.filter((item) => next.has(item)));
  };

  return (
    <fieldset className={className} data-testid="site-languages-field">
      <legend className={`flex items-center gap-1.5 text-[10px] font-mono uppercase ${mutedClassName}`}>
        <Languages className="w-3.5 h-3.5" aria-hidden="true" />
        Site languages ({count}/{SITE_LOCALE_IDS.length})
      </legend>
      <p className={`mt-1 text-[11px] leading-relaxed ${mutedClassName}`}>
        Languages visitors can switch the whole site to. Translations are machine-drafted, so review a
        language before leaving it on, and correct it under Site translations. This console stays in English.
        With only English on, the language menu is hidden.
      </p>
      <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
        {SITE_LOCALE_IDS.map((id) => {
          const { label, nativeLabel } = siteLocaleLabel(id);
          const locked = id === DEFAULT_SITE_LOCALE;
          const checked = locked || enabled.has(id);
          return (
            <label
              key={id}
              className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-xs ${
                locked ? 'cursor-not-allowed opacity-80' : 'cursor-pointer'
              } ${optionClassName}`}
            >
              <input
                type="checkbox"
                className="mt-0.5"
                checked={checked}
                disabled={locked}
                onChange={() => toggle(id)}
                aria-describedby={locked ? 'site-lang-locked-hint' : undefined}
              />
              <span>
                <span className={`block font-medium ${titleClassName}`}>
                  <span lang={id} dir={localeDirection(id)}>
                    {nativeLabel}
                  </span>
                  {nativeLabel !== label ? <span className={`font-normal ${mutedClassName}`}> · {label}</span> : null}
                </span>
                <span className={`block text-[10px] font-mono ${mutedClassName}`}>
                  {id}
                  {localeDirection(id) === 'rtl' ? ' · right-to-left' : ''}
                  {locked ? <span id="site-lang-locked-hint"> · always on</span> : null}
                </span>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
