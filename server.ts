import crypto from 'crypto';
import 'dotenv/config';
import './server/secretBundle.ts';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import nodemailer from 'nodemailer';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  MAX_FIELD_LENGTHS,
  applySecurityHeaders,
  escapeHtml,
  isAiStudioPreviewHost,
  isSpaDocumentPath,
  isAllowedRequestOrigin,
  isBlockedBotUserAgent,
  isCloudflareEdgeProxied,
  isCspStrictStylesEnabled,
  isDisallowedFetchSite,
  isFormSubmitFallbackAllowed,
  isHoneypotTriggered,
  isValidEmailAddress,
  isValidPhoneNumber,
  resolveAllowedOrigins,
  resolveSafeBaseUrl,
  sanitizeDisplayName,
  sanitizeHeaderValue,
  securityRequestHost,
  shouldAllowPreviewIframe,
  shouldChallengeAnonymousChatWithTurnstile,
  verifyTurnstileToken,
} from './server/security.ts';
import {
  parseEmailAccent,
  parseEmailTheme,
  type EmailAccent,
  type EmailTheme,
} from './server/emailTheme.ts';
import { EMAIL_LOGO_CID } from './server/emailTemplates.ts';
import {
  emailLogo,
  htmlWithHostedLogo,
  ownerAccessEmail,
  ownerAlertEmail,
  ownerDigestEmail,
  ownerInquiryEmail,
  parseEmailLocale,
  visitorCodeEmail,
  visitorReceiptEmail,
  visitorReplyEmail,
  type CodeAction,
  type SiteEmail,
} from './server/siteEmails.ts';
import {
  assessVisitorRisk,
  configureOtpRedisBridge,
  createOtpChallengeAsync,
  extractClientIp,
  generateDownloadId,
  generateSessionId,
  lookupIpIntelligence,
  maskEmailAddress,
  signSessionReceipt,
  validatePhoneDetails,
  verifyEmailMxRecord,
  verifyOtpChallengeAsync,
  verifySessionReceipt,
  type ContactOtpPendingPayload,
  type OtpChallengeRecord,
  type VerificationStatus,
  type VisitorTelemetryReport,
} from './server/telemetry.ts';
import { SESSION_EXPIRED_CODE, SESSION_EXPIRED_MESSAGES } from './server/sessionPolicy.ts';
import { APP_VERSION, APP_VERSION_LABEL } from './server/appVersion.ts';
import {
  checkDistributedRateLimit,
  isDistributedStoreEnabled,
  loadDistributedOwnerPolicy,
  redisDel,
  redisGetJson,
  redisSetJson,
  saveDistributedOwnerPolicy,
  type RateLimitNamespace,
} from './server/distributedStore.ts';
import {
  authorizeMetricsScrape,
  bumpMetric,
  captureException,
  evaluateBotProtection,
  evaluateGoldPathHardening,
  formatPrometheusMetrics,
  getObservabilitySnapshot,
  postSlackAlert,
  requestContextMiddleware,
  structuredLog,
} from './server/observability.ts';
import {
  adminCreateSessionCookie,
  adminDelegateExists,
  adminGetContactMessage,
  adminLoadSiteTelemetry,
  adminMarkContactReplied,
  adminSaveSiteTelemetry,
  adminVerifySessionCookie,
  adminWriteContactMessage,
  adminWriteCvDownload,
  isFirebaseAdminAuthReady,
  isFirebaseAdminConfigured,
} from './server/firebaseAdmin.ts';
import {
  OWNER_SESSION_ABSOLUTE_TTL_MS,
  OWNER_SESSION_IDLE_TTL_MS,
} from './server/ownerSessionPolicy.ts';
import {
  assessOwnerSessionMeta,
  buildClearOwnerSessionCookieHeader,
  buildOwnerSessionCookieHeader,
  deleteOwnerSessionMeta,
  ensureOwnerSessionMeta,
  hashOwnerSessionCookie,
  parseCookieHeader,
  saveOwnerSessionMeta,
  touchOwnerSessionMeta,
} from './server/ownerSession.ts';
import {
  SITE_TELEMETRY_REDIS_KEY,
  addUniqueEmail,
  addUniqueVisitor,
  emptySiteTelemetry,
  mergeSiteTelemetry,
  sanitizeSiteTelemetry,
  uniqueVisitorTotal,
  type SiteTelemetryState,
} from './server/ownerDurableState.ts';
import { answerPortfolioQuestion, listChatSuggestions, listKnowledgeChunks } from './server/chatKnowledge.ts';
import { applySeoEnhancements } from './server/seoSnapshot.ts';
import {
  answerPortfolioQuestionSmart,
  isPortfolioVectorConfigured,
  syncPortfolioVectors,
} from './server/portfolioVector.ts';
import {
  chatSessionAuthError,
  extractChatReceipt as extractChatReceiptToken,
  missingVerifiedChatSessionError,
  requiresVerifiedChatSession,
  signChatSessionReceipt as signChatSessionReceiptToken,
  verifyChatSessionReceipt as verifyChatSessionReceiptToken,
  verifyChatSessionReceiptAuto,
} from './server/chatReceipt.ts';
import {
  appendChatMessage,
  appendChatMessageAsync,
  appendChatSystemNotice,
  bumpBotQuestion,
  bumpLiveRequest,
  bumpLlmCall,
  bumpVoiceRealtimeSession,
  bumpVoiceTurn,
  closeChatSession,
  createChatSession,
  deleteChatSession,
  ensureChatCacheHydrated,
  getChatSessionAsync,
  getChatStats,
  isOwnerOnline,
  listChatSessions,
  publicSessionView,
  setChatSessionLocaleAsync,
  startNewChatThread,
  clearOwnerPresence,
  flushChatCacheDurable,
  flushChatCacheSync,
  touchOwnerPresence,
} from './server/chatSessions.ts';
import {
  buildVisitorKey,
  checkChatLimitAsync,
  consumeChatLimitAsync,
  getChatUsageTotals,
  planVoiceRealtimeSessionMinutes,
  type ChatLimitPolicy,
} from './server/chatLimits.ts';
import { enrichAnswerWithGrokLlm, shouldSkipGrokEnrichment } from './server/grokLlm.ts';
import { AiProviderService, createAiProviderHandlers } from './server/llm/service.ts';
import { createBookingLinkHandler } from './server/bookingLink.ts';
import { createSiteTranslationHandlers } from './server/siteTranslations.ts';
import { parseMultipartAudio, VOICE_AUDIO_MAX_BYTES } from './server/multipartAudio.ts';
import { isVoiceSttConfigured } from './server/voiceStt.ts';
import { isVoiceTtsConfigured } from './server/voiceTts.ts';
import {
  isVoiceRealtimeConfigured,
  mintGrokRealtimeClientSecret,
} from './server/voiceRealtime.ts';
import { runVoiceTurn } from './server/voiceTurn.ts';
import {
  handleOwnerAssistantAsk,
  handleOwnerAssistantCancel,
  handleOwnerAssistantConfirm,
  handleOwnerAssistantVoiceTurn,
  handleOwnerAssistantRealtimeSession,
  handleOwnerAssistantRealtimeTool,
} from './server/ownerAssistantHandlers.ts';
import { createOwnerAssistantHandlerDeps } from './server/ownerAssistantServer.ts';
import { buildDynamicSocialSvg, buildShareCardTracks, type ShareTrackId } from './src/utils/ogShare.ts';
import {
  CERTIFICATIONS as LIVE_CERTIFICATIONS,
  LINKEDIN_RECOMMENDATIONS as LIVE_RECOMMENDATIONS,
  onLivePortfolioContentChange,
  startLivePortfolioContent,
} from './server/livePortfolioContent.ts';

const liveShareCardTracks = () =>
  buildShareCardTracks({
    certifications: LIVE_CERTIFICATIONS.length,
    recommendations: LIVE_RECOMMENDATIONS.length,
  });
import { normalizeBookingUrl } from './src/utils/booking.ts';
import { formatSkillShareLabel } from './src/utils/skillShare.ts';
import {
  DEFAULT_PORTFOLIO_SETTINGS,
  evaluateAccessRules,
  sanitizeOwnerAlertClass,
  validateAccessRuleDraft,
  type CompactAccessRule,
  type OwnerAlertClass,
} from './src/utils/ownerGovernance.ts';
import type { SiteTelemetrySnapshot } from './src/utils/ownerTracking.ts';
import { applyInsightsBeacon, parseInsightsBeacon, summarizeInsights } from './src/utils/siteInsights.ts';
import { publicArcadeRecords } from './src/arcade/records.ts';
import { BACKUP_RESTORE_PATH, registerOwnerBackupRoutes } from './server/ownerBackupServer.ts';
import {
  ROLE_FIT_LIMITS,
  groundedRoleFit,
  roleFitReceiptAccepted,
  normalizeJobDescription,
  parseRoleFitReply,
  rankChunks,
  roleFitSystemPrompt,
  roleFitUserPrompt,
} from './server/roleFit.ts';
import {
  getVoiceLocale,
  listPublicVoiceLocales,
  resolveVoiceLocaleId,
  sanitizeEnabledVoiceLocales,
  sanitizeVoiceLocaleDefault,
  voiceLocaleNeedsTranslation,
  voiceLocaleReplyInstruction,
  type VoiceLocaleId,
} from './src/utils/voiceLocales.ts';
import {
  drainDigestItems,
  formatDigestQueueText,
  prefsFromPortfolioSettings,
  routeOwnerNotification,
} from './server/ownerNotify.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function readFirebaseProjectId(): string {
  try {
    const raw = fs.readFileSync(path.join(__dirname, 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw) as { projectId?: string };
    return parsed.projectId || 'mohammed-sufyan-portfolio';
  } catch {
    return 'mohammed-sufyan-portfolio';
  }
}

const FIREBASE_PROJECT_ID = readFirebaseProjectId();
const PORT = Number(process.env.PORT) || 3000;
const DESTINATION_EMAIL = process.env.CONTACT_TO_EMAIL || 'sufyan.net@gmail.com';
const TURNSTILE_SECRET = process.env.TURNSTILE_SECRET_KEY?.trim() || '';
const TURNSTILE_SITE_KEY =
  process.env.VITE_TURNSTILE_SITE_KEY?.trim() || process.env.TURNSTILE_SITE_KEY?.trim() || '';
const SESSION_SECRET_ENV = process.env.SESSION_SECRET?.trim() || '';
if (process.env.NODE_ENV === 'production' && !SESSION_SECRET_ENV) {
  throw new Error(
    'SESSION_SECRET is required in production for OTP HMAC and session receipts.'
  );
}
const OTP_SECRET = SESSION_SECRET_ENV || crypto.randomBytes(32).toString('hex');
const FORCE_CV_OTP = (process.env.FORCE_CV_OTP || '').toLowerCase() === 'true';
const ALLOWED_ORIGINS = resolveAllowedOrigins(process.env.APP_URL, PORT);
const otpChallengeStore = new Map<string, OtpChallengeRecord>();
const contactOtpChallengeStore = new Map<string, OtpChallengeRecord<ContactOtpPendingPayload>>();
interface ChatLiveOtpPayload {
  name: string;
  email: string;
  company: string;
  interest: string;
  openingMessage: string;
  theme: EmailTheme;
  accent?: EmailAccent;
  locale?: string;
  userAgent: string;
  ipAddress: string;
}
const chatLiveOtpStore = new Map<string, OtpChallengeRecord<ChatLiveOtpPayload>>();

configureOtpRedisBridge({
  enabled: () => isDistributedStoreEnabled(),
  setJson: redisSetJson,
  getJson: redisGetJson,
  del: redisDel,
});

function signChatSessionReceipt(sessionId: string, email: string): string {
  return signChatSessionReceiptToken(sessionId, email, OTP_SECRET);
}

function verifyChatSessionReceipt(
  receipt: string | undefined,
  sessionId: string
): { ok: true; email: string } | { ok: false; reason: 'expired' | 'invalid' } {
  return verifyChatSessionReceiptToken(receipt, sessionId, OTP_SECRET);
}

interface RuntimeOwnerPolicy {
  rules: CompactAccessRule[];
  strictOtpForAll: boolean;
  requireOtpForChat: boolean;
  requireOtpForContact: boolean;
  requireOtpForCv: boolean;
  enableContactForm: boolean;
  enableCvDownloads: boolean;
  enablePwaInstall: boolean;
  enablePortfolioArchitecture: boolean;
  requireOtpForArchitecture: boolean;
  enableCaseStudies: boolean;
  requireOtpForCaseStudies: boolean;
  requireOtpForRoleFit: boolean;
  /** Absent until the owner console has synced a policy that includes booking. */
  enableBooking?: boolean;
  bookingUrl?: string;
  requireOtpForBooking?: boolean;
  enableSiteTelemetry: boolean;
  enableRoleFit: boolean;
  /** Absent until Site Controls has synced the arcade switches. */
  enableArcade?: boolean;
  arcadeGamesEnabled?: string[];
  showArcadeRecords?: boolean;
  incidentMode: boolean;
  notifyOnNewInquiry: boolean;
  enablePortfolioChat: boolean;
  enableLiveChat: boolean;
  enableChatLlm: boolean;
  enableVoiceAgent: boolean;
  enableVoiceRealtime: boolean;
  chatMaxQuestionsPerVisitor: number;
  chatMaxLlmPerVisitor: number;
  chatMaxLiveSessionsPerVisitor: number;
  chatMaxVoiceTurnsPerVisitor: number;
  chatMaxVoiceRealtimeSessionsPerVisitor: number;
  chatMaxVoiceRealtimeMinutesPerVisitor: number;
  chatRateWindowHours: number;
  chatLlmModel: string;
  voiceSttModel: string;
  voiceTtsVoiceId: string;
  voiceRealtimeModel: string;
  chatVoiceLocalesEnabled: string[];
  chatVoiceLocaleDefault: string;
  chatShowSuggestions: boolean;
  chatOfferLiveAgent: boolean;
  alertEmailEnabled: boolean;
  alertEmailUrgent: boolean;
  alertEmailWarning: boolean;
  alertEmailDigest: boolean;
  alertClassNewInquiry: OwnerAlertClass;
  alertClassLiveChat: OwnerAlertClass;
  alertClassRiskDownload: OwnerAlertClass;
  alertClassUnusualTraffic: OwnerAlertClass;
  alertClassChatLimit: OwnerAlertClass;
  alertClassOverdueCrm: OwnerAlertClass;
  enableOwnerAssistant: boolean;
  enableOwnerAssistantForDelegates: boolean;
}

function chatLimitPolicyFromRuntime(policy: RuntimeOwnerPolicy): ChatLimitPolicy {
  return {
    maxQuestionsPerVisitor: policy.chatMaxQuestionsPerVisitor,
    maxLlmPerVisitor: policy.chatMaxLlmPerVisitor,
    maxLiveSessionsPerVisitor: policy.chatMaxLiveSessionsPerVisitor,
    maxVoiceTurnsPerVisitor: policy.chatMaxVoiceTurnsPerVisitor,
    maxVoiceRealtimeSessionsPerVisitor: policy.chatMaxVoiceRealtimeSessionsPerVisitor,
    maxVoiceRealtimeMinutesPerVisitor: policy.chatMaxVoiceRealtimeMinutesPerVisitor,
    rateWindowHours: policy.chatRateWindowHours,
  };
}

