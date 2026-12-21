import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { toBritish } from '../../scripts/i18n-en-gb.mjs';
import { translateDateText } from './dates';
import { Dictionary } from './domTranslator';
import { SITE_LOCALE_IDS, type SiteLocaleId } from './locales';

const read = (file: string) => JSON.parse(fs.readFileSync(path.join(import.meta.dirname, file), 'utf8'));
const TRANSLATED = SITE_LOCALE_IDS.filter((l) => !l.startsWith('en'));
const SCRIPTS: Partial<Record<SiteLocaleId, string>> = {
  'hi-IN': 'Devanagari', 'te-IN': 'Telugu', 'kn-IN': 'Kannada', 'ta-IN': 'Tamil', 'ur-IN': 'Arabic', 'ar-SA': 'Arabic',
};

const dict = new Dictionary('hi-IN', [
  ['Skills', 'कौशल'],
  ['{0} roles', '{0} भूमिकाएँ'],
  ['{0} section{1} selected', '{0} अनुभाग चयनित'],
  ['Add {0} to skill filters', '{0} को फ़िल्टर में जोड़ें'],
  ['Check your inbox.', 'इनबॉक्स देखें।'],
  ['Quotes', 'उद्धरण'],
]);

describe('Dictionary', () => {
  it.each([
    ['Skills', 'कौशल'],
    ['SKILLS', 'कौशल'],
    ['12 roles', '12 भूमिकाएँ'],
    ['1 section selected', '1 अनुभाग चयनित'],
    ['3 sections selected', '3 अनुभाग चयनित'],
    ['Add Kubernetes to skill filters', 'Kubernetes को फ़िल्टर में जोड़ें'],
    ['. Check your inbox.', '. इनबॉक्स देखें।'],
    ['Quotes (', 'उद्धरण ('],
    ['Skills · Cisco', 'कौशल · Cisco'],
  ])('%s → %s', (source, expected) => expect(dict.lookup(source)).toBe(expected));

  it('returns null for unknown text', () => expect(dict.lookup('Cisco Systems Inc.')).toBeNull());

  it('keeps case significant for British English', () => {
    expect(new Dictionary('en-GB', [['Honors', 'Honours']]).lookup('honors')).toBeNull();
  });
});

describe('translateDateText', () => {
  it('translates ranges and durations and ignores other text', () => {
    expect(translateDateText('hi-IN', 'Sep 2019 — Present')).toContain('वर्तमान');
    expect(translateDateText('ar-SA', 'AUG 2017')).toBe('أغسطس 2017');
    expect(translateDateText('hi-IN', 'Project Atlas')).toBeNull();
    expect(translateDateText('en-GB', 'Sep 2019')).toBeNull();
  });
});

describe('bundled dictionaries', () => {
  it.each(TRANSLATED)('%s has only its own script, known placeholders and no empty entries', (locale) => {
    const foreign = new RegExp(
      `[^\\p{Script=${SCRIPTS[locale]}}\\p{Script=Latin}\\p{Script=Common}\\p{Script=Inherited}]`, 'u',
    );
    for (const [source, out] of Object.entries(read(`dictionaries/${locale}.json`) as Record<string, string>)) {
      expect(out.trim(), source).not.toBe('');
      expect(foreign.test(out), `${source} → ${out}`).toBe(false);
      for (const slot of out.match(/\{\d+\}/g) ?? []) expect(source, out).toContain(slot);
    }
  });

  it('the languages cover the same strings', () => {
    const [first, ...rest] = TRANSLATED.map((l) => Object.keys(read(`dictionaries/${l}.json`)).sort());
    for (const keys of rest) expect(keys).toEqual(first);
  });
});

describe('toBritish', () => {
  it('changes spelling only, never proper names, anchors or commands', () => {
    expect(toBritish('HONORS & licenses')).toBe('HONOURS & licences');
    expect(toBritish('Organization analyzed, optimized, centered')).toBe('Organisation analysed, optimised, centred');
    expect(toBritish('Security & Trust Organization')).toBe('Security & Trust Organization');
    expect(toBritish('open <cv|honors> in #honors')).toBe('open <cv|honors> in #honors');
    expect(toBritish('Resize, programming size')).toBe('Resize, programming size');
  });
});
