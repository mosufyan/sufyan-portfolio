import { localeLangTag, type SiteLocaleId } from './locales';

/**
 * Portfolio dates are free text ("Sep 2019 — Aug 2026 · 6 yrs 11 mos", "AUG 2017") and the owner
 * can add new ones in the CMS, so they are translated by pattern instead of by dictionary.
 */

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const FULL = [
  'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december',
];

interface DateWords {
  present: string;
  year: [one: string, many: string];
  month: [one: string, many: string];
}

const WORDS: Partial<Record<SiteLocaleId, DateWords>> = {
  'hi-IN': { present: 'वर्तमान', year: ['वर्ष', 'वर्ष'], month: ['माह', 'माह'] },
  'te-IN': { present: 'ప్రస్తుతం', year: ['సంవత్సరం', 'సంవత్సరాలు'], month: ['నెల', 'నెలలు'] },
  'kn-IN': { present: 'ಪ್ರಸ್ತುತ', year: ['ವರ್ಷ', 'ವರ್ಷಗಳು'], month: ['ತಿಂಗಳು', 'ತಿಂಗಳುಗಳು'] },
  'ta-IN': { present: 'தற்போது', year: ['ஆண்டு', 'ஆண்டுகள்'], month: ['மாதம்', 'மாதங்கள்'] },
  'ur-IN': { present: 'تاحال', year: ['سال', 'سال'], month: ['ماہ', 'ماہ'] },
  'ar-SA': { present: 'حتى الآن', year: ['سنة', 'سنوات'], month: ['شهر', 'أشهر'] },
};

function monthIndex(word: string): number {
  const w = word.toLowerCase().replace(/\.$/, '');
  const full = FULL.indexOf(w);
  return full >= 0 ? full : MONTHS.indexOf(w === 'sept' ? 'sep' : w);
}

function monthName(locale: SiteLocaleId, index: number): string {
  return new Intl.DateTimeFormat(`${localeLangTag(locale)}-u-ca-gregory-nu-latn`, {
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(2020, index, 15)));
}

function plural(locale: SiteLocaleId, n: number, [one, many]: [string, string]): string {
  if (locale === 'ar-SA') return n >= 3 && n <= 10 ? many : one;
  return n === 1 ? one : many;
}

/** One side of a range: "Sep 2019", "2026", "Present". */
function translatePoint(locale: SiteLocaleId, words: DateWords, raw: string): string | null {
  const text = raw.trim();
  if (/^(present|now|current)$/i.test(text)) return words.present;
  if (/^\d{4}$/.test(text)) return text;
  const m = /^([A-Za-z]{3,9}\.?) (?:(\d{1,2}), )?(\d{4})$/.exec(text);
  const index = m ? monthIndex(m[1]) : -1;
  if (!m || index < 0) return null;
  return `${m[2] ? `${m[2]} ` : ''}${monthName(locale, index)} ${m[3]}`;
}

/** Translate a date, date range or duration; null when the text is not one. */
export function translateDateText(locale: SiteLocaleId, text: string): string | null {
  const words = WORDS[locale];
  if (!words || !/\d/.test(text)) return null;

  const duration = /^(?:(\d+)\+? ?(?:yrs?|years?))?(?: ?(\d+) ?(?:mos?|months?))?$/i.exec(text);
  if (duration && (duration[1] || duration[2])) {
    const parts: string[] = [];
    const plus = /\d\+/.test(text) ? '+' : '';
    if (duration[1]) parts.push(`${duration[1]}${plus} ${plural(locale, Number(duration[1]), words.year)}`);
    if (duration[2]) parts.push(`${duration[2]} ${plural(locale, Number(duration[2]), words.month)}`);
    return parts.join(' ');
  }

  const sides = text.split(/\s*[—–]\s*|\s+-\s+/);
  if (sides.length > 2) return null;
  const out = sides.map((s) => translatePoint(locale, words, s));
  if (out.some((s) => s === null)) return null;
  const joined = out.join(' — ');
  return joined === text ? null : joined;
}