function clampPolicyInt(value: unknown, fallback: number, min: number, max: number): number {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

const POLICY_CACHE_PATH = path.join(__dirname, '.owner-policy-cache.json');
const TELEMETRY_CACHE_PATH = path.join(__dirname, '.owner-telemetry-cache.json');

function normalizeShareTrack(track?: string): ShareTrackId {
  // Literal returns so static analysis cannot treat the key as user-controlled.
  if (track === 'security') return 'security';
  if (track === 'platform') return 'platform';
  if (track === 'ai') return 'ai';
  return 'executive';
}

/** Only the deployed site may add to the live counters; a local dev server just reads them. */
const TELEMETRY_WRITES_DURABLE = process.env.NODE_ENV === 'production';

function loadSiteTelemetryFromDisk(): SiteTelemetryState {
  // The file is a fallback for running without Redis/Firestore. Test runs write to it too, so it
  // must never be merged into the live counters.
  if (isDistributedStoreEnabled() || isFirebaseAdminConfigured()) return emptySiteTelemetry();
  try {
    if (!fs.existsSync(TELEMETRY_CACHE_PATH)) return emptySiteTelemetry();
    const parsed = JSON.parse(fs.readFileSync(TELEMETRY_CACHE_PATH, 'utf8')) as unknown;
    return sanitizeSiteTelemetry(parsed);
  } catch {
    return emptySiteTelemetry();
  }
}

let siteTelemetry: SiteTelemetryState = loadSiteTelemetryFromDisk();
let telemetryFlushTimer: ReturnType<typeof setTimeout> | null = null;
let telemetryHydratePromise: Promise<void> | null = null;
let siteTelemetryHydrated = false;

function persistSiteTelemetryLocal(state: SiteTelemetryState): void {
  try {
    fs.writeFileSync(TELEMETRY_CACHE_PATH, JSON.stringify(state, null, 2), 'utf8');
  } catch {
    /* non-fatal */
  }
}

async function mergeRemoteSiteTelemetryIntoMemory(): Promise<void> {
  let merged = siteTelemetry;
  if (isDistributedStoreEnabled()) {
    const remote = await redisGetJson<SiteTelemetryState>(SITE_TELEMETRY_REDIS_KEY);
    if (!remote.error && remote.value) {
      merged = mergeSiteTelemetry(merged, sanitizeSiteTelemetry(remote.value));
    }
  }
  if (isFirebaseAdminConfigured()) {
    const fromFs = await adminLoadSiteTelemetry();
    if (fromFs) {
      merged = mergeSiteTelemetry(merged, fromFs);
    }
  }
  // Events may have been counted while the reads above were pending; keep the higher counters.
  siteTelemetry = mergeSiteTelemetry(siteTelemetry, merged);
}

function persistSiteTelemetryNow(): void {
  // Merge-before-write so a cold replica cannot clobber higher durable counters.
  void (async () => {
    try {
      await mergeRemoteSiteTelemetryIntoMemory();
      persistSiteTelemetryLocal(siteTelemetry);
      if (!TELEMETRY_WRITES_DURABLE) return;
      if (isDistributedStoreEnabled()) {
        await redisSetJson(SITE_TELEMETRY_REDIS_KEY, siteTelemetry);
      }
      if (isFirebaseAdminConfigured()) {
        await adminSaveSiteTelemetry(siteTelemetry);
      }
    } catch {
      persistSiteTelemetryLocal(siteTelemetry);
    }
  })();
}

async function persistSiteTelemetryDurable(): Promise<void> {
  await mergeRemoteSiteTelemetryIntoMemory();
  persistSiteTelemetryLocal(siteTelemetry);
  if (!TELEMETRY_WRITES_DURABLE) return;
  if (isDistributedStoreEnabled()) {
    await redisSetJson(SITE_TELEMETRY_REDIS_KEY, siteTelemetry);
  }
  if (isFirebaseAdminConfigured()) {
    await adminSaveSiteTelemetry(siteTelemetry);
  }
}

function scheduleSiteTelemetryFlush(): void {
  if (telemetryFlushTimer) return;
  telemetryFlushTimer = setTimeout(() => {
    telemetryFlushTimer = null;
    persistSiteTelemetryNow();
  }, 2000);
}

/** Merge Redis + Firestore into memory so Cloud Run cold starts keep lifetime counters. */
async function ensureSiteTelemetryHydrated(): Promise<SiteTelemetryState> {
  if (siteTelemetryHydrated) return siteTelemetry;
  if (!telemetryHydratePromise) {
    telemetryHydratePromise = (async () => {
      try {
        let merged = siteTelemetry;
        if (isDistributedStoreEnabled()) {
          const remote = await redisGetJson<SiteTelemetryState>(SITE_TELEMETRY_REDIS_KEY);
          if (!remote.error && remote.value) {
            merged = mergeSiteTelemetry(merged, sanitizeSiteTelemetry(remote.value));
          }
        }
        if (isFirebaseAdminConfigured()) {
          const fromFs = await adminLoadSiteTelemetry();
          if (fromFs) {
            merged = mergeSiteTelemetry(merged, fromFs);
          }
        }
        siteTelemetry = merged;
        siteTelemetryHydrated = true;
        persistSiteTelemetryLocal(siteTelemetry);
        if (TELEMETRY_WRITES_DURABLE && isDistributedStoreEnabled()) {
          void redisSetJson(SITE_TELEMETRY_REDIS_KEY, siteTelemetry);
        }
      } catch {
        siteTelemetryHydrated = true;
      } finally {
        telemetryHydratePromise = null;
      }
    })();
  }
  await telemetryHydratePromise;
  return siteTelemetry;
}

function siteUniqueTotals(state: SiteTelemetryState) {
  return {
    pageviewUnique: uniqueVisitorTotal(state, 'pageview'),
    architectureUnique: uniqueVisitorTotal(state, 'architecture_view', state.architectureUniqueEmails),
    pwaUnique: uniqueVisitorTotal(state, 'pwa_install', state.pwaUniqueEmails),
    vcfUnique: uniqueVisitorTotal(state, 'vcf_download', state.vcfUniqueEmails),
    qrUnique: uniqueVisitorTotal(state, 'qr_download', state.qrUniqueEmails),
    socialCardUnique: uniqueVisitorTotal(state, 'social_card_download', state.socialCardUniqueEmails),
    bookingUnique: uniqueVisitorTotal(state, 'booking_click', state.bookingUniqueEmails),
  };
}

/** Owner Profile counters for the Owner Assistant: numbers only, no visitor identifiers. */
async function siteStatsSnapshot(): Promise<SiteTelemetrySnapshot> {
  const state = await ensureSiteTelemetryHydrated();
  return {
    pageviews: state.pageviews,
    ogShares: state.ogShares,
    ogByTrack: state.ogByTrack,
    architectureViews: state.architectureViews,
    pwaInstalls: state.pwaInstalls,
    vcfDownloads: state.vcfDownloads,
    qrDownloads: state.qrDownloads,
    socialCardDownloads: state.socialCardDownloads,
    bookingClicks: state.bookingClicks,
    ...siteUniqueTotals(state),
    uniqueSinceIso: state.uniqueSinceIso,
    insights: summarizeInsights(state.vitals, state.engagement),
    updatedAtIso: state.updatedAtIso,
  };
}

function bumpSiteTelemetry(kind: 'pageview' | 'og_share', track?: string): void {
  const next: SiteTelemetryState = {
    ...siteTelemetry,
    pageviews: siteTelemetry.pageviews + (kind === 'pageview' ? 1 : 0),
    ogShares: siteTelemetry.ogShares + (kind === 'og_share' ? 1 : 0),
    ogByTrack: { ...siteTelemetry.ogByTrack },
    updatedAtIso: new Date().toISOString(),
  };
  if (kind === 'og_share') {
    // Assign via literal property names (avoids remote-property-injection).
    switch (normalizeShareTrack(track)) {
      case 'security':
        next.ogByTrack.security = (next.ogByTrack.security || 0) + 1;
        break;
      case 'platform':
        next.ogByTrack.platform = (next.ogByTrack.platform || 0) + 1;
        break;
      case 'ai':
        next.ogByTrack.ai = (next.ogByTrack.ai || 0) + 1;
        break;
      default:
        next.ogByTrack.executive = (next.ogByTrack.executive || 0) + 1;
        break;
    }
  }
  siteTelemetry = next;
  scheduleSiteTelemetryFlush();
}

export function recordArchitectureView(email: string): void {
  const normalized = email.trim().toLowerCase();
  const next: SiteTelemetryState = {
    ...siteTelemetry,
    architectureViews: siteTelemetry.architectureViews + 1,
    architectureUniqueEmails: normalized
      ? addUniqueEmail(siteTelemetry.architectureUniqueEmails, normalized)
      : siteTelemetry.architectureUniqueEmails,
    updatedAtIso: new Date().toISOString(),
  };
  siteTelemetry = next;
  scheduleSiteTelemetryFlush();
}

export function recordPwaInstall(email: string): void {
  const normalized = email.trim().toLowerCase();
  const next: SiteTelemetryState = {
    ...siteTelemetry,
    pwaInstalls: siteTelemetry.pwaInstalls + 1,
    pwaUniqueEmails: normalized
      ? addUniqueEmail(siteTelemetry.pwaUniqueEmails, normalized)
      : siteTelemetry.pwaUniqueEmails,
    updatedAtIso: new Date().toISOString(),
  };
  siteTelemetry = next;
  scheduleSiteTelemetryFlush();
}

export function recordVcfDownload(email: string): void {
  const normalized = email.trim().toLowerCase();
  siteTelemetry = {
    ...siteTelemetry,
    vcfDownloads: siteTelemetry.vcfDownloads + 1,
    vcfUniqueEmails: normalized
      ? addUniqueEmail(siteTelemetry.vcfUniqueEmails, normalized)
      : siteTelemetry.vcfUniqueEmails,
    updatedAtIso: new Date().toISOString(),
  };
  scheduleSiteTelemetryFlush();
}

export function recordQrDownload(email: string): void {
  const normalized = email.trim().toLowerCase();
  siteTelemetry = {
    ...siteTelemetry,
    qrDownloads: siteTelemetry.qrDownloads + 1,
    qrUniqueEmails: normalized
      ? addUniqueEmail(siteTelemetry.qrUniqueEmails, normalized)
      : siteTelemetry.qrUniqueEmails,
    updatedAtIso: new Date().toISOString(),
  };
  scheduleSiteTelemetryFlush();
}

export function recordSocialCardDownload(email: string): void {
  const normalized = email.trim().toLowerCase();
  siteTelemetry = {
    ...siteTelemetry,
    socialCardDownloads: siteTelemetry.socialCardDownloads + 1,
    socialCardUniqueEmails: normalized
      ? addUniqueEmail(siteTelemetry.socialCardUniqueEmails, normalized)
      : siteTelemetry.socialCardUniqueEmails,
    updatedAtIso: new Date().toISOString(),
  };
  scheduleSiteTelemetryFlush();
}

export function recordBookingClick(email: string): void {
  const normalized = email.trim().toLowerCase();
  siteTelemetry = {
    ...siteTelemetry,
    bookingClicks: siteTelemetry.bookingClicks + 1,
    bookingUniqueEmails: normalized
      ? addUniqueEmail(siteTelemetry.bookingUniqueEmails, normalized)
      : siteTelemetry.bookingUniqueEmails,
    updatedAtIso: new Date().toISOString(),
  };
  scheduleSiteTelemetryFlush();
}

function resolveEngagementVerifiedEmail(receipt: string | undefined): string {
  if (!receipt) return '';
  const session = verifySessionReceipt(receipt, OTP_SECRET);
  if (session?.email && isValidEmailAddress(session.email)) {
    return session.email.trim().toLowerCase();
  }
  const chat = verifyChatSessionReceiptAuto(receipt, OTP_SECRET);
  if (chat.ok && isValidEmailAddress(chat.email)) {
    return chat.email.trim().toLowerCase();
  }
  return '';
}

function otpRequiredFor(
  surface: 'chat' | 'contact' | 'cv' | 'architecture' | 'casestudies' | 'rolefit'
): boolean {
  if (runtimeOwnerPolicy.incidentMode) return true;
  if (surface === 'chat') return runtimeOwnerPolicy.requireOtpForChat;
  if (surface === 'contact') return runtimeOwnerPolicy.requireOtpForContact;
  if (surface === 'architecture') return runtimeOwnerPolicy.requireOtpForArchitecture;
  if (surface === 'casestudies') return runtimeOwnerPolicy.requireOtpForCaseStudies;
  if (surface === 'rolefit') return runtimeOwnerPolicy.requireOtpForRoleFit;
  return runtimeOwnerPolicy.requireOtpForCv || runtimeOwnerPolicy.strictOtpForAll;
}

function loadInitialOwnerPolicy(): RuntimeOwnerPolicy {
  const defaults: RuntimeOwnerPolicy = {
    rules: [],
    strictOtpForAll: DEFAULT_PORTFOLIO_SETTINGS.strictOtpForAll,
    requireOtpForChat: DEFAULT_PORTFOLIO_SETTINGS.requireOtpForChat,
    requireOtpForContact: DEFAULT_PORTFOLIO_SETTINGS.requireOtpForContact,
    requireOtpForCv: DEFAULT_PORTFOLIO_SETTINGS.requireOtpForCv,
    enableContactForm: true,
    enableCvDownloads: true,
    enablePwaInstall: DEFAULT_PORTFOLIO_SETTINGS.enablePwaInstall,
    enablePortfolioArchitecture: DEFAULT_PORTFOLIO_SETTINGS.enablePortfolioArchitecture,
    requireOtpForArchitecture: DEFAULT_PORTFOLIO_SETTINGS.requireOtpForArchitecture,
    enableCaseStudies: DEFAULT_PORTFOLIO_SETTINGS.enableCaseStudies,
    requireOtpForCaseStudies: DEFAULT_PORTFOLIO_SETTINGS.requireOtpForCaseStudies,
    requireOtpForRoleFit: DEFAULT_PORTFOLIO_SETTINGS.requireOtpForRoleFit,
    enableSiteTelemetry: DEFAULT_PORTFOLIO_SETTINGS.enableSiteTelemetry,
    enableRoleFit: DEFAULT_PORTFOLIO_SETTINGS.enableRoleFit,
    incidentMode: false,
    notifyOnNewInquiry: true,
    enablePortfolioChat: DEFAULT_PORTFOLIO_SETTINGS.enablePortfolioChat,
    enableLiveChat: DEFAULT_PORTFOLIO_SETTINGS.enableLiveChat,
    enableChatLlm: DEFAULT_PORTFOLIO_SETTINGS.enableChatLlm,
    enableVoiceAgent: DEFAULT_PORTFOLIO_SETTINGS.enableVoiceAgent,
    enableVoiceRealtime: DEFAULT_PORTFOLIO_SETTINGS.enableVoiceRealtime,
    chatMaxQuestionsPerVisitor: DEFAULT_PORTFOLIO_SETTINGS.chatMaxQuestionsPerVisitor,
    chatMaxLlmPerVisitor: DEFAULT_PORTFOLIO_SETTINGS.chatMaxLlmPerVisitor,
    chatMaxLiveSessionsPerVisitor: DEFAULT_PORTFOLIO_SETTINGS.chatMaxLiveSessionsPerVisitor,
    chatMaxVoiceTurnsPerVisitor: DEFAULT_PORTFOLIO_SETTINGS.chatMaxVoiceTurnsPerVisitor,
    chatMaxVoiceRealtimeSessionsPerVisitor:
      DEFAULT_PORTFOLIO_SETTINGS.chatMaxVoiceRealtimeSessionsPerVisitor,
    chatMaxVoiceRealtimeMinutesPerVisitor:
      DEFAULT_PORTFOLIO_SETTINGS.chatMaxVoiceRealtimeMinutesPerVisitor,
    chatRateWindowHours: DEFAULT_PORTFOLIO_SETTINGS.chatRateWindowHours,
    chatLlmModel: DEFAULT_PORTFOLIO_SETTINGS.chatLlmModel,
    voiceSttModel: DEFAULT_PORTFOLIO_SETTINGS.voiceSttModel,
    voiceTtsVoiceId: DEFAULT_PORTFOLIO_SETTINGS.voiceTtsVoiceId,
    voiceRealtimeModel: DEFAULT_PORTFOLIO_SETTINGS.voiceRealtimeModel,
    chatVoiceLocalesEnabled: [...DEFAULT_PORTFOLIO_SETTINGS.chatVoiceLocalesEnabled],
    chatVoiceLocaleDefault: DEFAULT_PORTFOLIO_SETTINGS.chatVoiceLocaleDefault,
    chatShowSuggestions: DEFAULT_PORTFOLIO_SETTINGS.chatShowSuggestions,
    chatOfferLiveAgent: DEFAULT_PORTFOLIO_SETTINGS.chatOfferLiveAgent,
    alertEmailEnabled: DEFAULT_PORTFOLIO_SETTINGS.alertEmailEnabled,
    alertEmailUrgent: DEFAULT_PORTFOLIO_SETTINGS.alertEmailUrgent,
    alertEmailWarning: DEFAULT_PORTFOLIO_SETTINGS.alertEmailWarning,
    alertEmailDigest: DEFAULT_PORTFOLIO_SETTINGS.alertEmailDigest,
    alertClassNewInquiry: DEFAULT_PORTFOLIO_SETTINGS.alertClassNewInquiry,
    alertClassLiveChat: DEFAULT_PORTFOLIO_SETTINGS.alertClassLiveChat,
    alertClassRiskDownload: DEFAULT_PORTFOLIO_SETTINGS.alertClassRiskDownload,
    alertClassUnusualTraffic: DEFAULT_PORTFOLIO_SETTINGS.alertClassUnusualTraffic,
    alertClassChatLimit: DEFAULT_PORTFOLIO_SETTINGS.alertClassChatLimit,
    alertClassOverdueCrm: DEFAULT_PORTFOLIO_SETTINGS.alertClassOverdueCrm,
    enableOwnerAssistant: DEFAULT_PORTFOLIO_SETTINGS.enableOwnerAssistant,
    enableOwnerAssistantForDelegates: DEFAULT_PORTFOLIO_SETTINGS.enableOwnerAssistantForDelegates,
  };
  try {
    if (!fs.existsSync(POLICY_CACHE_PATH)) return defaults;
    const parsed = JSON.parse(fs.readFileSync(POLICY_CACHE_PATH, 'utf8')) as Partial<RuntimeOwnerPolicy>;
    const requireOtpForCv =
      typeof parsed.requireOtpForCv === 'boolean'
        ? parsed.requireOtpForCv
        : typeof parsed.strictOtpForAll === 'boolean'
          ? Boolean(parsed.strictOtpForAll)
          : defaults.requireOtpForCv;
    return {
      rules: Array.isArray(parsed.rules) ? parsed.rules.slice(0, 200) : [],
      requireOtpForChat:
        typeof parsed.requireOtpForChat === 'boolean'
          ? parsed.requireOtpForChat
          : defaults.requireOtpForChat,
      requireOtpForContact:
        typeof parsed.requireOtpForContact === 'boolean'
          ? parsed.requireOtpForContact
          : defaults.requireOtpForContact,
      requireOtpForCv,
      strictOtpForAll: requireOtpForCv,
      enableContactForm: typeof parsed.enableContactForm === 'boolean' ? parsed.enableContactForm : true,
      enableCvDownloads: typeof parsed.enableCvDownloads === 'boolean' ? parsed.enableCvDownloads : true,
      enablePwaInstall:
        typeof parsed.enablePwaInstall === 'boolean'
          ? parsed.enablePwaInstall
          : DEFAULT_PORTFOLIO_SETTINGS.enablePwaInstall,
      enablePortfolioArchitecture:
        typeof parsed.enablePortfolioArchitecture === 'boolean'
          ? parsed.enablePortfolioArchitecture
          : DEFAULT_PORTFOLIO_SETTINGS.enablePortfolioArchitecture,
      requireOtpForArchitecture:
        typeof parsed.requireOtpForArchitecture === 'boolean'
          ? parsed.requireOtpForArchitecture
          : DEFAULT_PORTFOLIO_SETTINGS.requireOtpForArchitecture,
      enableCaseStudies:
        typeof parsed.enableCaseStudies === 'boolean'
          ? parsed.enableCaseStudies
          : DEFAULT_PORTFOLIO_SETTINGS.enableCaseStudies,
      requireOtpForCaseStudies:
        typeof parsed.requireOtpForCaseStudies === 'boolean'
          ? parsed.requireOtpForCaseStudies
          : DEFAULT_PORTFOLIO_SETTINGS.requireOtpForCaseStudies,
      requireOtpForRoleFit:
        typeof parsed.requireOtpForRoleFit === 'boolean'
          ? parsed.requireOtpForRoleFit
          : DEFAULT_PORTFOLIO_SETTINGS.requireOtpForRoleFit,
      enableBooking: parsed.enableBooking === true,
      bookingUrl: normalizeBookingUrl(parsed.bookingUrl),
      requireOtpForBooking: parsed.requireOtpForBooking !== false,
      enableSiteTelemetry:
        typeof parsed.enableSiteTelemetry === 'boolean'
          ? parsed.enableSiteTelemetry
          : DEFAULT_PORTFOLIO_SETTINGS.enableSiteTelemetry,
      enableRoleFit:
        typeof parsed.enableRoleFit === 'boolean' ? parsed.enableRoleFit : DEFAULT_PORTFOLIO_SETTINGS.enableRoleFit,
      enableArcade: typeof parsed.enableArcade === 'boolean' ? parsed.enableArcade : undefined,
      arcadeGamesEnabled: Array.isArray(parsed.arcadeGamesEnabled)
        ? parsed.arcadeGamesEnabled.filter((id): id is string => typeof id === 'string')
        : undefined,
      showArcadeRecords: typeof parsed.showArcadeRecords === 'boolean' ? parsed.showArcadeRecords : undefined,
      incidentMode: Boolean(parsed.incidentMode),
      notifyOnNewInquiry:
        typeof parsed.notifyOnNewInquiry === 'boolean' ? parsed.notifyOnNewInquiry : true,
      enablePortfolioChat:
        typeof parsed.enablePortfolioChat === 'boolean'
          ? parsed.enablePortfolioChat
          : defaults.enablePortfolioChat,
      enableLiveChat:
        typeof parsed.enableLiveChat === 'boolean' ? parsed.enableLiveChat : defaults.enableLiveChat,
      enableChatLlm:
        typeof parsed.enableChatLlm === 'boolean' ? parsed.enableChatLlm : defaults.enableChatLlm,
      enableVoiceAgent:
        typeof parsed.enableVoiceAgent === 'boolean'
          ? parsed.enableVoiceAgent
          : defaults.enableVoiceAgent,
      enableVoiceRealtime:
        typeof parsed.enableVoiceRealtime === 'boolean'
          ? parsed.enableVoiceRealtime
          : defaults.enableVoiceRealtime,
      chatMaxQuestionsPerVisitor: clampPolicyInt(
        parsed.chatMaxQuestionsPerVisitor,
        defaults.chatMaxQuestionsPerVisitor,
        1,
        200
      ),
      chatMaxLlmPerVisitor: clampPolicyInt(
        parsed.chatMaxLlmPerVisitor,
        defaults.chatMaxLlmPerVisitor,
        0,
        100
      ),
      chatMaxLiveSessionsPerVisitor: clampPolicyInt(
        parsed.chatMaxLiveSessionsPerVisitor,
        defaults.chatMaxLiveSessionsPerVisitor,
        0,
        50
      ),
      chatMaxVoiceTurnsPerVisitor: clampPolicyInt(
        parsed.chatMaxVoiceTurnsPerVisitor,
        defaults.chatMaxVoiceTurnsPerVisitor,
        0,
        50
      ),
      chatMaxVoiceRealtimeSessionsPerVisitor: clampPolicyInt(
        parsed.chatMaxVoiceRealtimeSessionsPerVisitor,
        defaults.chatMaxVoiceRealtimeSessionsPerVisitor,
        0,
        20
      ),
      chatMaxVoiceRealtimeMinutesPerVisitor: clampPolicyInt(
        parsed.chatMaxVoiceRealtimeMinutesPerVisitor,
        defaults.chatMaxVoiceRealtimeMinutesPerVisitor,
        0,
        120
      ),
      chatRateWindowHours: clampPolicyInt(
        parsed.chatRateWindowHours,
        defaults.chatRateWindowHours,
        1,
        168
      ),
      chatLlmModel:
        typeof parsed.chatLlmModel === 'string'
          ? parsed.chatLlmModel.slice(0, 64)
          : defaults.chatLlmModel,
      voiceSttModel:
        typeof parsed.voiceSttModel === 'string'
          ? parsed.voiceSttModel.replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 64)
          : defaults.voiceSttModel,
      voiceTtsVoiceId:
        typeof parsed.voiceTtsVoiceId === 'string'
          ? parsed.voiceTtsVoiceId.replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 64)
          : defaults.voiceTtsVoiceId,
      voiceRealtimeModel:
        typeof parsed.voiceRealtimeModel === 'string'
          ? parsed.voiceRealtimeModel.replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 64)
          : defaults.voiceRealtimeModel,
      chatVoiceLocalesEnabled: (() => {
        const enabled = sanitizeEnabledVoiceLocales(
          parsed.chatVoiceLocalesEnabled ?? defaults.chatVoiceLocalesEnabled
        );
        return enabled;
      })(),
      chatVoiceLocaleDefault: sanitizeVoiceLocaleDefault(
        parsed.chatVoiceLocaleDefault ?? defaults.chatVoiceLocaleDefault,
        sanitizeEnabledVoiceLocales(
          parsed.chatVoiceLocalesEnabled ?? defaults.chatVoiceLocalesEnabled
        )
      ),
      chatShowSuggestions:
        typeof parsed.chatShowSuggestions === 'boolean'
          ? parsed.chatShowSuggestions
          : defaults.chatShowSuggestions,
      chatOfferLiveAgent:
        typeof parsed.chatOfferLiveAgent === 'boolean'
          ? parsed.chatOfferLiveAgent
          : defaults.chatOfferLiveAgent,
      alertEmailEnabled:
        typeof parsed.alertEmailEnabled === 'boolean'
          ? parsed.alertEmailEnabled
          : defaults.alertEmailEnabled,
      alertEmailUrgent:
        typeof parsed.alertEmailUrgent === 'boolean'
          ? parsed.alertEmailUrgent
          : defaults.alertEmailUrgent,
      alertEmailWarning:
        typeof parsed.alertEmailWarning === 'boolean'
          ? parsed.alertEmailWarning
          : defaults.alertEmailWarning,
      alertEmailDigest:
        typeof parsed.alertEmailDigest === 'boolean'
          ? parsed.alertEmailDigest
          : defaults.alertEmailDigest,
      alertClassNewInquiry: sanitizeOwnerAlertClass(
        parsed.alertClassNewInquiry,
        defaults.alertClassNewInquiry
      ),
      alertClassLiveChat: sanitizeOwnerAlertClass(
        parsed.alertClassLiveChat,
        defaults.alertClassLiveChat
      ),
      alertClassRiskDownload: sanitizeOwnerAlertClass(
        parsed.alertClassRiskDownload,
        defaults.alertClassRiskDownload
      ),
      alertClassUnusualTraffic: sanitizeOwnerAlertClass(
        parsed.alertClassUnusualTraffic,
        defaults.alertClassUnusualTraffic
      ),
      alertClassChatLimit: sanitizeOwnerAlertClass(
        parsed.alertClassChatLimit,
        defaults.alertClassChatLimit
      ),
      alertClassOverdueCrm: sanitizeOwnerAlertClass(
        parsed.alertClassOverdueCrm,
        defaults.alertClassOverdueCrm
      ),
      enableOwnerAssistant:
        typeof parsed.enableOwnerAssistant === 'boolean'
          ? parsed.enableOwnerAssistant
          : defaults.enableOwnerAssistant,
      enableOwnerAssistantForDelegates:
        typeof parsed.enableOwnerAssistantForDelegates === 'boolean'
          ? parsed.enableOwnerAssistantForDelegates
          : defaults.enableOwnerAssistantForDelegates,
    };
  } catch {
    return defaults;
  }
}

async function emitOwnerAlert(input: {
  eventType:
    | 'new_inquiry'
    | 'live_chat'
    | 'risk_download'
    | 'unusual_traffic'
    | 'chat_limit'
    | 'overdue_crm'
    | 'ai_provider';
  title: string;
  detail: string;
  dedupeKey: string;
  /** Visitor site theme so the alert email matches their light/dark choice. */
  theme?: EmailTheme;
  /** Visitor accent pack (cyan / amber) for branded alert chrome. */
  accent?: EmailAccent;
}): Promise<void> {
  try {
    const prefs = prefsFromPortfolioSettings(runtimeOwnerPolicy);
    const theme = parseEmailTheme(input.theme);
    const accent = parseEmailAccent(input.accent);
    await routeOwnerNotification({
      prefs,
      eventType: input.eventType,
      title: input.title,
      detail: input.detail,
      dedupeKey: input.dedupeKey,
      sendImmediate: async ({ subject, title, detail, alertClass }) => {
        bumpMetric('alertsDispatched');
        if (alertClass === 'urgent' || alertClass === 'warning') {
          void postSlackAlert({ title, detail, alertClass });
        }
        if (!isDirectEmailTransportConfigured()) return;
        await dispatchEmailMessage({
          to: DESTINATION_EMAIL,
          fromDisplayName: 'Portfolio Alerts',
          email: ownerAlertEmail({
            subjectLine: subject,
            level: alertClass,
            title,
            detail,
            theme,
            accent,
            at: new Date().toUTCString(),
          }),
        });
      },
    });
  } catch (err) {
    structuredLog('warn', 'owner_alert_failed', {
      error: err instanceof Error ? err.message : String(err),
    });
    void captureException(err, { source: 'emitOwnerAlert', dedupeKey: input.dedupeKey });
  }
}

let runtimeOwnerPolicy: RuntimeOwnerPolicy = loadInitialOwnerPolicy();

/** Grok ⇄ Claude for all written AI replies; models and failover are set in the Owner Console. */
const aiProviders = new AiProviderService({
  getLegacyChatModel: () => runtimeOwnerPolicy.chatLlmModel,
  alertOwner: (alert) => void emitOwnerAlert({ eventType: 'ai_provider', ...alert }),
});

function resolveRuntimeVoiceLocale(requested: unknown): VoiceLocaleId {
  const enabled = sanitizeEnabledVoiceLocales(runtimeOwnerPolicy.chatVoiceLocalesEnabled);
  const fallback = sanitizeVoiceLocaleDefault(
    runtimeOwnerPolicy.chatVoiceLocaleDefault,
    enabled
  );
  return resolveVoiceLocaleId(requested, enabled, fallback);
}

async function saveRuntimeOwnerPolicy(next: RuntimeOwnerPolicy): Promise<boolean> {
  runtimeOwnerPolicy = next;
  try {
    fs.writeFileSync(POLICY_CACHE_PATH, JSON.stringify(next, null, 2), 'utf8');
  } catch {
    /* non-fatal in read-only filesystem */
  }
  return saveDistributedOwnerPolicy(next);
}

async function enforceRateLimit(
  res: Response,
  namespace: RateLimitNamespace,
  key: string,
  options: { maxRequests?: number; error: string }
): Promise<boolean> {
  const result = await checkDistributedRateLimit(namespace, key, {
    maxRequests: options.maxRequests,
  });
  if (!result.limited) return false;
  res.setHeader('Retry-After', String(result.retryAfterSeconds));
  res.status(429).json({ error: options.error });
  return true;
}

async function tryPersistCvTracking(
  summary: ReturnType<typeof buildTrackingSummaryForClient>
): Promise<boolean> {
  if (!isFirebaseAdminConfigured()) return false;
  return adminWriteCvDownload(summary.downloadId, { ...summary });
}

async function tryPersistContactSummary(summary: Record<string, unknown>): Promise<boolean> {
  if (!isFirebaseAdminConfigured()) return false;
  const messageId = typeof summary.messageId === 'string' ? summary.messageId : '';
  if (!messageId) return false;
  return adminWriteContactMessage(messageId, summary);
}

let cachedFirebaseCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedFirebaseCerts && cachedFirebaseCerts.expiresAt > now) {
    return cachedFirebaseCerts.certs;
  }
  const res = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',
    { signal: AbortSignal.timeout(5000) }
  );
  if (!res.ok) {
    throw new Error('Unable to fetch Firebase verification certificates.');
  }
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = /max-age=(\d+)/i.exec(cacheControl);
  const ttlMs = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) * 1000 : 3600 * 1000;
  const certs = (await res.json()) as Record<string, string>;
  cachedFirebaseCerts = { certs, expiresAt: now + ttlMs };
  return certs;
}

