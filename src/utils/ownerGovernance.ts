import type { AssistantPermissions } from './ownerAssistantPermissions';
import { normalizeBookingUrl } from './booking';
import { SITE_LOCALE_IDS, sanitizeSiteLocales } from '../i18n/locales';
import {
  sanitizeEnabledVoiceLocales,
  sanitizeVoiceLocaleDefault,
} from './voiceLocales';
import { ARCADE_GAME_IDS, sanitizeArcadeFeaturedGame, sanitizeArcadeGames } from '../arcade/catalog';
import { CASE_STUDY_IDS, sanitizeCaseStudyIds } from '../data/caseStudies';

export type { AssistantPermissions } from './ownerAssistantPermissions';

export const ADMIN_AUDIT_EVENTS = [
  'owner_login',
  'owner_logout',
  'settings_updated',
  'rule_created',
  'rule_deleted',
  'triage_updated',
  'announcement_mutated',
  'cms_mutated',
  'owner_reply_sent',
  'delegate_added',
  'delegate_removed',
  'delegate_assistant_permissions_updated',
  'incident_mode_toggled',
  'owner_assistant_proposed',
  'owner_assistant_confirmed',
  'owner_assistant_cancelled',
] as const;

export type AdminAuditEventType = (typeof ADMIN_AUDIT_EVENTS)[number];

export const ADMIN_AUDIT_CONSTRAINTS = {
  idMinLength: 4,
  idMaxLength: 64,
  idPattern: /^[a-zA-Z0-9_-]+$/,
  emailMinLength: 3,
  emailMaxLength: 254,
  uidMinLength: 1,
  uidMaxLength: 128,
  summaryMinLength: 3,
  summaryMaxLength: 240,
  userAgentMaxLength: 220,
  timezoneMaxLength: 64,
  hostnameMaxLength: 120,
} as const;

export interface AdminAuditLogPayload {
  auditId: string;
  eventType: AdminAuditEventType;
  actorEmail: string;
  actorUid: string;
  summary: string;
  userAgent: string;
  timezone: string;
  hostname: string;
}

export interface AdminAuditLogRecord extends AdminAuditLogPayload {
  createdAtMs: number;
  createdAtIso: string;
}

export const PORTFOLIO_AVAILABILITY_STATUSES = ['open', 'advisory', 'unavailable'] as const;
export type AvailabilityStatus = (typeof PORTFOLIO_AVAILABILITY_STATUSES)[number];

export const OWNER_ALERT_CLASSES = ['urgent', 'warning', 'digest', 'off'] as const;
export type OwnerAlertClass = (typeof OWNER_ALERT_CLASSES)[number];

export const OWNER_ALERT_EVENT_TYPES = [
  'new_inquiry',
  'live_chat',
  'risk_download',
  'unusual_traffic',
  'chat_limit',
  'overdue_crm',
] as const;
export type OwnerAlertEventType = (typeof OWNER_ALERT_EVENT_TYPES)[number];

export const OWNER_ALERT_EVENT_LABELS: Record<OwnerAlertEventType, string> = {
  new_inquiry: 'New contact inquiry',
  live_chat: 'Verified live chat / customer session',
  risk_download: 'High-risk / VPN CV download',
  unusual_traffic: 'Unusual traffic / rate pressure',
  chat_limit: 'Visitor chat limit reached',
  overdue_crm: 'Overdue CRM follow-up',
};

export function sanitizeOwnerAlertClass(
  value: unknown,
  fallback: OwnerAlertClass
): OwnerAlertClass {
  return value === 'urgent' || value === 'warning' || value === 'digest' || value === 'off'
    ? value
    : fallback;
}

export const PORTFOLIO_SETTINGS_CONSTRAINTS = {
  availabilityTextMaxLength: 140,
  maintenanceMessageMaxLength: 300,
  incidentMessageMaxLength: 300,
  uidMinLength: 1,
  uidMaxLength: 128,
  chatLlmModelMaxLength: 64,
  voiceModelIdMaxLength: 64,
  chatMaxQuestionsPerVisitorMin: 1,
  chatMaxQuestionsPerVisitorMax: 200,
  chatMaxLlmPerVisitorMin: 0,
  chatMaxLlmPerVisitorMax: 100,
  chatMaxLiveSessionsPerVisitorMin: 0,
  chatMaxLiveSessionsPerVisitorMax: 50,
  chatMaxVoiceTurnsPerVisitorMin: 0,
  chatMaxVoiceTurnsPerVisitorMax: 50,
  chatMaxVoiceRealtimeSessionsPerVisitorMin: 0,
  chatMaxVoiceRealtimeSessionsPerVisitorMax: 20,
  chatMaxVoiceRealtimeMinutesPerVisitorMin: 0,
  chatMaxVoiceRealtimeMinutesPerVisitorMax: 120,
  chatRateWindowHoursMin: 1,
  chatRateWindowHoursMax: 168,
  chatLlmTimeoutMsMin: 3000,
  chatLlmTimeoutMsMax: 60000,
} as const;

