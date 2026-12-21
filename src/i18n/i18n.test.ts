import { describe, expect, it } from 'vitest';
import { en, type MessageKey } from './messages/en';
import { splitLetters } from './letters';
import { OWNER_NAME } from './ownerName';
import { MESSAGES, translate } from './translate';
import {
  SITE_LOCALE_IDS,
  localeDirection,
  markRtlText,
  resolveSiteLocale,
  sanitizeSiteLocales,
} from './locales';

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('site translations', () => {
  it('has a dictionary for every site locale', () => {
    expect(Object.keys(MESSAGES).sort()).toEqual([...SITE_LOCALE_IDS].sort());
  });

  it.each(SITE_LOCALE_IDS)('%s keeps the same {placeholders} as English and no empty strings', (locale) => {
    const dict = MESSAGES[locale];
    for (const [key, value] of Object.entries(dict) as [MessageKey, string][]) {
      expect(value.trim(), `${locale} ${key}`).not.toBe('');
      expect(placeholders(value), `${locale} ${key}`).toEqual(placeholders(en[key]));
    }
  });

  it.each(['hi-IN', 'te-IN', 'kn-IN', 'ta-IN', 'ur-IN', 'ar-SA'] as const)(
    '%s translates every key (no silent English fallback)',
    (locale) => {
      expect(Object.keys(MESSAGES[locale]).sort()).toEqual(Object.keys(en).sort());
    },
  );

  it('falls back to English for keys a locale leaves out (en-GB spelling overrides)', () => {
    expect(translate('en-GB', 'nav.honors')).toBe('Honours');
    expect(translate('en-GB', 'nav.skills')).toBe('Skills');
  });

  it('fills placeholders and leaves unknown ones visible', () => {
    expect(translate('en-US', 'filter.roles', { count: 3 })).toBe('3 roles');
    expect(translate('hi-IN', 'filter.roles', { count: 3 })).toBe('3 भूमिकाएँ');
    expect(translate('en-US', 'filter.roles')).toBe('{count} roles');
  });
});

describe('site locale selection', () => {
  it('always keeps en-US and catalog order; invalid input enables everything', () => {
    expect(sanitizeSiteLocales(['ar-SA', 'hi-IN', 'xx-YY', 'hi-IN'])).toEqual(['en-US', 'hi-IN', 'ar-SA']);
    expect(sanitizeSiteLocales([])).toEqual(['en-US']);
    expect(sanitizeSiteLocales(undefined)).toEqual([...SITE_LOCALE_IDS]);
    expect(sanitizeSiteLocales('hi-IN')).toEqual([...SITE_LOCALE_IDS]);
  });

  it('prefers the saved choice, then browser languages, then en-US — within the enabled list', () => {
    const all = [...SITE_LOCALE_IDS];
    expect(resolveSiteLocale(all, 'ta-IN', ['hi-IN'])).toBe('ta-IN');
    expect(resolveSiteLocale(all, null, ['ar-EG', 'en-US'])).toBe('ar-SA');
    expect(resolveSiteLocale(all, null, ['en-GB'])).toBe('en-GB');
    expect(resolveSiteLocale(all, null, ['fr-FR'])).toBe('en-US');
    expect(resolveSiteLocale(['en-US', 'hi-IN'], 'ta-IN', ['ar-SA'])).toBe('en-US');
    expect(resolveSiteLocale(['en-US', 'hi-IN'], 'bogus', ['hi'])).toBe('hi-IN');
  });

  it('marks Urdu and Arabic right-to-left', () => {
    expect(SITE_LOCALE_IDS.filter((id) => localeDirection(id) === 'rtl')).toEqual(['ur-IN', 'ar-SA']);
  });
});

describe('withNode', () => {
  it('splices a React node into every {slot}', async () => {
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { createElement } = await import('react');
    const { withNode } = await import('./withNode');
    const html = renderToStaticMarkup(
      createElement('p', null, withNode(translate('ar-SA', 'honors.intro'), 'cisco', createElement('b', null, 'Cisco'))),
    );
    expect(html).toContain('<b>Cisco</b>');
    expect(html).not.toContain('{cisco}');
  });
});

describe('owner name', () => {
  it.each(SITE_LOCALE_IDS)('%s greeting contains the name the hero highlights', (locale) => {
    expect(translate(locale, 'hero.greeting').split(OWNER_NAME[locale])).toHaveLength(2);
  });
});

describe('splitLetters', () => {
  it.each([
    ['Sufyan', ['S', 'u', 'f', 'y', 'a', 'n']],
    ['मोहम्मद', ['मो', 'ह', 'म्म', 'द']],
    ['సుఫియాన్', ['సు', 'ఫి', 'యా', 'న్']],
    ['ಮೊಹಮ್ಮದ್', ['ಮೊ', 'ಹ', 'ಮ್ಮ', 'ದ್']],
    ['முகம்மது', ['மு', 'க', 'ம்', 'ம', 'து']],
    ['سفیان', ['سفیان']],
  ])('%s', (word, letters) => expect(splitLetters(word)).toEqual(letters));
});

describe('markRtlText', () => {
  it('marks Urdu and Arabic text that opens with an English word', () => {
    expect(markRtlText('ur-IN', 'OTP سے تصدیق')).toBe('\u200FOTP سے تصدیق');
    expect(markRtlText('ur-IN', '، HCL اور')).toBe('\u200F، HCL اور');
  });
  it('leaves everything else alone', () => {
    expect(markRtlText('ur-IN', 'تجربہ AWS')).toBe('تجربہ AWS');
    expect(markRtlText('ur-IN', 'AWS (S3)')).toBe('AWS (S3)');
    expect(markRtlText('hi-IN', 'OTP से')).toBe('OTP से');
  });
});
