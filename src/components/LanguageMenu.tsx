import { ChevronDown, Languages } from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider';
import { isSiteLocaleId, localeDirection, siteLocaleLabel, type SiteLocaleId } from '../i18n/locales';

interface LanguageMenuProps {
  /** `compact` = header pill (caller sets display, e.g. `hidden xl:inline-flex`); `full` = mobile menu row. */
  variant?: 'compact' | 'full';
  className?: string;
}

/** Short visible code for the header pill: EN, EN-GB, HI, TE, … */
function shortCode(locale: SiteLocaleId): string {
  return locale === 'en-GB' ? 'EN-GB' : locale.split('-')[0].toUpperCase();
}

/**
 * Site-text language picker. A native <select> keeps it keyboard / screen-reader / touch
 * friendly on every viewport. Renders nothing while the owner has only English enabled.
 *
 * The compact header pill shows only an icon + short code: a native select sizes itself to its
 * longest option, so the select is laid transparently over the pill instead of setting its width.
 */
export default function LanguageMenu({ variant = 'compact', className = '' }: LanguageMenuProps) {
  const { locale, enabledLocales, setLocale, t } = useI18n();
  if (enabledLocales.length <= 1) return null;

  const current = siteLocaleLabel(locale);
  const compact = variant === 'compact';

  const select = (
    <select
      value={locale}
      onChange={(e) => {
        if (isSiteLocaleId(e.target.value)) setLocale(e.target.value);
      }}
      aria-label={t('lang.menuAria', { language: current.nativeLabel })}
      title={t('lang.menu')}
      className={
        compact
          ? 'absolute inset-0 h-full w-full cursor-pointer opacity-0'
          : 'appearance-none bg-transparent h-full w-full cursor-pointer rounded-lg ps-9 pe-8 text-sm font-semibold focus:outline-none'
      }
    >
      {enabledLocales.map((id) => {
        const { label, nativeLabel } = siteLocaleLabel(id);
        return (
          <option key={id} value={id} lang={id} dir={localeDirection(id)} className="bg-slate-900 text-slate-100">
            {nativeLabel === label ? label : `${nativeLabel} — ${label}`}
          </option>
        );
      })}
    </select>
  );

  if (compact) {
    return (
      <div
        className={`relative items-center gap-1 shrink-0 h-9 px-2 rounded-lg border border-slate-700/80 bg-slate-900/60 text-slate-200 hover:border-cyan-500/50 focus-within:border-cyan-400 focus-within:ring-2 focus-within:ring-cyan-400/40 transition-colors ${className}`}
        data-testid="language-menu"
        translate="no"
      >
        <Languages className="w-4 h-4 text-cyan-400" aria-hidden="true" />
        <span className="text-[11px] font-mono font-semibold" aria-hidden="true">
          {shortCode(locale)}
        </span>
        <ChevronDown className="w-3 h-3 text-slate-400" aria-hidden="true" />
        {select}
      </div>
    );
  }

  return (
    <div
      className={`relative flex items-center shrink-0 h-11 w-full rounded-lg border border-slate-700/80 bg-slate-900/60 text-slate-200 hover:border-cyan-500/50 focus-within:border-cyan-400 transition-colors ${className}`}
      data-testid="language-menu-mobile"
      translate="no"
    >
      <Languages className="pointer-events-none absolute start-2.5 w-4 h-4 text-cyan-400" aria-hidden="true" />
      {select}
      <ChevronDown className="pointer-events-none absolute end-2 w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
    </div>
  );
}