export interface PortfolioSettings {
  availabilityStatus: AvailabilityStatus;
  availabilityText: string;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  enableContactForm: boolean;
  enableCvDownloads: boolean;
  /** @deprecated Prefer requireOtpForCv; kept mirrored for migration. */
  strictOtpForAll: boolean;
  /** Require email OTP before live chat session (default true). */
  requireOtpForChat: boolean;
  /** Require email OTP before contact message transmit (default true). */
  requireOtpForContact: boolean;
  /** Require email OTP for every CV export (default true; mirrors strictOtpForAll). */
  requireOtpForCv: boolean;
  showAnnouncementsBadge: boolean;
  /** Public announcements entry + modal (badge only applies when this is on). */
  enableAnnouncements: boolean;
  /** Resume / CV studio modal (view + customize); exports still need enableCvDownloads. */
  enableResumeStudio: boolean;
  /** Digital business card / QR modal. */
  enableDigitalCard: boolean;
  /** Public "Book a call" button (Contact + command palette). */
  enableBooking: boolean;
  /** HTTPS scheduling page on an allowed host (see utils/booking.ts); '' = unset. */
  bookingUrl: string;
  /** Require email OTP before the scheduling link is revealed (default true). */
  requireOtpForBooking: boolean;
  /** Site text languages visitors can pick (en-US always on; see i18n/locales.ts). */
  siteLocalesEnabled: string[];
  /** Command palette (⌘K / Ctrl+K). */
  enableCommandPalette: boolean;
  /** Interactive engineering terminal (sufyanctl). */
  enableTerminal: boolean;
  /** PWA install button + OTP install gate. */
  enablePwaInstall: boolean;
  /** Portfolio architecture / integrations hub modal (#architecture). */
  enablePortfolioArchitecture: boolean;
  /** Require email OTP before opening the architecture map (default true). */
  requireOtpForArchitecture: boolean;
  /** Cross-section skill filter chips and ?skill= deep links. */
  enableSkillFilter: boolean;
  /** Brief / Deep reading mode controls. */
  enableReadingModes: boolean;
  /** Desktop scroll rail + unified scroll HUD. */
  enableScrollHud: boolean;
  /** Anonymous pageview / OG share telemetry beacons. */
  enableSiteTelemetry: boolean;
  /** Visitor "Does he fit this role?" job-description matcher. */
  enableRoleFit: boolean;
  /** Visitor arcade of tech mini-games (src/arcade). */
  enableArcade: boolean;
  /** Game ids visitors may play (see arcade/catalog.ts); [] hides the arcade. */
  arcadeGamesEnabled: string[];
  /** Game listed first in the arcade; '' = catalog order. */
  arcadeFeaturedGame: string;
  /** Show each game's anonymous site record beside the visitor's own best. */
  showArcadeRecords: boolean;
  /** Visitor case-study section. */
  enableCaseStudies: boolean;
  /** Require email OTP before opening a case-study deep-dive (default true). */
  requireOtpForCaseStudies: boolean;
  /** Require email OTP before the "Does he fit your role?" check (default true). */
  requireOtpForRoleFit: boolean;
  /** Case-study ids visitors may see; [] hides the section even when it is on. */
  caseStudiesEnabled: string[];
  /** One-click lockdown: maintenance + pause contact/CV + strict OTP. */
  incidentMode: boolean;
  incidentMessage: string;
  /** When true, new verified inquiries also trigger an owner alert email subject tag. */
  notifyOnNewInquiry: boolean;
  /** Portfolio grounded chatbot widget. */
  enablePortfolioChat: boolean;
  /** OTP-gated live agent chat. */
  enableLiveChat: boolean;
  /** Optional Grok (xAI) enrichment on top of grounded retrieval. */
  enableChatLlm: boolean;
  /** Push-to-talk voice agent (Grok STT → portfolio answer → Grok TTS). */
  enableVoiceAgent: boolean;
  /** Live speech-to-speech via Grok Voice 3.0 (higher cost; owner toggle). */
  enableVoiceRealtime: boolean;
  /** Max bot questions per visitor within the rate window (default 10). */
  chatMaxQuestionsPerVisitor: number;
  /** Max Grok LLM-enriched answers per visitor within the rate window. */
  chatMaxLlmPerVisitor: number;
  /** Max OTP live sessions per visitor email within the rate window. */
  chatMaxLiveSessionsPerVisitor: number;
  /** Max push-to-talk voice turns per visitor within the rate window. */
  chatMaxVoiceTurnsPerVisitor: number;
  /** Max live speech-to-speech session starts per visitor within the rate window. */
  chatMaxVoiceRealtimeSessionsPerVisitor: number;
  /** Max live speech-to-speech minutes per visitor within the rate window (~$0.08/min). */
  chatMaxVoiceRealtimeMinutesPerVisitor: number;
  /** Sliding window length for per-visitor chat caps (hours). */
  chatRateWindowHours: number;
  /** Optional Cursor model id (empty = account default). */
  chatLlmModel: string;
  /** Optional Grok STT model for push-to-talk (empty = server/env default). */
  voiceSttModel: string;
  /** Optional Grok TTS voice id for push-to-talk (empty = server/env default). */
  voiceTtsVoiceId: string;
  /** Optional Grok Voice realtime model for live S2S (empty = server/env default). */
  voiceRealtimeModel: string;
  /**
   * Locales offered to visitors for chat/voice replies
   * (`en-US` | `en-GB` | `hi-IN` | `te-IN` | `kn-IN` | `ta-IN` | `ur-IN` | `ar-SA`).
   */
  chatVoiceLocalesEnabled: string[];
  /** Default visitor locale; must be in `chatVoiceLocalesEnabled`. */
  chatVoiceLocaleDefault: string;
  /** Show starter suggestion chips in the chat widget. */
  chatShowSuggestions: boolean;
  /** Offer live-agent handoff when bot confidence is low. */
  chatOfferLiveAgent: boolean;
  /** Master switch for owner email alert routing (urgent / warning / digest). */
  alertEmailEnabled: boolean;
  /** Send immediate email for events classified as urgent. */
  alertEmailUrgent: boolean;
  /** Send immediate email for events classified as warning. */
  alertEmailWarning: boolean;
  /** Queue digest-class (and copies of higher) events for digest emails. */
  alertEmailDigest: boolean;
  /** Event → urgency class mappings. */
  alertClassNewInquiry: OwnerAlertClass;
  alertClassLiveChat: OwnerAlertClass;
  alertClassRiskDownload: OwnerAlertClass;
  alertClassUnusualTraffic: OwnerAlertClass;
  alertClassChatLimit: OwnerAlertClass;
  alertClassOverdueCrm: OwnerAlertClass;
  /** Owner portfolio assistant (console chat agent). */
  enableOwnerAssistant: boolean;
  /** Allow delegates to use the assistant when per-area permissions grant access. */
  enableOwnerAssistantForDelegates: boolean;
}

