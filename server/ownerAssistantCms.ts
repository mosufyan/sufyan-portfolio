import {
  AWARDS,
  CERTIFICATIONS,
  LINKEDIN_RECOMMENDATIONS,
  TECHNICAL_DISCIPLINES,
} from '../src/data/portfolioData.ts';
import {
  ANNOUNCEMENT_CONSTRAINTS,
  generateAnnouncementId,
  validateAnnouncementDraft,
} from '../src/utils/announcementValidation.ts';
import {
  awardDraftToRecord,
  certificationDraftToRecord,
  EXPERIENCE_COMPANY_KEYS,
  generatePortfolioEntityId,
  isValidPortfolioEntityId,
  recommendationDraftToRecord,
  validateAwardDraft,
  validateCertificationDraft,
  validateCompanyExperienceDraft,
  validateDisciplineDraft,
  validateRecommendationDraft,
  type AwardDraft,
  type CertificationDraft,
  type CompanyExperienceDraft,
  type DisciplineDraft,
  type ExperienceCompanyKey,
  type RecommendationDraft,
} from '../src/utils/portfolioContentValidation.ts';
import {
  adminDeleteFirestoreDocument,
  adminFirestoreDocExists,
  adminFirestoreServerTimestamp,
  adminGetFirestoreDocument,
  adminListFirestoreDocuments,
  adminSetFirestoreDocument,
  adminUpdateFirestoreDocument,
} from './firebaseAdmin.ts';

export const OWNER_ASSISTANT_CMS_COLLECTIONS = [
  'announcements',
  'credentials',
  'recognition',
  'recommendations',
  'disciplines',
  'experience',
] as const;

export type OwnerAssistantCmsCollection = (typeof OWNER_ASSISTANT_CMS_COLLECTIONS)[number];

const FIRESTORE_COLLECTION_BY_CMS: Record<OwnerAssistantCmsCollection, string> = {
  announcements: 'announcements',
  credentials: 'portfolio_certifications',
  recognition: 'portfolio_awards',
  recommendations: 'portfolio_recommendations',
  disciplines: 'portfolio_disciplines',
  experience: 'portfolio_experience',
};

/** CMS tabs that support portfolio_seed_hides soft-delete markers. */
const SEED_HIDE_CMS_COLLECTIONS = new Set<OwnerAssistantCmsCollection>([
  'credentials',
  'recognition',
  'recommendations',
  'disciplines',
]);

const PORTFOLIO_BODY_FIRESTORE = new Set([
  'portfolio_certifications',
  'portfolio_awards',
  'portfolio_recommendations',
  'portfolio_disciplines',
]);

export type CmsUpsertPayload = {
  collection: OwnerAssistantCmsCollection;
  id?: string;
  draft: Record<string, unknown>;
};

export type CmsSoftDeletePayload = {
  collection: OwnerAssistantCmsCollection;
  id: string;
};

export type CmsRestoreSeedPayload = {
  collection: OwnerAssistantCmsCollection;
  entityId: string;
};

function stripUndefined(payload: Record<string, unknown>): Record<string, unknown> {
  const next: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(payload)) {
    if (value !== undefined) next[key] = value;
  }
  return next;
}

