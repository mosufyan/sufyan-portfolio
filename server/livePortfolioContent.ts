/**
 * Published portfolio content as the visitor site shows it: seed data merged with Owner Console / CMS
 * edits from Firestore. Exports are live bindings, so modules importing them see each refresh.
 * Without Firebase Admin the seed data is served unchanged.
 */
import * as seed from '../src/data/portfolioData.ts';
import type {
  Award,
  Certification,
  CertificationCategory,
  CompanyExperience,
  PortfolioStat,
  Recommendation,
} from '../src/data/portfolioData.ts';
import {
  applyExperienceOverrides,
  mergeAwards,
  mergeAwardsByOrganization,
  mergeCertificationCategories,
  mergeCertifications,
  mergeDisciplines,
  mergeRecommendations,
  refreshCurrentTenure,
} from '../src/utils/portfolioContentMerge.ts';
import {
  ciscoRoleFromDoc,
  cloudAwardFromDoc,
  cloudCertificationFromDoc,
  cloudDisciplineFromDoc,
  cloudExperienceFromDocs,
  cloudRecommendationFromDoc,
  seedHidesFromDocs,
} from '../src/utils/portfolioCloudDocs.ts';
import { setPortfolioVisualsContent } from '../src/utils/assistantPortfolioVisuals.ts';
import { adminGetFirestoreDocument, adminListFirestoreDocuments, isFirebaseAdminConfigured } from './firebaseAdmin.ts';

export * from '../src/data/portfolioData.ts';

export let CERTIFICATIONS: Certification[] = seed.CERTIFICATIONS;
export let CERTIFICATION_CATEGORIES: CertificationCategory[] = seed.CERTIFICATION_CATEGORIES;
export let AWARDS: Award[] = seed.AWARDS;
export let AWARDS_BY_ORGANIZATION: ReturnType<typeof mergeAwardsByOrganization> = seed.AWARDS_BY_ORGANIZATION;
export let LINKEDIN_RECOMMENDATIONS: Recommendation[] = seed.LINKEDIN_RECOMMENDATIONS;
export let TECHNICAL_DISCIPLINES: typeof seed.TECHNICAL_DISCIPLINES = seed.TECHNICAL_DISCIPLINES;
export let WORK_EXPERIENCE: CompanyExperience[] = seed.WORK_EXPERIENCE;
export let STATS: PortfolioStat[] = seed.STATS;

setPortfolioVisualsContent(() => ({
  AWARDS,
  AWARDS_BY_ORGANIZATION,
  CERTIFICATIONS,
  CERTIFICATION_CATEGORIES,
  TECHNICAL_DISCIPLINES,
  WORK_EXPERIENCE,
}));

type Listener = () => void;
const listeners = new Set<Listener>();
let lastFingerprint = '';
let refreshing: Promise<boolean> | null = null;
let timer: ReturnType<typeof setInterval> | null = null;

/** Runs after content changes (e.g. rebuild chat knowledge, re-sync the vector index). */
export function onLivePortfolioContentChange(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const updatedAtMillis = (data: Record<string, unknown>) => {
  const v = data.updatedAt as { toMillis?: () => number } | undefined;
  return typeof v?.toMillis === 'function' ? v.toMillis() : 0;
};

/** Same filter and order as the public site's CMS queries (`deleted == false`, newest first). */
async function publishedDocs(collection: string) {
  const docs = await adminListFirestoreDocuments(collection);
  return docs
    .filter((d) => d.data.deleted === false)
    .sort((a, b) => updatedAtMillis(b.data) - updatedAtMillis(a.data));
}

/** Loads the CMS and swaps the live exports. Resolves true when anything visitors see changed. */
export function refreshLivePortfolioContent(now: Date = new Date()): Promise<boolean> {
  if (!isFirebaseAdminConfigured()) return Promise.resolve(false);
  if (refreshing) return refreshing;
  refreshing = (async () => {
    try {
      const [hideDocs, certDocs, awardDocs, recDocs, disciplineDocs, experienceDocs, ciscoDoc] = await Promise.all([
        adminListFirestoreDocuments('portfolio_seed_hides'),
        publishedDocs('portfolio_certifications'),
        publishedDocs('portfolio_awards'),
        publishedDocs('portfolio_recommendations'),
        publishedDocs('portfolio_disciplines'),
        adminListFirestoreDocuments('portfolio_experience'),
        adminGetFirestoreDocument('portfolio_cisco_role', 'current'),
      ]);
      const hidden = seedHidesFromDocs(hideDocs.map((d) => d.data));
      const certifications = mergeCertifications(
        certDocs.map((d) => cloudCertificationFromDoc(d.id, d.data)),
        hidden.portfolio_certifications
      );
      const awards = mergeAwards(awardDocs.map((d) => cloudAwardFromDoc(d.id, d.data)), hidden.portfolio_awards);
      const recommendations = mergeRecommendations(
        recDocs.map((d) => cloudRecommendationFromDoc(d.id, d.data)),
        hidden.portfolio_recommendations
      );
      const disciplines = mergeDisciplines(
        disciplineDocs.map((d) => cloudDisciplineFromDoc(d.id, d.data)),
        hidden.portfolio_disciplines
      );
      const cloudExperience = cloudExperienceFromDocs(experienceDocs);
      const experience = refreshCurrentTenure(
        applyExperienceOverrides(
          seed.hydrateWorkExperience(undefined, now),
          cloudExperience,
          cloudExperience.cisco || !ciscoDoc ? null : ciscoRoleFromDoc(ciscoDoc)
        ),
        'cisco',
        seed.getCompanyDurationLabel('cisco', now)
      );

      const fingerprint = JSON.stringify([certifications, awards, recommendations, disciplines, experience]);
      if (fingerprint === lastFingerprint) return false;
      lastFingerprint = fingerprint;

      CERTIFICATIONS = certifications;
      CERTIFICATION_CATEGORIES = mergeCertificationCategories(certifications);
      AWARDS = awards;
      AWARDS_BY_ORGANIZATION = mergeAwardsByOrganization(awards);
      LINKEDIN_RECOMMENDATIONS = recommendations;
      TECHNICAL_DISCIPLINES = disciplines as typeof seed.TECHNICAL_DISCIPLINES;
      WORK_EXPERIENCE = experience;
      STATS = seed.buildStats(certifications.length, awards.length);
      for (const listener of listeners) {
        try {
          listener();
        } catch (error) {
          console.error('Live portfolio content listener failed:', error);
        }
      }
      return true;
    } catch (error) {
      console.error('Live portfolio content refresh failed; keeping previous content:', error);
      return false;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

/** Initial load plus a periodic refresh, so Owner Console edits reach chat, role fit, SEO and share cards. */
export function startLivePortfolioContent(intervalMs = 3 * 60_000): void {
  if (timer || !isFirebaseAdminConfigured()) return;
  void refreshLivePortfolioContent();
  timer = setInterval(() => void refreshLivePortfolioContent(), intervalMs);
  timer.unref?.();
}