export const DEFAULT_PORTFOLIO_SETTINGS: PortfolioSettings = {
  availabilityStatus: 'open',
  availabilityText: '',
  maintenanceMode: false,
  maintenanceMessage:
    'Scheduled portfolio enhancements are currently in progress. Direct email outreach remains active.',
  enableContactForm: true,
  enableCvDownloads: true,
  strictOtpForAll: true,
  requireOtpForChat: true,
  requireOtpForContact: true,
  requireOtpForCv: true,
  showAnnouncementsBadge: true,
  enableAnnouncements: true,
  enableResumeStudio: true,
  enableDigitalCard: true,
  enableBooking: false,
  bookingUrl: '',
  requireOtpForBooking: true,
  siteLocalesEnabled: [...SITE_LOCALE_IDS],
  enableCommandPalette: true,
  enableTerminal: true,
  enablePwaInstall: true,
  enablePortfolioArchitecture: true,
  requireOtpForArchitecture: true,
  enableSkillFilter: true,
  enableReadingModes: true,
  enableScrollHud: true,
  enableSiteTelemetry: true,
  enableRoleFit: true,
  enableArcade: false,
  arcadeGamesEnabled: [...ARCADE_GAME_IDS],
  arcadeFeaturedGame: '',
  showArcadeRecords: true,
  enableCaseStudies: true,
  requireOtpForCaseStudies: true,
  requireOtpForRoleFit: true,
  caseStudiesEnabled: [...CASE_STUDY_IDS],
  incidentMode: false,
  incidentMessage:
    'Incident response mode is active. Public contact and CV exports are temporarily paused.',
  notifyOnNewInquiry: true,
  enablePortfolioChat: true,
  enableLiveChat: true,
  enableChatLlm: false,
  enableVoiceAgent: false,
  enableVoiceRealtime: false,
  chatMaxQuestionsPerVisitor: 10,
  chatMaxLlmPerVisitor: 5,
  chatMaxLiveSessionsPerVisitor: 3,
  chatMaxVoiceTurnsPerVisitor: 8,
  chatMaxVoiceRealtimeSessionsPerVisitor: 2,
  chatMaxVoiceRealtimeMinutesPerVisitor: 5,
  chatRateWindowHours: 24,
  chatLlmModel: '',
  voiceSttModel: '',
  voiceTtsVoiceId: '',
  voiceRealtimeModel: '',
  chatVoiceLocalesEnabled: [
    'en-US',
    'en-GB',
    'hi-IN',
    'te-IN',
    'kn-IN',
    'ta-IN',
    'ur-IN',
    'ar-SA',
  ],
  chatVoiceLocaleDefault: 'en-US',
  chatShowSuggestions: true,
  chatOfferLiveAgent: true,
  alertEmailEnabled: true,
  alertEmailUrgent: true,
  alertEmailWarning: true,
  alertEmailDigest: true,
  alertClassNewInquiry: 'digest',
  alertClassLiveChat: 'urgent',
  alertClassRiskDownload: 'warning',
  alertClassUnusualTraffic: 'warning',
  alertClassChatLimit: 'digest',
  alertClassOverdueCrm: 'warning',
  enableOwnerAssistant: false,
  enableOwnerAssistantForDelegates: false,
};

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

export interface AdminDelegateDraft {
  uid: string;
  email: string;
}

export interface AdminDelegateRecord extends AdminDelegateDraft {
  role: 'admin';
  createdByUid: string;
  createdAtMs: number;
  createdAtIso: string;
  assistantPermissions?: AssistantPermissions;
}

export const ADMIN_DELEGATE_CONSTRAINTS = {
  uidMinLength: 1,
  uidMaxLength: 128,
  emailMinLength: 3,
  emailMaxLength: 254,
  emailPattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
} as const;

export const ACCESS_RULE_TYPES = ['allow', 'block'] as const;
export type AccessRuleType = (typeof ACCESS_RULE_TYPES)[number];

export const ACCESS_RULE_MATCH_TYPES = ['email', 'domain', 'ip'] as const;
export type AccessRuleMatchType = (typeof ACCESS_RULE_MATCH_TYPES)[number];

export const ACCESS_RULE_CONSTRAINTS = {
  idMinLength: 4,
  idMaxLength: 64,
  idPattern: /^[a-zA-Z0-9_-]+$/,
  valueMinLength: 2,
  valueMaxLength: 254,
  noteMaxLength: 200,
  uidMinLength: 1,
  uidMaxLength: 128,
} as const;

export interface AccessRuleDraft {
  ruleType: AccessRuleType;
  matchType: AccessRuleMatchType;
  value: string;
  note?: string;
}

export interface AccessRuleRecord {
  ruleId: string;
  ruleType: AccessRuleType;
  matchType: AccessRuleMatchType;
  value: string;
  note: string;
  createdByUid: string;
  createdAtMs: number;
  createdAtIso: string;
}

function clampString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

/** Model / voice ids: letters, digits, `.` `_` `-` only. */
export function sanitizeVoiceModelId(value: unknown): string {
  const raw = clampString(value, PORTFOLIO_SETTINGS_CONSTRAINTS.voiceModelIdMaxLength);
  return raw.replace(/[^a-zA-Z0-9._-]/g, '');
}

function randomIdSuffix(length = 6): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += alphabet[bytes[i]! % alphabet.length]!;
  }
  return out;
}

export function generateAuditId(): string {
  return `AUD-${Date.now().toString(36).toUpperCase()}-${randomIdSuffix()}`.slice(0, 64);
}

export function generateRuleId(): string {
  return `RULE-${Date.now().toString(36).toUpperCase()}-${randomIdSuffix()}`.slice(0, 64);
}

export function sanitizeAdminAuditPayload(input: {
  auditId?: string;
  eventType: AdminAuditEventType;
  actorEmail: string;
  actorUid: string;
  summary: string;
  userAgent?: string;
  timezone?: string;
  hostname?: string;
}): AdminAuditLogPayload | null {
  const auditId = clampString(input.auditId || generateAuditId(), ADMIN_AUDIT_CONSTRAINTS.idMaxLength);
  if (
    auditId.length < ADMIN_AUDIT_CONSTRAINTS.idMinLength ||
    !ADMIN_AUDIT_CONSTRAINTS.idPattern.test(auditId)
  ) {
    return null;
  }

  const actorEmail = clampString(input.actorEmail, ADMIN_AUDIT_CONSTRAINTS.emailMaxLength);
  const actorUid = clampString(input.actorUid, ADMIN_AUDIT_CONSTRAINTS.uidMaxLength);
  const summary = clampString(input.summary, ADMIN_AUDIT_CONSTRAINTS.summaryMaxLength);

  if (
    actorEmail.length < ADMIN_AUDIT_CONSTRAINTS.emailMinLength ||
    actorUid.length < ADMIN_AUDIT_CONSTRAINTS.uidMinLength ||
    summary.length < ADMIN_AUDIT_CONSTRAINTS.summaryMinLength
  ) {
    return null;
  }

  const eventType: AdminAuditEventType = ADMIN_AUDIT_EVENTS.includes(input.eventType)
    ? input.eventType
    : 'owner_login';

  return {
    auditId,
    eventType,
    actorEmail,
    actorUid,
    summary,
    userAgent: clampString(input.userAgent || '', ADMIN_AUDIT_CONSTRAINTS.userAgentMaxLength),
    timezone: clampString(input.timezone || '', ADMIN_AUDIT_CONSTRAINTS.timezoneMaxLength),
    hostname: clampString(input.hostname || '', ADMIN_AUDIT_CONSTRAINTS.hostnameMaxLength),
  };
}