function readFirebaseDatabaseId(): string {
  try {
    const raw = fs.readFileSync(path.join(__dirname, 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw) as { firestoreDatabaseId?: string };
    return parsed.firestoreDatabaseId || '(default)';
  } catch {
    return '(default)';
  }
}

const FIRESTORE_DATABASE_ID = readFirebaseDatabaseId();

async function verifyFirebaseIdTokenPayload(
  authHeader: string | undefined
): Promise<
  | { ok: true; email: string; uid: string; emailVerified: boolean; rawToken: string }
  | { ok: false; error: string }
> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { ok: false, error: 'Missing owner authorization token.' };
  }
  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 3) {
    return { ok: false, error: 'Malformed authorization token.' };
  }

  try {
    const [headerB64, payloadB64, sigB64] = parts;
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
      email_verified?: boolean;
    };

    if (header.alg !== 'RS256' || !header.kid) {
      return { ok: false, error: 'Unsupported token signature algorithm.' };
    }

    const certs = await getFirebasePublicCerts();
    const cert = certs[header.kid];
    if (!cert) {
      return { ok: false, error: 'Unknown signing key identifier.' };
    }

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const sigBuf = Buffer.from(sigB64, 'base64url');
    if (!verifier.verify(cert, sigBuf)) {
      return { ok: false, error: 'Invalid token signature.' };
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (
      payload.aud !== FIREBASE_PROJECT_ID ||
      payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}` ||
      !payload.sub ||
      typeof payload.exp !== 'number' ||
      payload.exp <= nowSec
    ) {
      return { ok: false, error: 'Token expired or audience mismatch.' };
    }

    if (!payload.email || payload.email_verified !== true) {
      return { ok: false, error: 'Verified email claim required.' };
    }

    return {
      ok: true,
      email: payload.email,
      uid: payload.sub,
      emailVerified: true,
      rawToken: token,
    };
  } catch {
    return { ok: false, error: 'Failed to verify owner authorization token.' };
  }
}

async function verifyOwnerFirebaseIdToken(
  authHeader: string | undefined
): Promise<{ ok: true; email: string; uid: string } | { ok: false; error: string }> {
  const verified = await verifyFirebaseIdTokenPayload(authHeader);
  if (!verified.ok) return verified;
  if (verified.email.toLowerCase() !== DESTINATION_EMAIL.toLowerCase()) {
    return { ok: false, error: 'Restricted to verified portfolio owner.' };
  }
  return { ok: true, email: verified.email, uid: verified.uid };
}

async function resolveConsoleActorRole(input: {
  email: string;
  uid: string;
  rawIdToken?: string;
}): Promise<{ ok: true; role: 'owner' | 'delegate' } | { ok: false; error: string }> {
  if (input.email.toLowerCase() === DESTINATION_EMAIL.toLowerCase()) {
    return { ok: true, role: 'owner' };
  }

  if (await adminDelegateExists(input.uid)) {
    return { ok: true, role: 'delegate' };
  }

  if (input.rawIdToken) {
    try {
      const dbPath = encodeURIComponent(FIRESTORE_DATABASE_ID);
      const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/${dbPath}/documents/admins/${encodeURIComponent(input.uid)}`;
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${input.rawIdToken}` },
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) {
        return { ok: false, error: 'Restricted to verified portfolio owner or delegate admin.' };
      }
      return { ok: true, role: 'delegate' };
    } catch {
      return { ok: false, error: 'Unable to verify console actor privileges.' };
    }
  }

  return { ok: false, error: 'Restricted to verified portfolio owner or delegate admin.' };
}

/** Primary owner or Firestore-confirmed delegate admin (Firebase ID token). */
async function verifyConsoleActorToken(
  authHeader: string | undefined
): Promise<{ ok: true; email: string; uid: string; role: 'owner' | 'delegate' } | { ok: false; error: string }> {
  const verified = await verifyFirebaseIdTokenPayload(authHeader);
  if (!verified.ok) return verified;

  const roleCheck = await resolveConsoleActorRole({
    email: verified.email,
    uid: verified.uid,
    rawIdToken: verified.rawToken,
  });
  if (!roleCheck.ok) return roleCheck;
  return { ok: true, email: verified.email, uid: verified.uid, role: roleCheck.role };
}

type ConsoleActorOk = {
  ok: true;
  email: string;
  uid: string;
  role: 'owner' | 'delegate';
  via: 'session' | 'idToken';
  idleRemainingMs?: number;
  absoluteRemainingMs?: number;
  warn?: boolean;
};

type ConsoleActorErr = { ok: false; error: string; code?: string };

/**
 * Prefer Firebase session cookie (idle + absolute). Falls back to Bearer ID token
 * only when Admin Auth session cookies are unavailable (local/dev).
 */
async function verifyConsoleActorRequest(
  req: Request,
  res: Response,
  options: { refreshActivity?: boolean; allowIdTokenFallback?: boolean } = {}
): Promise<ConsoleActorOk | ConsoleActorErr> {
  const refreshActivity = options.refreshActivity !== false;
  const allowIdTokenFallback = options.allowIdTokenFallback === true;
  const secure = Boolean(req.secure || req.headers['x-forwarded-proto'] === 'https');
  const sessionCookie = parseCookieHeader(
    typeof req.headers.cookie === 'string' ? req.headers.cookie : undefined
  );

  if (sessionCookie && isFirebaseAdminAuthReady()) {
    const decoded = await adminVerifySessionCookie(sessionCookie, true);
    if (!decoded?.uid) {
      res.setHeader('Set-Cookie', buildClearOwnerSessionCookieHeader(secure));
      return { ok: false, error: 'Owner session expired. Please sign in again.', code: 'session_expired' };
    }
    const email =
      typeof decoded.email === 'string' ? decoded.email.trim().toLowerCase() : '';
    if (!email || decoded.email_verified === false) {
      res.setHeader('Set-Cookie', buildClearOwnerSessionCookieHeader(secure));
      return { ok: false, error: 'Verified email claim required.', code: 'session_expired' };
    }

    const roleCheck = await resolveConsoleActorRole({ email, uid: decoded.uid });
    if (!roleCheck.ok) {
      res.setHeader('Set-Cookie', buildClearOwnerSessionCookieHeader(secure));
      return roleCheck;
    }

    const issuedAtMs =
      typeof decoded.auth_time === 'number' && decoded.auth_time > 0
        ? decoded.auth_time * 1000
        : typeof decoded.iat === 'number' && decoded.iat > 0
          ? decoded.iat * 1000
          : Date.now();

    const { meta, timing } = await ensureOwnerSessionMeta({
      sessionCookie,
      uid: decoded.uid,
      email,
      role: roleCheck.role,
      issuedAt: issuedAtMs,
    });

    if (!timing.ok) {
      await deleteOwnerSessionMeta(meta.sid);
      res.setHeader('Set-Cookie', buildClearOwnerSessionCookieHeader(secure));
      return {
        ok: false,
        error:
          timing.reason === 'idle'
            ? 'Owner session idle timeout. Please sign in again.'
            : 'Owner session expired. Please sign in again.',
        code: 'session_expired',
      };
    }

    if (refreshActivity) {
      const touched = touchOwnerSessionMeta(meta);
      await saveOwnerSessionMeta(touched);
      const refreshed = assessOwnerSessionMeta(touched);
      return {
        ok: true,
        email,
        uid: decoded.uid,
        role: roleCheck.role,
        via: 'session',
        idleRemainingMs: refreshed.idleRemainingMs,
        absoluteRemainingMs: refreshed.absoluteRemainingMs,
        warn: refreshed.warn,
      };
    }

    return {
      ok: true,
      email,
      uid: decoded.uid,
      role: roleCheck.role,
      via: 'session',
      idleRemainingMs: timing.idleRemainingMs,
      absoluteRemainingMs: timing.absoluteRemainingMs,
      warn: timing.warn,
    };
  }

  if (isFirebaseAdminAuthReady() && !allowIdTokenFallback) {
    return {
      ok: false,
      error: 'Owner session required. Please sign in again.',
      code: 'session_required',
    };
  }

  const tokenAuth = await verifyConsoleActorToken(req.headers.authorization);
  if (!tokenAuth.ok) return tokenAuth;
  return { ...tokenAuth, via: 'idToken' };
}

function isOwnerRequestSecure(req: Request): boolean {
  return Boolean(req.secure || req.headers['x-forwarded-proto'] === 'https');
}

interface ContactPayload {
  name: string;
  email: string;
  phone?: string;
  subject?: string;
  message: string;
  theme?: EmailTheme;
  accent?: EmailAccent;
  locale?: string;
  messageId?: string;
  telemetryNote?: string;
}

function cleanSecretEnv(value: string | undefined): string {
  if (!value) return '';
  const trimmed = value.trim().replace(/^["']|["']$/g, '').trim();
  if (!trimmed || /^(MY_|YOUR_|REPLACE_|PLACEHOLDER)/i.test(trimmed)) {
    return '';
  }
  return trimmed;
}

interface CvAccessPayload {
  name?: string;
  email?: string;
  phone?: string;
  reason: string;
  action: 'pdf' | 'print' | 'ats' | 'install' | 'architecture' | 'casestudies' | 'rolefit' | 'booking';
  formatLabel: string;
  theme?: EmailTheme;
  accent?: EmailAccent;
}

function formatCvActionLabel(action: CvAccessPayload['action']): string {
  if (action === 'print') return 'Browser Print';
  if (action === 'ats') return 'ATS Plain-Text Copy';
  if (action === 'install') return 'App Install';
  if (action === 'architecture') return 'Architecture Map View';
  if (action === 'casestudies') return 'Case Studies View';
  if (action === 'rolefit') return 'Role Fit Check';
  if (action === 'booking') return 'Book a Call';
  return 'PDF Download';
}

function parseCvAccessAction(action: unknown): CvAccessPayload['action'] {
  if (action === 'print') return 'print';
  if (action === 'ats') return 'ats';
  if (action === 'install') return 'install';
  if (action === 'architecture') return 'architecture';
  if (action === 'casestudies') return 'casestudies';
  if (action === 'rolefit') return 'rolefit';
  if (action === 'booking') return 'booking';
  return 'pdf';
}

function isCvPolicyExemptAction(action: CvAccessPayload['action']): boolean {
  return (
    action === 'install' ||
    action === 'architecture' ||
    action === 'casestudies' ||
    action === 'rolefit' ||
    action === 'booking'
  );
}

const ROLE_FIT_UNAVAILABLE_MESSAGE = 'The role-fit check is turned off right now.';

function isRoleFitAvailable(): boolean {
  return runtimeOwnerPolicy.enableRoleFit && !runtimeOwnerPolicy.incidentMode;
}

const BOOKING_UNAVAILABLE_MESSAGE =
  'Booking is not available right now. Please use the contact form.';

function isBookingAvailable(): boolean {
  return Boolean(
    runtimeOwnerPolicy.enableBooking && runtimeOwnerPolicy.bookingUrl && !runtimeOwnerPolicy.incidentMode
  );
}

function formatVerificationLabel(status: VerificationStatus): string {
  if (status === 'otp_verified') return 'Confirmed with a code';
  if (status === 'mx_verified') return 'Not confirmed (the domain can receive email)';
  if (status === 'repeat_session') return 'Confirmed earlier in this session';
  return 'No email, phone only';
}

function buildLocationDisplay(telemetry: VisitorTelemetryReport): string {
  const parts = [telemetry.ip.city, telemetry.ip.region, telemetry.ip.country].filter(
    (part) => Boolean(part) && part !== 'Unknown'
  );
  return parts.length > 0 ? parts.join(', ') : 'Unknown Location';
}

interface DispatchEmailParams {
  to?: string;
  fromDisplayName: string;
  replyTo?: string;
  email: SiteEmail;
  fallbackFields?: Record<string, string>;
}

function isDirectEmailTransportConfigured(): boolean {
  const resendKey = cleanSecretEnv(process.env.RESEND_API_KEY);
  const gmailPass = cleanSecretEnv(process.env.GMAIL_APP_PASSWORD).replace(/\s+/g, '');
  const smtpHost = cleanSecretEnv(process.env.SMTP_HOST);
  const smtpUser = cleanSecretEnv(process.env.SMTP_USER);
  const smtpPass = cleanSecretEnv(process.env.SMTP_PASS);
  return Boolean(resendKey || gmailPass || (smtpHost && smtpUser && smtpPass));
}

async function dispatchEmailMessage(params: DispatchEmailParams): Promise<{ provider: string }> {
  const { to, fromDisplayName, replyTo, email, fallbackFields } = params;
  const { subject: subjectLine, text } = email;
  const logo = emailLogo(email.accent);
  const html = logo ? email.html : htmlWithHostedLogo(email.html, email.accent);
  const smtpAttachments = logo
    ? [{ ...logo, contentType: 'image/png', contentDisposition: 'inline' as const }]
    : [];
  const recipient = to?.trim() || DESTINATION_EMAIL;
  const isCustomRecipient = recipient.toLowerCase() !== DESTINATION_EMAIL.toLowerCase();
  const transportErrors: string[] = [];

  // 1. Resend API (primary when RESEND_API_KEY is configured)
  const resendApiKey = cleanSecretEnv(process.env.RESEND_API_KEY);
  if (resendApiKey) {
    try {
      const fromEmail = cleanSecretEnv(process.env.RESEND_FROM_EMAIL) || 'Portfolio Dispatch <onboarding@resend.dev>';
      const resendResponse = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        signal: AbortSignal.timeout(10000),
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [recipient],
          ...(replyTo ? { reply_to: replyTo } : {}),
          subject: subjectLine,
          html,
          text,
          ...(logo
            ? {
                attachments: [
                  {
                    filename: logo.filename,
                    content: logo.content.toString('base64'),
                    content_type: 'image/png',
                    content_id: logo.cid,
                  },
                ],
              }
            : {}),
        }),
      });

      if (resendResponse.ok) {
        return { provider: 'resend' };
      }

      const errText = await resendResponse.text();
      let detail = errText;
      try {
        const parsed = JSON.parse(errText) as { message?: string };
        if (parsed.message) detail = parsed.message;
      } catch {
        // keep raw text
      }
      transportErrors.push(`Resend (${resendResponse.status}): ${detail}`);
      console.warn(`Resend transport failed (${resendResponse.status}), trying fallback:`, detail);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Request failed';
      transportErrors.push(`Resend: ${msg}`);
      console.warn('Resend transport threw error, trying fallback:', msg);
    }
  }

  // 2. Gmail SMTP via Nodemailer
  const gmailPass = cleanSecretEnv(process.env.GMAIL_APP_PASSWORD).replace(/\s+/g, '');
  const gmailUser = cleanSecretEnv(process.env.GMAIL_USER) || DESTINATION_EMAIL;

  if (gmailPass) {
    try {
      const transporter = nodemailer.createTransport({
        service: 'gmail',
        connectionTimeout: 10000,
        socketTimeout: 15000,
        auth: {
          user: gmailUser,
          pass: gmailPass,
        },
      });

      await transporter.sendMail({
        from: `"${fromDisplayName}" <${gmailUser}>`,
        to: recipient,
        ...(replyTo ? { replyTo } : {}),
        subject: subjectLine,
        text,
        html,
        attachments: smtpAttachments,
      });

      return { provider: 'gmail-smtp' };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'SMTP error';
      transportErrors.push(`Gmail SMTP: ${msg}`);
      console.warn('Gmail SMTP failed, trying fallback:', msg);
    }
  }

  // 3. Custom SMTP via Nodemailer
  const smtpHost = cleanSecretEnv(process.env.SMTP_HOST);
  const smtpUser = cleanSecretEnv(process.env.SMTP_USER);
  const smtpPass = cleanSecretEnv(process.env.SMTP_PASS);

  if (smtpHost && smtpUser && smtpPass) {
    try {
      const port = Number(cleanSecretEnv(process.env.SMTP_PORT)) || 587;
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port,
        secure: port === 465,
        connectionTimeout: 10000,
        socketTimeout: 15000,
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
      });

      await transporter.sendMail({
        from: `"${fromDisplayName}" <${smtpUser}>`,
        to: recipient,
        ...(replyTo ? { replyTo } : {}),
        subject: subjectLine,
        text,
        html,
        attachments: smtpAttachments,
      });

      return { provider: 'smtp' };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Custom SMTP error';
      transportErrors.push(`Custom SMTP: ${msg}`);
      console.warn('Custom SMTP failed, trying fallback:', msg);
    }
  }

  // 4. FormSubmit relay — only for owner alerts (never relay visitor OTPs through FormSubmit)
  if (!isCustomRecipient && fallbackFields && isFormSubmitFallbackAllowed()) {
    const appUrl = cleanSecretEnv(process.env.APP_URL) || `http://localhost:${PORT}`;
    try {
      const formSubmitRes = await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(DESTINATION_EMAIL)}`, {
        method: 'POST',
        signal: AbortSignal.timeout(10000),
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Referer: appUrl,
          Origin: appUrl,
        },
        body: JSON.stringify({
          ...fallbackFields,
          _subject: subjectLine,
          ...(replyTo ? { _replyto: replyTo } : {}),
          _template: 'box',
        }),
      });

      if (formSubmitRes.ok) {
        const result = (await formSubmitRes.json().catch(() => ({}))) as {
          success?: string | boolean;
          message?: string;
        };
        if (result.success === 'true' || result.success === true) {
          return { provider: 'formsubmit' };
        }
        if (result.message) {
          transportErrors.push(`FormSubmit: ${result.message}`);
        }
      } else {
        transportErrors.push(`FormSubmit (${formSubmitRes.status})`);
      }
    } catch (fallbackErr) {
      const msg = fallbackErr instanceof Error ? fallbackErr.message : 'Network error';
      transportErrors.push(`FormSubmit: ${msg}`);
    }
  } else if (!isCustomRecipient) {
    transportErrors.push('FormSubmit fallback disabled (set ALLOW_FORMSUBMIT_FALLBACK=true to enable)');
  }

  if (transportErrors.length > 0) {
    throw new Error(
      `Direct email delivery could not be completed (${transportErrors[0]}). Please verify your RESEND_API_KEY or GMAIL_APP_PASSWORD in Secrets.`
    );
  }

  throw new Error(
    'Email transport is not configured yet. Add GMAIL_APP_PASSWORD or a valid RESEND_API_KEY in Secrets to send styled portfolio emails directly.'
  );
}

async function sendContactEmail(payload: ContactPayload): Promise<{ provider: string }> {
  const timestamp = new Date().toUTCString();
  const safeHeaderName = sanitizeDisplayName(payload.name) || 'Portfolio Visitor';
  const safeHeaderSubject = payload.subject ? sanitizeHeaderValue(payload.subject) : '';
  const safeHeaderEmail = sanitizeHeaderValue(payload.email);
  const alertTag = runtimeOwnerPolicy.notifyOnNewInquiry ? '[ALERT] ' : '';
  const subjectLine = safeHeaderSubject
    ? `${alertTag}[Portfolio Inquiry] ${safeHeaderSubject} — ${safeHeaderName}`
    : `${alertTag}[Portfolio Inquiry] New message from ${safeHeaderName}`;

  return dispatchEmailMessage({
    fromDisplayName: `Portfolio Inquiry — ${safeHeaderName}`,
    replyTo: safeHeaderEmail,
    email: ownerInquiryEmail({ ...payload, subjectLine, note: payload.telemetryNote, at: timestamp }),
    fallbackFields: {
      name: payload.name,
      email: safeHeaderEmail,
      phone: payload.phone || 'Not provided',
      subject: safeHeaderSubject || 'Portfolio Architecture Inquiry',
      message: payload.message,
    },
  });
}

/** Where a visitor's reply goes. */
function ownerReplyToAddress(): string | undefined {
  return cleanSecretEnv(process.env.CONTACT_TO_EMAIL) || cleanSecretEnv(process.env.GMAIL_USER) || undefined;
}

type InquiryLook = { theme?: string; accent?: string; locale?: string; message?: string };

async function sendOwnerReplyEmail(params: {
  toEmail: string;
  toName: string;
  subject: string;
  body: string;
  /** The stored inquiry: its mode, accent, language and text. */
  inquiry: InquiryLook;
}): Promise<{ provider: string }> {
  const { theme, accent, locale, message } = params.inquiry;
  const email = visitorReplyEmail({
    name: sanitizeDisplayName(params.toName),
    subject: sanitizeHeaderValue(params.subject).slice(0, 200),
    body: params.body.trim(),
    original: message,
    theme,
    accent,
    locale,
  });

  structuredLog('info', 'owner_reply_email_built', {
    htmlBytes: email.html.length,
    branded: email.html.includes(EMAIL_LOGO_CID),
    theme: parseEmailTheme(theme ?? 'light'),
    accent: email.accent,
    locale: parseEmailLocale(locale),
  });

  return dispatchEmailMessage({
    to: params.toEmail,
    fromDisplayName: 'Mohammed Sufyan',
    replyTo: ownerReplyToAddress(),
    email,
  });
}

/** The visitor's copy of their message. Only for addresses proven with a code, so the form can't mail strangers. */
async function sendContactReceipt(p: ContactOtpPendingPayload, messageId: string): Promise<void> {
  try {
    await dispatchEmailMessage({
      to: p.email,
      fromDisplayName: 'Mohammed Sufyan',
      replyTo: ownerReplyToAddress(),
      email: visitorReceiptEmail({ ...p, messageId, timeZone: p.clientTimezone }),
    });
  } catch (err) {
    // The message itself was delivered; a missing copy must not look like a failure.
    structuredLog('warn', 'contact_receipt_failed', {
      messageId,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

async function sendVisitorOtpEmail(params: {
  email: string;
  name: string;
  code: string;
  theme: EmailTheme;
  accent?: EmailAccent;
  locale?: string;
  timeZone?: string;
  purpose: CodeAction;
}): Promise<{ provider: string }> {
  const { email, ...details } = params;
  return dispatchEmailMessage({
    to: email,
    fromDisplayName: 'Mohammed Sufyan Portfolio',
    email: visitorCodeEmail(details),
  });
}

async function sendCvAccessEmail(
  payload: CvAccessPayload,
  telemetry: VisitorTelemetryReport,
  isSubsequent = false
): Promise<{ provider: string }> {
  const timestamp = new Date().toUTCString();
  const safeHeaderName = sanitizeDisplayName(payload.name || '') || sanitizeHeaderValue(payload.email || payload.phone || 'Visitor');
  const safeHeaderEmail = payload.email ? sanitizeHeaderValue(payload.email) : undefined;
  const actionLabel = formatCvActionLabel(payload.action);
  const subjectPrefix =
    payload.action === 'install' ? 'App' : payload.action === 'booking' ? 'Booking' : 'CV';
  const vpnTag = telemetry.risk.isVpnSuspected ? ' [VPN/PROXY]' : '';
  const repeatTag = isSubsequent ? 'Repeat ' : '';
  const subjectLine = `[${subjectPrefix} ${repeatTag}${actionLabel}]${vpnTag} ${safeHeaderName} (${telemetry.ip.country || 'Unknown'}) — ${sanitizeHeaderValue(payload.formatLabel)}`;

  return dispatchEmailMessage({
    fromDisplayName:
      payload.action === 'install'
        ? `App Install Alert — ${safeHeaderName}`
        : payload.action === 'booking'
          ? `Booking Alert — ${safeHeaderName}`
          : `CV Export Alert — ${safeHeaderName}`,
    replyTo: safeHeaderEmail,
    email: ownerAccessEmail({
      subjectLine,
      title: `${repeatTag}${actionLabel}: ${payload.name?.trim() || payload.email?.trim() || 'Visitor'}`,
      name: payload.name?.trim(),
      email: payload.email?.trim(),
      phone: payload.phone?.trim(),
      reason: payload.reason,
      action: actionLabel,
      format: payload.formatLabel || 'Executive Summary',
      verification: formatVerificationLabel(telemetry.verificationStatus),
      location: buildLocationDisplay(telemetry),
      at: timestamp,
      telemetry,
      theme: payload.theme,
      accent: payload.accent,
    }),
    fallbackFields: {
      downloadId: telemetry.downloadId,
      name: payload.name || 'Not provided',
      email: safeHeaderEmail || 'Not provided',
      phone: payload.phone || 'Not provided',
      action: `${actionLabel} (${payload.formatLabel})`,
      verificationStatus: telemetry.verificationStatus,
      ipAddress: telemetry.ip.ipAddress,
      location: buildLocationDisplay(telemetry),
      isp: telemetry.ip.isp,
      vpnSuspected: String(telemetry.risk.isVpnSuspected),
      riskLevel: telemetry.risk.riskLevel,
      reason: payload.reason,
    },
  });
}

function buildTrackingSummaryForClient(
  payload: CvAccessPayload,
  telemetry: VisitorTelemetryReport,
  isSubsequent: boolean
) {
  return {
    downloadId: telemetry.downloadId,
    sessionId: telemetry.sessionId,
    visitorName: payload.name || '',
    visitorEmail: payload.email || '',
    visitorPhone: payload.phone || '',
    reason: payload.reason.slice(0, 500),
    action: payload.action,
    formatLabel: payload.formatLabel.slice(0, 80),
    theme: parseEmailTheme(payload.theme),
    accent: parseEmailAccent(payload.accent),
    verificationStatus: telemetry.verificationStatus,
    ipAddress: telemetry.ip.ipAddress.slice(0, 64),
    country: (telemetry.ip.country || 'Unknown').slice(0, 80),
    region: (telemetry.ip.region || '').slice(0, 80),
    city: (telemetry.ip.city || '').slice(0, 80),
    isp: (telemetry.ip.isp || '').slice(0, 120),
    asn: (telemetry.ip.asn || '').slice(0, 64),
    timezone: (telemetry.ip.timezone || '').slice(0, 64),
    clientTimezone: telemetry.clientTimezone.slice(0, 64),
    isVpnSuspected: telemetry.risk.isVpnSuspected,
    isProxy: telemetry.ip.isProxy,
    isHosting: telemetry.ip.isHosting,
    timezoneMismatch: telemetry.risk.timezoneMismatch,
    riskLevel: telemetry.risk.riskLevel,
    riskReasons: telemetry.risk.riskReasons.join(', ').slice(0, 240),
    referrer: telemetry.referrer.slice(0, 200),
    userAgent: telemetry.userAgent.slice(0, 220),
    isSubsequent,
  };
}

async function startServer() {
  runtimeOwnerPolicy = await loadDistributedOwnerPolicy(runtimeOwnerPolicy);

  onLivePortfolioContentChange(() => {
    if (isPortfolioVectorConfigured()) void syncPortfolioVectors({ force: true });
  });
  startLivePortfolioContent();

  if (isPortfolioVectorConfigured()) {
    void syncPortfolioVectors().then((result) => {
      if (result.ok) {
        console.log(`Portfolio vector index synced (${result.count} chunks).`);
      } else {
        console.warn(`Portfolio vector sync skipped/failed: ${result.error || 'unknown'}`);
      }
    });
  }

  const app = express();
  app.disable('x-powered-by');
  // Only trust X-Forwarded-* when explicitly enabled or in production behind a reverse proxy
  const trustProxyEnv = process.env.TRUST_PROXY;
  if (trustProxyEnv !== undefined) {
    if (trustProxyEnv === '0' || trustProxyEnv === 'false') {
      app.set('trust proxy', false);
    } else if (trustProxyEnv === '1' || trustProxyEnv === 'true') {
      app.set('trust proxy', 1);
    } else {
      const hops = Number(trustProxyEnv);
      app.set('trust proxy', Number.isFinite(hops) ? hops : false);
    }
  } else if (process.env.NODE_ENV === 'production') {
    app.set('trust proxy', 1);
  }

  app.use(requestContextMiddleware);

  app.use((req: Request, res: Response, next: NextFunction) => {
    const isDev = process.env.NODE_ENV !== 'production';
    const requestHost = securityRequestHost(req.headers.host);
    const allowPreviewIframe = shouldAllowPreviewIframe({ isDev, host: requestHost });
    applySecurityHeaders((name, value) => res.setHeader(name, value), {
      isDev,
      isHttps: Boolean(req.secure || req.headers['x-forwarded-proto'] === 'https'),
      allowPreviewIframe,
    });

    const userAgent =
      typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : undefined;
    const isSensitivePost =
      req.method === 'POST' &&
      (req.path.startsWith('/api/contact') ||
        req.path.startsWith('/api/cv-') ||
        req.path.startsWith('/api/chat'));

    if (isBlockedBotUserAgent(userAgent, isSensitivePost)) {
      res.status(403).json({
        error: 'Automated crawler or script access is not permitted.',
      });
      return;
    }

    if (req.path.startsWith('/api/')) {
      res.setHeader(
        'X-Robots-Tag',
        req.path === '/api/og-card.svg' ? 'noarchive' : 'noindex, nofollow, noarchive'
      );
    }

    next();
  });

  const jsonBody = express.json({ limit: '256kb' });
  // A content backup can be larger than any other owner request.
  const backupJsonBody = express.json({ limit: '2mb' });
  // Requests without a bearer token keep the small limit, so anonymous callers can't make us parse 2 MB.
  app.use((req, res, next) =>
    (req.path === BACKUP_RESTORE_PATH && /^Bearer\s+\S/.test(req.headers.authorization || '')
      ? backupJsonBody
      : jsonBody)(req, res, next)
  );

  function rejectDisallowedOrigin(req: Request, res: Response): boolean {
    if (isDisallowedFetchSite(req.headers['sec-fetch-site'])) {
      res.status(403).json({ error: 'Cross-site requests are not allowed.' });
      return true;
    }

    const originHeader =
      (typeof req.headers.origin === 'string' && req.headers.origin) ||
      (typeof req.headers.referer === 'string' && req.headers.referer) ||
      undefined;
    const requestHost = securityRequestHost(req.headers.host);
    const dynamicAllowed =
      requestHost && isAiStudioPreviewHost(requestHost)
        ? [...ALLOWED_ORIGINS, `https://${requestHost}`, `http://${requestHost}`]
        : ALLOWED_ORIGINS;
    if (!isAllowedRequestOrigin(originHeader, dynamicAllowed)) {
      res.status(403).json({ error: 'Request origin is not allowed.' });
      return true;
    }
    return false;
  }

  async function rejectFailedTurnstile(req: Request, res: Response, body: { turnstileToken?: unknown }): Promise<boolean> {
    const token = typeof body.turnstileToken === 'string' ? body.turnstileToken : undefined;
    const result = await verifyTurnstileToken(token, TURNSTILE_SECRET || undefined, req.ip);
    if (!result.ok) {
      res.status(400).json({ error: result.error || 'Bot verification failed.' });
      return true;
    }
    return false;
  }

  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'Invalid JSON request payload.' });
      return;
    }
    void captureException(err, { requestId: req.requestId, path: req.path });
    next(err);
  });

  app.get('/api/health', (req: Request, res: Response) => {
    const gold = evaluateGoldPathHardening();
    const botProtection = evaluateBotProtection({
      cloudflareEdge: isCloudflareEdgeProxied({
        'cf-ray': req.headers['cf-ray'],
        'cf-connecting-ip': req.headers['cf-connecting-ip'],
      }),
    });
    const strict =
      (process.env.STRICT_PROD_HARDENING || '').toLowerCase() === 'true' &&
      process.env.NODE_ENV === 'production';
    const degraded = strict && !gold.productionReady;
    res.status(degraded ? 503 : 200).json({
      ok: !degraded,
      status: degraded ? 'degraded' : 'healthy',
      version: APP_VERSION,
      versionLabel: APP_VERSION_LABEL,
      timestamp: new Date().toISOString(),
      emailTransportConfigured: isDirectEmailTransportConfigured(),
      turnstileConfigured: Boolean(TURNSTILE_SECRET && TURNSTILE_SITE_KEY),
      sessionSecretConfigured: Boolean(process.env.SESSION_SECRET?.trim()),
      incidentMode: runtimeOwnerPolicy.incidentMode,
      distributedStore: isDistributedStoreEnabled() ? 'redis' : 'memory',
      serverTelemetryWrites: isFirebaseAdminConfigured(),
      observability: {
        sentry: Boolean((process.env.SENTRY_DSN || '').trim()),
        slack: Boolean((process.env.SLACK_ALERT_WEBHOOK_URL || '').trim()),
      },
      botProtection,
      goldPath: {
        score: gold.score,
        max: gold.max,
        productionReady: gold.productionReady,
        items: gold.items,
      },
    });
  });

  /** Public boolean status for the Portfolio Architecture map (no secrets). */
  app.get('/api/status', (req: Request, res: Response) => {
    const gold = evaluateGoldPathHardening();
    const cloudflareEdge = isCloudflareEdgeProxied({
      'cf-ray': req.headers['cf-ray'],
      'cf-connecting-ip': req.headers['cf-connecting-ip'],
    });
    const botProtection = evaluateBotProtection({ cloudflareEdge });
    res.status(200).json({
      ok: true,
      version: APP_VERSION,
      versionLabel: APP_VERSION_LABEL,
      timestamp: new Date().toISOString(),
      controls: {
        turnstile: Boolean(TURNSTILE_SECRET && TURNSTILE_SITE_KEY),
        redis: isDistributedStoreEnabled(),
        adminWrites: isFirebaseAdminConfigured(),
        mail: isDirectEmailTransportConfigured(),
        incidentMode: runtimeOwnerPolicy.incidentMode,
        sentry: Boolean((process.env.SENTRY_DSN || '').trim()),
        slackAlerts: Boolean((process.env.SLACK_ALERT_WEBHOOK_URL || '').trim()),
        sessionSecret: Boolean(process.env.SESSION_SECRET?.trim()),
        appCheck: Boolean(
          (process.env.VITE_RECAPTCHA_SITE_KEY || '').trim() ||
            (process.env.RECAPTCHA_SITE_KEY || '').trim()
        ),
        piiClientCreatesDenied: true,
        cspReporting: true,
        cspStrictStyles: isCspStrictStylesEnabled(),
        httpsIpIntel: true,
        cloudflareEdge,
        uaBlocklist: true,
        honeypot: true,
      },
      botProtection,
      goldPathScore: `${gold.score}/${gold.max}`,
      observability: getObservabilitySnapshot(),
      metricsPath: '/api/metrics',
    });
  });

  /** Lightweight probe for external uptime monitors (Better Stack / UptimeRobot / Cloud Monitoring). */
  app.get('/api/uptime', (_req: Request, res: Response) => {
    const gold = evaluateGoldPathHardening();
    const strict =
      (process.env.STRICT_PROD_HARDENING || '').toLowerCase() === 'true' &&
      process.env.NODE_ENV === 'production';
    const ready = !strict || gold.productionReady;
    res.status(ready ? 200 : 503).json({
      ok: ready,
      service: 'sufyan-portfolio',
      ts: Date.now(),
      redis: isDistributedStoreEnabled(),
      mail: isDirectEmailTransportConfigured(),
    });
  });

  app.post(
    '/api/csp-report',
    express.json({
      type: ['application/csp-report', 'application/reports+json', 'application/json'],
      limit: '16kb',
    }),
    (req: Request, res: Response) => {
      const report = req.body;
      bumpMetric('cspReports');
      structuredLog('warn', 'csp_violation', {
        requestId: req.requestId,
        report: typeof report === 'object' ? report : String(report).slice(0, 500),
        cspReportsTotal: getObservabilitySnapshot().cspReports,
      });
      res.status(204).end();
    }
  );

  /** Prometheus text metrics (process-local). METRICS_TOKEN required in production (Bearer only). */
  app.get('/api/metrics', (req: Request, res: Response) => {
    const authz = authorizeMetricsScrape({
      tokenEnv: process.env.METRICS_TOKEN,
      authHeader: typeof req.headers.authorization === 'string' ? req.headers.authorization : undefined,
      nodeEnv: process.env.NODE_ENV,
      queryToken: typeof req.query.token === 'string' ? req.query.token : undefined,
    });
    if (!authz.ok) {
      res.status(authz.status).type('text/plain').send('Unauthorized\n');
      return;
    }
    res
      .status(200)
      .type('text/plain; version=0.0.4; charset=utf-8')
      .send(
        formatPrometheusMetrics({
          service: 'sufyan-portfolio',
          env: process.env.NODE_ENV || 'development',
        })
      );
  });

  /** Anonymous per-game site records. No names, visitor ids, or play counts. */
  app.get('/api/arcade/records', async (req: Request, res: Response) => {
    if (
      await enforceRateLimit(res, 'telemetry', `arcade-records:${extractClientIp(req)}`, {
        maxRequests: 60,
        error: 'Too many arcade record requests.',
      })
    ) {
      return;
    }
    const arcadeOn = runtimeOwnerPolicy.enableArcade !== false;
    const recordsOn = runtimeOwnerPolicy.showArcadeRecords !== false;
    if (!arcadeOn || !recordsOn || runtimeOwnerPolicy.incidentMode) {
      res.status(200).json({ records: {} });
      return;
    }
    const state = await ensureSiteTelemetryHydrated();
    const summary = summarizeInsights(state.vitals, state.engagement);
    const games = Object.fromEntries(summary.arcade.games.map((game) => [game.id, { topScore: game.topScore }]));
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({
      records: publicArcadeRecords(games, runtimeOwnerPolicy.arcadeGamesEnabled ?? null),
    });
  });

  app.get('/.well-known/security.txt', (_req: Request, res: Response) => {
    const expires = new Date();
    expires.setFullYear(expires.getFullYear() + 1);
    const body = [
      'Contact: mailto:sufyan.net@gmail.com',
      'Expires: ' + expires.toISOString(),
      'Preferred-Languages: en',
      'Canonical: https://www.mohammedsufyan.com/.well-known/security.txt',
      'Policy: https://www.mohammedsufyan.com/#security',
    ].join('\n');
    res.type('text/plain').status(200).send(body + '\n');
  });

  app.get('/api/access-config', (_req: Request, res: Response) => {
    const requireOtpForCv = otpRequiredFor('cv');
    res.status(200).json({
      turnstileSiteKey: TURNSTILE_SITE_KEY,
      otpSupported: isDirectEmailTransportConfigured(),
      forceOtp: FORCE_CV_OTP || requireOtpForCv,
      requireOtpForChat: otpRequiredFor('chat'),
      requireOtpForContact: otpRequiredFor('contact'),
      requireOtpForCv,
      enablePortfolioArchitecture: runtimeOwnerPolicy.enablePortfolioArchitecture,
      requireOtpForArchitecture: otpRequiredFor('architecture'),
      enableCaseStudies: runtimeOwnerPolicy.enableCaseStudies,
      requireOtpForCaseStudies: otpRequiredFor('casestudies'),
      requireOtpForRoleFit: otpRequiredFor('rolefit'),
      serverTelemetryPreferred: isFirebaseAdminConfigured(),
    });
  });

  app.post('/api/owner/session/login', async (req: Request, res: Response) => {
    try {
      if (rejectDisallowedOrigin(req, res)) return;
      if (!req.is('application/json')) {
        res.status(415).json({ error: 'Content-Type must be application/json.' });
        return;
      }
      if (!isFirebaseAdminAuthReady()) {
        res.status(503).json({ error: 'Owner session cookies require Firebase Admin Auth.' });
        return;
      }
      const idToken =
        typeof req.body?.idToken === 'string'
          ? req.body.idToken.trim()
          : typeof req.headers.authorization === 'string' &&
              req.headers.authorization.startsWith('Bearer ')
            ? req.headers.authorization.slice(7).trim()
            : '';
      if (!idToken) {
        res.status(400).json({ error: 'Firebase ID token required.' });
        return;
      }
      const verified = await verifyFirebaseIdTokenPayload(`Bearer ${idToken}`);
      if (!verified.ok) {
        res.status(401).json({ error: verified.error });
        return;
      }
      const roleCheck = await resolveConsoleActorRole({
        email: verified.email,
        uid: verified.uid,
        rawIdToken: verified.rawToken,
      });
      if (!roleCheck.ok) {
        res.status(403).json({ error: roleCheck.error });
        return;
      }
      if (
        await enforceRateLimit(res, 'contact', `owner-session-login:${verified.uid}`, {
          maxRequests: 20,
          error: 'Owner session login rate limit exceeded.',
        })
      ) {
        return;
      }

      const sessionCookie = await adminCreateSessionCookie(idToken, OWNER_SESSION_ABSOLUTE_TTL_MS);
      if (!sessionCookie) {
        res.status(500).json({ error: 'Failed to create owner session cookie.' });
        return;
      }
      const now = Date.now();
      const sid = hashOwnerSessionCookie(sessionCookie);
      await saveOwnerSessionMeta({
        sid,
        uid: verified.uid,
        email: verified.email,
        role: roleCheck.role,
        issuedAt: now,
        lastActivityAt: now,
      });
      const secure = isOwnerRequestSecure(req);
      res.setHeader(
        'Set-Cookie',
        buildOwnerSessionCookieHeader(sessionCookie, {
          maxAgeSec: Math.floor(OWNER_SESSION_ABSOLUTE_TTL_MS / 1000),
          secure,
        })
      );
      res.status(200).json({
        ok: true,
        role: roleCheck.role,
        idleRemainingMs: OWNER_SESSION_IDLE_TTL_MS,
        absoluteRemainingMs: OWNER_SESSION_ABSOLUTE_TTL_MS,
        warn: false,
      });
    } catch (error) {
      console.error('owner session login failed:', error);
      res.status(500).json({ error: 'Unable to create owner session.' });
    }
  });

  app.get('/api/owner/session/status', async (req: Request, res: Response) => {
    const authCheck = await verifyConsoleActorRequest(req, res, {
      refreshActivity: false,
      allowIdTokenFallback: true,
    });
    if (!authCheck.ok) {
      res.status(401).json({ ok: false, error: authCheck.error, code: authCheck.code });
      return;
    }
    res.status(200).json({
      ok: true,
      via: authCheck.via,
      role: authCheck.role,
      idleRemainingMs: authCheck.idleRemainingMs ?? null,
      absoluteRemainingMs: authCheck.absoluteRemainingMs ?? null,
      warn: Boolean(authCheck.warn),
    });
  });

  app.post('/api/owner/session/touch', async (req: Request, res: Response) => {
    if (rejectDisallowedOrigin(req, res)) return;
    const authCheck = await verifyConsoleActorRequest(req, res, { refreshActivity: true });
    if (!authCheck.ok) {
      res.status(401).json({ ok: false, error: authCheck.error, code: authCheck.code });
      return;
    }
    res.status(200).json({
      ok: true,
      idleRemainingMs: authCheck.idleRemainingMs ?? null,
      absoluteRemainingMs: authCheck.absoluteRemainingMs ?? null,
      warn: Boolean(authCheck.warn),
    });
  });

  app.post('/api/owner/session/logout', async (req: Request, res: Response) => {
    if (rejectDisallowedOrigin(req, res)) return;
    const secure = isOwnerRequestSecure(req);
    const sessionCookie = parseCookieHeader(
      typeof req.headers.cookie === 'string' ? req.headers.cookie : undefined
    );
    if (sessionCookie) {
      await deleteOwnerSessionMeta(hashOwnerSessionCookie(sessionCookie));
    }
    res.setHeader('Set-Cookie', buildClearOwnerSessionCookieHeader(secure));
    res.status(200).json({ ok: true });
  });

  const aiProviderHandlers = createAiProviderHandlers({
    service: aiProviders,
    verifyActor: (req, res) => verifyConsoleActorRequest(req, res),
    rejectOrigin: rejectDisallowedOrigin,
    rateLimited: (res, key, maxRequests) =>
      enforceRateLimit(res, 'chat', key, {
        maxRequests,
        error: 'AI provider settings rate limit exceeded.',
      }),
  });
  app.get('/api/owner/ai-providers', aiProviderHandlers.get);
  app.post('/api/owner/ai-providers', aiProviderHandlers.save);
  app.post('/api/owner/ai-providers/test', aiProviderHandlers.test);

  const siteTranslationHandlers = createSiteTranslationHandlers({
    llm: aiProviders.llm,
    verifyActor: (req, res) => verifyConsoleActorRequest(req, res),
    rejectOrigin: rejectDisallowedOrigin,
    rateLimited: (res, key, maxRequests) =>
      enforceRateLimit(res, 'chat', key, {
        maxRequests,
        error: 'Translation rate limit exceeded. Please wait a few minutes.',
      }),
  });
  app.post('/api/owner/i18n/override', siteTranslationHandlers.override);
  app.post('/api/owner/i18n/translate', siteTranslationHandlers.translate);

  app.get('/api/owner/observability', async (req: Request, res: Response) => {
    const authCheck = await verifyConsoleActorRequest(req, res);
    if (!authCheck.ok) {
      res.status(401).json({ error: authCheck.error });
      return;
    }
    if (
      await enforceRateLimit(res, 'telemetry', `owner-obs:${authCheck.uid}`, {
        maxRequests: 60,
        error: 'Owner observability rate limit exceeded.',
      })
    ) {
      return;
    }
    res.status(200).json({
      ok: true,
      metrics: getObservabilitySnapshot(),
      goldPath: evaluateGoldPathHardening(),
      chat: getChatStats(),
    });
  });

  app.get('/api/owner/telemetry', async (req: Request, res: Response) => {
    const authCheck = await verifyConsoleActorRequest(req, res);
    if (!authCheck.ok) {
      res.status(401).json({ error: authCheck.error });
      return;
    }
    if (
      await enforceRateLimit(res, 'telemetry', `owner-tel:${authCheck.uid}`, {
        maxRequests: 60,
        error: 'Owner telemetry rate limit exceeded.',
      })
    ) {
      return;
    }
    const snapshot = await ensureSiteTelemetryHydrated();
    res.status(200).json({
      ...snapshot,
      ...siteUniqueTotals(snapshot),
      // Do not leak email lists to the client response shape for owner UI aggregates.
      architectureUniqueEmails: undefined,
      pwaUniqueEmails: undefined,
      vcfUniqueEmails: undefined,
      qrUniqueEmails: undefined,
      socialCardUniqueEmails: undefined,
      bookingUniqueEmails: undefined,
      vitals: undefined,
      engagement: undefined,
      insights: summarizeInsights(snapshot.vitals, snapshot.engagement),
    });
  });

  app.post('/api/engagement/track', async (req: Request, res: Response) => {
    try {
      if (!req.is('application/json')) {
        res.status(415).json({ error: 'Content-Type must be application/json.' });
        return;
      }
      if (rejectDisallowedOrigin(req, res)) return;
      if (!runtimeOwnerPolicy.enableSiteTelemetry || runtimeOwnerPolicy.incidentMode) {
        res.status(204).end();
        return;
      }
      const clientIp = extractClientIp(req);
      if (
        await enforceRateLimit(res, 'telemetry', `eng:${clientIp}`, {
          maxRequests: 60,
          error: 'Engagement telemetry rate limit exceeded.',
        })
      ) {
        return;
      }
      const raw = (req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {}) as {
        type?: unknown;
        receipt?: unknown;
        first?: unknown;
      };
      const engagementTypes = [
        'architecture_view',
        'pwa_install',
        'vcf_download',
        'qr_download',
        'social_card_download',
        'booking_click',
      ] as const;
      type EngagementType = (typeof engagementTypes)[number];
      const type =
        typeof raw.type === 'string' &&
        (engagementTypes as readonly string[]).includes(raw.type)
          ? (raw.type as EngagementType)
          : null;
      if (!type) {
        res.status(400).json({
          error:
            'type must be architecture_view, pwa_install, vcf_download, qr_download, social_card_download, or booking_click.',
        });
        return;
      }
      if (type === 'architecture_view' && !runtimeOwnerPolicy.enablePortfolioArchitecture) {
        res.status(204).end();
        return;
      }
      if (type === 'pwa_install' && !runtimeOwnerPolicy.enablePwaInstall) {
        res.status(204).end();
        return;
      }
      const receipt =
        typeof raw.receipt === 'string' && raw.receipt.trim()
          ? raw.receipt.trim().slice(0, 4096)
          : undefined;
      const verifiedEmail = resolveEngagementVerifiedEmail(receipt);
      await ensureSiteTelemetryHydrated();
      if (type === 'architecture_view') recordArchitectureView(verifiedEmail);
      else if (type === 'pwa_install') recordPwaInstall(verifiedEmail);
      else if (type === 'vcf_download') recordVcfDownload(verifiedEmail);
      else if (type === 'qr_download') recordQrDownload(verifiedEmail);
      else if (type === 'social_card_download') recordSocialCardDownload(verifiedEmail);
      else recordBookingClick(verifiedEmail);
      if (raw.first === true) siteTelemetry = addUniqueVisitor(siteTelemetry, type);
      res.status(204).end();
    } catch {
      res.status(500).json({ error: 'Unable to record engagement event.' });
    }
  });

  app.post('/api/telemetry/event', async (req: Request, res: Response) => {
    try {
      if (!req.is('application/json')) {
        res.status(415).json({ error: 'Content-Type must be application/json.' });
        return;
      }
      if (rejectDisallowedOrigin(req, res)) return;
      if (!runtimeOwnerPolicy.enableSiteTelemetry || runtimeOwnerPolicy.incidentMode) {
        res.status(204).end();
        return;
      }
      const clientIp = extractClientIp(req);
      if (
        await enforceRateLimit(res, 'telemetry', clientIp, {
          maxRequests: 60,
          error: 'Telemetry rate limit exceeded.',
        })
      ) {
        return;
      }
      const raw = (req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {}) as {
        type?: unknown;
        track?: unknown;
        first?: unknown;
      };
      const type = raw.type === 'og_share' ? 'og_share' : raw.type === 'pageview' ? 'pageview' : null;
      if (!type) {
        res.status(400).json({ error: 'type must be pageview or og_share.' });
        return;
      }
      const track =
        typeof raw.track === 'string' ? normalizeShareTrack(raw.track.slice(0, 32)) : undefined;
      await ensureSiteTelemetryHydrated();
      bumpSiteTelemetry(type, track);
      if (type === 'pageview' && raw.first === true) {
        siteTelemetry = addUniqueVisitor(siteTelemetry, 'pageview');
      }
      res.status(204).end();
    } catch {
      res.status(500).json({ error: 'Unable to record telemetry event.' });
    }
  });

  /** Web Vitals + section engagement from one page view (src/utils/siteInsightsBeacon.ts). */
  app.post('/api/telemetry/insights', async (req: Request, res: Response) => {
    try {
      if (!req.is('application/json')) {
        res.status(415).json({ error: 'Content-Type must be application/json.' });
        return;
      }
      if (rejectDisallowedOrigin(req, res)) return;
      if (!runtimeOwnerPolicy.enableSiteTelemetry || runtimeOwnerPolicy.incidentMode) {
        res.status(204).end();
        return;
      }
      const clientIp = extractClientIp(req);
      if (
        await enforceRateLimit(res, 'telemetry', `insights:${clientIp}`, {
          maxRequests: 30,
          error: 'Telemetry rate limit exceeded.',
        })
      ) {
        return;
      }
      const beacon = parseInsightsBeacon(req.body);
      if (!beacon) {
        res.status(400).json({ error: 'Nothing valid to record.' });
        return;
      }
      await ensureSiteTelemetryHydrated();
      const next = applyInsightsBeacon(siteTelemetry.vitals, siteTelemetry.engagement, beacon);
      siteTelemetry = { ...siteTelemetry, ...next, updatedAtIso: new Date().toISOString() };
      scheduleSiteTelemetryFlush();
      res.status(204).end();
    } catch {
      res.status(500).json({ error: 'Unable to record telemetry.' });
    }
  });

  /** Browser ErrorBoundary / client crash reports → structured log + optional Sentry. */
  app.post('/api/telemetry/client-error', async (req: Request, res: Response) => {
    try {
      if (!req.is('application/json')) {
        res.status(415).json({ error: 'Content-Type must be application/json.' });
        return;
      }
      if (rejectDisallowedOrigin(req, res)) return;
      const clientIp = extractClientIp(req);
      if (
        await enforceRateLimit(res, 'telemetry', `cerr:${clientIp}`, {
          maxRequests: 20,
          error: 'Client error report rate limit exceeded.',
        })
      ) {
        return;
      }
      const raw = (req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {}) as {
        message?: unknown;
        stack?: unknown;
        componentStack?: unknown;
      };
      const message =
        typeof raw.message === 'string' ? raw.message.trim().slice(0, 500) : 'client_error';
      const stack = typeof raw.stack === 'string' ? raw.stack.trim().slice(0, 2000) : undefined;
      const componentStack =
        typeof raw.componentStack === 'string' ? raw.componentStack.trim().slice(0, 2000) : undefined;
      structuredLog('error', 'client_error', {
        requestId: req.requestId,
        message,
        stack,
        componentStack,
      });
      bumpMetric('clientErrors');
      void captureException(new Error(message), {
        source: 'client',
        requestId: req.requestId,
        stack,
        componentStack,
      });
      res.status(204).end();
    } catch {
      res.status(500).json({ error: 'Unable to record client error.' });
    }
  });

  app.post('/api/owner/digest-email', async (req: Request, res: Response) => {
    try {
      if (!req.is('application/json')) {
        res.status(415).json({ error: 'Content-Type must be application/json.' });
        return;
      }
      if (rejectDisallowedOrigin(req, res)) return;
      const authCheck = await verifyConsoleActorRequest(req, res);
      if (!authCheck.ok) {
        res.status(401).json({ error: authCheck.error });
        return;
      }
      if (
        await enforceRateLimit(res, 'contact', `owner-digest:${authCheck.uid}`, {
          maxRequests: 10,
          error: 'Owner digest rate limit exceeded.',
        })
      ) {
        return;
      }
      const raw = (req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {}) as {
        subject?: unknown;
        body?: unknown;
        theme?: unknown;
        accent?: unknown;
      };
      const subject =
        typeof raw.subject === 'string' && raw.subject.trim()
          ? sanitizeHeaderValue(raw.subject).slice(0, 200)
          : 'Portfolio owner digest';
      const body =
        typeof raw.body === 'string' ? raw.body.trim().slice(0, 20000) : '';
      const digestTheme = parseEmailTheme(raw.theme);
      const digestAccent = parseEmailAccent(raw.accent);
      const queued = drainDigestItems();
      const queuedText = formatDigestQueueText(queued);
      const combined = [queuedText, body].filter(Boolean).join('\n\n').trim();
      if (combined.length < 20) {
        res.status(400).json({ error: 'Digest body is too short.' });
        return;
      }
      const result = await dispatchEmailMessage({
        to: DESTINATION_EMAIL,
        fromDisplayName: 'Portfolio Owner Digest',
        email: ownerDigestEmail({ subjectLine: subject, queued, body, theme: digestTheme, accent: digestAccent }),
      });
      res.status(200).json({ ok: true, provider: result.provider, queuedAlerts: queued.length });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to send digest email.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/owner/policy-sync', async (req: Request, res: Response) => {
    try {
      if (!req.is('application/json')) {
        res.status(415).json({ error: 'Content-Type must be application/json.' });
        return;
      }
      if (rejectDisallowedOrigin(req, res)) return;

      const authCheck = await verifyConsoleActorRequest(req, res, { allowIdTokenFallback: true });
      if (!authCheck.ok) {
        res.status(401).json({ error: authCheck.error });
        return;
      }
      if (authCheck.role !== 'owner') {
        res.status(403).json({ error: 'Restricted to verified portfolio owner.' });
        return;
      }
      if (
        await enforceRateLimit(res, 'contact', `owner-policy:${authCheck.uid}`, {
          maxRequests: 30,
          error: 'Owner policy sync rate limit exceeded.',
        })
      ) {
        return;
      }

      const raw = (req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {}) as {
        rules?: unknown;
        strictOtpForAll?: unknown;
        requireOtpForChat?: unknown;
        requireOtpForContact?: unknown;
        requireOtpForCv?: unknown;
        enableContactForm?: unknown;
        enableCvDownloads?: unknown;
        enablePwaInstall?: unknown;
        enablePortfolioArchitecture?: unknown;
        requireOtpForArchitecture?: unknown;
        enableCaseStudies?: unknown;
        requireOtpForCaseStudies?: unknown;
        requireOtpForRoleFit?: unknown;
        enableBooking?: unknown;
        bookingUrl?: unknown;
        requireOtpForBooking?: unknown;
        enableSiteTelemetry?: unknown;
        enableRoleFit?: unknown;
        enableArcade?: unknown;
        arcadeGamesEnabled?: unknown;
        showArcadeRecords?: unknown;
        incidentMode?: unknown;
        notifyOnNewInquiry?: unknown;
        enablePortfolioChat?: unknown;
        enableLiveChat?: unknown;
        enableChatLlm?: unknown;
        enableVoiceAgent?: unknown;
        enableVoiceRealtime?: unknown;
        chatMaxQuestionsPerVisitor?: unknown;
        chatMaxLlmPerVisitor?: unknown;
        chatMaxLiveSessionsPerVisitor?: unknown;
        chatMaxVoiceTurnsPerVisitor?: unknown;
        chatMaxVoiceRealtimeSessionsPerVisitor?: unknown;
        chatMaxVoiceRealtimeMinutesPerVisitor?: unknown;
        chatRateWindowHours?: unknown;
        chatLlmModel?: unknown;
        voiceSttModel?: unknown;
        voiceTtsVoiceId?: unknown;
        voiceRealtimeModel?: unknown;
        chatVoiceLocalesEnabled?: unknown;
        chatVoiceLocaleDefault?: unknown;
        chatShowSuggestions?: unknown;
        chatOfferLiveAgent?: unknown;
        alertEmailEnabled?: unknown;
        alertEmailUrgent?: unknown;
        alertEmailWarning?: unknown;
        alertEmailDigest?: unknown;
        alertClassNewInquiry?: unknown;
        alertClassLiveChat?: unknown;
        alertClassRiskDownload?: unknown;
        alertClassUnusualTraffic?: unknown;
        alertClassChatLimit?: unknown;
        alertClassOverdueCrm?: unknown;
        enableOwnerAssistant?: unknown;
        enableOwnerAssistantForDelegates?: unknown;
      };

      const normalizedRules: CompactAccessRule[] = [];
      if (Array.isArray(raw.rules)) {
        for (const item of raw.rules.slice(0, 200)) {
          if (!item || typeof item !== 'object') continue;
          const check = validateAccessRuleDraft(item as {
            ruleType: 'allow' | 'block';
            matchType: 'email' | 'domain' | 'ip';
            value: string;
            note?: string;
          });
          if (check.valid && check.normalized) {
            normalizedRules.push(check.normalized);
          }
        }
      }

      const incidentMode =
        typeof raw.incidentMode === 'boolean' ? raw.incidentMode : runtimeOwnerPolicy.incidentMode;

      const requireOtpForCv = incidentMode
        ? true
        : typeof raw.requireOtpForCv === 'boolean'
          ? raw.requireOtpForCv
          : typeof raw.strictOtpForAll === 'boolean'
            ? raw.strictOtpForAll
            : runtimeOwnerPolicy.requireOtpForCv;
      const requireOtpForArchitecture = incidentMode
        ? true
        : typeof raw.requireOtpForArchitecture === 'boolean'
          ? raw.requireOtpForArchitecture
          : runtimeOwnerPolicy.requireOtpForArchitecture;
      const requireOtpForCaseStudies = incidentMode
        ? true
        : typeof raw.requireOtpForCaseStudies === 'boolean'
          ? raw.requireOtpForCaseStudies
          : runtimeOwnerPolicy.requireOtpForCaseStudies;
      const requireOtpForRoleFit = incidentMode
        ? true
        : typeof raw.requireOtpForRoleFit === 'boolean'
          ? raw.requireOtpForRoleFit
          : runtimeOwnerPolicy.requireOtpForRoleFit;
      const policySaved = await saveRuntimeOwnerPolicy({
        rules: normalizedRules,
        requireOtpForChat: incidentMode
          ? true
          : typeof raw.requireOtpForChat === 'boolean'
            ? raw.requireOtpForChat
            : runtimeOwnerPolicy.requireOtpForChat,
        requireOtpForContact: incidentMode
          ? true
          : typeof raw.requireOtpForContact === 'boolean'
            ? raw.requireOtpForContact
            : runtimeOwnerPolicy.requireOtpForContact,
        requireOtpForCv,
        requireOtpForArchitecture,
        enableCaseStudies:
          typeof raw.enableCaseStudies === 'boolean'
            ? raw.enableCaseStudies
            : runtimeOwnerPolicy.enableCaseStudies,
        requireOtpForCaseStudies,
        requireOtpForRoleFit,
        enableBooking:
          typeof raw.enableBooking === 'boolean' ? raw.enableBooking : runtimeOwnerPolicy.enableBooking,
        bookingUrl:
          typeof raw.bookingUrl === 'string'
            ? normalizeBookingUrl(raw.bookingUrl)
            : runtimeOwnerPolicy.bookingUrl,
        requireOtpForBooking:
          typeof raw.requireOtpForBooking === 'boolean'
            ? raw.requireOtpForBooking
            : runtimeOwnerPolicy.requireOtpForBooking,
        strictOtpForAll: requireOtpForCv,
        enableContactForm: incidentMode
          ? false
          : typeof raw.enableContactForm === 'boolean'
            ? raw.enableContactForm
            : runtimeOwnerPolicy.enableContactForm,
        enableCvDownloads: incidentMode
          ? false
          : typeof raw.enableCvDownloads === 'boolean'
            ? raw.enableCvDownloads
            : runtimeOwnerPolicy.enableCvDownloads,
        enablePwaInstall: incidentMode
          ? false
          : typeof raw.enablePwaInstall === 'boolean'
            ? raw.enablePwaInstall
            : runtimeOwnerPolicy.enablePwaInstall,
        enablePortfolioArchitecture:
          typeof raw.enablePortfolioArchitecture === 'boolean'
            ? raw.enablePortfolioArchitecture
            : runtimeOwnerPolicy.enablePortfolioArchitecture,
        enableSiteTelemetry: incidentMode
          ? false
          : typeof raw.enableSiteTelemetry === 'boolean'
            ? raw.enableSiteTelemetry
            : runtimeOwnerPolicy.enableSiteTelemetry,
        enableRoleFit: incidentMode
          ? false
          : typeof raw.enableRoleFit === 'boolean'
            ? raw.enableRoleFit
            : runtimeOwnerPolicy.enableRoleFit,
        enableArcade:
          typeof raw.enableArcade === 'boolean' ? raw.enableArcade : runtimeOwnerPolicy.enableArcade,
        arcadeGamesEnabled: Array.isArray(raw.arcadeGamesEnabled)
          ? raw.arcadeGamesEnabled.filter((id): id is string => typeof id === 'string')
          : runtimeOwnerPolicy.arcadeGamesEnabled,
        showArcadeRecords:
          typeof raw.showArcadeRecords === 'boolean'
            ? raw.showArcadeRecords
            : runtimeOwnerPolicy.showArcadeRecords,
        incidentMode,
        notifyOnNewInquiry:
          typeof raw.notifyOnNewInquiry === 'boolean'
            ? raw.notifyOnNewInquiry
            : runtimeOwnerPolicy.notifyOnNewInquiry,
        enablePortfolioChat: incidentMode
          ? false
          : typeof raw.enablePortfolioChat === 'boolean'
            ? raw.enablePortfolioChat
            : runtimeOwnerPolicy.enablePortfolioChat,
        enableLiveChat: incidentMode
          ? false
          : typeof raw.enableLiveChat === 'boolean'
            ? raw.enableLiveChat
            : runtimeOwnerPolicy.enableLiveChat,
        enableChatLlm: incidentMode
          ? false
          : typeof raw.enableChatLlm === 'boolean'
            ? raw.enableChatLlm
            : runtimeOwnerPolicy.enableChatLlm,
        enableVoiceAgent: incidentMode
          ? false
          : typeof raw.enableVoiceAgent === 'boolean'
            ? raw.enableVoiceAgent
            : runtimeOwnerPolicy.enableVoiceAgent,
        enableVoiceRealtime: incidentMode
          ? false
          : typeof raw.enableVoiceRealtime === 'boolean'
            ? raw.enableVoiceRealtime
            : runtimeOwnerPolicy.enableVoiceRealtime,
        chatMaxQuestionsPerVisitor: clampPolicyInt(
          raw.chatMaxQuestionsPerVisitor,
          runtimeOwnerPolicy.chatMaxQuestionsPerVisitor,
          1,
          200
        ),
        chatMaxLlmPerVisitor: clampPolicyInt(
          raw.chatMaxLlmPerVisitor,
          runtimeOwnerPolicy.chatMaxLlmPerVisitor,
          0,
          100
        ),
        chatMaxLiveSessionsPerVisitor: clampPolicyInt(
          raw.chatMaxLiveSessionsPerVisitor,
          runtimeOwnerPolicy.chatMaxLiveSessionsPerVisitor,
          0,
          50
        ),
        chatMaxVoiceTurnsPerVisitor: clampPolicyInt(
          raw.chatMaxVoiceTurnsPerVisitor,
          runtimeOwnerPolicy.chatMaxVoiceTurnsPerVisitor,
          0,
          50
        ),
        chatMaxVoiceRealtimeSessionsPerVisitor: clampPolicyInt(
          raw.chatMaxVoiceRealtimeSessionsPerVisitor,
          runtimeOwnerPolicy.chatMaxVoiceRealtimeSessionsPerVisitor,
          0,
          20
        ),
        chatMaxVoiceRealtimeMinutesPerVisitor: clampPolicyInt(
          raw.chatMaxVoiceRealtimeMinutesPerVisitor,
          runtimeOwnerPolicy.chatMaxVoiceRealtimeMinutesPerVisitor,
          0,
          120
        ),
        chatRateWindowHours: clampPolicyInt(
          raw.chatRateWindowHours,
          runtimeOwnerPolicy.chatRateWindowHours,
          1,
          168
        ),
        chatLlmModel:
          typeof raw.chatLlmModel === 'string'
            ? raw.chatLlmModel.slice(0, 64)
            : runtimeOwnerPolicy.chatLlmModel,
        voiceSttModel:
          typeof raw.voiceSttModel === 'string'
            ? raw.voiceSttModel.replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 64)
            : runtimeOwnerPolicy.voiceSttModel,
        voiceTtsVoiceId:
          typeof raw.voiceTtsVoiceId === 'string'
            ? raw.voiceTtsVoiceId.replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 64)
            : runtimeOwnerPolicy.voiceTtsVoiceId,
        voiceRealtimeModel:
          typeof raw.voiceRealtimeModel === 'string'
            ? raw.voiceRealtimeModel.replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 64)
            : runtimeOwnerPolicy.voiceRealtimeModel,
        chatVoiceLocalesEnabled: sanitizeEnabledVoiceLocales(
          raw.chatVoiceLocalesEnabled ?? runtimeOwnerPolicy.chatVoiceLocalesEnabled
        ),
        chatVoiceLocaleDefault: sanitizeVoiceLocaleDefault(
          raw.chatVoiceLocaleDefault ?? runtimeOwnerPolicy.chatVoiceLocaleDefault,
          sanitizeEnabledVoiceLocales(
            raw.chatVoiceLocalesEnabled ?? runtimeOwnerPolicy.chatVoiceLocalesEnabled
          )
        ),
        chatShowSuggestions:
          typeof raw.chatShowSuggestions === 'boolean'
            ? raw.chatShowSuggestions
            : runtimeOwnerPolicy.chatShowSuggestions,
        chatOfferLiveAgent:
          typeof raw.chatOfferLiveAgent === 'boolean'
            ? raw.chatOfferLiveAgent
            : runtimeOwnerPolicy.chatOfferLiveAgent,
        alertEmailEnabled:
          typeof raw.alertEmailEnabled === 'boolean'
            ? raw.alertEmailEnabled
            : runtimeOwnerPolicy.alertEmailEnabled,
        alertEmailUrgent:
          typeof raw.alertEmailUrgent === 'boolean'
            ? raw.alertEmailUrgent
            : runtimeOwnerPolicy.alertEmailUrgent,
        alertEmailWarning:
          typeof raw.alertEmailWarning === 'boolean'
            ? raw.alertEmailWarning
            : runtimeOwnerPolicy.alertEmailWarning,
        alertEmailDigest:
          typeof raw.alertEmailDigest === 'boolean'
            ? raw.alertEmailDigest
            : runtimeOwnerPolicy.alertEmailDigest,
        alertClassNewInquiry: sanitizeOwnerAlertClass(
          raw.alertClassNewInquiry,
          runtimeOwnerPolicy.alertClassNewInquiry
        ),
        alertClassLiveChat: sanitizeOwnerAlertClass(
          raw.alertClassLiveChat,
          runtimeOwnerPolicy.alertClassLiveChat
        ),
        alertClassRiskDownload: sanitizeOwnerAlertClass(
          raw.alertClassRiskDownload,
          runtimeOwnerPolicy.alertClassRiskDownload
        ),
        alertClassUnusualTraffic: sanitizeOwnerAlertClass(
          raw.alertClassUnusualTraffic,
          runtimeOwnerPolicy.alertClassUnusualTraffic
        ),
        alertClassChatLimit: sanitizeOwnerAlertClass(
          raw.alertClassChatLimit,
          runtimeOwnerPolicy.alertClassChatLimit
        ),
        alertClassOverdueCrm: sanitizeOwnerAlertClass(
          raw.alertClassOverdueCrm,
          runtimeOwnerPolicy.alertClassOverdueCrm
        ),
        enableOwnerAssistant:
          typeof raw.enableOwnerAssistant === 'boolean'
            ? raw.enableOwnerAssistant
            : runtimeOwnerPolicy.enableOwnerAssistant,
        enableOwnerAssistantForDelegates:
          typeof raw.enableOwnerAssistantForDelegates === 'boolean'
            ? raw.enableOwnerAssistantForDelegates
            : runtimeOwnerPolicy.enableOwnerAssistantForDelegates,
      });

      if (!policySaved) {
        res.status(503).json({
          error: 'Unable to persist owner security policy to the shared store. Please retry.',
        });
        return;
      }

      res.status(200).json({ ok: true, ruleCount: normalizedRules.length });
    } catch {
      res.status(500).json({ error: 'Unable to sync owner security policy.' });
    }
  });

  app.post('/api/owner/reply-message', async (req: Request, res: Response) => {
    try {
      if (!req.is('application/json')) {
        res.status(415).json({ error: 'Content-Type must be application/json.' });
        return;
      }
      if (rejectDisallowedOrigin(req, res)) return;

      const authCheck = await verifyConsoleActorRequest(req, res);
      if (!authCheck.ok) {
        res.status(401).json({ error: authCheck.error });
        return;
      }

      const raw = (req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {}) as {
        messageId?: unknown;
        toEmail?: unknown;
        toName?: unknown;
        subject?: unknown;
        body?: unknown;
      };

      const toEmailRaw = typeof raw.toEmail === 'string' ? raw.toEmail.trim().toLowerCase() : '';
      const toNameRaw = typeof raw.toName === 'string' ? raw.toName.trim() : '';
      const subject = typeof raw.subject === 'string' ? raw.subject.trim() : '';
      const body = typeof raw.body === 'string' ? raw.body.trim() : '';
      const messageId = typeof raw.messageId === 'string' ? raw.messageId.trim() : '';

      if (!messageId || messageId.length < 4) {
        res.status(400).json({ error: 'A valid inquiry messageId is required to send a reply.' });
        return;
      }
      if (subject.length < 3 || body.length < 3) {
        res.status(400).json({ error: 'Reply subject and body must be at least 3 characters.' });
        return;
      }

      // Always bind recipient to the stored inquiry (prevents arbitrary outbound mail relay).
      if (!isFirebaseAdminConfigured()) {
        res.status(503).json({
          error:
            'Owner replies require Firebase Admin SDK binding. Set FIREBASE_SERVICE_ACCOUNT_JSON and retry.',
        });
        return;
      }
      const inquiry = await adminGetContactMessage(messageId);
      if (!inquiry) {
        res.status(404).json({ error: 'Inquiry not found for reply binding.' });
        return;
      }
      if (toEmailRaw && toEmailRaw !== inquiry.senderEmail) {
        res.status(403).json({ error: 'Reply recipient must match the inquiry sender email.' });
        return;
      }
      const toEmail = inquiry.senderEmail;
      const toName = toNameRaw || inquiry.senderName;

      if (
        await enforceRateLimit(res, 'contact', `owner-reply:${authCheck.email || authCheck.uid || 'actor'}`, {
          maxRequests: 30,
          error: 'Too many owner replies. Please wait a few minutes.',
        })
      ) {
        return;
      }

      const result = await sendOwnerReplyEmail({
        toEmail,
        toName,
        subject: subject.slice(0, 200),
        body: body.slice(0, 5000),
        inquiry,
      });

      // Mark triage via Admin SDK so client Firestore rules can't block a successful send.
      const triageUpdated = await adminMarkContactReplied(messageId, body.slice(0, 5000));

      res.status(200).json({
        ok: true,
        provider: result.provider,
        messageId,
        triageUpdated,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to send owner reply email.';
      res.status(500).json({ error: message });
    }
  });

  app.get(['/api/og-card.svg', '/og-card.svg'], async (req: Request, res: Response) => {
    const clientIp = extractClientIp(req);
    const ogLimit = await checkDistributedRateLimit('telemetry', `og:${clientIp}`, { maxRequests: 120 });
    if (ogLimit.limited) {
      res.setHeader('Retry-After', String(ogLimit.retryAfterSeconds));
      res.status(429).type('text/plain').send('Rate limit exceeded.');
      return;
    }
    const rawTrack = typeof req.query.track === 'string' ? req.query.track : undefined;
    const track = normalizeShareTrack(rawTrack);
    const theme = req.query.theme === 'light' ? 'light' : 'dark';
    const accent = req.query.accent === 'amber' ? 'amber' : 'cyan';
    const skillLabel = formatSkillShareLabel(req.query.skill) || undefined;
    bumpSiteTelemetry('og_share', track);
    const svg = buildDynamicSocialSvg({ track, theme, accent, skillLabel, tracks: liveShareCardTracks() });
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.status(200).send(svg);
  });

  app.post('/api/contact', async (req: Request, res: Response) => {
    try {
      if (!req.is('application/json')) {
        res.status(415).json({ error: 'Content-Type must be application/json.' });
        return;
      }

      if (rejectDisallowedOrigin(req, res)) return;

      if (!runtimeOwnerPolicy.enableContactForm) {
        res.status(503).json({
          error: 'The contact form is temporarily paused by the portfolio owner. Please reach out directly via email.',
        });
        return;
      }

      const clientIp = extractClientIp(req);
      if (
        await enforceRateLimit(res, 'contact', clientIp, {
          error: 'Too many messages sent from this connection. Please wait a few minutes and try again.',
        })
      ) {
        return;
      }

      const rawBody = req.body;
      const body = (rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody) ? rawBody : {}) as Partial<ContactPayload> & {
        website?: unknown;
        turnstileToken?: unknown;
        theme?: unknown;
        accent?: unknown;
        locale?: unknown;
        clientTimezone?: unknown;
        referrer?: unknown;
      };

      // Silent honeypot sink for automated spam bots
      if (isHoneypotTriggered(body.website)) {
        res.status(200).json({
          ok: true,
          provider: 'filtered',
          message: `Email transmitted directly to ${DESTINATION_EMAIL}.`,
        });
        return;
      }

      if (await rejectFailedTurnstile(req, res, body)) return;

      const { name, email, phone, subject, message } = body;

      const cleanName = typeof name === 'string' ? sanitizeHeaderValue(name) : '';
      const cleanEmail = typeof email === 'string' ? sanitizeHeaderValue(email) : '';
      const cleanPhone = typeof phone === 'string' ? sanitizeHeaderValue(phone) : '';
      const cleanSubject = typeof subject === 'string' ? sanitizeHeaderValue(subject) : '';
      const cleanMessage = typeof message === 'string' ? message.trim() : '';

      const accessCheck = evaluateAccessRules(runtimeOwnerPolicy.rules, {
        email: cleanEmail,
        ipAddress: clientIp,
      });
      if (accessCheck.blocked) {
        res.status(403).json({
          error: 'This email domain or network address is restricted from submitting inquiries.',
        });
        return;
      }

      if (!cleanName || !cleanEmail || !cleanMessage) {
        res.status(400).json({ error: 'Please fill out the required fields: Name, Email, and Message.' });
        return;
      }

      if (
        cleanName.length > MAX_FIELD_LENGTHS.name ||
        cleanEmail.length > MAX_FIELD_LENGTHS.email ||
        cleanPhone.length > MAX_FIELD_LENGTHS.phone ||
        cleanSubject.length > MAX_FIELD_LENGTHS.subject ||
        cleanMessage.length > MAX_FIELD_LENGTHS.message
      ) {
        res.status(400).json({ error: 'One or more fields exceed the allowed character limit.' });
        return;
      }

      if (!isValidEmailAddress(cleanEmail)) {
        res.status(400).json({ error: 'Please provide a valid email address.' });
        return;
      }

      const mxCheck = await verifyEmailMxRecord(cleanEmail);
      if (!mxCheck.ok) {
        res.status(400).json({ error: mxCheck.reason || 'Please provide a valid, active email domain.' });
        return;
      }

      const contactPhoneCheck = validatePhoneDetails(cleanPhone);
      if (cleanPhone && (!isValidPhoneNumber(cleanPhone) || !contactPhoneCheck.valid)) {
        res.status(400).json({
          error:
            contactPhoneCheck.reason ||
            'Please provide a genuine phone number (with country code) or leave it blank.',
        });
        return;
      }

      if (!isDirectEmailTransportConfigured()) {
        res.status(503).json({
          error: otpRequiredFor('contact')
            ? 'Email OTP verification service is currently unavailable. Please email directly.'
            : 'Email delivery is currently unavailable. Please email directly.',
        });
        return;
      }

      const normalizedContactPhone = contactPhoneCheck.internationalDisplay || cleanPhone;
      const clientTimezone =
        typeof body.clientTimezone === 'string'
          ? sanitizeHeaderValue(body.clientTimezone).slice(0, 64)
          : '';
      const referrer =
        typeof body.referrer === 'string'
          ? sanitizeHeaderValue(body.referrer).slice(0, 200)
          : typeof req.headers.referer === 'string'
            ? sanitizeHeaderValue(req.headers.referer).slice(0, 200)
            : '';
      const userAgent =
        typeof req.headers['user-agent'] === 'string'
          ? sanitizeHeaderValue(req.headers['user-agent']).slice(0, 220)
          : 'Unknown';

      const ipIntel = await lookupIpIntelligence(clientIp);
      const risk = assessVisitorRisk(ipIntel, {
        clientTimezone,
        hasEmail: true,
        phoneCountry: contactPhoneCheck.countryCode || undefined,
      });
      const cleanTheme = parseEmailTheme(body.theme);
      const cleanAccent = parseEmailAccent(body.accent);
      const cleanLocale = parseEmailLocale(body.locale);

      if (!otpRequiredFor('contact')) {
        const messageId = `MSG-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
        const geoSummary =
          [ipIntel.city, ipIntel.region, ipIntel.country].filter(Boolean).join(', ') || 'Unknown';
        const telemetryNote = `Ref: ${messageId} · OTP bypassed by owner · IP: ${ipIntel.ipAddress} · Geo: ${geoSummary} · ${
          risk.isVpnSuspected ? `VPN/Proxy Flagged (${risk.riskLevel})` : 'Clean Network'
        }`;
        const result = await sendContactEmail({
          name: cleanName,
          email: cleanEmail,
          phone: normalizedContactPhone,
          subject: cleanSubject,
          message: cleanMessage,
          theme: cleanTheme,
          accent: cleanAccent,
          locale: cleanLocale,
          messageId,
          telemetryNote,
        });
        const contactSummary = {
          messageId,
          senderName: cleanName.slice(0, 120),
          senderEmail: cleanEmail.slice(0, 254),
          senderPhone: normalizedContactPhone.slice(0, 40),
          subject: cleanSubject.slice(0, 200),
          message: cleanMessage.slice(0, 5000),
          theme: cleanTheme,
          accent: cleanAccent,
          ipAddress: ipIntel.ipAddress.slice(0, 64),
          country: ipIntel.country.slice(0, 80),
          region: ipIntel.region.slice(0, 80),
          city: ipIntel.city.slice(0, 80),
          isp: ipIntel.isp.slice(0, 120),
          asn: ipIntel.asn.slice(0, 64),
          timezone: ipIntel.timezone.slice(0, 64),
          clientTimezone: clientTimezone.slice(0, 64),
          isVpnSuspected: risk.isVpnSuspected,
          riskLevel: risk.riskLevel,
          riskReasons: risk.riskReasons.join(', ').slice(0, 240),
          referrer: referrer.slice(0, 200),
          userAgent: userAgent.slice(0, 220),
        };
        const telemetryPersistedByServer = await tryPersistContactSummary({ ...contactSummary, locale: cleanLocale });
        void emitOwnerAlert({
          eventType: 'new_inquiry',
          title: `New inquiry from ${cleanName}`,
          detail: `${cleanEmail}${cleanSubject ? ` · ${cleanSubject}` : ''} · risk ${risk.riskLevel}${
            risk.isVpnSuspected ? ' · VPN/proxy suspected' : ''
          }`,
          dedupeKey: `inquiry:${messageId}`,
          theme: cleanTheme,
          accent: cleanAccent,
        });
        res.status(200).json({
          ok: true,
          status: 'sent',
          provider: result.provider,
          message: `Email transmitted directly to ${DESTINATION_EMAIL}.`,
          contactSummary,
          telemetryPersistedByServer,
        });
        return;
      }

      const normalizedOtpEmail = `contact:${cleanEmail.toLowerCase()}`;
      if (
        await enforceRateLimit(res, 'otp-email', normalizedOtpEmail, {
          maxRequests: 5,
          error:
            'Too many verification codes sent to this email. Please check your inbox or wait a few minutes.',
        })
      ) {
        return;
      }

      if (!otpRequiredFor('contact')) {
        const messageId = `MSG-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
        const geoSummary =
          [ipIntel.city, ipIntel.region, ipIntel.country].filter(Boolean).join(', ') || 'Unknown';
        const telemetryNote = `Ref: ${messageId} · OTP bypassed by owner · IP: ${ipIntel.ipAddress} · Geo: ${geoSummary} · ${
          risk.isVpnSuspected ? `VPN/Proxy Flagged (${risk.riskLevel})` : 'Clean Network'
        }`;
        const result = await sendContactEmail({
          name: cleanName,
          email: cleanEmail,
          phone: normalizedContactPhone,
          subject: cleanSubject,
          message: cleanMessage,
          theme: cleanTheme,
          messageId,
          telemetryNote,
        });
        const contactSummary = {
          messageId,
          senderName: cleanName.slice(0, 120),
          senderEmail: cleanEmail.slice(0, 254),
          senderPhone: normalizedContactPhone.slice(0, 40),
          subject: cleanSubject.slice(0, 200),
          message: cleanMessage.slice(0, 5000),
          theme: cleanTheme,
          ipAddress: ipIntel.ipAddress.slice(0, 64),
          country: ipIntel.country.slice(0, 80),
          region: ipIntel.region.slice(0, 80),
          city: ipIntel.city.slice(0, 80),
          isp: ipIntel.isp.slice(0, 120),
          asn: ipIntel.asn.slice(0, 64),
          timezone: ipIntel.timezone.slice(0, 64),
          clientTimezone: clientTimezone.slice(0, 64),
          isVpnSuspected: risk.isVpnSuspected,
          riskLevel: risk.riskLevel,
          riskReasons: risk.riskReasons.join(', ').slice(0, 240),
          referrer: referrer.slice(0, 200),
          userAgent: userAgent.slice(0, 220),
        };
        const telemetryPersistedByServer = await tryPersistContactSummary(contactSummary);
        void emitOwnerAlert({
          eventType: 'new_inquiry',
          title: `New inquiry from ${cleanName}`,
          detail: `${cleanEmail}${cleanSubject ? ` · ${cleanSubject}` : ''} · risk ${risk.riskLevel}${
            risk.isVpnSuspected ? ' · VPN/proxy suspected' : ''
          }`,
          dedupeKey: `inquiry:${messageId}`,
          theme: cleanTheme,
        });
        res.status(200).json({
          ok: true,
          status: 'sent',
          provider: result.provider,
          message: `Email transmitted directly to ${DESTINATION_EMAIL}.`,
          contactSummary,
          telemetryPersistedByServer,
        });
        return;
      }

      const challenge = await createOtpChallengeAsync(
        contactOtpChallengeStore,
        {
          name: cleanName,
          email: cleanEmail,
          phone: normalizedContactPhone,
          subject: cleanSubject,
          message: cleanMessage,
          theme: cleanTheme,
          accent: cleanAccent,
          locale: cleanLocale,
          clientTimezone,
          referrer,
          userAgent,
          ip: ipIntel,
          risk,
        },
        OTP_SECRET
      );
      bumpMetric('otpIssued');

      await sendVisitorOtpEmail({
        email: cleanEmail,
        name: cleanName,
        code: challenge.code,
        theme: cleanTheme,
        accent: cleanAccent,
        locale: cleanLocale,
        timeZone: clientTimezone,
        purpose: 'contact',
      });

      const maskedEmail = maskEmailAddress(cleanEmail);
      res.status(200).json({
        ok: true,
        status: 'otp_required',
        challengeId: challenge.challengeId,
        challengeToken: challenge.challengeToken,
        maskedEmail,
        expiresInMinutes: 10,
        message: `Verification code sent to ${maskedEmail}. Enter the 6-digit code to transmit your message.`,
      });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : 'Failed to initiate message verification.';
      console.error('Contact OTP dispatch error:', errMsg);
      res.status(500).json({ error: 'Unable to send your verification code right now. Please try again later.' });
    }
  });

  app.post('/api/contact-verify-otp', async (req: Request, res: Response) => {
    try {
      if (!req.is('application/json')) {
        res.status(415).json({ error: 'Content-Type must be application/json.' });
        return;
      }

      if (rejectDisallowedOrigin(req, res)) return;

      if (!runtimeOwnerPolicy.enableContactForm) {
        res.status(503).json({
          error: 'The contact form is temporarily paused by the portfolio owner. Please reach out directly via email.',
        });
        return;
      }

      const clientIp = extractClientIp(req);
      if (
        await enforceRateLimit(res, 'contact', clientIp, {
          error: 'Too many verification attempts. Please wait a few minutes and try again.',
        })
      ) {
        return;
      }

      const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)
        ? req.body
        : {}) as { challengeId?: unknown; challengeToken?: unknown; code?: unknown };

      const challengeId = typeof body.challengeId === 'string' ? body.challengeId.trim() : '';
      const challengeToken = typeof body.challengeToken === 'string' ? body.challengeToken.trim() : '';
      const code = typeof body.code === 'string' ? body.code.trim() : '';

      if (!challengeId || !challengeToken || !/^\d{6}$/.test(code.replace(/\s+/g, ''))) {
        res.status(400).json({ error: 'Please enter the valid 6-digit verification code sent to your email.' });
        return;
      }

      const verified = await verifyOtpChallengeAsync(
        contactOtpChallengeStore,
        { challengeId, challengeToken, code },
        OTP_SECRET
      );
      if (!verified.ok) {
        res.status(400).json({ error: verified.error });
        return;
      }
      bumpMetric('otpVerified');

      const p = verified.payload;
      const accessCheck = evaluateAccessRules(runtimeOwnerPolicy.rules, {
        email: p.email,
        ipAddress: p.ip.ipAddress || clientIp,
      });
      if (accessCheck.blocked) {
        res.status(403).json({
          error: 'This email domain or network address is restricted from submitting inquiries.',
        });
        return;
      }

      const messageId = `MSG-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      const geoSummary = [p.ip.city, p.ip.region, p.ip.country].filter(Boolean).join(', ') || 'Unknown';
      const telemetryNote = `Ref: ${messageId} · Email OTP Verified · IP: ${p.ip.ipAddress} · Geo: ${geoSummary} · ${
        p.risk.isVpnSuspected ? `VPN/Proxy Flagged (${p.risk.riskLevel})` : 'Clean Network'
      }`;

      const result = await sendContactEmail({
        name: p.name,
        email: p.email,
        phone: p.phone,
        subject: p.subject,
        message: p.message,
        theme: p.theme,
        accent: p.accent,
        locale: p.locale,
        messageId,
        telemetryNote,
      });
      // Finished before we answer: Cloud Run can pause the instance once the response is sent.
      const receiptSent = sendContactReceipt(p, messageId);

      const contactSummary = {
        messageId,
        senderName: p.name.slice(0, 120),
        senderEmail: p.email.slice(0, 254),
        senderPhone: p.phone.slice(0, 40),
        subject: p.subject.slice(0, 200),
        message: p.message.slice(0, 5000),
        theme: p.theme,
        accent: p.accent,
        ipAddress: p.ip.ipAddress.slice(0, 64),
        country: p.ip.country.slice(0, 80),
        region: p.ip.region.slice(0, 80),
        city: p.ip.city.slice(0, 80),
        isp: p.ip.isp.slice(0, 120),
        asn: p.ip.asn.slice(0, 64),
        timezone: p.ip.timezone.slice(0, 64),
        clientTimezone: p.clientTimezone.slice(0, 64),
        isVpnSuspected: p.risk.isVpnSuspected,
        riskLevel: p.risk.riskLevel,
        riskReasons: p.risk.riskReasons.join(', ').slice(0, 240),
        referrer: p.referrer.slice(0, 200),
        userAgent: p.userAgent.slice(0, 220),
      };
      const telemetryPersistedByServer = await tryPersistContactSummary({
        ...contactSummary,
        locale: parseEmailLocale(p.locale),
      });

      void emitOwnerAlert({
        eventType: 'new_inquiry',
        title: `New inquiry from ${p.name}`,
        detail: `${p.email}${p.subject ? ` · ${p.subject}` : ''} · risk ${p.risk.riskLevel}${
          p.risk.isVpnSuspected ? ' · VPN/proxy suspected' : ''
        }`,
        dedupeKey: `inquiry:${messageId}`,
        theme: p.theme,
        accent: p.accent,
      });

      await receiptSent;
      res.status(200).json({
        ok: true,
        provider: result.provider,
        message: `Email verified & transmitted directly to ${DESTINATION_EMAIL}.`,
        contactSummary,
        telemetryPersistedByServer,
      });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : 'Unable to verify message OTP.';
      console.error('Contact OTP verification error:', errMsg);
      res.status(500).json({ error: 'Unable to complete verification right now. Please try again.' });
    }
  });

  app.post('/api/cv-access', async (req: Request, res: Response) => {
    try {
      if (!req.is('application/json')) {
        res.status(415).json({ error: 'Content-Type must be application/json.' });
        return;
      }

      if (rejectDisallowedOrigin(req, res)) return;

      const clientIp = extractClientIp(req);
      if (
        await enforceRateLimit(res, 'cv-access', clientIp, {
          error: 'Too many requests from this connection. Please wait a few minutes and try again.',
        })
      ) {
        return;
      }

      const rawBody = req.body;
      const body = (rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody) ? rawBody : {}) as Partial<CvAccessPayload> & {
        website?: unknown;
        turnstileToken?: unknown;
        theme?: unknown;
        accent?: unknown;
        locale?: unknown;
        clientTimezone?: unknown;
        clientLanguage?: unknown;
        clientScreen?: unknown;
        referrer?: unknown;
      };

      // Silent honeypot sink for automated spam bots
      if (isHoneypotTriggered(body.website)) {
        res.status(200).json({
          ok: true,
          status: 'verified',
          provider: 'filtered',
          message: 'Access verified. Preparing your CV export.',
        });
        return;
      }

      if (await rejectFailedTurnstile(req, res, body)) return;

      const cleanName = typeof body.name === 'string' ? sanitizeHeaderValue(body.name) : '';
      const cleanEmail = typeof body.email === 'string' ? sanitizeHeaderValue(body.email) : '';
      const cleanPhone = typeof body.phone === 'string' ? sanitizeHeaderValue(body.phone) : '';
      const cleanReason = typeof body.reason === 'string' ? body.reason.trim() : '';
      const cleanAction = parseCvAccessAction(body.action);

      if (cleanAction === 'install' && !runtimeOwnerPolicy.enablePwaInstall) {
        res.status(503).json({
          error: 'App install is temporarily unavailable. Please try again later.',
        });
        return;
      }
      if (cleanAction === 'architecture' && !runtimeOwnerPolicy.enablePortfolioArchitecture) {
        res.status(503).json({
          error: 'Portfolio architecture is temporarily unavailable. Please try again later.',
        });
        return;
      }
      if (cleanAction === 'casestudies' && !runtimeOwnerPolicy.enableCaseStudies) {
        res.status(503).json({
          error: 'Case studies are temporarily unavailable. Please try again later.',
        });
        return;
      }
      if (cleanAction === 'rolefit' && !isRoleFitAvailable()) {
        res.status(503).json({ error: ROLE_FIT_UNAVAILABLE_MESSAGE });
        return;
      }
      if (
        cleanAction === 'booking' &&
        (!isBookingAvailable() ||
          // The link needs an entered code, so there is no way through without email sending.
          (runtimeOwnerPolicy.requireOtpForBooking !== false && !isDirectEmailTransportConfigured()))
      ) {
        res.status(503).json({ error: BOOKING_UNAVAILABLE_MESSAGE });
        return;
      }
      if (!runtimeOwnerPolicy.enableCvDownloads && !isCvPolicyExemptAction(cleanAction)) {
        res.status(503).json({
          error: 'CV exports are temporarily paused by the portfolio owner. Please check back shortly or contact directly.',
        });
        return;
      }

      const accessEval = evaluateAccessRules(runtimeOwnerPolicy.rules, {
        email: cleanEmail,
        ipAddress: clientIp,
      });
      if (accessEval.blocked) {
        res.status(403).json({
          error: 'This email domain or network address has been restricted from downloading CV exports.',
        });
        return;
      }

      const cleanFormat =
        typeof body.formatLabel === 'string'
          ? sanitizeHeaderValue(body.formatLabel)
          : cleanAction === 'install'
            ? 'Portfolio PWA'
            : cleanAction === 'architecture'
              ? 'Portfolio Architecture'
              : cleanAction === 'casestudies'
                ? 'Case Studies'
                : cleanAction === 'rolefit'
                ? 'Role Fit Check'
                : cleanAction === 'booking'
                  ? 'Book a Call'
                  : 'Executive Summary';
      const cleanTheme = parseEmailTheme(body.theme);
      const cleanAccent = parseEmailAccent(body.accent);

      if (!cleanEmail) {
        res.status(400).json({
          error:
            cleanAction === 'install'
              ? 'Please enter your Email ID to verify and install.'
              : cleanAction === 'architecture'
                ? 'Please enter your Email ID to verify and open the architecture map.'
                : cleanAction === 'casestudies'
                  ? 'Please enter your Email ID to verify and read the case studies.'
                  : cleanAction === 'rolefit'
                  ? 'Please enter your Email ID to verify and check the role fit.'
                  : cleanAction === 'booking'
                    ? 'Please enter your Email ID to verify and book a call.'
                    : 'Please enter your Email ID to verify and download.',
        });
        return;
      }

      if (!isValidEmailAddress(cleanEmail)) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }

      const phoneCheck = validatePhoneDetails(cleanPhone);
      if (cleanPhone && (!isValidPhoneNumber(cleanPhone) || !phoneCheck.valid)) {
        res.status(400).json({
          error:
            phoneCheck.reason ||
            'Please enter a genuine phone number with country code (dummy or sequential numbers are blocked).',
        });
        return;
      }

      const normalizedCvPhone = phoneCheck.internationalDisplay || cleanPhone;

      if (cleanReason.length < 3) {
        res.status(400).json({
          error:
            cleanAction === 'install'
              ? 'Please share a brief reason (at least 3 characters) why you are installing this app.'
              : cleanAction === 'architecture'
                ? 'Please share a brief reason (at least 3 characters) why you are opening the architecture map.'
                : cleanAction === 'casestudies'
                  ? 'Please share a brief reason (at least 3 characters) why you are reading the case studies.'
                  : cleanAction === 'rolefit'
                  ? 'Please share briefly (at least 3 characters) which role you are hiring for.'
                  : cleanAction === 'booking'
                    ? 'Please share briefly (at least 3 characters) what you would like to talk about.'
                    : 'Please share a brief reason (at least 3 characters) why you are downloading or printing this CV.',
        });
        return;
      }

      if (
        cleanName.length > MAX_FIELD_LENGTHS.name ||
        cleanEmail.length > MAX_FIELD_LENGTHS.email ||
        normalizedCvPhone.length > MAX_FIELD_LENGTHS.phone ||
        cleanReason.length > MAX_FIELD_LENGTHS.message
      ) {
        res.status(400).json({ error: 'One or more fields exceed the allowed character limit.' });
        return;
      }

      if (cleanEmail) {
        const mxCheck = await verifyEmailMxRecord(cleanEmail);
        if (!mxCheck.ok) {
          res.status(400).json({ error: mxCheck.reason || 'Email domain cannot receive mail.' });
          return;
        }
      }

      const clientTimezone = typeof body.clientTimezone === 'string' ? sanitizeHeaderValue(body.clientTimezone).slice(0, 64) : '';
      const clientLanguage = typeof body.clientLanguage === 'string' ? sanitizeHeaderValue(body.clientLanguage).slice(0, 32) : '';
      const clientScreen = typeof body.clientScreen === 'string' ? sanitizeHeaderValue(body.clientScreen).slice(0, 32) : '';
      const referrer =
        typeof body.referrer === 'string'
          ? sanitizeHeaderValue(body.referrer).slice(0, 200)
          : typeof req.headers.referer === 'string'
            ? sanitizeHeaderValue(req.headers.referer).slice(0, 200)
            : '';
      const userAgent = typeof req.headers['user-agent'] === 'string' ? sanitizeHeaderValue(req.headers['user-agent']).slice(0, 220) : 'Unknown';

      const ipIntel = await lookupIpIntelligence(clientIp);
      const risk = assessVisitorRisk(ipIntel, {
        clientTimezone,
        hasEmail: Boolean(cleanEmail),
        phoneCountry: phoneCheck.countryCode || undefined,
      });

      const directTransportReady = isDirectEmailTransportConfigured();
      const shouldStepUpOtp =
        directTransportReady &&
        (cleanAction === 'booking'
          ? // No allowlist bypass: /api/booking-link accepts only receipts backed by an entered code.
            runtimeOwnerPolicy.requireOtpForBooking !== false
          : !accessEval.allowlisted &&
            (cleanAction === 'architecture'
              ? otpRequiredFor('architecture')
              : cleanAction === 'casestudies'
                ? otpRequiredFor('casestudies')
                : cleanAction === 'rolefit'
                ? otpRequiredFor('rolefit')
                : FORCE_CV_OTP || otpRequiredFor('cv')));

      if (shouldStepUpOtp) {
        if (!cleanEmail) {
          res.status(400).json({
            requireEmail: true,
            error:
              'VPN, proxy, or unverified network context detected. Please enter a valid Email ID to receive a 6-digit verification code.',
          });
          return;
        }

        const normalizedCvOtpEmail = `cv:${cleanEmail.toLowerCase()}`;
        if (
          await enforceRateLimit(res, 'otp-email', normalizedCvOtpEmail, {
            maxRequests: 5,
            error:
              'Too many verification codes sent to this email. Please wait a few minutes before requesting another code.',
          })
        ) {
          return;
        }

        const challenge = await createOtpChallengeAsync(
          otpChallengeStore,
          {
            name: cleanName,
            email: cleanEmail,
            phone: normalizedCvPhone,
            reason: cleanReason,
            action: cleanAction,
            formatLabel: cleanFormat,
            theme: cleanTheme,
            accent: cleanAccent,
            locale: parseEmailLocale(body.locale),
            clientTimezone,
            clientLanguage,
            clientScreen,
            referrer,
            userAgent,
            ip: ipIntel,
            risk,
          },
          OTP_SECRET
        );
        bumpMetric('otpIssued');

        await sendVisitorOtpEmail({
          email: cleanEmail,
          name: cleanName,
          code: challenge.code,
          theme: cleanTheme,
          accent: cleanAccent,
          locale: parseEmailLocale(body.locale),
          timeZone: clientTimezone,
          purpose: cleanAction,
        });

        res.status(200).json({
          ok: true,
          status: 'otp_required',
          challengeId: challenge.challengeId,
          challengeToken: challenge.challengeToken,
          maskedEmail: maskEmailAddress(cleanEmail),
          expiresInMinutes: 10,
          riskReasons: risk.riskReasons,
          message: `Security check: we sent a 6-digit verification code to ${maskEmailAddress(cleanEmail)}.`,
        });
        return;
      }

      const downloadId = generateDownloadId();
      const sessionId = generateSessionId();
      const verificationStatus: VerificationStatus = cleanEmail ? 'mx_verified' : 'phone_only';
      const telemetry: VisitorTelemetryReport = {
        downloadId,
        sessionId,
        ip: ipIntel,
        risk,
        clientTimezone,
        clientLanguage,
        clientScreen,
        referrer,
        userAgent,
        verificationStatus,
      };

      const accessPayload: CvAccessPayload = {
        name: cleanName,
        email: cleanEmail,
        phone: normalizedCvPhone,
        reason: cleanReason,
        action: cleanAction,
        formatLabel: cleanFormat,
        theme: cleanTheme,
        accent: cleanAccent,
      };

      const result = await sendCvAccessEmail(accessPayload, telemetry, false);
      const sessionReceipt = signSessionReceipt(
        {
          sessionId,
          name: cleanName,
          email: cleanEmail,
          phone: normalizedCvPhone,
          reason: cleanReason.slice(0, 500),
          verificationStatus,
          issuedAt: Date.now(),
        },
        OTP_SECRET
      );

      const trackingSummary = buildTrackingSummaryForClient(accessPayload, telemetry, false);
      const telemetryPersistedByServer = await tryPersistCvTracking(trackingSummary);

      if (telemetry.risk.isVpnSuspected || telemetry.risk.riskLevel === 'high') {
        void emitOwnerAlert({
          eventType: 'risk_download',
          title: `High-risk CV access from ${cleanName}`,
          detail: `${cleanEmail} · ${telemetry.risk.riskLevel} · IP ${telemetry.ip.ipAddress || 'unknown'}${
            telemetry.risk.isVpnSuspected ? ' · VPN/proxy suspected' : ''
          }`,
          dedupeKey: `cvrisk:${cleanEmail.toLowerCase()}:${Math.floor(Date.now() / 3_600_000)}`,
          theme: cleanTheme,
          accent: cleanAccent,
        });
      }

      res.status(200).json({
        ok: true,
        status: 'verified',
        provider: result.provider,
        verificationStatus,
        sessionReceipt,
        trackingSummary,
        telemetryPersistedByServer,
        message:
          cleanAction === 'install'
            ? 'Access verified. Preparing app install.'
            : cleanAction === 'architecture'
              ? 'Access verified. Opening portfolio architecture.'
              : cleanAction === 'casestudies'
                ? 'Access verified. Opening the case studies.'
                : cleanAction === 'rolefit'
                ? 'Access verified. Opening the role fit check.'
                : cleanAction === 'booking'
                  ? 'Access verified. Opening the scheduling page.'
                  : 'Access verified. Preparing your CV export.',
      });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : 'Unable to process access request.';
      console.error('CV access dispatch error:', errMsg);
      res.status(500).json({ error: 'Unable to process access request right now. Please try again later.' });
    }
  });

  app.post('/api/cv-verify-otp', async (req: Request, res: Response) => {
    try {
      if (!req.is('application/json')) {
        res.status(415).json({ error: 'Content-Type must be application/json.' });
        return;
      }

      if (rejectDisallowedOrigin(req, res)) return;

      const clientIp = extractClientIp(req);
      if (
        await enforceRateLimit(res, 'cv-access', clientIp, {
          error: 'Too many verification attempts. Please wait a few minutes and try again.',
        })
      ) {
        return;
      }

      const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)
        ? req.body
        : {}) as { challengeId?: unknown; challengeToken?: unknown; code?: unknown };

      const challengeId = typeof body.challengeId === 'string' ? body.challengeId.trim() : '';
      const challengeToken = typeof body.challengeToken === 'string' ? body.challengeToken.trim() : '';
      const code = typeof body.code === 'string' ? body.code.trim() : '';

      if (!challengeId || !challengeToken || !/^\d{6}$/.test(code.replace(/\s+/g, ''))) {
        res.status(400).json({ error: 'Please enter the valid 6-digit verification code sent to your email.' });
        return;
      }

      const verified = await verifyOtpChallengeAsync(
        otpChallengeStore,
        { challengeId, challengeToken, code },
        OTP_SECRET
      );
      if (!verified.ok) {
        res.status(400).json({ error: verified.error });
        return;
      }
      bumpMetric('otpVerified');

      const p = verified.payload;
      if (p.action === 'install' && !runtimeOwnerPolicy.enablePwaInstall) {
        res.status(503).json({
          error: 'App install is temporarily unavailable. Please try again later.',
        });
        return;
      }
      if (p.action === 'architecture' && !runtimeOwnerPolicy.enablePortfolioArchitecture) {
        res.status(503).json({
          error: 'Portfolio architecture is temporarily unavailable. Please try again later.',
        });
        return;
      }
      if (p.action === 'casestudies' && !runtimeOwnerPolicy.enableCaseStudies) {
        res.status(503).json({
          error: 'Case studies are temporarily unavailable. Please try again later.',
        });
        return;
      }
      if (p.action === 'rolefit' && !isRoleFitAvailable()) {
        res.status(503).json({ error: ROLE_FIT_UNAVAILABLE_MESSAGE });
        return;
      }
      if (p.action === 'booking' && !isBookingAvailable()) {
        res.status(503).json({ error: BOOKING_UNAVAILABLE_MESSAGE });
        return;
      }
      if (!runtimeOwnerPolicy.enableCvDownloads && !isCvPolicyExemptAction(p.action)) {
        res.status(503).json({
          error: 'CV exports are temporarily paused by the portfolio owner. Please check back shortly.',
        });
        return;
      }

      const cvVerifyAccess = evaluateAccessRules(runtimeOwnerPolicy.rules, {
        email: p.email,
        ipAddress: p.ip.ipAddress || clientIp,
      });
      if (cvVerifyAccess.blocked) {
        res.status(403).json({
          error: 'This email domain or network address has been restricted from downloading CV exports.',
        });
        return;
      }

      const downloadId = generateDownloadId();
      const sessionId = generateSessionId();
      const verificationStatus: VerificationStatus = 'otp_verified';
      const telemetry: VisitorTelemetryReport = {
        downloadId,
        sessionId,
        ip: p.ip,
        risk: p.risk,
        clientTimezone: p.clientTimezone,
        clientLanguage: p.clientLanguage,
        clientScreen: p.clientScreen,
        referrer: p.referrer,
        userAgent: p.userAgent,
        verificationStatus,
      };

      const accessPayload: CvAccessPayload = {
        name: p.name,
        email: p.email,
        phone: p.phone,
        reason: p.reason,
        action: p.action,
        formatLabel: p.formatLabel,
        theme: p.theme,
        accent: p.accent,
      };

      const result = await sendCvAccessEmail(accessPayload, telemetry, false);
      const sessionReceipt = signSessionReceipt(
        {
          sessionId,
          name: p.name,
          email: p.email,
          phone: p.phone,
          reason: p.reason.slice(0, 500),
          verificationStatus,
          issuedAt: Date.now(),
        },
        OTP_SECRET
      );

      const trackingSummary = buildTrackingSummaryForClient(accessPayload, telemetry, false);
      const telemetryPersistedByServer = await tryPersistCvTracking(trackingSummary);

      res.status(200).json({
        ok: true,
        status: 'verified',
        provider: result.provider,
        verificationStatus,
        sessionReceipt,
        trackingSummary,
        telemetryPersistedByServer,
        message:
          p.action === 'install'
            ? 'Email OTP verified. Preparing app install.'
            : p.action === 'architecture'
              ? 'Email OTP verified. Opening portfolio architecture.'
              : p.action === 'casestudies'
                ? 'Email OTP verified. Opening the case studies.'
                : p.action === 'rolefit'
                ? 'Email OTP verified. Opening the role fit check.'
                : p.action === 'booking'
                  ? 'Email OTP verified. Opening the scheduling page.'
                  : 'Email OTP verified. Preparing your CV export.',
      });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : 'Unable to verify OTP code.';
      console.error('CV OTP verification error:', errMsg);
      res.status(500).json({ error: 'Unable to complete verification right now. Please try again.' });
    }
  });

  app.post(
    '/api/booking-link',
    createBookingLinkHandler({
      loadPolicy: async () => runtimeOwnerPolicy,
      verifyReceipt: (token) => verifySessionReceipt(token, OTP_SECRET),
      rejectOrigin: rejectDisallowedOrigin,
      rateLimited: (req, res) =>
        enforceRateLimit(res, 'cv-event', `booking:${extractClientIp(req)}`, {
          maxRequests: 30,
          error: 'Too many requests from this connection. Please wait a few minutes and try again.',
        }),
    })
  );

  app.post('/api/cv-event', async (req: Request, res: Response) => {
    try {
      if (!req.is('application/json')) {
        res.status(415).json({ error: 'Content-Type must be application/json.' });
        return;
      }

      if (rejectDisallowedOrigin(req, res)) return;

      const clientIp = extractClientIp(req);
      if (
        await enforceRateLimit(res, 'cv-event', clientIp, {
          maxRequests: 40,
          error: 'Rate limit exceeded.',
        })
      ) {
        return;
      }

      const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)
        ? req.body
        : {}) as {
        sessionReceipt?: unknown;
        action?: unknown;
        formatLabel?: unknown;
        theme?: unknown;
        accent?: unknown;
        clientTimezone?: unknown;
        clientLanguage?: unknown;
        clientScreen?: unknown;
        referrer?: unknown;
      };

      const receiptToken = typeof body.sessionReceipt === 'string' ? body.sessionReceipt : undefined;
      const verifiedSession = verifySessionReceipt(receiptToken, OTP_SECRET);
      if (!verifiedSession) {
        res.status(401).json({
          error: SESSION_EXPIRED_MESSAGES.cv,
          code: SESSION_EXPIRED_CODE,
        });
        return;
      }

      const cleanAction = parseCvAccessAction(body.action);

      if (cleanAction === 'install' && !runtimeOwnerPolicy.enablePwaInstall) {
        res.status(503).json({
          error: 'App install is temporarily unavailable. Please try again later.',
        });
        return;
      }
      if (cleanAction === 'architecture' && !runtimeOwnerPolicy.enablePortfolioArchitecture) {
        res.status(503).json({
          error: 'Portfolio architecture is temporarily unavailable. Please try again later.',
        });
        return;
      }
      if (cleanAction === 'casestudies' && !runtimeOwnerPolicy.enableCaseStudies) {
        res.status(503).json({
          error: 'Case studies are temporarily unavailable. Please try again later.',
        });
        return;
      }
      if (!runtimeOwnerPolicy.enableCvDownloads && !isCvPolicyExemptAction(cleanAction)) {
        res.status(503).json({
          error: 'CV exports are temporarily paused by the portfolio owner.',
        });
        return;
      }

      const cvEventAccess = evaluateAccessRules(runtimeOwnerPolicy.rules, {
        email: verifiedSession.email,
        ipAddress: clientIp,
      });
      if (cvEventAccess.blocked) {
        res.status(403).json({
          error: 'This email domain or network address has been restricted from CV exports.',
        });
        return;
      }

      const cleanFormat =
        typeof body.formatLabel === 'string'
          ? sanitizeHeaderValue(body.formatLabel).slice(0, 80) || 'Executive Summary'
          : 'Executive Summary';
      const cleanTheme = parseEmailTheme(body.theme);
      const cleanAccent = parseEmailAccent(body.accent);
      const clientTimezone = typeof body.clientTimezone === 'string' ? sanitizeHeaderValue(body.clientTimezone).slice(0, 64) : '';
      const clientLanguage = typeof body.clientLanguage === 'string' ? sanitizeHeaderValue(body.clientLanguage).slice(0, 32) : '';
      const clientScreen = typeof body.clientScreen === 'string' ? sanitizeHeaderValue(body.clientScreen).slice(0, 32) : '';
      const referrer = typeof body.referrer === 'string' ? sanitizeHeaderValue(body.referrer).slice(0, 200) : '';
      const userAgent = typeof req.headers['user-agent'] === 'string' ? sanitizeHeaderValue(req.headers['user-agent']).slice(0, 220) : 'Unknown';

      const ipIntel = await lookupIpIntelligence(clientIp);
      const risk = assessVisitorRisk(ipIntel, {
        clientTimezone,
        hasEmail: Boolean(verifiedSession.email),
      });

      const downloadId = generateDownloadId();
      const telemetry: VisitorTelemetryReport = {
        downloadId,
        sessionId: verifiedSession.sessionId,
        ip: ipIntel,
        risk,
        clientTimezone,
        clientLanguage,
        clientScreen,
        referrer,
        userAgent,
        verificationStatus: 'repeat_session',
      };

      const accessPayload: CvAccessPayload = {
        name: verifiedSession.name,
        email: verifiedSession.email,
        phone: verifiedSession.phone,
        reason: verifiedSession.reason,
        action: cleanAction,
        formatLabel: cleanFormat,
        theme: cleanTheme,
        accent: cleanAccent,
      };

      // Dispatch email alert asynchronously/safely without blocking subsequent download if mail blips
      try {
        await sendCvAccessEmail(accessPayload, telemetry, true);
      } catch (emailErr) {
        console.warn(
          'Subsequent CV event email notification failed:',
          emailErr instanceof Error ? emailErr.message : emailErr
        );
      }

      const trackingSummary = buildTrackingSummaryForClient(accessPayload, telemetry, true);
      const telemetryPersistedByServer = await tryPersistCvTracking(trackingSummary);

      res.status(200).json({
        ok: true,
        trackingSummary,
        telemetryPersistedByServer,
      });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : 'Unable to record event.';
      console.error('CV subsequent event error:', errMsg);
      res.status(500).json({ error: 'Unable to record export event.' });
    }
  });

  // ——— Portfolio chatbot + OTP-gated live agent ———
  app.get('/api/chat/status', (_req: Request, res: Response) => {
    const stats = getChatStats();
    const chatEnabled = runtimeOwnerPolicy.enablePortfolioChat && !runtimeOwnerPolicy.incidentMode;
    const otpSupported = isDirectEmailTransportConfigured();
    const liveChatEnabled = chatEnabled && runtimeOwnerPolicy.enableLiveChat;
    const liveEnabled =
      liveChatEnabled && (!otpRequiredFor('chat') || otpSupported);
    const voiceSttConfigured = isVoiceSttConfigured();
    const voiceTtsConfigured = isVoiceTtsConfigured();
    const voiceRealtimeConfigured = isVoiceRealtimeConfigured();
    const voiceEnabled =
      chatEnabled && runtimeOwnerPolicy.enableVoiceAgent && voiceSttConfigured;
    const voiceRealtimeEnabled =
      chatEnabled && runtimeOwnerPolicy.enableVoiceRealtime && voiceRealtimeConfigured;
    res.status(200).json({
      ok: true,
      enabled: chatEnabled,
      ownerOnline: stats.ownerOnline,
      liveChatAvailable: liveEnabled,
      /** Owner Site Controls toggle (live chat sessions), independent of mail / OTP. */
      liveChatEnabled,
      /** Outbound email transport can deliver OTP codes. */
      otpSupported,
      requireOtpForChat: otpRequiredFor('chat'),
      llmConfigured: aiProviders.llm.isConfigured() && runtimeOwnerPolicy.enableChatLlm,
      vectorConfigured: isPortfolioVectorConfigured(),
      voiceAgentAvailable: voiceEnabled,
      voiceRealtimeAvailable: voiceRealtimeEnabled,
      voiceSttConfigured,
      voiceTtsConfigured,
      voiceRealtimeConfigured,
      voiceLocales: listPublicVoiceLocales(
        sanitizeEnabledVoiceLocales(runtimeOwnerPolicy.chatVoiceLocalesEnabled)
      ),
      voiceLocaleDefault: sanitizeVoiceLocaleDefault(
        runtimeOwnerPolicy.chatVoiceLocaleDefault,
        sanitizeEnabledVoiceLocales(runtimeOwnerPolicy.chatVoiceLocalesEnabled)
      ),
      limits: {
        maxQuestionsPerVisitor: runtimeOwnerPolicy.chatMaxQuestionsPerVisitor,
        maxLlmPerVisitor: runtimeOwnerPolicy.chatMaxLlmPerVisitor,
        maxLiveSessionsPerVisitor: runtimeOwnerPolicy.chatMaxLiveSessionsPerVisitor,
        maxVoiceTurnsPerVisitor: runtimeOwnerPolicy.chatMaxVoiceTurnsPerVisitor,
        rateWindowHours: runtimeOwnerPolicy.chatRateWindowHours,
      },
      suggestions: runtimeOwnerPolicy.chatShowSuggestions ? listChatSuggestions() : [],
      offerLiveAgent: runtimeOwnerPolicy.chatOfferLiveAgent,
    });
  });

  app.post('/api/chat/ask', async (req: Request, res: Response) => {
    try {
      if (!req.is('application/json')) {
        res.status(415).json({ error: 'Content-Type must be application/json.' });
        return;
      }
      if (rejectDisallowedOrigin(req, res)) return;
      if (!runtimeOwnerPolicy.enablePortfolioChat || runtimeOwnerPolicy.incidentMode) {
        res.status(503).json({ error: 'Portfolio chat is temporarily unavailable.' });
        return;
      }
      const clientIp = extractClientIp(req);
      if (
        await enforceRateLimit(res, 'chat', clientIp, {
          maxRequests: 40,
          error: 'Too many chat questions from this connection. Please wait a few minutes.',
        })
      ) {
        return;
      }
      const raw = (req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {}) as {
        question?: unknown;
        visitorId?: unknown;
        sessionId?: unknown;
        receipt?: unknown;
        locale?: unknown;
        turnstileToken?: unknown;
      };
      const question = typeof raw.question === 'string' ? raw.question.trim() : '';
      const visitorId = typeof raw.visitorId === 'string' ? raw.visitorId.trim() : '';
      const sessionId = typeof raw.sessionId === 'string' ? raw.sessionId.trim() : '';
      const receipt = extractChatReceipt(req, raw.receipt);
      const localeId = resolveRuntimeVoiceLocale(raw.locale);
      const replyInstruction = voiceLocaleReplyInstruction(localeId);
      if (question.length < 3) {
        res.status(400).json({ error: 'Please enter a question (at least 3 characters).' });
        return;
      }

      let sessionEmail = '';
      if (sessionId && receipt) {
        const auth = verifyChatSessionReceipt(receipt, sessionId);
        if (!auth.ok) {
          res.status(401).json(chatSessionAuthError(auth));
          return;
        }
        const session = await getChatSessionAsync(sessionId);
        if (!session || session.visitorEmail !== auth.email || session.status === 'closed') {
          res.status(404).json({ error: 'Chat session not found or closed.' });
          return;
        }
        sessionEmail = auth.email;
      }

      if (
        shouldChallengeAnonymousChatWithTurnstile(sessionEmail, Boolean(TURNSTILE_SECRET)) &&
        (await rejectFailedTurnstile(req, res, raw))
      ) {
        return;
      }

      // Never trust client visitorId as a quota boundary — IP for anonymous, email after OTP.
      const visitorKey = buildVisitorKey({
        ipAddress: clientIp,
        email: sessionEmail || undefined,
      });
      void visitorId; // retained for future analytics only
      const limitPolicy = chatLimitPolicyFromRuntime(runtimeOwnerPolicy);
      const questionLimit = await consumeChatLimitAsync(visitorKey, 'question', limitPolicy);
      if (!questionLimit.allowed) {
        void emitOwnerAlert({
          eventType: 'chat_limit',
          title: 'Visitor chat question limit reached',
          detail: `A visitor hit the per-window chat question cap (${runtimeOwnerPolicy.chatMaxQuestionsPerVisitor}).`,
          dedupeKey: `chatlimit:${visitorKey}:${Math.floor(Date.now() / 3_600_000)}`,
        });
        res.status(429).json({
          error: questionLimit.reason,
          remaining: questionLimit.remaining,
          resetAtMs: questionLimit.resetAtMs,
        });
        return;
      }

      bumpBotQuestion();
      bumpMetric('chatQuestions');

      const wantLlm =
        runtimeOwnerPolicy.enableChatLlm &&
        aiProviders.llm.isConfigured() &&
        runtimeOwnerPolicy.chatMaxLlmPerVisitor > 0;
      const preferLlm = voiceLocaleNeedsTranslation(localeId);
      let provider: 'grok' | 'claude' | 'grounded' = 'grounded';
      const llmAllowed =
        wantLlm && (await checkChatLimitAsync(visitorKey, 'llm', limitPolicy)).allowed;
      let answer = await answerPortfolioQuestionSmart(
        question,
        llmAllowed ? aiProviders.llm : undefined
      );
      const retrievalMode = answer.retrieval || 'keyword';
      const retrievalChars = (answer.retrievalContext || '').length;
      if (retrievalChars > 40 || retrievalMode === 'vector' || retrievalMode === 'hybrid') {
        bumpMetric('chatRagHits');
      } else {
        bumpMetric('chatRagMisses');
      }

      if (wantLlm && (preferLlm || !shouldSkipGrokEnrichment(question, answer))) {
        const llmCheck = await checkChatLimitAsync(visitorKey, 'llm', limitPolicy);
        if (llmCheck.allowed) {
          const enriched = await enrichAnswerWithGrokLlm(question, {
            llm: aiProviders.llm,
            grounded: answer,
            replyInstruction,
          });
          answer = {
            ...enriched.answer,
            followUps: enriched.answer.followUps?.length
              ? enriched.answer.followUps
              : answer.followUps,
            retrieval: answer.retrieval,
            retrievalContext: answer.retrievalContext,
          };
          provider = enriched.provider;
          // Only spend LLM quota when a provider actually returned an enriched answer.
          if (enriched.provider !== 'grounded') {
            await consumeChatLimitAsync(visitorKey, 'llm', limitPolicy);
            bumpLlmCall(true);
            bumpMetric('chatLlmEnrichments');
          } else {
            bumpLlmCall(false);
          }
        }
      }

      if (!runtimeOwnerPolicy.chatOfferLiveAgent) {
        answer = { ...answer, offerLiveAgent: false };
      }

      if (sessionId && sessionEmail) {
        await setChatSessionLocaleAsync(sessionId, localeId);
        appendChatMessage(sessionId, 'visitor', question);
        appendChatMessage(sessionId, 'bot', answer.answer);
      }

      const llmRemaining = (await checkChatLimitAsync(visitorKey, 'llm', limitPolicy)).remaining;
      const session = sessionId ? await getChatSessionAsync(sessionId) : null;

      structuredLog('info', 'chat_answer', {
        requestId: req.requestId,
        retrievalMode,
        retrievalChars,
        provider,
        questionChars: question.length,
      });

      res.status(200).json({
        ok: true,
        ...answer,
        provider,
        ownerOnline: isOwnerOnline(),
        remaining: {
          questions: questionLimit.remaining,
          llm: llmRemaining,
        },
        limits: {
          maxQuestionsPerVisitor: runtimeOwnerPolicy.chatMaxQuestionsPerVisitor,
          maxLlmPerVisitor: runtimeOwnerPolicy.chatMaxLlmPerVisitor,
          rateWindowHours: runtimeOwnerPolicy.chatRateWindowHours,
        },
        resetAtMs: questionLimit.resetAtMs,
        session: session ? publicSessionView(session, { threadOnly: true }) : undefined,
      });
    } catch {
      res.status(500).json({ error: 'Unable to answer right now. Please try again.' });
    }
  });


  app.post('/api/role-fit', async (req: Request, res: Response) => {
    try {
      if (!req.is('application/json')) {
        res.status(415).json({ error: 'Content-Type must be application/json.' });
        return;
      }
      if (rejectDisallowedOrigin(req, res)) return;
      if (!isRoleFitAvailable()) {
        res.status(503).json({ error: ROLE_FIT_UNAVAILABLE_MESSAGE });
        return;
      }
      const clientIp = extractClientIp(req);
      if (
        await enforceRateLimit(res, 'chat', `rolefit:${clientIp}`, {
          maxRequests: 8,
          error: 'Too many role-fit checks from this connection. Please try again later.',
        })
      ) {
        return;
      }
      const raw = (req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {}) as {
        jobDescription?: unknown;
        locale?: unknown;
        turnstileToken?: unknown;
        sessionReceipt?: unknown;
      };
      if (otpRequiredFor('rolefit')) {
        const token = raw.sessionReceipt;
        const receipt =
          typeof token === 'string' && token.length <= 4096 ? verifySessionReceipt(token, OTP_SECRET) : null;
        const access = receipt
          ? evaluateAccessRules(runtimeOwnerPolicy.rules, { email: receipt.email, ipAddress: clientIp })
          : null;
        if (
          !roleFitReceiptAccepted(receipt, {
            blocked: access?.blocked === true,
            allowlisted: access?.allowlisted === true,
            canSendCodes: isDirectEmailTransportConfigured(),
          })
        ) {
          res.status(401).json({ error: 'Please verify your email to check a role.', code: SESSION_EXPIRED_CODE });
          return;
        }
      }
      const jobDescription = normalizeJobDescription(raw.jobDescription);
      if (jobDescription.length < ROLE_FIT_LIMITS.minChars) {
        res.status(400).json({
          error: `Paste the job description (at least ${ROLE_FIT_LIMITS.minChars} characters).`,
        });
        return;
      }
      if (TURNSTILE_SECRET && (await rejectFailedTurnstile(req, res, raw))) return;

      const chunks = listKnowledgeChunks();
      let report = groundedRoleFit(jobDescription, chunks);
      if (runtimeOwnerPolicy.enableChatLlm && aiProviders.llm.isConfigured()) {
        const localeId = resolveRuntimeVoiceLocale(raw.locale);
        const step = await aiProviders.llm.completeText('visitorChat', {
          system: roleFitSystemPrompt(voiceLocaleReplyInstruction(localeId)),
          user: roleFitUserPrompt(jobDescription, rankChunks(jobDescription, chunks)),
          maxTokens: 1400,
        });
        const fromModel = step.ok ? parseRoleFitReply(step.message.content) : null;
        if (fromModel) report = fromModel;
        bumpLlmCall(Boolean(fromModel));
      }

      await ensureSiteTelemetryHydrated();
      siteTelemetry = {
        ...siteTelemetry,
        engagement: { ...siteTelemetry.engagement, roleFitRuns: siteTelemetry.engagement.roleFitRuns + 1 },
        updatedAtIso: new Date().toISOString(),
      };
      scheduleSiteTelemetryFlush();
      structuredLog('info', 'role_fit', {
        requestId: req.requestId,
        provider: report.provider,
        requirements: report.requirements.length,
        score: report.score,
        jdChars: jobDescription.length,
      });
      res.status(200).json({ ok: true, ...report });
    } catch {
      res.status(500).json({ error: 'Unable to check the role right now. Please try again.' });
    }
  });

  app.post('/api/chat/voice/turn', async (req: Request, res: Response) => {
    try {
      if (rejectDisallowedOrigin(req, res)) return;
      if (!runtimeOwnerPolicy.enablePortfolioChat || runtimeOwnerPolicy.incidentMode) {
        res.status(503).json({ error: 'Portfolio chat is temporarily unavailable.' });
        return;
      }
      if (!runtimeOwnerPolicy.enableVoiceAgent || !isVoiceSttConfigured()) {
        res.status(503).json({ error: 'Voice agent is temporarily unavailable.' });
        return;
      }

      const clientIp = extractClientIp(req);
      if (
        await enforceRateLimit(res, 'chat', `voice:${clientIp}`, {
          maxRequests: 20,
          error: 'Too many voice turns from this connection. Please wait a few minutes.',
        })
      ) {
        return;
      }

      let parsed;
      try {
        parsed = await parseMultipartAudio(req, { maxBytes: VOICE_AUDIO_MAX_BYTES });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Invalid audio upload.';
        res.status(400).json({ error: message });
        return;
      }

      const sessionId =
        typeof parsed.fields.sessionId === 'string' ? parsed.fields.sessionId.trim() : '';
      const receipt = extractChatReceipt(req, parsed.fields.receipt);
      const localeId = resolveRuntimeVoiceLocale(parsed.fields.locale);
      const locale = getVoiceLocale(localeId);
      const replyInstruction = voiceLocaleReplyInstruction(localeId);
      void parsed.fields.visitorId;

      let sessionEmail = '';
      if (sessionId && receipt) {
        const auth = verifyChatSessionReceipt(receipt, sessionId);
        if (!auth.ok) {
          res.status(401).json(chatSessionAuthError(auth));
          return;
        }
        const session = await getChatSessionAsync(sessionId);
        if (!session || session.visitorEmail !== auth.email || session.status === 'closed') {
          res.status(404).json({ error: 'Chat session not found or closed.' });
          return;
        }
        sessionEmail = auth.email;
      }

      if (
        shouldChallengeAnonymousChatWithTurnstile(sessionEmail, Boolean(TURNSTILE_SECRET)) &&
        (await rejectFailedTurnstile(req, res, {
          turnstileToken: parsed.fields.turnstileToken,
        }))
      ) {
        return;
      }

      const visitorKey = buildVisitorKey({
        ipAddress: clientIp,
        email: sessionEmail || undefined,
      });
      const limitPolicy = chatLimitPolicyFromRuntime(runtimeOwnerPolicy);

      const voiceLimit = await consumeChatLimitAsync(visitorKey, 'voice', limitPolicy);
      if (!voiceLimit.allowed) {
        void emitOwnerAlert({
          eventType: 'chat_limit',
          title: 'Visitor voice turn limit reached',
          detail: `A visitor hit the per-window voice turn cap (${runtimeOwnerPolicy.chatMaxVoiceTurnsPerVisitor}).`,
          dedupeKey: `voiceLimit:${visitorKey}:${Math.floor(Date.now() / 3_600_000)}`,
        });
        res.status(429).json({
          error: voiceLimit.reason,
          remaining: voiceLimit.remaining,
          resetAtMs: voiceLimit.resetAtMs,
        });
        return;
      }

      const questionLimit = await consumeChatLimitAsync(visitorKey, 'question', limitPolicy);
      if (!questionLimit.allowed) {
        void emitOwnerAlert({
          eventType: 'chat_limit',
          title: 'Visitor chat question limit reached',
          detail: `A visitor hit the per-window chat question cap (${runtimeOwnerPolicy.chatMaxQuestionsPerVisitor}).`,
          dedupeKey: `chatlimit:${visitorKey}:${Math.floor(Date.now() / 3_600_000)}`,
        });
        res.status(429).json({
          error: questionLimit.reason,
          remaining: questionLimit.remaining,
          resetAtMs: questionLimit.resetAtMs,
        });
        return;
      }

      bumpBotQuestion();
      bumpVoiceTurn();
      bumpMetric('chatQuestions');
      bumpMetric('voiceTurns');

      const wantLlm =
        runtimeOwnerPolicy.enableChatLlm &&
        aiProviders.llm.isConfigured() &&
        runtimeOwnerPolicy.chatMaxLlmPerVisitor > 0;

      let llmAllowed = false;
      if (wantLlm) {
        const llmCheck = await checkChatLimitAsync(visitorKey, 'llm', limitPolicy);
        llmAllowed = llmCheck.allowed;
      }

      const turn = await runVoiceTurn({
        audio: parsed.buffer,
        mimeType: parsed.mimeType,
        filename: parsed.filename,
        enableLlm: llmAllowed,
        llm: aiProviders.llm,
        grokApiKey: process.env.GROK_API_KEY || '',
        offerLiveAgent: runtimeOwnerPolicy.chatOfferLiveAgent,
        enableCloudTts: isVoiceTtsConfigured(),
        preferLlm: voiceLocaleNeedsTranslation(localeId),
        replyInstruction,
        stt: {
          ...(runtimeOwnerPolicy.voiceSttModel
            ? { modelId: runtimeOwnerPolicy.voiceSttModel }
            : {}),
          language: locale.sttLanguage,
        },
        tts: {
          ...(runtimeOwnerPolicy.voiceTtsVoiceId
            ? { voiceId: runtimeOwnerPolicy.voiceTtsVoiceId }
            : {}),
          language: locale.ttsLanguage,
        },
      });

      if (!turn.ok || !turn.answer || !turn.transcript) {
        res.status(400).json({
          error: turn.error || 'Unable to process voice turn.',
          transcript: turn.transcript,
        });
        return;
      }

      if (turn.llmUsed) {
        await consumeChatLimitAsync(visitorKey, 'llm', limitPolicy);
        bumpLlmCall(true);
      } else if (llmAllowed) {
        bumpLlmCall(false);
      }

      if (sessionId && sessionEmail) {
        await setChatSessionLocaleAsync(sessionId, localeId);
        await appendChatMessageAsync(sessionId, 'visitor', turn.transcript, {
          channel: 'ptt',
        });
        await appendChatMessageAsync(sessionId, 'bot', turn.answer.answer, {
          channel: 'ptt',
        });
      }

      const llmRemaining = (await checkChatLimitAsync(visitorKey, 'llm', limitPolicy)).remaining;
      const voiceRemaining = (await checkChatLimitAsync(visitorKey, 'voice', limitPolicy)).remaining;
      const session = sessionId ? await getChatSessionAsync(sessionId) : null;

      res.status(200).json({
        ok: true,
        transcript: turn.transcript,
        ...turn.answer,
        provider: turn.provider || 'grounded',
        ttsProvider: turn.ttsProvider || 'none',
        audioBase64: turn.audioBase64,
        audioMimeType: turn.audioMimeType,
        ownerOnline: isOwnerOnline(),
        remaining: {
          questions: questionLimit.remaining,
          llm: llmRemaining,
          voice: voiceRemaining,
        },
        limits: {
          maxQuestionsPerVisitor: runtimeOwnerPolicy.chatMaxQuestionsPerVisitor,
          maxLlmPerVisitor: runtimeOwnerPolicy.chatMaxLlmPerVisitor,
          maxVoiceTurnsPerVisitor: runtimeOwnerPolicy.chatMaxVoiceTurnsPerVisitor,
          rateWindowHours: runtimeOwnerPolicy.chatRateWindowHours,
        },
        resetAtMs: questionLimit.resetAtMs,
        session: session ? publicSessionView(session, { threadOnly: true }) : undefined,
      });
    } catch {
      res.status(500).json({ error: 'Unable to process voice turn right now. Please try again.' });
    }
  });

  /** Mint short-lived Grok Voice 3.0 client secret for browser speech-to-speech. */
  app.post('/api/chat/voice/realtime-session', async (req: Request, res: Response) => {
    try {
      if (!req.is('application/json')) {
        res.status(415).json({ error: 'Content-Type must be application/json.' });
        return;
      }
      if (rejectDisallowedOrigin(req, res)) return;
      if (
        !runtimeOwnerPolicy.enablePortfolioChat ||
        !runtimeOwnerPolicy.enableVoiceRealtime ||
        runtimeOwnerPolicy.incidentMode ||
        !isVoiceRealtimeConfigured()
      ) {
        res.status(503).json({ error: 'Live speech-to-speech is temporarily unavailable.' });
        return;
      }

      const clientIp = extractClientIp(req);
      if (
        await enforceRateLimit(res, 'chat', `voice-rt:${clientIp}`, {
          maxRequests: 20,
          error: 'Too many live voice sessions from this connection. Please wait a few minutes.',
        })
      ) {
        return;
      }

      const raw = (req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {}) as {
        visitorId?: unknown;
        sessionId?: unknown;
        receipt?: unknown;
        locale?: unknown;
      };
      const visitorId = typeof raw.visitorId === 'string' ? raw.visitorId.trim().slice(0, 80) : '';
      const sessionId = typeof raw.sessionId === 'string' ? raw.sessionId.trim() : '';
      const receipt = extractChatReceipt(req, raw.receipt);
      const localeId = resolveRuntimeVoiceLocale(raw.locale);
      const replyInstruction = voiceLocaleReplyInstruction(localeId);

      let sessionEmail = '';
      if (sessionId && receipt) {
        const auth = verifyChatSessionReceipt(receipt, sessionId);
        if (!auth.ok) {
          res.status(401).json(chatSessionAuthError(auth));
          return;
        }
        const session = await getChatSessionAsync(sessionId);
        if (!session || session.visitorEmail !== auth.email || session.status === 'closed') {
          res.status(404).json({ error: 'Chat session not found or closed.' });
          return;
        }
        sessionEmail = auth.email;
        await setChatSessionLocaleAsync(sessionId, localeId);
      }

      if (!requiresVerifiedChatSession(sessionEmail)) {
        res.status(401).json(missingVerifiedChatSessionError());
        return;
      }

      const visitorKey = buildVisitorKey({
        ipAddress: clientIp,
        email: sessionEmail || undefined,
        visitorId: visitorId || undefined,
      });
      const limitPolicy = chatLimitPolicyFromRuntime(runtimeOwnerPolicy);

      const minutesCheck = await checkChatLimitAsync(
        visitorKey,
        'voiceRealtimeMinute',
        limitPolicy
      );
      const sessionMinutes = planVoiceRealtimeSessionMinutes(
        minutesCheck.remaining,
        limitPolicy
      );
      if (!minutesCheck.allowed || sessionMinutes < 1) {
        res.status(429).json({
          error:
            minutesCheck.reason ||
            'Per-visitor live speech-to-speech minutes limit reached for this window.',
          remaining: { voiceRealtimeMinutes: minutesCheck.remaining },
          resetAtMs: minutesCheck.resetAtMs,
        });
        return;
      }

      const sessionLimit = await consumeChatLimitAsync(
        visitorKey,
        'voiceRealtimeSession',
        limitPolicy
      );
      if (!sessionLimit.allowed) {
        res.status(429).json({
          error: sessionLimit.reason,
          remaining: { voiceRealtimeSessions: sessionLimit.remaining },
          resetAtMs: sessionLimit.resetAtMs,
        });
        return;
      }

      const minutesLimit = await consumeChatLimitAsync(
        visitorKey,
        'voiceRealtimeMinute',
        limitPolicy,
        Date.now(),
        sessionMinutes
      );
      if (!minutesLimit.allowed) {
        res.status(429).json({
          error: minutesLimit.reason,
          remaining: { voiceRealtimeMinutes: minutesLimit.remaining },
          resetAtMs: minutesLimit.resetAtMs,
        });
        return;
      }

      const minted = await mintGrokRealtimeClientSecret({
        model: runtimeOwnerPolicy.voiceRealtimeModel || undefined,
        voice: runtimeOwnerPolicy.voiceTtsVoiceId || undefined,
        expiresSeconds: sessionMinutes * 60,
        replyInstruction,
      });
      if (!minted.ok || !minted.token) {
        res.status(502).json({ error: minted.error || 'Unable to start live voice session.' });
        return;
      }

      bumpVoiceRealtimeSession(sessionMinutes);
      bumpMetric('voiceRealtimeSessions');
      structuredLog('info', 'voice_realtime_session', {
        requestId: req.requestId,
        sessionMinutes,
      });

      if (sessionId && sessionEmail) {
        appendChatSystemNotice(
          sessionId,
          `Live speech-to-speech started (${sessionMinutes} min window).`,
          { channel: 's2s' }
        );
      }

      res.status(200).json({
        ok: true,
        token: minted.token,
        expiresAt: minted.expiresAt,
        expiresInSeconds: sessionMinutes * 60,
        sessionMinutes,
        model: minted.model,
        voice: minted.voice,
        instructions: minted.instructions,
        tools: minted.tools,
        wsUrl: minted.wsUrl,
        remaining: {
          voiceRealtimeSessions: sessionLimit.remaining,
          voiceRealtimeMinutes: minutesLimit.remaining,
        },
      });
    } catch {
      res.status(500).json({ error: 'Unable to start live voice session right now.' });
    }
  });

  /**
   * Persist Live S2S captions into the chat session for Owner Console.
   * Auth: verified chat receipt. Roles limited to visitor/bot (no owner spoof).
   */
  app.post('/api/chat/voice/realtime-log', async (req: Request, res: Response) => {
    try {
      if (!req.is('application/json')) {
        res.status(415).json({ error: 'Content-Type must be application/json.' });
        return;
      }
      if (rejectDisallowedOrigin(req, res)) return;
      if (
        !runtimeOwnerPolicy.enablePortfolioChat ||
        !runtimeOwnerPolicy.enableVoiceRealtime ||
        runtimeOwnerPolicy.incidentMode
      ) {
        res.status(503).json({ error: 'Live speech-to-speech is temporarily unavailable.' });
        return;
      }

      const clientIp = extractClientIp(req);
      if (
        await enforceRateLimit(res, 'chat', `voice-rt-log:${clientIp}`, {
          maxRequests: 90,
          error: 'Too many live voice transcript writes. Please wait a moment.',
        })
      ) {
        return;
      }

      const raw = (req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {}) as {
        sessionId?: unknown;
        receipt?: unknown;
        role?: unknown;
        text?: unknown;
      };
      const sessionId = typeof raw.sessionId === 'string' ? raw.sessionId.trim() : '';
      const receipt = extractChatReceipt(req, raw.receipt);
      const roleRaw = typeof raw.role === 'string' ? raw.role.trim().toLowerCase() : '';
      const role = roleRaw === 'visitor' || roleRaw === 'assistant' || roleRaw === 'bot' ? roleRaw : '';
      const text = typeof raw.text === 'string' ? raw.text.trim().slice(0, 2000) : '';
      if (!sessionId || !receipt) {
        res.status(401).json(missingVerifiedChatSessionError());
        return;
      }
      if (!role || text.length < 1) {
        res.status(400).json({ error: 'role (visitor|bot) and text are required.' });
        return;
      }

      const auth = verifyChatSessionReceipt(receipt, sessionId);
      if (!auth.ok) {
        res.status(401).json(chatSessionAuthError(auth));
        return;
      }
      const session = await getChatSessionAsync(sessionId);
      if (!session || session.visitorEmail !== auth.email || session.status === 'closed') {
        res.status(404).json({ error: 'Chat session not found or closed.' });
        return;
      }

      const messageRole = role === 'visitor' ? 'visitor' : 'bot';
      const updated = await appendChatMessageAsync(sessionId, messageRole, text, {
        channel: 's2s',
      });
      if (!updated) {
        res.status(404).json({ error: 'Chat session not found or closed.' });
        return;
      }

      bumpMetric('voiceRealtimeTranscripts');
      structuredLog('info', 'voice_realtime_transcript', {
        requestId: req.requestId,
        role: messageRole,
        chars: text.length,
      });

      res.status(200).json({
        ok: true,
        session: publicSessionView(updated, { threadOnly: true }),
      });
    } catch {
      res.status(500).json({ error: 'Unable to record live voice transcript right now.' });
    }
  });

  /** Tool callback for Grok Voice 3.0 portfolio_answer function calls. */
  app.post('/api/chat/voice/realtime-tool', async (req: Request, res: Response) => {
    try {
      if (!req.is('application/json')) {
        res.status(415).json({ error: 'Content-Type must be application/json.' });
        return;
      }
      if (rejectDisallowedOrigin(req, res)) return;
      if (
        !runtimeOwnerPolicy.enablePortfolioChat ||
        !runtimeOwnerPolicy.enableVoiceRealtime ||
        runtimeOwnerPolicy.incidentMode
      ) {
        res.status(503).json({ error: 'Live speech-to-speech is temporarily unavailable.' });
        return;
      }

      const raw = (req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {}) as {
        question?: unknown;
        sessionId?: unknown;
        receipt?: unknown;
      };
      const question = typeof raw.question === 'string' ? raw.question.trim().slice(0, 500) : '';
      if (question.length < 2) {
        res.status(400).json({ error: 'question is required.' });
        return;
      }

      const sessionId = typeof raw.sessionId === 'string' ? raw.sessionId.trim() : '';
      const receipt = extractChatReceipt(req, raw.receipt);
      let sessionEmail = '';
      if (sessionId && receipt) {
        const auth = verifyChatSessionReceipt(receipt, sessionId);
        if (!auth.ok) {
          res.status(401).json(chatSessionAuthError(auth));
          return;
        }
        const session = await getChatSessionAsync(sessionId);
        if (!session || session.visitorEmail !== auth.email || session.status === 'closed') {
          res.status(404).json({ error: 'Chat session not found or closed.' });
          return;
        }
        sessionEmail = auth.email;
      } else if (sessionId) {
        res.status(401).json(missingVerifiedChatSessionError());
        return;
      }

      const answer = await answerPortfolioQuestionSmart(
        question,
        runtimeOwnerPolicy.enableChatLlm ? aiProviders.llm : undefined
      );
      if (sessionId && sessionEmail) {
        // Backup if spoken captions are delayed; dedupe/coalesce merges with live captions.
        await appendChatMessageAsync(sessionId, 'visitor', question, { channel: 's2s' });
        await appendChatMessageAsync(sessionId, 'bot', answer.answer, { channel: 's2s' });
        bumpMetric('voiceRealtimeTranscripts');
      }
      res.status(200).json({
        ok: true,
        answer: answer.answer,
        sources: answer.sources,
        confidence: answer.confidence,
      });
    } catch {
      res.status(500).json({ error: 'Unable to resolve portfolio tool call.' });
    }
  });

  app.post('/api/chat/live/start', async (req: Request, res: Response) => {
    try {
      if (!req.is('application/json')) {
        res.status(415).json({ error: 'Content-Type must be application/json.' });
        return;
      }
      if (rejectDisallowedOrigin(req, res)) return;
      if (
        !runtimeOwnerPolicy.enablePortfolioChat ||
        !runtimeOwnerPolicy.enableLiveChat ||
        runtimeOwnerPolicy.incidentMode
      ) {
        res.status(503).json({ error: 'Live chat is temporarily unavailable.' });
        return;
      }
      const requireChatOtp = otpRequiredFor('chat');
      if (requireChatOtp && !isDirectEmailTransportConfigured()) {
        res.status(503).json({
          error: 'Live chat verification is temporarily unavailable. Please use the contact form instead.',
        });
        return;
      }
      const clientIp = extractClientIp(req);
      if (
        await enforceRateLimit(res, 'chat', `live:${clientIp}`, {
          maxRequests: 12,
          error: 'Too many live-chat requests. Please wait a few minutes.',
        })
      ) {
        return;
      }

      const raw = (req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {}) as {
        name?: unknown;
        email?: unknown;
        company?: unknown;
        interest?: unknown;
        openingMessage?: unknown;
        website?: unknown;
        turnstileToken?: unknown;
        theme?: unknown;
        accent?: unknown;
        locale?: unknown;
      };
      if (isHoneypotTriggered(raw.website)) {
        res.status(200).json({
          ok: true,
          status: 'otp_required',
          challengeId: 'filtered',
          challengeToken: 'filtered',
          maskedEmail: 'hidden@example.com',
        });
        return;
      }
      if (await rejectFailedTurnstile(req, res, raw)) return;

      const name = typeof raw.name === 'string' ? sanitizeHeaderValue(raw.name).slice(0, 120) : '';
      const email = typeof raw.email === 'string' ? sanitizeHeaderValue(raw.email).slice(0, 254) : '';
      const company =
        typeof raw.company === 'string' ? sanitizeHeaderValue(raw.company).slice(0, 120) : '';
      const interest =
        typeof raw.interest === 'string' ? sanitizeHeaderValue(raw.interest).slice(0, 160) : '';
      const openingMessage =
        typeof raw.openingMessage === 'string' ? raw.openingMessage.trim().slice(0, 2000) : '';
      const theme = parseEmailTheme(raw.theme);
      const accent = parseEmailAccent(raw.accent);

      if (!name || name.length < 2) {
        res.status(400).json({ error: 'Please enter your name.' });
        return;
      }
      if (!isValidEmailAddress(email)) {
        res.status(400).json({
          error: requireChatOtp
            ? 'Please provide a valid email address for OTP verification.'
            : 'Please provide a valid email address.',
        });
        return;
      }
      const mxCheck = await verifyEmailMxRecord(email);
      if (!mxCheck.ok) {
        res.status(400).json({ error: mxCheck.reason || 'Please provide a valid, active email domain.' });
        return;
      }

      const accessCheck = evaluateAccessRules(runtimeOwnerPolicy.rules, {
        email,
        ipAddress: clientIp,
      });
      if (accessCheck.blocked) {
        res.status(403).json({ error: 'This email or network address is restricted from live chat.' });
        return;
      }

      const liveVisitorKey = buildVisitorKey({ ipAddress: clientIp, email });
      const liveLimit = await checkChatLimitAsync(
        liveVisitorKey,
        'live',
        chatLimitPolicyFromRuntime(runtimeOwnerPolicy)
      );
      if (!liveLimit.allowed) {
        res.status(429).json({
          error: liveLimit.reason,
          remaining: liveLimit.remaining,
          resetAtMs: liveLimit.resetAtMs,
        });
        return;
      }

      bumpLiveRequest();
      const userAgent =
        typeof req.headers['user-agent'] === 'string'
          ? sanitizeHeaderValue(req.headers['user-agent']).slice(0, 220)
          : 'Unknown';

      if (!requireChatOtp) {
        const consumed = await consumeChatLimitAsync(
          liveVisitorKey,
          'live',
          chatLimitPolicyFromRuntime(runtimeOwnerPolicy)
        );
        if (!consumed.allowed) {
          res.status(429).json({
            error: consumed.reason,
            remaining: consumed.remaining,
            resetAtMs: consumed.resetAtMs,
          });
          return;
        }
        bumpMetric('chatLiveStarts');
        await ensureChatCacheHydrated().catch(() => false);
        const session = createChatSession({
          visitorName: name,
          visitorEmail: email.toLowerCase(),
          ipAddress: clientIp,
          userAgent,
          openingMessage,
          company,
          interest,
        });
        await flushChatCacheDurable().catch(() => undefined);
        const sessionReceipt = signChatSessionReceipt(session.sessionId, email.toLowerCase());
        void emitOwnerAlert({
          eventType: 'live_chat',
          title: `New chat from ${name} (OTP bypassed)`,
          detail: `${email}${company ? ` · ${company}` : ''}${
            interest ? ` · ${interest}` : ''
          } · session ${session.sessionId} · owner ${isOwnerOnline() ? 'online' : 'offline/queued'}`,
          dedupeKey: `live:${session.sessionId}`,
          theme,
          accent,
        });
        res.status(200).json({
          ok: true,
          status: 'live',
          sessionReceipt,
          session: publicSessionView(session, { threadOnly: true }),
          ownerOnline: isOwnerOnline(),
          suggestions: runtimeOwnerPolicy.chatShowSuggestions ? listChatSuggestions() : [],
          remaining: { live: consumed.remaining },
          resetAtMs: consumed.resetAtMs,
        });
        return;
      }

      const otpKey = `chat:${email.toLowerCase()}`;
      if (
        await enforceRateLimit(res, 'otp-email', otpKey, {
          maxRequests: 5,
          error: 'Too many verification codes sent to this email. Please wait a few minutes.',
        })
      ) {
        return;
      }

      const challenge = await createOtpChallengeAsync(
        chatLiveOtpStore,
        {
          name,
          email: email.toLowerCase(),
          company,
          interest,
          openingMessage,
          theme,
          accent,
          userAgent,
          ipAddress: clientIp,
        },
        OTP_SECRET
      );
      bumpMetric('otpIssued');
      await sendVisitorOtpEmail({
        email,
        name,
        code: challenge.code,
        theme,
        accent,
        locale: parseEmailLocale(raw.locale),
        purpose: 'chat',
      });
      res.status(200).json({
        ok: true,
        status: 'otp_required',
        challengeId: challenge.challengeId,
        challengeToken: challenge.challengeToken,
        maskedEmail: maskEmailAddress(email),
        expiresInMinutes: 10,
        ownerOnline: isOwnerOnline(),
        message: `Verification code sent to ${maskEmailAddress(email)}.`,
      });
    } catch (error) {
      void captureException(error, { route: '/api/chat/live/start' });
      console.error('Chat live start error:', error instanceof Error ? error.message : error);
      res.status(500).json({ error: 'Unable to start live chat verification right now.' });
    }
  });

  app.post('/api/chat/live/verify', async (req: Request, res: Response) => {
    try {
      if (!req.is('application/json')) {
        res.status(415).json({ error: 'Content-Type must be application/json.' });
        return;
      }
      if (rejectDisallowedOrigin(req, res)) return;
      const clientIp = extractClientIp(req);
      if (
        await enforceRateLimit(res, 'chat', `verify:${clientIp}`, {
          maxRequests: 20,
          error: 'Too many verification attempts. Please wait a few minutes.',
        })
      ) {
        return;
      }

      const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)
        ? req.body
        : {}) as { challengeId?: unknown; challengeToken?: unknown; code?: unknown };
      const challengeId = typeof body.challengeId === 'string' ? body.challengeId.trim() : '';
      const challengeToken = typeof body.challengeToken === 'string' ? body.challengeToken.trim() : '';
      const code = typeof body.code === 'string' ? body.code.trim() : '';
      if (!challengeId || !challengeToken || !/^\d{6}$/.test(code.replace(/\s+/g, ''))) {
        res.status(400).json({ error: 'Please enter the valid 6-digit verification code.' });
        return;
      }

      const verified = await verifyOtpChallengeAsync(
        chatLiveOtpStore,
        { challengeId, challengeToken, code },
        OTP_SECRET
      );
      if (!verified.ok) {
        res.status(400).json({ error: verified.error });
        return;
      }

      const p = verified.payload;
      const liveVisitorKey = buildVisitorKey({
        ipAddress: p.ipAddress || clientIp,
        email: p.email,
      });
      const liveLimit = await consumeChatLimitAsync(
        liveVisitorKey,
        'live',
        chatLimitPolicyFromRuntime(runtimeOwnerPolicy)
      );
      if (!liveLimit.allowed) {
        res.status(429).json({
          error: liveLimit.reason,
          remaining: liveLimit.remaining,
          resetAtMs: liveLimit.resetAtMs,
        });
        return;
      }

      bumpMetric('otpVerified');
      bumpMetric('chatLiveStarts');
      await ensureChatCacheHydrated().catch(() => false);
      const session = createChatSession({
        visitorName: p.name,
        visitorEmail: p.email,
        ipAddress: p.ipAddress || clientIp,
        userAgent: p.userAgent,
        openingMessage: p.openingMessage,
        company: p.company,
        interest: p.interest,
      });
      await flushChatCacheDurable().catch(() => undefined);
      const sessionReceipt = signChatSessionReceipt(session.sessionId, p.email);

      void emitOwnerAlert({
        eventType: 'live_chat',
        title: `New verified chat from ${p.name}`,
        detail: `${p.email}${p.company ? ` · ${p.company}` : ''}${
          p.interest ? ` · ${p.interest}` : ''
        } · session ${session.sessionId} · owner ${isOwnerOnline() ? 'online' : 'offline/queued'}`,
        dedupeKey: `live:${session.sessionId}`,
        theme: p.theme,
        accent: p.accent,
      });

      res.status(200).json({
        ok: true,
        status: 'live',
        sessionReceipt,
        session: publicSessionView(session, { threadOnly: true }),
        ownerOnline: isOwnerOnline(),
        suggestions: runtimeOwnerPolicy.chatShowSuggestions ? listChatSuggestions() : [],
        remaining: { live: liveLimit.remaining },
        resetAtMs: liveLimit.resetAtMs,
      });
    } catch (error) {
      console.error('Chat live verify error:', error instanceof Error ? error.message : error);
      res.status(500).json({ error: 'Unable to complete live chat verification.' });
    }
  });

  function extractChatReceipt(req: Request, bodyReceipt?: unknown): string | undefined {
    return extractChatReceiptToken({
      headers: req.headers as Record<string, string | string[] | undefined>,
      bodyReceipt,
      // Never accept query receipts — they leak via access logs and Referer.
      allowQuery: false,
    });
  }

  app.get('/api/chat/live/:sessionId', async (req: Request, res: Response) => {
    const sessionId = typeof req.params.sessionId === 'string' ? req.params.sessionId : '';
    const receipt = extractChatReceipt(req);
    const auth = verifyChatSessionReceipt(receipt, sessionId);
    if (!auth.ok) {
      res.status(401).json(chatSessionAuthError(auth));
      return;
    }
    const session = await getChatSessionAsync(sessionId);
    if (!session || session.visitorEmail !== auth.email) {
      res.status(404).json({ error: 'Chat session not found.' });
      return;
    }
    res.status(200).json({
      ok: true,
      session: publicSessionView(session, { threadOnly: true }),
      ownerOnline: isOwnerOnline(),
    });
  });

  app.post('/api/chat/live/:sessionId/message', async (req: Request, res: Response) => {
    try {
      if (!req.is('application/json')) {
        res.status(415).json({ error: 'Content-Type must be application/json.' });
        return;
      }
      if (rejectDisallowedOrigin(req, res)) return;
      const sessionId = typeof req.params.sessionId === 'string' ? req.params.sessionId : '';
      const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)
        ? req.body
        : {}) as { receipt?: unknown; text?: unknown };
      const receipt = extractChatReceipt(req, body.receipt);
      const auth = verifyChatSessionReceipt(receipt, sessionId);
      if (!auth.ok) {
        res.status(401).json(chatSessionAuthError(auth));
        return;
      }
      const clientIp = extractClientIp(req);
      if (
        await enforceRateLimit(res, 'chat', `msg:${clientIp}`, {
          maxRequests: 60,
          error: 'Too many chat messages. Please slow down.',
        })
      ) {
        return;
      }
      const text = typeof body.text === 'string' ? body.text : '';
      const session = await getChatSessionAsync(sessionId);
      if (!session || session.visitorEmail !== auth.email) {
        res.status(404).json({ error: 'Chat session not found.' });
        return;
      }
      const updated = appendChatMessage(sessionId, 'visitor', text);
      if (!updated) {
        res.status(400).json({ error: 'Unable to send message (session may be closed).' });
        return;
      }
      res.status(200).json({
        ok: true,
        session: publicSessionView(updated, { threadOnly: true }),
        ownerOnline: isOwnerOnline(),
      });
    } catch {
      res.status(500).json({ error: 'Unable to send chat message.' });
    }
  });

  app.post('/api/chat/live/:sessionId/new', async (req: Request, res: Response) => {
    try {
      if (rejectDisallowedOrigin(req, res)) return;
      const sessionId = typeof req.params.sessionId === 'string' ? req.params.sessionId : '';
      const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)
        ? req.body
        : {}) as { receipt?: unknown };
      const receipt = extractChatReceipt(req, body.receipt);
      const auth = verifyChatSessionReceipt(receipt, sessionId);
      if (!auth.ok) {
        res.status(401).json(chatSessionAuthError(auth));
        return;
      }
      const clientIp = extractClientIp(req);
      if (
        await enforceRateLimit(res, 'chat', `new:${clientIp}`, {
          maxRequests: 20,
          error: 'Too many new-chat requests. Please wait a moment.',
        })
      ) {
        return;
      }
      const session = await getChatSessionAsync(sessionId);
      if (!session || session.visitorEmail !== auth.email) {
        res.status(404).json({ error: 'Chat session not found.' });
        return;
      }
      const updated = startNewChatThread(sessionId);
      if (!updated) {
        res.status(400).json({ error: 'Unable to start a new chat (session may be closed).' });
        return;
      }
      res.status(200).json({
        ok: true,
        session: publicSessionView(updated, { threadOnly: true }),
        ownerOnline: isOwnerOnline(),
        suggestions: runtimeOwnerPolicy.chatShowSuggestions ? listChatSuggestions() : [],
      });
    } catch {
      res.status(500).json({ error: 'Unable to start a new chat right now.' });
    }
  });

  app.post('/api/owner/presence', async (req: Request, res: Response) => {
    const authCheck = await verifyConsoleActorRequest(req, res, { refreshActivity: false, allowIdTokenFallback: true });
    if (!authCheck.ok) {
      res.status(401).json({ error: authCheck.error });
      return;
    }
    if (
      await enforceRateLimit(res, 'chat', `owner-presence:${authCheck.uid}`, {
        maxRequests: 120,
        error: 'Owner presence rate limit exceeded.',
      })
    ) {
      return;
    }
    const raw =
      req.body && typeof req.body === 'object' && !Array.isArray(req.body)
        ? (req.body as { online?: unknown })
        : {};
    // Default keeps heartbeat behavior; explicit online:false clears on logout.
    if (raw.online === false) {
      clearOwnerPresence();
    } else {
      touchOwnerPresence();
    }
    await ensureChatCacheHydrated().catch(() => false);
    res.status(200).json({ ok: true, ...getChatStats() });
  });

  app.get('/api/owner/chat/sessions', async (req: Request, res: Response) => {
    const authCheck = await verifyConsoleActorRequest(req, res);
    if (!authCheck.ok) {
      res.status(401).json({ error: authCheck.error });
      return;
    }
    if (
      await enforceRateLimit(res, 'chat', `owner-sessions:${authCheck.uid}`, {
        maxRequests: 120,
        error: 'Owner chat sessions rate limit exceeded.',
      })
    ) {
      return;
    }
    touchOwnerPresence();
    // Cloud Run instances start empty; rehydrate from Redis before listing.
    await ensureChatCacheHydrated().catch(() => false);
    res.status(200).json({
      ok: true,
      stats: {
        ...getChatStats(),
        usage: getChatUsageTotals(),
        policy: {
          enablePortfolioChat: runtimeOwnerPolicy.enablePortfolioChat,
          enableLiveChat: runtimeOwnerPolicy.enableLiveChat,
          enableChatLlm: runtimeOwnerPolicy.enableChatLlm,
          chatMaxQuestionsPerVisitor: runtimeOwnerPolicy.chatMaxQuestionsPerVisitor,
          chatMaxLlmPerVisitor: runtimeOwnerPolicy.chatMaxLlmPerVisitor,
          chatMaxLiveSessionsPerVisitor: runtimeOwnerPolicy.chatMaxLiveSessionsPerVisitor,
          chatRateWindowHours: runtimeOwnerPolicy.chatRateWindowHours,
          chatLlmModel: runtimeOwnerPolicy.chatLlmModel,
          chatShowSuggestions: runtimeOwnerPolicy.chatShowSuggestions,
          chatOfferLiveAgent: runtimeOwnerPolicy.chatOfferLiveAgent,
          llmConfigured: aiProviders.llm.isConfigured(),
        },
      },
      sessions: listChatSessions().map((s) => publicSessionView(s)),
    });
  });

  app.post('/api/owner/chat/reply', async (req: Request, res: Response) => {
    try {
      if (!req.is('application/json')) {
        res.status(415).json({ error: 'Content-Type must be application/json.' });
        return;
      }
      if (rejectDisallowedOrigin(req, res)) return;
      const authCheck = await verifyConsoleActorRequest(req, res);
      if (!authCheck.ok) {
        res.status(401).json({ error: authCheck.error });
        return;
      }
      if (
        await enforceRateLimit(res, 'chat', `owner-reply:${authCheck.uid}`, {
          maxRequests: 60,
          error: 'Owner chat reply rate limit exceeded.',
        })
      ) {
        return;
      }
      touchOwnerPresence();
      await ensureChatCacheHydrated().catch(() => false);
      const raw = (req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {}) as {
        sessionId?: unknown;
        text?: unknown;
      };
      const sessionId = typeof raw.sessionId === 'string' ? raw.sessionId.trim() : '';
      const text = typeof raw.text === 'string' ? raw.text : '';
      const updated = appendChatMessage(sessionId, 'owner', text);
      if (!updated) {
        res.status(400).json({ error: 'Unable to reply (invalid or closed session).' });
        return;
      }
      await flushChatCacheDurable().catch(() => undefined);
      res.status(200).json({ ok: true, session: publicSessionView(updated) });
    } catch {
      res.status(500).json({ error: 'Unable to send owner chat reply.' });
    }
  });

  const ownerAssistantDeps = createOwnerAssistantHandlerDeps({
    llm: aiProviders.llm,
    verifyConsoleActorRequest: (req, res) => verifyConsoleActorRequest(req, res),
    rejectDisallowedOrigin,
    enforceRateLimit,
    resolveVoiceLocale: resolveRuntimeVoiceLocale,
    getSiteStats: siteStatsSnapshot,
    getAiStatus: () => aiProviders.view(),
    getRuntimePolicy: () => ({
      enableBooking: runtimeOwnerPolicy.enableBooking,
      bookingUrl: runtimeOwnerPolicy.bookingUrl,
      requireOtpForBooking: runtimeOwnerPolicy.requireOtpForBooking,
      enableOwnerAssistant: runtimeOwnerPolicy.enableOwnerAssistant,
      enableOwnerAssistantForDelegates: runtimeOwnerPolicy.enableOwnerAssistantForDelegates,
      enablePortfolioChat: runtimeOwnerPolicy.enablePortfolioChat,
      enableLiveChat: runtimeOwnerPolicy.enableLiveChat,
      enableChatLlm: runtimeOwnerPolicy.enableChatLlm,
      enableVoiceAgent: runtimeOwnerPolicy.enableVoiceAgent,
      enableVoiceRealtime: runtimeOwnerPolicy.enableVoiceRealtime,
      voiceRealtimeModel: runtimeOwnerPolicy.voiceRealtimeModel,
      voiceTtsVoiceId: runtimeOwnerPolicy.voiceTtsVoiceId,
      voiceSttModel: runtimeOwnerPolicy.voiceSttModel,
      enableContactForm: runtimeOwnerPolicy.enableContactForm,
      enableCvDownloads: runtimeOwnerPolicy.enableCvDownloads,
      enablePwaInstall: runtimeOwnerPolicy.enablePwaInstall,
      enablePortfolioArchitecture: runtimeOwnerPolicy.enablePortfolioArchitecture,
      enableSiteTelemetry: runtimeOwnerPolicy.enableSiteTelemetry,
      enableRoleFit: runtimeOwnerPolicy.enableRoleFit,
      notifyOnNewInquiry: runtimeOwnerPolicy.notifyOnNewInquiry,
      incidentMode: runtimeOwnerPolicy.incidentMode,
      chatShowSuggestions: runtimeOwnerPolicy.chatShowSuggestions,
      chatOfferLiveAgent: runtimeOwnerPolicy.chatOfferLiveAgent,
      strictOtpForAll: runtimeOwnerPolicy.strictOtpForAll,
      requireOtpForChat: runtimeOwnerPolicy.requireOtpForChat,
      requireOtpForContact: runtimeOwnerPolicy.requireOtpForContact,
      requireOtpForCv: runtimeOwnerPolicy.requireOtpForCv,
      requireOtpForArchitecture: runtimeOwnerPolicy.requireOtpForArchitecture,
      enableCaseStudies: runtimeOwnerPolicy.enableCaseStudies,
      requireOtpForCaseStudies: runtimeOwnerPolicy.requireOtpForCaseStudies,
      requireOtpForRoleFit: runtimeOwnerPolicy.requireOtpForRoleFit,
      chatMaxQuestionsPerVisitor: runtimeOwnerPolicy.chatMaxQuestionsPerVisitor,
      chatMaxLlmPerVisitor: runtimeOwnerPolicy.chatMaxLlmPerVisitor,
      chatMaxLiveSessionsPerVisitor: runtimeOwnerPolicy.chatMaxLiveSessionsPerVisitor,
      chatMaxVoiceTurnsPerVisitor: runtimeOwnerPolicy.chatMaxVoiceTurnsPerVisitor,
      chatMaxVoiceRealtimeSessionsPerVisitor:
        runtimeOwnerPolicy.chatMaxVoiceRealtimeSessionsPerVisitor,
      chatMaxVoiceRealtimeMinutesPerVisitor:
        runtimeOwnerPolicy.chatMaxVoiceRealtimeMinutesPerVisitor,
      chatRateWindowHours: runtimeOwnerPolicy.chatRateWindowHours,
      chatLlmModel: runtimeOwnerPolicy.chatLlmModel,
      chatVoiceLocalesEnabled: runtimeOwnerPolicy.chatVoiceLocalesEnabled,
      chatVoiceLocaleDefault: runtimeOwnerPolicy.chatVoiceLocaleDefault,
      alertEmailEnabled: runtimeOwnerPolicy.alertEmailEnabled,
      alertEmailUrgent: runtimeOwnerPolicy.alertEmailUrgent,
      alertEmailWarning: runtimeOwnerPolicy.alertEmailWarning,
      alertEmailDigest: runtimeOwnerPolicy.alertEmailDigest,
      alertClassNewInquiry: runtimeOwnerPolicy.alertClassNewInquiry,
      alertClassLiveChat: runtimeOwnerPolicy.alertClassLiveChat,
      alertClassRiskDownload: runtimeOwnerPolicy.alertClassRiskDownload,
      alertClassUnusualTraffic: runtimeOwnerPolicy.alertClassUnusualTraffic,
      alertClassChatLimit: runtimeOwnerPolicy.alertClassChatLimit,
      alertClassOverdueCrm: runtimeOwnerPolicy.alertClassOverdueCrm,
    }),
    sendOwnerInquiryReply: async (payload) => {
      if (!isFirebaseAdminConfigured()) {
        return { ok: false as const, error: 'Firebase Admin is not configured for owner replies.' };
      }
      const inquiry = await adminGetContactMessage(payload.messageId);
      if (!inquiry) {
        return { ok: false as const, error: 'Inquiry not found for reply binding.' };
      }
      try {
        await sendOwnerReplyEmail({
          toEmail: inquiry.senderEmail,
          toName: inquiry.senderName,
          subject: payload.subject,
          body: payload.body,
          inquiry,
        });
        await adminMarkContactReplied(payload.messageId, payload.body);
        return {
          ok: true as const,
          auditSummary: `Replied to ${inquiry.senderEmail} (${payload.messageId})`,
        };
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unable to send owner reply email.';
        return { ok: false as const, error: message };
      }
    },
    saveRuntimePolicy: async (patch) =>
      saveRuntimeOwnerPolicy({
        ...runtimeOwnerPolicy,
        ...patch,
      }),
    saveRuntimeAccessRules: async (rules) =>
      saveRuntimeOwnerPolicy({
        ...runtimeOwnerPolicy,
        rules,
      }),
  });

  registerOwnerBackupRoutes(app, {
    verifyActor: (req, res) => verifyConsoleActorRequest(req, res),
    rejectOrigin: rejectDisallowedOrigin,
    enforceRateLimit,
    getRuntimePolicy: () => runtimeOwnerPolicy,
    saveRuntimePolicy: (next) => saveRuntimeOwnerPolicy({ ...runtimeOwnerPolicy, ...next }),
    saveRuntimeAccessRules: (rules) => saveRuntimeOwnerPolicy({ ...runtimeOwnerPolicy, rules }),
  });

  app.post('/api/owner/assistant/ask', (req, res) =>
    handleOwnerAssistantAsk(req, res, ownerAssistantDeps)
  );
  app.post('/api/owner/assistant/confirm', (req, res) =>
    handleOwnerAssistantConfirm(req, res, ownerAssistantDeps)
  );
  app.post('/api/owner/assistant/cancel', (req, res) =>
    handleOwnerAssistantCancel(req, res, ownerAssistantDeps)
  );

  app.post('/api/owner/assistant/voice/realtime-session', (req, res) =>
    handleOwnerAssistantRealtimeSession(req, res, ownerAssistantDeps)
  );
  app.post('/api/owner/assistant/voice/realtime-tool', (req, res) =>
    handleOwnerAssistantRealtimeTool(req, res, ownerAssistantDeps)
  );

  app.post('/api/owner/assistant/voice/turn', async (req: Request, res: Response) => {
    try {
      // Match visitor voice: cheap origin + IP rate limit before buffering multipart audio.
      if (rejectDisallowedOrigin(req, res)) return;
      const clientIp = extractClientIp(req);
      if (
        await enforceRateLimit(res, 'chat', `owner-assistant-voice-ip:${clientIp}`, {
          maxRequests: 40,
          error: 'Too many owner assistant voice turns from this connection.',
        })
      ) {
        return;
      }
      let parsed;
      try {
        parsed = await parseMultipartAudio(req, {
          maxBytes: VOICE_AUDIO_MAX_BYTES,
          // Room for the conversation so far, also in languages with multi-byte letters.
          maxFieldBytes: 64 * 1024,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Invalid audio upload.';
        res.status(400).json({ error: message });
        return;
      }
      await handleOwnerAssistantVoiceTurn(req, res, ownerAssistantDeps, {
        history: parsed.fields.history,
        buffer: parsed.buffer,
        mimeType: parsed.mimeType,
        filename: parsed.filename,
        locale: parsed.fields.locale,
      });
    } catch {
      res.status(500).json({ error: 'Unable to run owner assistant voice turn.' });
    }
  });

  app.post('/api/owner/chat/close', async (req: Request, res: Response) => {
    const authCheck = await verifyConsoleActorRequest(req, res);
    if (!authCheck.ok) {
      res.status(401).json({ error: authCheck.error });
      return;
    }
    if (
      await enforceRateLimit(res, 'chat', `owner-close:${authCheck.uid}`, {
        maxRequests: 60,
        error: 'Owner chat close rate limit exceeded.',
      })
    ) {
      return;
    }
    const raw = (req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {}) as {
      sessionId?: unknown;
    };
    const sessionId = typeof raw.sessionId === 'string' ? raw.sessionId.trim() : '';
    await ensureChatCacheHydrated().catch(() => false);
    const closed = closeChatSession(sessionId);
    if (!closed) {
      res.status(404).json({ error: 'Chat session not found.' });
      return;
    }
    await flushChatCacheDurable().catch(() => undefined);
    res.status(200).json({ ok: true, session: publicSessionView(closed) });
  });

  /** Permanently remove a chat (messages, email, IP) from memory, Redis and Firestore. */
  app.post('/api/owner/chat/delete', async (req: Request, res: Response) => {
    try {
      if (rejectDisallowedOrigin(req, res)) return;
      const authCheck = await verifyConsoleActorRequest(req, res);
      if (!authCheck.ok) {
        res.status(401).json({ error: authCheck.error });
        return;
      }
      if (
        await enforceRateLimit(res, 'chat', `owner-delete:${authCheck.uid}`, {
          maxRequests: 60,
          error: 'Owner chat delete rate limit exceeded.',
        })
      ) {
        return;
      }
      const raw = (req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {}) as {
        sessionId?: unknown;
      };
      const sessionId = typeof raw.sessionId === 'string' ? raw.sessionId.trim().slice(0, 64) : '';
      await ensureChatCacheHydrated().catch(() => false);
      if (!(await deleteChatSession(sessionId))) {
        res.status(404).json({ error: 'Chat session not found.' });
        return;
      }
      await flushChatCacheDurable();
      res.status(200).json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Unable to delete chat session.' });
    }
  });

  // Express 5 / path-to-regexp require named wildcards (bare `/api/*` crashes startup).
  app.all('/api/{*splat}', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  const applyDynamicOgTags = (html: string, req: Request): string => {
    const cvParam = typeof req.query.cv === 'string' ? req.query.cv.toLowerCase() : '';
    // `?skill=a&skill=b` arrives as an array; keep multi-skill share links previewable.
    const skillParam = formatSkillShareLabel(req.query.skill);
    const trackParam = typeof req.query.track === 'string' ? req.query.track.toLowerCase() : '';
    const themeParam = req.query.theme === 'light' ? 'light' : 'dark';

    const mappedTrack: ShareTrackId | null =
      trackParam === 'security' || cvParam === 'security'
        ? 'security'
        : trackParam === 'platform' || cvParam === 'platform'
          ? 'platform'
          : trackParam === 'ai'
            ? 'ai'
            : trackParam === 'executive' || Boolean(cvParam)
              ? 'executive'
              : null;

    if (!mappedTrack && !skillParam) return html;

    const baseUrl = resolveSafeBaseUrl(
      {
        appUrl: process.env.APP_URL,
        protoHeader: req.headers['x-forwarded-proto'],
        hostHeader: securityRequestHost(req.headers.host),
        protocol: req.protocol,
      },
      ALLOWED_ORIGINS
    );

    const shareTracks = liveShareCardTracks();
    const trackMeta = shareTracks.find((t) => t.id === (mappedTrack ?? 'executive')) ?? shareTracks[0];

    const dynamicTitle = skillParam
      ? `Mohammed Sufyan — ${escapeHtml(skillParam)} Experience`
      : escapeHtml(trackMeta.headline);
    const dynamicDesc = skillParam
      ? `Verified enterprise experience, production systems, and credentials in ${escapeHtml(skillParam)}.`
      : escapeHtml(`${trackMeta.subline} — ${trackMeta.kicker}`);

    const ogImgQuery = new URLSearchParams();
    ogImgQuery.set('track', mappedTrack ?? 'executive');
    ogImgQuery.set('theme', themeParam);
    if (skillParam) ogImgQuery.set('skill', skillParam);
    const dynamicImage = escapeHtml(`${baseUrl}/api/og-card.svg?${ogImgQuery.toString()}`);

    return html
      .replace(/<title>[^<]*<\/title>/, `<title>${dynamicTitle}</title>`)
      .replace(
        /<meta property="og:title" content="[^"]*"\s*\/>/,
        `<meta property="og:title" content="${dynamicTitle}" />`
      )
      .replace(
        /<meta property="og:description" content="[^"]*"\s*\/>/,
        `<meta property="og:description" content="${dynamicDesc}" />`
      )
      .replace(
        /<meta property="og:image" content="[^"]*"\s*\/>/,
        `<meta property="og:image" content="${dynamicImage}" />`
      )
      .replace(
        /<meta property="og:image:type" content="[^"]*"\s*\/>/,
        `<meta property="og:image:type" content="image/svg+xml" />`
      )
      .replace(
        /<meta name="twitter:title" content="[^"]*"\s*\/>/,
        `<meta name="twitter:title" content="${dynamicTitle}" />`
      )
      .replace(
        /<meta name="twitter:description" content="[^"]*"\s*\/>/,
        `<meta name="twitter:description" content="${dynamicDesc}" />`
      )
      .replace(
        /<meta name="twitter:image" content="[^"]*"\s*\/>/,
        `<meta name="twitter:image" content="${dynamicImage}" />`
      );
  };

  const renderSpaHtml = (html: string, req: Request): string =>
    applySeoEnhancements(applyDynamicOgTags(html, req), {
      lang: req.query.lang,
      userAgent: req.headers['user-agent'],
    });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.get('/', async (req: Request, res: Response, next: NextFunction) => {
      try {
        const raw = fs.readFileSync(path.resolve(__dirname, 'index.html'), 'utf-8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, renderSpaHtml(raw, req));
        res.status(200).setHeader('Content-Type', 'text/html').send(transformed);
      } catch (e) {
        next(e);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    const indexPath = path.join(distPath, 'index.html');
    if (fs.existsSync(distPath)) {
      // index: false — `/` must reach the SPA handler below so ?skill= / ?track= / ?cv=
      // share links get their dynamic Open Graph tags (static would serve raw index.html).
      app.use(
        express.static(distPath, {
          index: false,
          setHeaders: (res, filePath) => {
            // Browsers find new releases through these files. Cloudflare stores .js for hours
            // unless told not to, which left returning visitors on the previous version.
            if (['sw.js', 'registerSW.js'].includes(path.basename(filePath))) {
              res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            }
          },
        })
      );
    }
    app.get('/{*splat}', (req: Request, res: Response) => {
      if (!isSpaDocumentPath(req.path)) {
        res.status(404).type('text/plain').send('Not found');
        return;
      }
      if (!fs.existsSync(indexPath)) {
        res.status(503).send('Production build not found. Run npm run build first.');
        return;
      }
      const raw = fs.readFileSync(indexPath, 'utf-8');
      res.status(200).setHeader('Content-Type', 'text/html').send(renderSpaHtml(raw, req));
    });
  }

  // Rehydrate durable owner state before serving traffic (Cloud Run cold start).
  await Promise.all([
    ensureChatCacheHydrated().catch(() => false),
    ensureSiteTelemetryHydrated().catch(() => emptySiteTelemetry()),
  ]);

  const shutdown = (signal: string) => {
    void (async () => {
      try {
        await Promise.all([flushChatCacheDurable(), persistSiteTelemetryDurable()]);
      } catch {
        try {
          flushChatCacheSync();
        } catch {
          /* ignore */
        }
      }
      console.log(`Received ${signal}; durable owner state flushed.`);
      process.exit(0);
    })();
  };
  process.once('SIGTERM', () => shutdown('SIGTERM'));
  process.once('SIGINT', () => shutdown('SIGINT'));

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
