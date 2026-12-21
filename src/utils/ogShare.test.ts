import { describe, expect, it } from 'vitest';
import { buildDynamicSocialSvg, buildShareCardTracks } from './ogShare';
import { buildStats } from '../data/portfolioData';

describe('live counts on share cards and stats', () => {
  it('share-card metrics follow the credential and endorsement counts', () => {
    const tracks = buildShareCardTracks({ certifications: 21, recommendations: 24 });
    expect(tracks[0]!.metrics).toContain('21x Certified');
    expect(tracks.find((t) => t.id === 'ai')!.metrics).toContain('24 Endorsements');
    expect(buildDynamicSocialSvg({ track: 'executive', tracks })).toContain('21x Certified');
  });

  it('hero stats follow the certification and award counts', () => {
    const stats = buildStats(21, 22);
    expect(stats[1]!.value).toBe('21x');
    expect(stats[2]!.value).toBe('22+');
  });
});