export function sanitizePortfolioSettings(input: Partial<PortfolioSettings> | null | undefined): PortfolioSettings {
  if (!input || typeof input !== 'object') {
    return { ...DEFAULT_PORTFOLIO_SETTINGS };
  }

  const availabilityStatus: AvailabilityStatus =
    input.availabilityStatus === 'advisory' || input.availabilityStatus === 'unavailable'
      ? input.availabilityStatus
      : 'open';

  return {
    availabilityStatus,
    availabilityText: clampString(
      input.availabilityText ?? DEFAULT_PORTFOLIO_SETTINGS.availabilityText,
      PORTFOLIO_SETTINGS_CONSTRAINTS.availabilityTextMaxLength
    ),
    maintenanceMode: Boolean(input.maintenanceMode),
    maintenanceMessage:
      clampString(
        input.maintenanceMessage ?? DEFAULT_PORTFOLIO_SETTINGS.maintenanceMessage,
        PORTFOLIO_SETTINGS_CONSTRAINTS.maintenanceMessageMaxLength
      ) || DEFAULT_PORTFOLIO_SETTINGS.maintenanceMessage,
    enableContactForm:
      typeof input.enableContactForm === 'boolean'
        ? input.enableContactForm
        : DEFAULT_PORTFOLIO_SETTINGS.enableContactForm,
    enableCvDownloads:
      typeof input.enableCvDownloads === 'boolean'
        ? input.enableCvDownloads
        : DEFAULT_PORTFOLIO_SETTINGS.enableCvDownloads,
    requireOtpForChat:
      typeof input.requireOtpForChat === 'boolean'
        ? input.requireOtpForChat
        : DEFAULT_PORTFOLIO_SETTINGS.requireOtpForChat,
    requireOtpForContact:
      typeof input.requireOtpForContact === 'boolean'
        ? input.requireOtpForContact
        : DEFAULT_PORTFOLIO_SETTINGS.requireOtpForContact,
    requireOtpForCv:
      typeof input.requireOtpForCv === 'boolean'
        ? input.requireOtpForCv
        : typeof input.strictOtpForAll === 'boolean'
          ? input.strictOtpForAll
          : DEFAULT_PORTFOLIO_SETTINGS.requireOtpForCv,
    // Mirrored for older servers / rules during migration.
    strictOtpForAll:
      typeof input.requireOtpForCv === 'boolean'
        ? input.requireOtpForCv
        : typeof input.strictOtpForAll === 'boolean'
          ? input.strictOtpForAll
          : DEFAULT_PORTFOLIO_SETTINGS.strictOtpForAll,
    showAnnouncementsBadge:
      typeof input.showAnnouncementsBadge === 'boolean'
        ? input.showAnnouncementsBadge
        : DEFAULT_PORTFOLIO_SETTINGS.showAnnouncementsBadge,
    enableAnnouncements:
      typeof input.enableAnnouncements === 'boolean'
        ? input.enableAnnouncements
        : DEFAULT_PORTFOLIO_SETTINGS.enableAnnouncements,
    enableResumeStudio:
      typeof input.enableResumeStudio === 'boolean'
        ? input.enableResumeStudio
        : DEFAULT_PORTFOLIO_SETTINGS.enableResumeStudio,
    enableDigitalCard:
      typeof input.enableDigitalCard === 'boolean'
        ? input.enableDigitalCard
        : DEFAULT_PORTFOLIO_SETTINGS.enableDigitalCard,
    enableBooking:
      typeof input.enableBooking === 'boolean'
        ? input.enableBooking
        : DEFAULT_PORTFOLIO_SETTINGS.enableBooking,
    bookingUrl: normalizeBookingUrl(input.bookingUrl),
    requireOtpForBooking:
      typeof input.requireOtpForBooking === 'boolean'
        ? input.requireOtpForBooking
        : DEFAULT_PORTFOLIO_SETTINGS.requireOtpForBooking,
    siteLocalesEnabled: sanitizeSiteLocales(input.siteLocalesEnabled),
    enableCommandPalette:
      typeof input.enableCommandPalette === 'boolean'
        ? input.enableCommandPalette
        : DEFAULT_PORTFOLIO_SETTINGS.enableCommandPalette,
    enableTerminal:
      typeof input.enableTerminal === 'boolean'
        ? input.enableTerminal
        : DEFAULT_PORTFOLIO_SETTINGS.enableTerminal,
    enablePwaInstall:
      typeof input.enablePwaInstall === 'boolean'
        ? input.enablePwaInstall
        : DEFAULT_PORTFOLIO_SETTINGS.enablePwaInstall,
    enablePortfolioArchitecture:
      typeof input.enablePortfolioArchitecture === 'boolean'
        ? input.enablePortfolioArchitecture
        : DEFAULT_PORTFOLIO_SETTINGS.enablePortfolioArchitecture,
    requireOtpForArchitecture:
      typeof input.requireOtpForArchitecture === 'boolean'
        ? input.requireOtpForArchitecture
        : DEFAULT_PORTFOLIO_SETTINGS.requireOtpForArchitecture,
    enableSkillFilter:
      typeof input.enableSkillFilter === 'boolean'
        ? input.enableSkillFilter
        : DEFAULT_PORTFOLIO_SETTINGS.enableSkillFilter,
    enableReadingModes:
      typeof input.enableReadingModes === 'boolean'
        ? input.enableReadingModes
        : DEFAULT_PORTFOLIO_SETTINGS.enableReadingModes,
    enableScrollHud:
      typeof input.enableScrollHud === 'boolean'
        ? input.enableScrollHud
        : DEFAULT_PORTFOLIO_SETTINGS.enableScrollHud,
    enableSiteTelemetry:
      typeof input.enableSiteTelemetry === 'boolean'
        ? input.enableSiteTelemetry
        : DEFAULT_PORTFOLIO_SETTINGS.enableSiteTelemetry,
    enableRoleFit:
      typeof input.enableRoleFit === 'boolean' ? input.enableRoleFit : DEFAULT_PORTFOLIO_SETTINGS.enableRoleFit,
    enableArcade:
      typeof input.enableArcade === 'boolean' ? input.enableArcade : DEFAULT_PORTFOLIO_SETTINGS.enableArcade,
    arcadeGamesEnabled: sanitizeArcadeGames(input.arcadeGamesEnabled),
    arcadeFeaturedGame: sanitizeArcadeFeaturedGame(
      input.arcadeFeaturedGame,
      sanitizeArcadeGames(input.arcadeGamesEnabled)
    ),
    showArcadeRecords:
      typeof input.showArcadeRecords === 'boolean'
        ? input.showArcadeRecords
        : DEFAULT_PORTFOLIO_SETTINGS.showArcadeRecords,
    enableCaseStudies:
      typeof input.enableCaseStudies === 'boolean'
        ? input.enableCaseStudies
        : DEFAULT_PORTFOLIO_SETTINGS.enableCaseStudies,
    requireOtpForCaseStudies:
      typeof input.requireOtpForCaseStudies === 'boolean'
        ? input.requireOtpForCaseStudies
        : DEFAULT_PORTFOLIO_SETTINGS.requireOtpForCaseStudies,
    requireOtpForRoleFit:
      typeof input.requireOtpForRoleFit === 'boolean'
        ? input.requireOtpForRoleFit
        : DEFAULT_PORTFOLIO_SETTINGS.requireOtpForRoleFit,
    caseStudiesEnabled: sanitizeCaseStudyIds(input.caseStudiesEnabled),
    incidentMode: Boolean(input.incidentMode),
    incidentMessage:
      clampString(
        input.incidentMessage ?? DEFAULT_PORTFOLIO_SETTINGS.incidentMessage,
        PORTFOLIO_SETTINGS_CONSTRAINTS.incidentMessageMaxLength
      ) || DEFAULT_PORTFOLIO_SETTINGS.incidentMessage,
    notifyOnNewInquiry:
      typeof input.notifyOnNewInquiry === 'boolean'
        ? input.notifyOnNewInquiry
        : DEFAULT_PORTFOLIO_SETTINGS.notifyOnNewInquiry,
    enablePortfolioChat:
      typeof input.enablePortfolioChat === 'boolean'
        ? input.enablePortfolioChat
        : DEFAULT_PORTFOLIO_SETTINGS.enablePortfolioChat,
    enableLiveChat:
      typeof input.enableLiveChat === 'boolean'
        ? input.enableLiveChat
        : DEFAULT_PORTFOLIO_SETTINGS.enableLiveChat,
    enableChatLlm:
      typeof input.enableChatLlm === 'boolean'
        ? input.enableChatLlm
        : DEFAULT_PORTFOLIO_SETTINGS.enableChatLlm,
    enableVoiceAgent:
      typeof input.enableVoiceAgent === 'boolean'
        ? input.enableVoiceAgent
        : DEFAULT_PORTFOLIO_SETTINGS.enableVoiceAgent,
    enableVoiceRealtime:
      typeof input.enableVoiceRealtime === 'boolean'
        ? input.enableVoiceRealtime
        : DEFAULT_PORTFOLIO_SETTINGS.enableVoiceRealtime,
    chatMaxQuestionsPerVisitor: clampInt(
      input.chatMaxQuestionsPerVisitor,
      DEFAULT_PORTFOLIO_SETTINGS.chatMaxQuestionsPerVisitor,
      PORTFOLIO_SETTINGS_CONSTRAINTS.chatMaxQuestionsPerVisitorMin,
      PORTFOLIO_SETTINGS_CONSTRAINTS.chatMaxQuestionsPerVisitorMax
    ),
    chatMaxLlmPerVisitor: clampInt(
      input.chatMaxLlmPerVisitor,
      DEFAULT_PORTFOLIO_SETTINGS.chatMaxLlmPerVisitor,
      PORTFOLIO_SETTINGS_CONSTRAINTS.chatMaxLlmPerVisitorMin,
      PORTFOLIO_SETTINGS_CONSTRAINTS.chatMaxLlmPerVisitorMax
    ),
    chatMaxLiveSessionsPerVisitor: clampInt(
      input.chatMaxLiveSessionsPerVisitor,
      DEFAULT_PORTFOLIO_SETTINGS.chatMaxLiveSessionsPerVisitor,
      PORTFOLIO_SETTINGS_CONSTRAINTS.chatMaxLiveSessionsPerVisitorMin,
      PORTFOLIO_SETTINGS_CONSTRAINTS.chatMaxLiveSessionsPerVisitorMax
    ),
    chatMaxVoiceTurnsPerVisitor: clampInt(
      input.chatMaxVoiceTurnsPerVisitor,
      DEFAULT_PORTFOLIO_SETTINGS.chatMaxVoiceTurnsPerVisitor,
      PORTFOLIO_SETTINGS_CONSTRAINTS.chatMaxVoiceTurnsPerVisitorMin,
      PORTFOLIO_SETTINGS_CONSTRAINTS.chatMaxVoiceTurnsPerVisitorMax
    ),
    chatMaxVoiceRealtimeSessionsPerVisitor: clampInt(
      input.chatMaxVoiceRealtimeSessionsPerVisitor,
      DEFAULT_PORTFOLIO_SETTINGS.chatMaxVoiceRealtimeSessionsPerVisitor,
      PORTFOLIO_SETTINGS_CONSTRAINTS.chatMaxVoiceRealtimeSessionsPerVisitorMin,
      PORTFOLIO_SETTINGS_CONSTRAINTS.chatMaxVoiceRealtimeSessionsPerVisitorMax
    ),
    chatMaxVoiceRealtimeMinutesPerVisitor: clampInt(
      input.chatMaxVoiceRealtimeMinutesPerVisitor,
      DEFAULT_PORTFOLIO_SETTINGS.chatMaxVoiceRealtimeMinutesPerVisitor,
      PORTFOLIO_SETTINGS_CONSTRAINTS.chatMaxVoiceRealtimeMinutesPerVisitorMin,
      PORTFOLIO_SETTINGS_CONSTRAINTS.chatMaxVoiceRealtimeMinutesPerVisitorMax
    ),
    chatRateWindowHours: clampInt(
      input.chatRateWindowHours,
      DEFAULT_PORTFOLIO_SETTINGS.chatRateWindowHours,
      PORTFOLIO_SETTINGS_CONSTRAINTS.chatRateWindowHoursMin,
      PORTFOLIO_SETTINGS_CONSTRAINTS.chatRateWindowHoursMax
    ),
    chatLlmModel: clampString(
      input.chatLlmModel ?? DEFAULT_PORTFOLIO_SETTINGS.chatLlmModel,
      PORTFOLIO_SETTINGS_CONSTRAINTS.chatLlmModelMaxLength
    ),
    voiceSttModel: sanitizeVoiceModelId(
      input.voiceSttModel ?? DEFAULT_PORTFOLIO_SETTINGS.voiceSttModel
    ),
    voiceTtsVoiceId: sanitizeVoiceModelId(
      input.voiceTtsVoiceId ?? DEFAULT_PORTFOLIO_SETTINGS.voiceTtsVoiceId
    ),
    voiceRealtimeModel: sanitizeVoiceModelId(
      input.voiceRealtimeModel ?? DEFAULT_PORTFOLIO_SETTINGS.voiceRealtimeModel
    ),
    chatVoiceLocalesEnabled: sanitizeEnabledVoiceLocales(
      input.chatVoiceLocalesEnabled ?? DEFAULT_PORTFOLIO_SETTINGS.chatVoiceLocalesEnabled
    ),
    chatVoiceLocaleDefault: sanitizeVoiceLocaleDefault(
      input.chatVoiceLocaleDefault ?? DEFAULT_PORTFOLIO_SETTINGS.chatVoiceLocaleDefault,
      sanitizeEnabledVoiceLocales(
        input.chatVoiceLocalesEnabled ?? DEFAULT_PORTFOLIO_SETTINGS.chatVoiceLocalesEnabled
      )
    ),
    chatShowSuggestions:
      typeof input.chatShowSuggestions === 'boolean'
        ? input.chatShowSuggestions
        : DEFAULT_PORTFOLIO_SETTINGS.chatShowSuggestions,
    chatOfferLiveAgent:
      typeof input.chatOfferLiveAgent === 'boolean'
        ? input.chatOfferLiveAgent
        : DEFAULT_PORTFOLIO_SETTINGS.chatOfferLiveAgent,
    alertEmailEnabled:
      typeof input.alertEmailEnabled === 'boolean'
        ? input.alertEmailEnabled
        : DEFAULT_PORTFOLIO_SETTINGS.alertEmailEnabled,
    alertEmailUrgent:
      typeof input.alertEmailUrgent === 'boolean'
        ? input.alertEmailUrgent
        : DEFAULT_PORTFOLIO_SETTINGS.alertEmailUrgent,
    alertEmailWarning:
      typeof input.alertEmailWarning === 'boolean'
        ? input.alertEmailWarning
        : DEFAULT_PORTFOLIO_SETTINGS.alertEmailWarning,
    alertEmailDigest:
      typeof input.alertEmailDigest === 'boolean'
        ? input.alertEmailDigest
        : DEFAULT_PORTFOLIO_SETTINGS.alertEmailDigest,
    alertClassNewInquiry: sanitizeOwnerAlertClass(
      input.alertClassNewInquiry,
      DEFAULT_PORTFOLIO_SETTINGS.alertClassNewInquiry
    ),
    alertClassLiveChat: sanitizeOwnerAlertClass(
      input.alertClassLiveChat,
      DEFAULT_PORTFOLIO_SETTINGS.alertClassLiveChat
    ),
    alertClassRiskDownload: sanitizeOwnerAlertClass(
      input.alertClassRiskDownload,
      DEFAULT_PORTFOLIO_SETTINGS.alertClassRiskDownload
    ),
    alertClassUnusualTraffic: sanitizeOwnerAlertClass(
      input.alertClassUnusualTraffic,
      DEFAULT_PORTFOLIO_SETTINGS.alertClassUnusualTraffic
    ),
    alertClassChatLimit: sanitizeOwnerAlertClass(
      input.alertClassChatLimit,
      DEFAULT_PORTFOLIO_SETTINGS.alertClassChatLimit
    ),
    alertClassOverdueCrm: sanitizeOwnerAlertClass(
      input.alertClassOverdueCrm,
      DEFAULT_PORTFOLIO_SETTINGS.alertClassOverdueCrm
    ),
    enableOwnerAssistant:
      typeof input.enableOwnerAssistant === 'boolean'
        ? input.enableOwnerAssistant
        : DEFAULT_PORTFOLIO_SETTINGS.enableOwnerAssistant,
    enableOwnerAssistantForDelegates:
      typeof input.enableOwnerAssistantForDelegates === 'boolean'
        ? input.enableOwnerAssistantForDelegates
        : DEFAULT_PORTFOLIO_SETTINGS.enableOwnerAssistantForDelegates,
  };
}

