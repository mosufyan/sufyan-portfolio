import { describe, expect, it } from 'vitest';
import { CASE_STUDIES } from './caseStudies';

describe('CASE_STUDIES', () => {
  it('publishes four generic studies with the shared write-up fields', () => {
    expect(CASE_STUDIES).toHaveLength(4);
    expect(new Set(CASE_STUDIES.map((study) => study.id)).size).toBe(4);
    for (const study of CASE_STUDIES) {
      expect(study.title.length).toBeGreaterThan(3);
      expect(study.problem.length).toBeGreaterThan(10);
      expect(study.situation.length).toBeGreaterThan(20);
      expect(study.approach.length).toBeGreaterThan(20);
      expect(study.role.length).toBeGreaterThan(10);
      expect(study.outcome.length).toBeGreaterThan(10);
      expect(study.boundary).toMatch(/generalized/i);
      expect(study.stack.length).toBeGreaterThan(2);
      expect(study.flow.length).toBeGreaterThanOrEqual(3);
      expect(study.stages).toHaveLength(study.flow.length);
      expect(study.flowchart).toMatch(/^flowchart /);
      expect(study.sequence).toMatch(/^sequenceDiagram/);
      expect(study.approach + study.outcome).not.toMatch(/\d+\s*%|\d+\s*(ms|TB|PB|billion)/i);
    }
  });

  it('adds a qualitative deep dive to every study', () => {
    for (const study of CASE_STUDIES) {
      expect(study.architecture, study.id).toMatch(/^flowchart /);
      expect(study.architecture.match(/\bsubgraph\b/g)?.length ?? 0, study.id).toBeGreaterThanOrEqual(3);
      expect(study.failure, study.id).toMatch(/^sequenceDiagram/);
      expect(study.scale.length, study.id).toBeGreaterThanOrEqual(3);
      expect(study.availability.length, study.id).toBeGreaterThanOrEqual(3);
      expect(study.decisions.length, study.id).toBeGreaterThanOrEqual(2);
      expect(study.security.length, study.id).toBeGreaterThanOrEqual(3);
      expect(study.impact.length, study.id).toBeGreaterThanOrEqual(2);
      expect(study.challenges.length, study.id).toBeGreaterThanOrEqual(3);
      expect(study.delivered.length, study.id).toBeGreaterThanOrEqual(4);
      const prose = [
        ...[...study.challenges, ...study.delivered, ...study.scale, ...study.availability, ...study.security].flatMap((p) => [p.title, p.detail]),
        ...study.decisions.flatMap((d) => [d.choice, d.why, d.tradeoff]),
        ...study.impact,
      ]
        .join(' ')
        .replace(/\bS3\b|\bJ1QL\b/g, '');
      // Qualitative only: no figures of any kind (product names aside).
      expect(prose, study.id).not.toMatch(/\d/);
    }
  });

  it('shows only the studies the owner left enabled', async () => {
    const { visibleCaseStudies } = await import('./caseStudies');
    expect(visibleCaseStudies({ enableCaseStudies: false, caseStudiesEnabled: ['security-data-platform'] })).toEqual([]);
    expect(
      visibleCaseStudies({
        enableCaseStudies: true,
        caseStudiesEnabled: ['security-document-search', 'security-data-platform'],
      }).map((study) => study.id)
    ).toEqual(['security-data-platform', 'security-document-search']);
  });
});
