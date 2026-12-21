import { describe, expect, it } from 'vitest';
import { AWARDS, LINKEDIN_RECOMMENDATIONS, type Award } from '../data/portfolioData';
import {
  groupRecognitionByPillar,
  organizationShortName,
  pillarForAward,
  pillarForRecommendation,
  recognitionDateValue,
} from './recognitionPillars';

const award = (over: Partial<Award>): Award => ({
  id: 'award-new',
  title: 'New Award',
  organization: 'Cisco Systems Inc.',
  date: 'DEC 2026',
  category: 'Recognition',
  description: '',
  ...over,
});

describe('recognition pillars', () => {
  it('places every seed award and recommendation exactly once', () => {
    const grouped = groupRecognitionByPillar(AWARDS, LINKEDIN_RECOMMENDATIONS);
    const awards = Object.values(grouped).flatMap((g) => g.awards);
    const recs = Object.values(grouped).flatMap((g) => g.recommendations);
    expect(awards).toHaveLength(AWARDS.length);
    expect(recs).toHaveLength(LINKEDIN_RECOMMENDATIONS.length);
  });

  it('places new awards by their wording', () => {
    expect(pillarForAward(award({ title: 'ERS Knowledge Champion' }))).toBe('knowledge-mentorship');
    expect(pillarForAward(award({ title: 'Champion Award' }))).toBe('execution-impact');
    expect(pillarForAward(award({ title: 'Technical Excellence' }))).toBe('architecture-ai');
    expect(pillarForAward(award({ title: 'Long Service Award' }))).toBe('tenure-consistency');
    expect(pillarForAward(award({ title: 'Play to Win Connected Recognition' }))).toBe('platform-security');
  });

  it('places new recommendations by relationship', () => {
    const base = LINKEDIN_RECOMMENDATIONS[0]!;
    expect(pillarForRecommendation({ ...base, id: 'rec-new', relationshipType: 'direct_report' })).toBe(
      'knowledge-mentorship'
    );
    expect(pillarForRecommendation({ ...base, id: 'rec-new', relationshipType: 'peer' })).toBe('architecture-ai');
  });

  it('adds a new award to its pillar, newest first, and drops removed ones', () => {
    const added = award({ id: 'award-cisco-new', title: 'Play to Win Connected', date: 'DEC 2026' });
    const removedId = 'award-cisco-ptw-sep2026';
    const grouped = groupRecognitionByPillar(
      [added, ...AWARDS.filter((a) => a.id !== removedId)],
      LINKEDIN_RECOMMENDATIONS
    );
    const platform = grouped['platform-security'].awards;
    expect(platform[0]!.id).toBe('award-cisco-new');
    expect(platform.some((a) => a.id === removedId)).toBe(false);
  });

  it('parses portfolio dates', () => {
    expect(recognitionDateValue('SEP 2026')).toBeGreaterThan(recognitionDateValue('AUG 2026'));
    expect(recognitionDateValue('OCTOBER 2026')).toBe(2026 * 12 + 9);
    expect(recognitionDateValue('')).toBe(0);
  });

  it('shortens organization names for the radar and Honors filter', () => {
    expect(organizationShortName('Cisco Systems Inc.')).toEqual({ name: 'Cisco', filter: 'Cisco' });
    expect(organizationShortName('HCL America Inc.')).toEqual({ name: 'HCL', filter: 'HCL' });
    expect(organizationShortName('Tata Consultancy Services')).toEqual({ name: 'TCS', filter: 'TCS' });
    expect(organizationShortName('Google LLC')).toEqual({ name: 'Google', filter: 'all' });
  });
});