const PORTFOLIO_SETTINGS_CHANGE_LABELS: Partial<Record<keyof PortfolioSettings, string>> = {
  availabilityStatus: 'Availability',
  availabilityText: 'Availability text',
  maintenanceMode: 'Maintenance mode',
  maintenanceMessage: 'Maintenance message',
  enableContactForm: 'Contact form',
  enableCvDownloads: 'CV downloads',
  strictOtpForAll: 'Strict OTP (legacy)',
  requireOtpForChat: 'OTP for chat',
  requireOtpForContact: 'OTP for contact',
  requireOtpForCv: 'OTP for CV',
  showAnnouncementsBadge: 'Announcements badge',
  enableAnnouncements: 'Announcements',
  enableResumeStudio: 'Resume studio',
  enableDigitalCard: 'Digital card',
  enableBooking: 'Book a call',
  bookingUrl: 'Booking link',
  requireOtpForBooking: 'OTP for booking',
  siteLocalesEnabled: 'Site languages',
  enableCommandPalette: 'Command palette',
  enableTerminal: 'Terminal',
  enablePwaInstall: 'PWA install',
  enablePortfolioArchitecture: 'Portfolio architecture',
  requireOtpForArchitecture: 'OTP for architecture',
  enableSkillFilter: 'Skill filter',
  enableReadingModes: 'Reading modes',
  enableScrollHud: 'Scroll HUD',
  enableSiteTelemetry: 'Site telemetry',
  enableRoleFit: 'Role-fit matcher',
  enableArcade: 'Arcade',
  arcadeGamesEnabled: 'Arcade games',
  arcadeFeaturedGame: 'Featured arcade game',
  showArcadeRecords: 'Arcade site records',
  enableCaseStudies: 'Case studies',
  requireOtpForCaseStudies: 'OTP for case studies',
  requireOtpForRoleFit: 'OTP for “Does he fit your role?”',
  caseStudiesEnabled: 'Case studies shown',
  incidentMode: 'Incident mode',
  incidentMessage: 'Incident message',
  notifyOnNewInquiry: 'New-inquiry alerts',
  enablePortfolioChat: 'Portfolio chat',
  enableLiveChat: 'Live chat',
  enableChatLlm: 'Grok LLM enrichment',
  enableVoiceAgent: 'Push-to-talk voice',
  enableVoiceRealtime: 'Live speech-to-speech',
  chatMaxQuestionsPerVisitor: 'Max questions / visitor',
  chatMaxLlmPerVisitor: 'Max LLM answers / visitor',
  chatMaxLiveSessionsPerVisitor: 'Max live sessions / visitor',
  chatMaxVoiceTurnsPerVisitor: 'Max push-to-talk turns / visitor',
  chatMaxVoiceRealtimeSessionsPerVisitor: 'Max live S2S sessions / visitor',
  chatMaxVoiceRealtimeMinutesPerVisitor: 'Max live S2S minutes / visitor',
  chatRateWindowHours: 'Rate window (hours)',
  chatLlmModel: 'Chat Grok model',
  voiceSttModel: 'Push-to-talk STT model',
  voiceTtsVoiceId: 'TTS voice',
  voiceRealtimeModel: 'Live S2S model',
  chatVoiceLocalesEnabled: 'Visitor languages',
  chatVoiceLocaleDefault: 'Default visitor language',
  chatShowSuggestions: 'Suggestion chips',
  chatOfferLiveAgent: 'Live-agent handoff',
  alertEmailEnabled: 'Alert emails',
  alertEmailUrgent: 'Urgent alert emails',
  alertEmailWarning: 'Warning alert emails',
  alertEmailDigest: 'Digest alert emails',
  alertClassNewInquiry: 'Alert class · new inquiry',
  alertClassLiveChat: 'Alert class · live chat',
  alertClassRiskDownload: 'Alert class · risk download',
  alertClassUnusualTraffic: 'Alert class · unusual traffic',
  alertClassChatLimit: 'Alert class · chat limit',
  alertClassOverdueCrm: 'Alert class · overdue CRM',
  enableOwnerAssistant: 'Owner assistant',
  enableOwnerAssistantForDelegates: 'Owner assistant for delegates',
};

