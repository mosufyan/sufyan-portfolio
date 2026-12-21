import { ar } from './messages/ar';
import { en, type MessageKey, type Messages } from './messages/en';
import { enGB } from './messages/enGB';
import { hi } from './messages/hi';
import { kn } from './messages/kn';
import { ta } from './messages/ta';
import { te } from './messages/te';
import { ur } from './messages/ur';
import { markRtlText, type SiteLocaleId } from './locales';

export type { MessageKey } from './messages/en';
export type TranslateVars = Record<string, string | number>;

export const MESSAGES: Record<SiteLocaleId, Partial<Messages>> = {
  'en-US': en,
  'en-GB': enGB,
  'hi-IN': hi,
  'te-IN': te,
  'kn-IN': kn,
  'ta-IN': ta,
  'ur-IN': ur,
  'ar-SA': ar,
};

/** Look up a message (falling back to English) and fill {placeholders}. */
export function translate(locale: SiteLocaleId, key: MessageKey, vars?: TranslateVars): string {
  const template = MESSAGES[locale]?.[key] ?? en[key];
  const text = vars
    ? template.replace(/\{(\w+)\}/g, (match, name: string) =>
        Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : match,
      )
    : template;
  return markRtlText(locale, text);
}