function hideIdFor(collectionName: string, entityId: string): string {
  return `${collectionName}__${entityId}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
}

export function isOwnerAssistantCmsCollection(
  value: string
): value is OwnerAssistantCmsCollection {
  return (OWNER_ASSISTANT_CMS_COLLECTIONS as readonly string[]).includes(value);
}

export function firestoreCollectionForCms(collection: OwnerAssistantCmsCollection): string {
  return FIRESTORE_COLLECTION_BY_CMS[collection];
}

export function isStaticPortfolioSeed(
  collection: OwnerAssistantCmsCollection,
  entityId: string
): boolean {
  if (collection === 'credentials') return CERTIFICATIONS.some((c) => c.id === entityId);
  if (collection === 'recognition') return AWARDS.some((a) => a.id === entityId);
  if (collection === 'recommendations') {
    return LINKEDIN_RECOMMENDATIONS.some((r) => r.id === entityId);
  }
  if (collection === 'disciplines') {
    return TECHNICAL_DISCIPLINES.some((d) => d.id === entityId);
  }
  return false;
}

function docPassesPublicCmsFilter(data: Record<string, unknown>): boolean {
  return data.deleted !== true;
}

export async function ownerAssistantCmsList(collection?: string): Promise<{
  collections: OwnerAssistantCmsCollection[];
  items: Partial<Record<OwnerAssistantCmsCollection, unknown[]>>;
}> {
  const collections = [...OWNER_ASSISTANT_CMS_COLLECTIONS];
  if (!collection) {
    return { collections, items: {} };
  }
  if (!isOwnerAssistantCmsCollection(collection)) {
    return { collections, items: {} };
  }
  const fsCollection = firestoreCollectionForCms(collection);
  const docs = await adminListFirestoreDocuments(fsCollection);
  const items = docs
    .filter((d) =>
      fsCollection === 'announcements' || fsCollection === 'portfolio_experience'
        ? true
        : docPassesPublicCmsFilter(d.data)
    )
    .map((d) => ({ id: d.id, ...d.data }));

  return { collections, items: { [collection]: items } };
}

export async function ownerAssistantCmsGet(
  collection: string,
  id: string
): Promise<{ ok: true; item: Record<string, unknown> } | { ok: false; error: string }> {
  if (!isOwnerAssistantCmsCollection(collection)) {
    return { ok: false, error: 'Unknown CMS collection.' };
  }
  const entityId = id.trim();
  if (!entityId) return { ok: false, error: 'Document id is required.' };

  if (collection === 'experience') {
    if (!(EXPERIENCE_COMPANY_KEYS as readonly string[]).includes(entityId)) {
      return { ok: false, error: 'Invalid experience company key.' };
    }
  } else if (collection === 'announcements') {
    if (!ANNOUNCEMENT_CONSTRAINTS.idPattern.test(entityId)) {
      return { ok: false, error: 'Invalid announcement id.' };
    }
  } else if (!isValidPortfolioEntityId(entityId)) {
    return { ok: false, error: 'Invalid document id.' };
  }

  const fsCollection = firestoreCollectionForCms(collection);
  const data = await adminGetFirestoreDocument(fsCollection, entityId);
  if (!data) return { ok: false, error: 'CMS document not found.' };
  return { ok: true, item: { id: entityId, ...data } };
}

export type CmsUpsertPlan = {
  collection: OwnerAssistantCmsCollection;
  docId: string;
  firestoreCollection: string;
  payload: Record<string, unknown>;
  auditSummary: string;
  auditEvent: 'cms_mutated' | 'announcement_mutated';
};

export function planCmsUpsert(
  payload: CmsUpsertPayload
): { ok: true; plan: CmsUpsertPlan } | { ok: false; error: string } {
  const { collection } = payload;
  if (!isOwnerAssistantCmsCollection(collection)) {
    return { ok: false, error: 'Unknown CMS collection.' };
  }
  const draft = payload.draft && typeof payload.draft === 'object' ? payload.draft : {};
  const fsCollection = firestoreCollectionForCms(collection);

  if (collection === 'announcements') {
    const validation = validateAnnouncementDraft({
      date: String(draft.date || ''),
      title: String(draft.title || ''),
      summary: String(draft.summary || ''),
      badge: draft.badge != null ? String(draft.badge) : undefined,
      linkUrl: draft.linkUrl != null ? String(draft.linkUrl) : undefined,
      status: draft.status != null ? String(draft.status) : undefined,
      scheduledAtMs:
        typeof draft.scheduledAtMs === 'number' ? draft.scheduledAtMs : undefined,
    });
    if (!validation.valid) return { ok: false, error: validation.errors[0] || 'Invalid announcement.' };
    const docId =
      payload.id &&
      ANNOUNCEMENT_CONSTRAINTS.idPattern.test(payload.id.trim()) &&
      payload.id.length <= ANNOUNCEMENT_CONSTRAINTS.idMaxLength
        ? payload.id.trim()
        : generateAnnouncementId();
    const body = {
      ...validation.normalized,
      scheduledAtMs: validation.normalized.scheduledAtMs ?? 0,
    };
    return {
      ok: true,
      plan: {
        collection,
        docId,
        firestoreCollection: fsCollection,
        payload: body,
        auditEvent: 'announcement_mutated',
        auditSummary: `Upsert announcement ${docId}: ${validation.normalized.title.slice(0, 100)}`,
      },
    };
  }

  if (collection === 'experience') {
    const companyKey = (payload.id?.trim() || String(draft.companyKey || '')).trim();
    if (!(EXPERIENCE_COMPANY_KEYS as readonly string[]).includes(companyKey)) {
      return { ok: false, error: 'Experience upsert requires companyKey cisco, hcl, or tcs.' };
    }
    const validation = validateCompanyExperienceDraft({
      companyKey: companyKey as ExperienceCompanyKey,
      companyTag: String(draft.companyTag || ''),
      tenure: String(draft.tenure || ''),
      location: String(draft.location || ''),
      roles: Array.isArray(draft.roles) ? draft.roles : [],
      sourceAnnouncementId:
        typeof draft.sourceAnnouncementId === 'string' ? draft.sourceAnnouncementId : undefined,
    });
    if (!validation.valid) return { ok: false, error: validation.errors[0] || 'Invalid experience.' };
    const normalized = validation.normalized;
    return {
      ok: true,
      plan: {
        collection,
        docId: companyKey,
        firestoreCollection: fsCollection,
        auditEvent: 'cms_mutated',
        auditSummary: `Saved experience ${companyKey}`,
        payload: {
          companyKey: normalized.companyKey,
          companyTag: normalized.companyTag || '',
          tenure: normalized.tenure || '',
          location: normalized.location || '',
          roles: normalized.roles,
          sourceAnnouncementId: normalized.sourceAnnouncementId || '',
        },
      },
    };
  }

  let docId =
    payload.id && isValidPortfolioEntityId(payload.id) ? payload.id : generatePortfolioEntityId(shortPrefix(collection));
  let record: Record<string, unknown>;
  let summary: string;

  if (collection === 'credentials') {
    const validation = validateCertificationDraft(draft as Partial<CertificationDraft>);
    if (!validation.valid) return { ok: false, error: validation.errors[0] || 'Invalid certification.' };
    if (payload.id && isValidPortfolioEntityId(payload.id)) docId = payload.id;
    const built = certificationDraftToRecord(docId, validation.normalized);
    record = {
      ...built,
      sourceAnnouncementId: validation.normalized.sourceAnnouncementId || '',
    };
    summary = `Upserted certification ${docId}`;
  } else if (collection === 'recognition') {
    const validation = validateAwardDraft(draft as Partial<AwardDraft>);
    if (!validation.valid) return { ok: false, error: validation.errors[0] || 'Invalid award.' };
    if (payload.id && isValidPortfolioEntityId(payload.id)) docId = payload.id;
    const built = awardDraftToRecord(docId, validation.normalized);
    record = {
      ...built,
      associatedWith: built.associatedWith || '',
      sourceAnnouncementId: validation.normalized.sourceAnnouncementId || '',
    };
    summary = `Upserted award ${docId}`;
  } else if (collection === 'recommendations') {
    const validation = validateRecommendationDraft(draft as Partial<RecommendationDraft>);
    if (!validation.valid) return { ok: false, error: validation.errors[0] || 'Invalid recommendation.' };
    if (payload.id && isValidPortfolioEntityId(payload.id)) docId = payload.id;
    const built = recommendationDraftToRecord(docId, validation.normalized);
    record = {
      ...built,
      featured: Boolean(built.featured),
      sourceAnnouncementId: validation.normalized.sourceAnnouncementId || '',
    };
    summary = `Upserted recommendation ${docId}`;
  } else if (collection === 'disciplines') {
    const validation = validateDisciplineDraft(draft as Partial<DisciplineDraft>);
    if (!validation.valid) return { ok: false, error: validation.errors[0] || 'Invalid discipline.' };
    if (payload.id && isValidPortfolioEntityId(payload.id)) docId = payload.id;
    record = {
      id: docId,
      ...validation.normalized,
      sourceAnnouncementId: validation.normalized.sourceAnnouncementId || '',
      source: 'cloud',
    };
    summary = `Upserted discipline ${docId}`;
  } else {
    return { ok: false, error: 'Unsupported collection.' };
  }

  return {
    ok: true,
    plan: {
      collection,
      docId,
      firestoreCollection: fsCollection,
      payload: record,
      auditEvent: 'cms_mutated',
      auditSummary: summary,
    },
  };
}

function shortPrefix(collection: OwnerAssistantCmsCollection): string {
  if (collection === 'credentials') return 'cert';
  if (collection === 'recognition') return 'award';
  if (collection === 'recommendations') return 'rec';
  return 'disc';
}

async function clearSeedHide(firestoreCollection: string, entityId: string): Promise<void> {
  const hideId = hideIdFor(firestoreCollection, entityId);
  await adminDeleteFirestoreDocument('portfolio_seed_hides', hideId).catch(() => undefined);
}

export async function applyCmsUpsert(
  actorUid: string,
  payload: CmsUpsertPayload
): Promise<
  | { ok: true; auditEvent: 'cms_mutated' | 'announcement_mutated'; auditSummary: string }
  | { ok: false; error: string }
> {
  const planned = planCmsUpsert(payload);
  if (!planned.ok) return planned;
  const { plan } = planned;
  const clean = stripUndefined(plan.payload);

  if (SEED_HIDE_CMS_COLLECTIONS.has(plan.collection)) {
    await clearSeedHide(plan.firestoreCollection, plan.docId);
  }

  const exists = await adminFirestoreDocExists(plan.firestoreCollection, plan.docId);
  let saved = false;
  if (exists) {
    const updateBody = { ...clean, deleted: false };
    if (plan.collection !== 'announcements') {
      saved = await adminUpdateFirestoreDocument(plan.firestoreCollection, plan.docId, updateBody);
    } else {
      saved = await adminUpdateFirestoreDocument(plan.firestoreCollection, plan.docId, {
        date: clean.date,
        title: clean.title,
        summary: clean.summary,
        badge: clean.badge,
        linkUrl: clean.linkUrl,
        status: clean.status,
        scheduledAtMs: clean.scheduledAtMs ?? 0,
      });
    }
  } else {
    const createBody: Record<string, unknown> = {
      ...clean,
      authorUid: actorUid,
      createdAt: adminFirestoreServerTimestamp(),
    };
    if (plan.collection !== 'announcements' && plan.collection !== 'experience') {
      createBody.deleted = false;
    }
    saved = await adminSetFirestoreDocument(plan.firestoreCollection, plan.docId, createBody);
  }

  if (!saved) return { ok: false, error: 'Unable to persist CMS document.' };
  return { ok: true, auditEvent: plan.auditEvent, auditSummary: plan.auditSummary };
}

export async function applyCmsSoftDelete(
  actorUid: string,
  payload: CmsSoftDeletePayload
): Promise<
  | { ok: true; auditEvent: 'cms_mutated' | 'announcement_mutated'; auditSummary: string }
  | { ok: false; error: string }
> {
  const { collection, id } = payload;
  if (!isOwnerAssistantCmsCollection(collection)) {
    return { ok: false, error: 'Unknown CMS collection.' };
  }
  const entityId = id.trim();
  if (!entityId) return { ok: false, error: 'Document id is required.' };

  if (collection === 'announcements') {
    if (!ANNOUNCEMENT_CONSTRAINTS.idPattern.test(entityId)) {
      return { ok: false, error: 'Invalid announcement id.' };
    }
    const deleted = await adminDeleteFirestoreDocument('announcements', entityId);
    if (!deleted) return { ok: false, error: 'Unable to delete announcement.' };
    return {
      ok: true,
      auditEvent: 'announcement_mutated',
      auditSummary: `Deleted announcement ${entityId}`,
    };
  }

  if (collection === 'experience') {
    return { ok: false, error: 'Experience entries cannot be soft-deleted via assistant.' };
  }

  if (!isValidPortfolioEntityId(entityId)) {
    return { ok: false, error: 'Invalid document id.' };
  }

  const fsCollection = firestoreCollectionForCms(collection);
  const isSeed = isStaticPortfolioSeed(collection, entityId);

  if (isSeed && PORTFOLIO_BODY_FIRESTORE.has(fsCollection)) {
    const hideId = hideIdFor(fsCollection, entityId);
    const hideSaved = await adminSetFirestoreDocument('portfolio_seed_hides', hideId, {
      collection: fsCollection,
      entityId,
      authorUid: actorUid,
    });
    if (!hideSaved) return { ok: false, error: 'Unable to create seed hide marker.' };
    // Seed hide is the durable soft-delete; body delete is best-effort for CMS overrides.
    await adminDeleteFirestoreDocument(fsCollection, entityId).catch(() => undefined);
  } else {
    const deleted = await adminDeleteFirestoreDocument(fsCollection, entityId);
    if (!deleted) return { ok: false, error: 'Unable to delete CMS document.' };
  }

  const label =
    collection === 'credentials'
      ? 'certification'
      : collection === 'recognition'
        ? 'award'
        : collection === 'recommendations'
          ? 'recommendation'
          : 'discipline';

  return {
    ok: true,
    auditEvent: 'cms_mutated',
    auditSummary: `Deleted ${label} ${entityId}`,
  };
}

export async function applyCmsRestoreSeed(
  payload: CmsRestoreSeedPayload
): Promise<
  | { ok: true; auditEvent: 'cms_mutated'; auditSummary: string }
  | { ok: false; error: string }
> {
  const { collection, entityId } = payload;
  if (!SEED_HIDE_CMS_COLLECTIONS.has(collection)) {
    return { ok: false, error: 'Restore seed only applies to credentials, recognition, recommendations, or disciplines.' };
  }
  if (!isValidPortfolioEntityId(entityId.trim())) {
    return { ok: false, error: 'Invalid entity id.' };
  }
  const fsCollection = firestoreCollectionForCms(collection);
  const hideId = hideIdFor(fsCollection, entityId.trim());
  const deleted = await adminDeleteFirestoreDocument('portfolio_seed_hides', hideId);
  if (!deleted) return { ok: false, error: 'No seed hide marker found or unable to restore.' };
  return {
    ok: true,
    auditEvent: 'cms_mutated',
    auditSummary: `Restored seed ${fsCollection}/${entityId.trim()}`,
  };
}