/** Name of a setting as the Owner Console shows it. */
export function portfolioSettingLabel(key: string): string {
  return PORTFOLIO_SETTINGS_CHANGE_LABELS[key as keyof PortfolioSettings] || key;
}

function formatSettingsChangeValue(value: unknown): string {
  if (typeof value === 'boolean') return value ? 'on' : 'off';
  if (typeof value === 'number') return String(value);
  if (Array.isArray(value)) {
    const joined = value.map((v) => String(v)).join(', ');
    if (!joined) return '(default)';
    return joined.length > 28 ? `${joined.slice(0, 27)}…` : joined;
  }
  const text = String(value ?? '').trim();
  if (!text) return '(default)';
  return text.length > 28 ? `${text.slice(0, 27)}…` : text;
}

/** Human-readable diff for owner save toast (caps listed items). */
export function summarizePortfolioSettingsChanges(
  before: PortfolioSettings,
  after: PortfolioSettings,
  options?: { maxItems?: number }
): string {
  const maxItems = Math.min(8, Math.max(1, options?.maxItems ?? 4));
  const parts: string[] = [];
  const keys = Object.keys(PORTFOLIO_SETTINGS_CHANGE_LABELS) as Array<keyof PortfolioSettings>;

  for (const key of keys) {
    const prev = before[key];
    const next = after[key];
    if (Array.isArray(prev) || Array.isArray(next)) {
      if (JSON.stringify(prev) === JSON.stringify(next)) continue;
      const label = PORTFOLIO_SETTINGS_CHANGE_LABELS[key] || String(key);
      parts.push(`${label} → ${formatSettingsChangeValue(next)}`);
      if (parts.length >= maxItems) break;
      continue;
    }
    if (prev === next) continue;
    const label = PORTFOLIO_SETTINGS_CHANGE_LABELS[key] || String(key);
    if (typeof prev === 'boolean' && typeof next === 'boolean') {
      parts.push(`${next ? 'Enabled' : 'Disabled'} ${label.toLowerCase()}`);
    } else {
      parts.push(`${label} → ${formatSettingsChangeValue(next)}`);
    }
  }

  if (parts.length === 0) return 'No setting changes detected.';
  if (parts.length <= maxItems) return parts.join(' · ');
  const shown = parts.slice(0, maxItems);
  const rest = parts.length - maxItems;
  return `${shown.join(' · ')} · and ${rest} more`;
}

