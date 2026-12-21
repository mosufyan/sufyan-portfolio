import { describe, expect, it } from 'vitest';
import { AWARDS, CERTIFICATIONS, LINKEDIN_RECOMMENDATIONS, TECHNICAL_DISCIPLINES, WORK_EXPERIENCE } from '../data/portfolioData';
import { collectCmsStrings, translationBatches } from './cmsStrings';
import { Dictionary } from './domTranslator';
import keepEnglish from './keepEnglish.json';
import hindi from './dictionaries/hi-IN.json';

const content = {
  announcements: [{ title: 'Brand  new title', summary: '2026' }],
  disciplines: TECHNICAL_DISCIPLINES,
  experience: WORK_EXPERIENCE,
  awards: AWARDS,
  certifications: CERTIFICATIONS,
  recommendations: LINKEDIN_RECOMMENDATIONS,
  notices: [''],
};

describe('collectCmsStrings', () => {
  it('normalises, de-duplicates and drops text without words', () => {
    const out = collectCmsStrings(content);
    expect(out).toContain('Brand new title');
    expect(out).not.toContain('2026');
    expect(new Set(out).size).toBe(out.length);
  });

  it('the built-in portfolio content is fully translated', () => {
    const dict = new Dictionary('hi-IN', Object.entries(hindi));
    const keep = new Set<string>(keepEnglish);
    const missing = collectCmsStrings(content).filter((s) => !keep.has(s) && dict.lookup(s) === null);
    expect(missing).toEqual(['Brand new title']);
  });
});

describe('translationBatches', () => {
  it('respects both limits and loses nothing', () => {
    const list = ['a'.repeat(6), 'b'.repeat(6), 'c', 'd', 'e'];
    expect(translationBatches(list, 2, 10)).toEqual([[list[0]], [list[1], 'c'], ['d', 'e']]);
  });
});
