import type {
  CloudAward,
  CloudCertification,
  CloudDiscipline,
  CloudRecommendation,
} from './portfolioContentMerge';
import {
  EXPERIENCE_COMPANY_KEYS,
  sanitizeExperienceRoleDraft,
  type CiscoRoleDraft,
  type CompanyExperienceDraft,
  type ExperienceCompanyKey,
} from './portfolioContentValidation';

/** Firestore CMS documents → typed records. Shared by the browser listeners and the server snapshot. */
type DocData = Record<string, unknown>;

export const SEED_HIDE_COLLECTIONS = [
  'portfolio_certifications',
  'portfolio_awards',
  'portfolio_recommendations',
  'portfolio_disciplines',
] as const;

const optional = (value: unknown) => (value ? String(value) : undefined);
const strings = (value: unknown) => (Array.isArray(value) ? value.map(String) : []);

export function cloudCertificationFromDoc(id: string, data: DocData): CloudCertification {
  return {
    id,
    title: String(data.title || ''),
    issuer: String(data.issuer || ''),
    issueDate: String(data.issueDate || ''),
    expiryDate: optional(data.expiryDate),
    credentialId: optional(data.credentialId),
    credentialUrl: optional(data.credentialUrl),
    category: data.category === 'ai' || data.category === 'data' ? data.category : 'cloud',
    badgeColor: String(data.badgeColor || 'border-cyan-500/40 text-cyan-300'),
    skills: strings(data.skills),
    source: 'cloud',
    sourceAnnouncementId: optional(data.sourceAnnouncementId),
    deleted: Boolean(data.deleted),
  };
}

export function cloudAwardFromDoc(id: string, data: DocData): CloudAward {
  return {
    id,
    title: String(data.title || ''),
    organization: String(data.organization || ''),
    date: String(data.date || ''),
    category: String(data.category || 'Recognition'),
    description: String(data.description || ''),
    associatedWith: optional(data.associatedWith),
    source: 'cloud',
    sourceAnnouncementId: optional(data.sourceAnnouncementId),
    deleted: Boolean(data.deleted),
  };
}

export function cloudRecommendationFromDoc(id: string, data: DocData): CloudRecommendation {
  return {
    id,
    author: String(data.author || ''),
    role: String(data.role || ''),
    date: String(data.date || ''),
    relationship: String(data.relationship || ''),
    relationshipType:
      data.relationshipType === 'manager' || data.relationshipType === 'direct_report'
        ? data.relationshipType
        : 'peer',
    quote: String(data.quote || ''),
    featured: Boolean(data.featured),
    source: 'cloud',
    sourceAnnouncementId: optional(data.sourceAnnouncementId),
    deleted: Boolean(data.deleted),
  };
}

export function cloudDisciplineFromDoc(id: string, data: DocData): CloudDiscipline {
  return {
    id,
    title: String(data.title || ''),
    status: String(data.status || 'CUSTOM'),
    description: String(data.description || ''),
    technologies: strings(data.technologies),
    level: typeof data.level === 'number' ? data.level : 90,
    source: 'cloud',
    sourceAnnouncementId: optional(data.sourceAnnouncementId),
    deleted: Boolean(data.deleted),
  };
}

export function seedHidesFromDocs(docs: DocData[]): Record<string, string[]> {
  const hides: Record<string, string[]> = Object.fromEntries(SEED_HIDE_COLLECTIONS.map((c) => [c, []]));
  for (const data of docs) {
    const col = String(data.collection || '');
    const entityId = String(data.entityId || '');
    if (entityId && col in hides) hides[col].push(entityId);
  }
  return hides;
}

export function cloudExperienceFromDocs(
  docs: Array<{ id: string; data: DocData }>
): Partial<Record<ExperienceCompanyKey, CompanyExperienceDraft>> {
  const next: Partial<Record<ExperienceCompanyKey, CompanyExperienceDraft>> = {};
  for (const { id, data } of docs) {
    if (!(EXPERIENCE_COMPANY_KEYS as readonly string[]).includes(id)) continue;
    const companyKey = id as ExperienceCompanyKey;
    next[companyKey] = {
      companyKey,
      companyTag: String(data.companyTag || ''),
      tenure: String(data.tenure || ''),
      location: String(data.location || ''),
      roles: Array.isArray(data.roles)
        ? data.roles.map((role) =>
            sanitizeExperienceRoleDraft(role && typeof role === 'object' ? (role as DocData) : {})
          )
        : [],
      sourceAnnouncementId: optional(data.sourceAnnouncementId),
    };
  }
  return next;
}

export function ciscoRoleFromDoc(data: DocData): CiscoRoleDraft {
  return {
    domain: String(data.domain || ''),
    proofMetric: String(data.proofMetric || ''),
    recognitionBadge: String(data.recognitionBadge || ''),
    highlights: strings(data.highlights),
    technologies: strings(data.technologies),
    sourceAnnouncementId: optional(data.sourceAnnouncementId),
  };
}