/** UX-only subset safe to expose on `portfolio_settings/public` (no caps/alerts/LLM). */
export type PublicPortfolioSettings = Pick<
  PortfolioSettings,
  | 'availabilityStatus'
  | 'availabilityText'
  | 'maintenanceMode'
  | 'maintenanceMessage'
  | 'enableContactForm'
  | 'enableCvDownloads'
  | 'showAnnouncementsBadge'
  | 'enableAnnouncements'
  | 'enableResumeStudio'
  | 'enableDigitalCard'
  | 'enableBooking'
  | 'bookingUrl'
  | 'requireOtpForBooking'
  | 'siteLocalesEnabled'
  | 'enableCommandPalette'
  | 'enableTerminal'
  | 'enablePwaInstall'
  | 'enablePortfolioArchitecture'
  | 'enableSkillFilter'
  | 'enableReadingModes'
  | 'enableScrollHud'
  | 'enableSiteTelemetry'
  | 'enableRoleFit'
  | 'enableArcade'
  | 'arcadeGamesEnabled'
  | 'arcadeFeaturedGame'
  | 'showArcadeRecords'
  | 'enableCaseStudies'
  | 'caseStudiesEnabled'
  | 'incidentMode'
  | 'incidentMessage'
  | 'enablePortfolioChat'
  | 'enableLiveChat'
  | 'chatShowSuggestions'
  | 'chatOfferLiveAgent'
>;

export function toPublicPortfolioSettings(settings: PortfolioSettings): PublicPortfolioSettings {
  return {
    availabilityStatus: settings.availabilityStatus,
    availabilityText: settings.availabilityText,
    maintenanceMode: settings.maintenanceMode,
    maintenanceMessage: settings.maintenanceMessage,
    enableContactForm: settings.enableContactForm,
    enableCvDownloads: settings.enableCvDownloads,
    showAnnouncementsBadge: settings.showAnnouncementsBadge,
    enableAnnouncements: settings.enableAnnouncements,
    enableResumeStudio: settings.enableResumeStudio,
    enableDigitalCard: settings.enableDigitalCard,
    // Gated: withhold the link (the server returns it after OTP) and hide the button if unset.
    enableBooking: settings.enableBooking && Boolean(settings.bookingUrl),
    bookingUrl: settings.requireOtpForBooking ? '' : settings.bookingUrl,
    requireOtpForBooking: settings.requireOtpForBooking,
    siteLocalesEnabled: [...settings.siteLocalesEnabled],
    enableCommandPalette: settings.enableCommandPalette,
    enableTerminal: settings.enableTerminal,
    enablePwaInstall: settings.enablePwaInstall,
    enablePortfolioArchitecture: settings.enablePortfolioArchitecture,
    enableSkillFilter: settings.enableSkillFilter,
    enableReadingModes: settings.enableReadingModes,
    enableScrollHud: settings.enableScrollHud,
    enableSiteTelemetry: settings.enableSiteTelemetry,
    enableRoleFit: settings.enableRoleFit,
    enableArcade: settings.enableArcade,
    arcadeGamesEnabled: [...settings.arcadeGamesEnabled],
    arcadeFeaturedGame: settings.arcadeFeaturedGame,
    showArcadeRecords: settings.showArcadeRecords,
    enableCaseStudies: settings.enableCaseStudies,
    caseStudiesEnabled: [...settings.caseStudiesEnabled],
    incidentMode: settings.incidentMode,
    incidentMessage: settings.incidentMessage,
    enablePortfolioChat: settings.enablePortfolioChat,
    enableLiveChat: settings.enableLiveChat,
    chatShowSuggestions: settings.chatShowSuggestions,
    chatOfferLiveAgent: settings.chatOfferLiveAgent,
  };
}

/** Merge a public UX snapshot onto defaults (private caps/alerts stay default until owner loads global). */
export function mergePublicPortfolioSettings(
  publicSlice: Partial<PublicPortfolioSettings> | null | undefined
): PortfolioSettings {
  return sanitizePortfolioSettings({
    ...DEFAULT_PORTFOLIO_SETTINGS,
    ...publicSlice,
  });
}

