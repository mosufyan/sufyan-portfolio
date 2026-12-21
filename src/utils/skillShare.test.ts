import { describe, expect, it } from 'vitest';
import {
  SKILL_SHARE_LABEL_MAX_LENGTH,
  SKILL_SHARE_MAX_SKILLS,
  buildSkillShareUrl,
  formatSkillShareLabel,
  parseSharedSkills,
} from './skillShare';

describe('parseSharedSkills', () => {
  it('accepts a string, repeated params, and comma lists', () => {
    expect(parseSharedSkills('Kubernetes')).toEqual(['Kubernetes']);
    expect(parseSharedSkills(['Kubernetes', 'Zero Trust'])).toEqual(['Kubernetes', 'Zero Trust']);
    expect(parseSharedSkills('Kubernetes, Zero Trust')).toEqual(['Kubernetes', 'Zero Trust']);
  });

  it('dedupes case-insensitively, drops junk, and caps the count', () => {
    expect(parseSharedSkills(['Python', 'python', '', '  ', 7, null])).toEqual(['Python']);
    const many = Array.from({ length: 10 }, (_, i) => `Skill ${i}`);
    expect(parseSharedSkills(many)).toHaveLength(SKILL_SHARE_MAX_SKILLS);
    expect(parseSharedSkills(undefined)).toEqual([]);
  });
});

describe('buildSkillShareUrl', () => {
  it('keeps origin and path but only the skill params', () => {
    const url = buildSkillShareUrl(
      'https://www.mohammedsufyan.com/?cv=security&skill=Old#owner/settings',
      ['Kubernetes', 'Zero Trust']
    );
    expect(url).toBe('https://www.mohammedsufyan.com/?skill=Kubernetes&skill=Zero+Trust');
  });

  it('produces a clean URL with no skills', () => {
    expect(buildSkillShareUrl('http://localhost:3000/?skill=x#skills', [])).toBe(
      'http://localhost:3000/'
    );
  });
});

describe('formatSkillShareLabel', () => {
  it('joins up to three skills and summarizes the rest', () => {
    expect(formatSkillShareLabel(['Kubernetes', 'Zero Trust'])).toBe('Kubernetes + Zero Trust');
    expect(formatSkillShareLabel(['A', 'B', 'C', 'D', 'E'])).toBe('A + B + C +2 more');
    expect(formatSkillShareLabel([])).toBe('');
  });

  it('clamps long labels', () => {
    const label = formatSkillShareLabel(['x'.repeat(50), 'y'.repeat(50)]);
    expect(label.length).toBeLessThanOrEqual(SKILL_SHARE_LABEL_MAX_LENGTH);
    expect(label.endsWith('…')).toBe(true);
  });
});
