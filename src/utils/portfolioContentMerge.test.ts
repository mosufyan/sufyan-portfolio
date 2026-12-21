import { describe, expect, it } from 'vitest';
import { CERTIFICATIONS } from '../data/portfolioData';
import { WORK_EXPERIENCE } from '../data/portfolioData';
import { mergeById, mergeCertifications, refreshCurrentTenure } from './portfolioContentMerge';
import { withLiveDuration } from './tenureDuration';

describe('portfolioContentMerge', () => {
  it('overrides static items by id and appends new cloud items', () => {
    const staticSeed = [
      { id: 'a', title: 'Static A' },
      { id: 'b', title: 'Static B' },
    ];
    const cloud = [
      { id: 'b', title: 'Cloud B', source: 'cloud' as const },
      { id: 'c', title: 'Cloud C', source: 'cloud' as const },
    ];
    expect(mergeById(staticSeed, cloud)).toEqual([
      { id: 'a', title: 'Static A' },
      { id: 'b', title: 'Cloud B', source: 'cloud' },
      { id: 'c', title: 'Cloud C', source: 'cloud' },
    ]);
  });

  it('hides static items marked deleted in cloud', () => {
    const staticSeed = [{ id: 'a', title: 'Static A' }];
    const cloud = [{ id: 'a', title: 'Static A', source: 'cloud' as const, deleted: true }];
    expect(mergeById(staticSeed, cloud)).toEqual([]);
  });

  it('hides static items listed in seed hide markers', () => {
    const staticSeed = [
      { id: 'a', title: 'Static A' },
      { id: 'b', title: 'Static B' },
    ];
    expect(mergeById(staticSeed, [], ['a'])).toEqual([{ id: 'b', title: 'Static B' }]);
  });

  it('merges real certifications without dropping the static catalog when cloud empty', () => {
    expect(mergeCertifications([])).toHaveLength(CERTIFICATIONS.length);
  });
});

describe('refreshCurrentTenure', () => {
  it('replaces a duration frozen in CMS text and keeps custom wording', () => {
    const saved = WORK_EXPERIENCE.map((c) =>
      c.company.includes('Cisco')
        ? {
            ...c,
            companyTag: 'CURRENT ROLE · FULL-TIME · 1 MOS',
            tenure: 'Aug 2026 — Present · 1 mos',
            roles: c.roles.map((r, i) => (i === 0 ? { ...r, period: 'Aug 2026 — Present' } : r)),
          }
        : c
    );
    const cisco = refreshCurrentTenure(saved, 'cisco', '5 mos').find((c) => c.company.includes('Cisco'))!;
    expect(cisco.companyTag).toBe('CURRENT ROLE · FULL-TIME · 5 MOS');
    expect(cisco.tenure).toBe('Aug 2026 — Present · 5 mos');
    expect(cisco.roles[0]!.period).toBe('Aug 2026 — Present · 5 mos');
  });

  it('leaves closed roles and other companies alone', () => {
    const hcl = WORK_EXPERIENCE.find((c) => c.company.includes('HCL'))!;
    const out = refreshCurrentTenure(WORK_EXPERIENCE, 'cisco', '5 mos').find((c) => c.company.includes('HCL'))!;
    expect(out).toEqual(hcl);
    expect(withLiveDuration('Oct 2024 — Aug 2026', '5 mos')).toBe('Oct 2024 — Aug 2026');
  });
});