export type OwnerSettingsState =
  | { status: 'loading' }
  | { status: 'failed' }
  /** null: nothing has been saved yet. */
  | { status: 'ready'; settings: PortfolioSettings | null };

/**
 * The owner's full policy wins outright, whichever document arrives last. The public copy has the
 * booking link removed, so merging it on top would blank the link in the console and on the server.
 */
export function resolvePortfolioSettings(
  publicSlice: Partial<PublicPortfolioSettings> | null,
  owner: OwnerSettingsState | null
): PortfolioSettings {
  if (owner?.status === 'ready' && owner.settings) return owner.settings;
  return mergePublicPortfolioSettings(publicSlice);
}

/** Visitor-facing effective settings when incident mode is active. */
export function getEffectivePortfolioSettings(settings: PortfolioSettings): PortfolioSettings {
  if (!settings.incidentMode) return settings;
  return {
    ...settings,
    maintenanceMode: true,
    enableContactForm: false,
    enableCvDownloads: false,
    strictOtpForAll: true,
    requireOtpForChat: true,
    requireOtpForContact: true,
    requireOtpForCv: true,
    requireOtpForArchitecture: true,
    requireOtpForCaseStudies: true,
    requireOtpForRoleFit: true,
    requireOtpForBooking: true,
    enablePortfolioChat: false,
    enableLiveChat: false,
    enableChatLlm: false,
    enableVoiceAgent: false,
    enableVoiceRealtime: false,
    enableAnnouncements: false,
    enableResumeStudio: false,
    enableDigitalCard: false,
    enableBooking: false,
    enableCommandPalette: false,
    enableTerminal: false,
    enablePwaInstall: false,
    enableSkillFilter: false,
    enableReadingModes: false,
    enableScrollHud: false,
    enableSiteTelemetry: false,
    enableRoleFit: false,
    maintenanceMessage: settings.incidentMessage || settings.maintenanceMessage,
  };
}

export function validateAdminDelegateDraft(draft: AdminDelegateDraft): {
  valid: boolean;
  error?: string;
  normalized?: { uid: string; email: string };
} {
  const uid = clampString(draft.uid, ADMIN_DELEGATE_CONSTRAINTS.uidMaxLength);
  const email = clampString(draft.email, ADMIN_DELEGATE_CONSTRAINTS.emailMaxLength).toLowerCase();

  if (uid.length < ADMIN_DELEGATE_CONSTRAINTS.uidMinLength) {
    return { valid: false, error: 'Firebase UID is required.' };
  }
  if (!/^[a-zA-Z0-9_-]+$/.test(uid)) {
    return { valid: false, error: 'UID may only contain letters, numbers, underscores, and hyphens.' };
  }
  if (
    email.length < ADMIN_DELEGATE_CONSTRAINTS.emailMinLength ||
    !ADMIN_DELEGATE_CONSTRAINTS.emailPattern.test(email)
  ) {
    return { valid: false, error: 'Please enter a valid delegate email address.' };
  }

  return { valid: true, normalized: { uid, email } };
}

export function normalizeRuleValue(matchType: AccessRuleMatchType, rawValue: string): string {
  const trimmed = rawValue.trim().toLowerCase().slice(0, ACCESS_RULE_CONSTRAINTS.valueMaxLength);
  if (matchType === 'domain') {
    return trimmed.replace(/^@+/, '').replace(/^https?:\/\//, '').split('/')[0] || '';
  }
  return trimmed;
}

export function validateAccessRuleDraft(draft: AccessRuleDraft): {
  valid: boolean;
  error?: string;
  normalized?: {
    ruleType: AccessRuleType;
    matchType: AccessRuleMatchType;
    value: string;
    note: string;
  };
} {
  const ruleType: AccessRuleType = draft.ruleType === 'allow' ? 'allow' : 'block';
  const matchType: AccessRuleMatchType =
    draft.matchType === 'email' || draft.matchType === 'domain' || draft.matchType === 'ip'
      ? draft.matchType
      : 'domain';
  const value = normalizeRuleValue(matchType, draft.value || '');
  const note = clampString(draft.note || '', ACCESS_RULE_CONSTRAINTS.noteMaxLength);

  if (value.length < ACCESS_RULE_CONSTRAINTS.valueMinLength) {
    return { valid: false, error: 'Rule target must be at least 2 characters.' };
  }
  if (/\s/.test(value)) {
    return { valid: false, error: 'Rule value cannot contain whitespace.' };
  }
  if (matchType === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    return { valid: false, error: 'Please enter a valid email address.' };
  }
  if (matchType === 'domain' && !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(value)) {
    return { valid: false, error: 'Please enter a valid domain name (e.g. cisco.com).' };
  }
  if (matchType === 'ip' && !/^[0-9a-fA-F:.]+$/.test(value)) {
    return { valid: false, error: 'Please enter a valid IPv4 or IPv6 address.' };
  }

  return {
    valid: true,
    normalized: { ruleType, matchType, value, note },
  };
}

export interface CompactAccessRule {
  ruleType: AccessRuleType;
  matchType: AccessRuleMatchType;
  value: string;
  note?: string;
}

export function evaluateAccessRules(
  rules: CompactAccessRule[],
  context: { email?: string; ipAddress?: string }
): {
  blocked: boolean;
  allowlisted: boolean;
  matchedRule: CompactAccessRule | null;
} {
  const cleanEmail = (context.email || '').trim().toLowerCase();
  const emailDomain = cleanEmail.includes('@') ? cleanEmail.split('@').pop() || '' : '';
  const cleanIp = (context.ipAddress || '').trim().toLowerCase();

  const matches = (rule: CompactAccessRule): boolean => {
    const val = rule.value.trim().toLowerCase();
    if (!val) return false;
    if (rule.matchType === 'ip') return Boolean(cleanIp && cleanIp === val);
    if (rule.matchType === 'email') return Boolean(cleanEmail && cleanEmail === val);
    if (rule.matchType === 'domain') {
      return Boolean(emailDomain && (emailDomain === val || emailDomain.endsWith(`.${val}`)));
    }
    return false;
  };

  // Block rules take precedence over allow rules
  for (const rule of rules) {
    if (rule.ruleType === 'block' && matches(rule)) {
      return { blocked: true, allowlisted: false, matchedRule: rule };
    }
  }

  for (const rule of rules) {
    if (rule.ruleType === 'allow' && matches(rule)) {
      return { blocked: false, allowlisted: true, matchedRule: rule };
    }
  }

  return { blocked: false, allowlisted: false, matchedRule: null };
}
