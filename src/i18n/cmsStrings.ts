import type { Award, Certification, CompanyExperience, Recommendation } from '../data/portfolioData';
import { normalizeSource } from './normalize';

export interface CmsContent {
  announcements: readonly { title: string; summary: string }[];
  disciplines: readonly { title: string; status: string; description: string }[];
  experience: readonly CompanyExperience[];
  awards: readonly Award[];
  certifications: readonly Certification[];
  recommendations: readonly Recommendation[];
  /** Free-text site settings: availability, maintenance and incident banners. */
  notices: readonly string[];
}

/**
 * Text visitors read that the owner can change in the CMS. Names that stay in English everywhere
 * (people, companies, certificate and award titles, technologies) are left out.
 */
export function collectCmsStrings(content: CmsContent): string[] {
  const texts: (string | undefined)[] = [
    ...content.notices,
    ...content.announcements.flatMap((a) => [a.title, a.summary]),
    ...content.disciplines.flatMap((d) => [d.title, d.status, d.description]),
    ...content.experience.flatMap((c) => [
      c.location,
      ...c.roles.flatMap((r) => [
        r.role, r.location, r.employmentType, r.domain, r.proofMetric, r.recognitionBadge, ...r.highlights,
      ]),
    ]),
    ...content.awards.flatMap((a) => [a.category, a.description]),
    ...content.certifications.flatMap((c) => c.skills),
    ...content.recommendations.flatMap((r) => [r.role, r.relationship, r.quote]),
  ];
  return [...new Set(texts.map((t) => normalizeSource(t ?? '')))].filter((t) => /\p{L}{2}/u.test(t));
}

/** Split a list into requests whose reply fits the model's token limit and timeout (one long text goes alone). */
export function translationBatches(strings: readonly string[], maxStrings = 25, maxChars = 1200): string[][] {
  const out: string[][] = [];
  let size = 0;
  for (const s of strings) {
    const last = out.at(-1);
    if (last && last.length < maxStrings && size + s.length <= maxChars) {
      last.push(s);
      size += s.length;
    } else {
      out.push([s]);
      size = s.length;
    }
  }
  return out;
}
