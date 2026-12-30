/**
 * Optional Upstash Redis-backed shared state for multi-instance deployments.
 * Falls back to in-process memory when UPSTASH_REDIS_REST_URL / TOKEN are unset.
 */
import { Redis } from '@upstash/redis';
import {
  RATE_LIMIT_MAX_ENTRIES,
  RATE_LIMIT_MAX_REQUESTS,
  RATE_LIMIT_WINDOW_MS,
  createRateLimitBucket,
  isRateLimited,
  rateLimitRetryAfterSeconds,
  type RateLimitBucket,
} from './security.ts';
import { normalizeBookingUrl } from '../src/utils/booking.ts';
import {
  sanitizeEnabledVoiceLocales,
  sanitizeVoiceLocaleDefault,
} from '../src/utils/voiceLocales.ts';

export type RateLimitNamespace =
  | 'contact'
  | 'cv-access'
  | 'cv-event'
  | 'otp-email'
  | 'telemetry'
  | 'chat';

export interface RateLimitResult {
  limited: boolean;
  retryAfterSeconds: number;
  backend: 'memory' | 'redis';
}

export interface RuntimeOwnerPolicyPayload {
  rules: Array<{
    ruleType: 'allow' | 'block';
    matchType: 'email' | 'domain' | 'ip';
    value: string;
    note?: string;
  }>;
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
  alertClassNewInquiry: 'urgent' | 'warning' | 'digest' | 'off';
  alertClassLiveChat: 'urgent' | 'warning' | 'digest' | 'off';
  alertClassRiskDownload: 'urgent' | 'warning' | 'digest' | 'off';
  alertClassUnusualTraffic: 'urgent' | 'warning' | 'digest' | 'off';
  alertClassChatLimit: 'urgent' | 'warning' | 'digest' | 'off';
  alertClassOverdueCrm: 'urgent' | 'warning' | 'digest' | 'off';
  enableOwnerAssistant: boolean;
  enableOwnerAssistantForDelegates: boolean;
}

type AlertClass = RuntimeOwnerPolicyPayload['alertClassNewInquiry'];

function asAlertClass(value: unknown, fallback: AlertClass): AlertClass {
  return value === 'urgent' || value === 'warning' || value === 'digest' || value === 'off'
    ? value
    : fallback;
}

function createUpstashClient(): Redis | null {
  const url = (process.env.UPSTASH_REDIS_REST_URL || '').trim();
  const token = (process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();
  if (!url || !token) return null;
  try {
    return new Redis({ url, token });
  } catch {
    return null;
  }
}

const redis = createUpstashClient();

const memoryBuckets: Record<RateLimitNamespace, RateLimitBucket> = {
  contact: createRateLimitBucket(),
  'cv-access': createRateLimitBucket(),
  'cv-event': createRateLimitBucket(),
  'otp-email': createRateLimitBucket(),
  telemetry: createRateLimitBucket(),
  chat: createRateLimitBucket(),
};

export function isDistributedStoreEnabled(): boolean {
  return redis != null;
}

function checkMemoryRateLimit(
  namespace: RateLimitNamespace,
  cleanKey: string,
  options: { windowMs: number; maxRequests: number; now: number }
): RateLimitResult {
  const bucket = memoryBuckets[namespace];
  const limited = isRateLimited(cleanKey, bucket, {
    windowMs: options.windowMs,
    maxRequests: options.maxRequests,
    maxEntries: RATE_LIMIT_MAX_ENTRIES,
    now: options.now,
  });
  return {
    limited,
    retryAfterSeconds: limited ? rateLimitRetryAfterSeconds(cleanKey, bucket, options.now) : 0,
    backend: 'memory',
  };
}

export async function checkDistributedRateLimit(
  namespace: RateLimitNamespace,
  key: string,
  options: {
    windowMs?: number;
    maxRequests?: number;
    now?: number;
  } = {}
): Promise<RateLimitResult> {
  const windowMs = options.windowMs ?? RATE_LIMIT_WINDOW_MS;
  const maxRequests = options.maxRequests ?? RATE_LIMIT_MAX_REQUESTS;
  const now = options.now ?? Date.now();
  const cleanKey = key.trim().toLowerCase().slice(0, 200) || 'unknown';

  if (!redis) {
    return checkMemoryRateLimit(namespace, cleanKey, { windowMs, maxRequests, now });
  }

  const redisKey = `rl:${namespace}:${cleanKey}`;
  try {
    const count = await redis.incr(redisKey);
    if (count === 1) {
      await redis.pexpire(redisKey, windowMs);
    }
    if (count > maxRequests) {
      const ttlMs = await redis.pttl(redisKey);
      return {
        limited: true,
        retryAfterSeconds: Math.max(1, Math.ceil((ttlMs > 0 ? ttlMs : windowMs) / 1000)),
        backend: 'redis',
      };
    }
    return { limited: false, retryAfterSeconds: 0, backend: 'redis' };
  } catch (error) {
    // Fail closed when Redis is configured but unreachable — avoid per-replica bypass.
    console.error('Upstash rate-limit error; denying request (fail-closed):', error);
    return {
      limited: true,
      retryAfterSeconds: Math.max(1, Math.ceil(windowMs / 1000)),
      backend: 'redis',
    };
  }
}

const POLICY_REDIS_KEY = 'owner:runtime-policy';

let bookingOpen = false;
/** Whether visitors could book a call when the owner policy was last loaded; false until then. */
export const isBookingOpen = () => bookingOpen;

export async function loadDistributedOwnerPolicy(
  fallback: RuntimeOwnerPolicyPayload
): Promise<RuntimeOwnerPolicyPayload> {
  const policy = await readOwnerPolicy(fallback);
  bookingOpen = Boolean(policy.enableBooking && !policy.incidentMode && normalizeBookingUrl(policy.bookingUrl));
  return policy;
}

async function readOwnerPolicy(fallback: RuntimeOwnerPolicyPayload): Promise<RuntimeOwnerPolicyPayload> {
  if (!redis) return fallback;
  try {
    const raw = await redis.get<RuntimeOwnerPolicyPayload>(POLICY_REDIS_KEY);
    if (!raw || typeof raw !== 'object') return fallback;
    const clamp = (value: unknown, fb: number, min: number, max: number) => {
      const n = typeof value === 'number' ? value : Number(value);
      if (!Number.isFinite(n)) return fb;
      return Math.min(max, Math.max(min, Math.round(n)));
    };
    return {
      rules: Array.isArray(raw.rules) ? raw.rules.slice(0, 200) : fallback.rules,
      requireOtpForChat:
        typeof raw.requireOtpForChat === 'boolean'
          ? raw.requireOtpForChat
          : fallback.requireOtpForChat,
      requireOtpForContact:
        typeof raw.requireOtpForContact === 'boolean'
          ? raw.requireOtpForContact
          : fallback.requireOtpForContact,
      requireOtpForCv:
        typeof raw.requireOtpForCv === 'boolean'
          ? raw.requireOtpForCv
          : typeof raw.strictOtpForAll === 'boolean'
            ? Boolean(raw.strictOtpForAll)
            : fallback.requireOtpForCv,
      strictOtpForAll:
        typeof raw.requireOtpForCv === 'boolean'
          ? raw.requireOtpForCv
          : typeof raw.strictOtpForAll === 'boolean'
            ? Boolean(raw.strictOtpForAll)
            : fallback.strictOtpForAll,
      enableContactForm:
        typeof raw.enableContactForm === 'boolean' ? raw.enableContactForm : fallback.enableContactForm,
      enableCvDownloads:
        typeof raw.enableCvDownloads === 'boolean' ? raw.enableCvDownloads : fallback.enableCvDownloads,
      enablePwaInstall:
        typeof raw.enablePwaInstall === 'boolean' ? raw.enablePwaInstall : fallback.enablePwaInstall,
      enablePortfolioArchitecture:
        typeof raw.enablePortfolioArchitecture === 'boolean'
          ? raw.enablePortfolioArchitecture
          : fallback.enablePortfolioArchitecture,
      requireOtpForArchitecture:
        typeof raw.requireOtpForArchitecture === 'boolean'
          ? raw.requireOtpForArchitecture
          : fallback.requireOtpForArchitecture,
      enableCaseStudies:
        typeof raw.enableCaseStudies === 'boolean' ? raw.enableCaseStudies : fallback.enableCaseStudies,
      requireOtpForCaseStudies:
        typeof raw.requireOtpForCaseStudies === 'boolean'
          ? raw.requireOtpForCaseStudies
          : fallback.requireOtpForCaseStudies,
      requireOtpForRoleFit:
        typeof raw.requireOtpForRoleFit === 'boolean'
          ? raw.requireOtpForRoleFit
          : fallback.requireOtpForRoleFit,
      enableBooking: typeof raw.enableBooking === 'boolean' ? raw.enableBooking : fallback.enableBooking,
      bookingUrl: typeof raw.bookingUrl === 'string' ? raw.bookingUrl : fallback.bookingUrl,
      requireOtpForBooking:
        typeof raw.requireOtpForBooking === 'boolean'
          ? raw.requireOtpForBooking
          : fallback.requireOtpForBooking,
      enableSiteTelemetry:
        typeof raw.enableSiteTelemetry === 'boolean'
          ? raw.enableSiteTelemetry
          : fallback.enableSiteTelemetry,
      enableRoleFit: typeof raw.enableRoleFit === 'boolean' ? raw.enableRoleFit : fallback.enableRoleFit ?? true,
      enableArcade: typeof raw.enableArcade === 'boolean' ? raw.enableArcade : fallback.enableArcade,
      arcadeGamesEnabled: Array.isArray(raw.arcadeGamesEnabled)
        ? raw.arcadeGamesEnabled.filter((id): id is string => typeof id === 'string')
        : fallback.arcadeGamesEnabled,
      showArcadeRecords:
        typeof raw.showArcadeRecords === 'boolean' ? raw.showArcadeRecords : fallback.showArcadeRecords,
      incidentMode: Boolean(raw.incidentMode),
      notifyOnNewInquiry:
        typeof raw.notifyOnNewInquiry === 'boolean'
          ? raw.notifyOnNewInquiry
          : fallback.notifyOnNewInquiry,
      enablePortfolioChat:
        typeof raw.enablePortfolioChat === 'boolean'
          ? raw.enablePortfolioChat
          : fallback.enablePortfolioChat,
      enableLiveChat:
        typeof raw.enableLiveChat === 'boolean' ? raw.enableLiveChat : fallback.enableLiveChat,
      enableChatLlm:
        typeof raw.enableChatLlm === 'boolean' ? raw.enableChatLlm : fallback.enableChatLlm,
      enableVoiceAgent:
        typeof raw.enableVoiceAgent === 'boolean'
          ? raw.enableVoiceAgent
          : fallback.enableVoiceAgent,
      enableVoiceRealtime:
        typeof raw.enableVoiceRealtime === 'boolean'
          ? raw.enableVoiceRealtime
          : fallback.enableVoiceRealtime,
      chatMaxQuestionsPerVisitor: clamp(
        raw.chatMaxQuestionsPerVisitor,
        fallback.chatMaxQuestionsPerVisitor,
        1,
        200
      ),
      chatMaxLlmPerVisitor: clamp(raw.chatMaxLlmPerVisitor, fallback.chatMaxLlmPerVisitor, 0, 100),
      chatMaxLiveSessionsPerVisitor: clamp(
        raw.chatMaxLiveSessionsPerVisitor,
        fallback.chatMaxLiveSessionsPerVisitor,
        0,
        50
      ),
      chatMaxVoiceTurnsPerVisitor: clamp(
        raw.chatMaxVoiceTurnsPerVisitor,
        fallback.chatMaxVoiceTurnsPerVisitor,
        0,
        50
      ),
      chatMaxVoiceRealtimeSessionsPerVisitor: clamp(
        raw.chatMaxVoiceRealtimeSessionsPerVisitor,
        fallback.chatMaxVoiceRealtimeSessionsPerVisitor,
        0,
        20
      ),
      chatMaxVoiceRealtimeMinutesPerVisitor: clamp(
        raw.chatMaxVoiceRealtimeMinutesPerVisitor,
        fallback.chatMaxVoiceRealtimeMinutesPerVisitor,
        0,
        120
      ),
      chatRateWindowHours: clamp(raw.chatRateWindowHours, fallback.chatRateWindowHours, 1, 168),
      chatLlmModel:
        typeof raw.chatLlmModel === 'string' ? raw.chatLlmModel.slice(0, 64) : fallback.chatLlmModel,
      voiceSttModel:
        typeof raw.voiceSttModel === 'string'
          ? raw.voiceSttModel.replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 64)
          : fallback.voiceSttModel,
      voiceTtsVoiceId:
        typeof raw.voiceTtsVoiceId === 'string'
          ? raw.voiceTtsVoiceId.replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 64)
          : fallback.voiceTtsVoiceId,
      voiceRealtimeModel:
        typeof raw.voiceRealtimeModel === 'string'
          ? raw.voiceRealtimeModel.replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 64)
          : fallback.voiceRealtimeModel,
      chatVoiceLocalesEnabled: sanitizeEnabledVoiceLocales(
        raw.chatVoiceLocalesEnabled ?? fallback.chatVoiceLocalesEnabled
      ),
      chatVoiceLocaleDefault: sanitizeVoiceLocaleDefault(
        raw.chatVoiceLocaleDefault ?? fallback.chatVoiceLocaleDefault,
        sanitizeEnabledVoiceLocales(
          raw.chatVoiceLocalesEnabled ?? fallback.chatVoiceLocalesEnabled
        )
      ),
      chatShowSuggestions:
        typeof raw.chatShowSuggestions === 'boolean'
          ? raw.chatShowSuggestions
          : fallback.chatShowSuggestions,
      chatOfferLiveAgent:
        typeof raw.chatOfferLiveAgent === 'boolean'
          ? raw.chatOfferLiveAgent
          : fallback.chatOfferLiveAgent,
      alertEmailEnabled:
        typeof raw.alertEmailEnabled === 'boolean'
          ? raw.alertEmailEnabled
          : fallback.alertEmailEnabled,
      alertEmailUrgent:
        typeof raw.alertEmailUrgent === 'boolean' ? raw.alertEmailUrgent : fallback.alertEmailUrgent,
      alertEmailWarning:
        typeof raw.alertEmailWarning === 'boolean'
          ? raw.alertEmailWarning
          : fallback.alertEmailWarning,
      alertEmailDigest:
        typeof raw.alertEmailDigest === 'boolean' ? raw.alertEmailDigest : fallback.alertEmailDigest,
      alertClassNewInquiry: asAlertClass(raw.alertClassNewInquiry, fallback.alertClassNewInquiry),
      alertClassLiveChat: asAlertClass(raw.alertClassLiveChat, fallback.alertClassLiveChat),
      alertClassRiskDownload: asAlertClass(
        raw.alertClassRiskDownload,
        fallback.alertClassRiskDownload
      ),
      alertClassUnusualTraffic: asAlertClass(
        raw.alertClassUnusualTraffic,
        fallback.alertClassUnusualTraffic
      ),
      alertClassChatLimit: asAlertClass(raw.alertClassChatLimit, fallback.alertClassChatLimit),
      alertClassOverdueCrm: asAlertClass(raw.alertClassOverdueCrm, fallback.alertClassOverdueCrm),
      enableOwnerAssistant:
        typeof raw.enableOwnerAssistant === 'boolean'
          ? raw.enableOwnerAssistant
          : fallback.enableOwnerAssistant,
      enableOwnerAssistantForDelegates:
        typeof raw.enableOwnerAssistantForDelegates === 'boolean'
          ? raw.enableOwnerAssistantForDelegates
          : fallback.enableOwnerAssistantForDelegates,
    };
  } catch (error) {
    // Fail closed: when Redis is configured but unreachable, lock down visitor features
    // rather than applying a potentially stale in-process fallback.
    console.error('Upstash policy load error; failing closed (incident lockdown):', error);
    return {
      ...fallback,
      incidentMode: true,
      enableContactForm: false,
      enableCvDownloads: false,
      enablePwaInstall: false,
      enableSiteTelemetry: false,
      enablePortfolioChat: false,
      enableLiveChat: false,
      enableChatLlm: false,
      enableVoiceAgent: false,
      enableVoiceRealtime: false,
      strictOtpForAll: true,
      requireOtpForChat: true,
      requireOtpForContact: true,
      requireOtpForCv: true,
      requireOtpForArchitecture: true,
      requireOtpForCaseStudies: true,
      requireOtpForRoleFit: true,
      enableBooking: false,
      requireOtpForBooking: true,
      notifyOnNewInquiry: fallback.notifyOnNewInquiry,
    };
  }
}

export async function saveDistributedOwnerPolicy(
  policy: RuntimeOwnerPolicyPayload
): Promise<boolean> {
  if (!redis) return true;
  try {
    await redis.set(POLICY_REDIS_KEY, policy);
    return true;
  } catch (error) {
    console.error('Upstash policy save error:', error);
    return false;
  }
}

export interface ChatQuotaIncrResult {
  count: number;
  ttlMs: number;
  backend: 'memory' | 'redis';
  error?: boolean;
}

/**
 * Shared per-visitor chat quota counter (fixed window bucket).
 * When Redis is configured, all Cloud Run replicas share the same counter.
 * On Redis errors, returns error:true so callers can fail closed.
 */
export async function incrDistributedChatQuota(
  visitorKey: string,
  kind: string,
  windowMs: number,
  amount = 1
): Promise<ChatQuotaIncrResult> {
  const cleanKey = visitorKey.trim().slice(0, 64) || 'unknown';
  const cleanKind = kind.trim().slice(0, 32) || 'question';
  const delta = Math.max(1, Math.min(120, Math.floor(amount)));
  const span = Math.max(1_000, windowMs);
  const now = Date.now();
  const bucket = Math.floor(now / span);
  const resetAtMs = (bucket + 1) * span;

  if (!redis) {
    return { count: 0, ttlMs: resetAtMs - now, backend: 'memory' };
  }

  const redisKey = `chatq:${cleanKind}:${cleanKey}:${bucket}`;
  try {
    const count =
      delta === 1 ? await redis.incr(redisKey) : await redis.incrby(redisKey, delta);
    if (count === delta) {
      await redis.pexpire(redisKey, span);
    }
    const ttlMs = await redis.pttl(redisKey);
    return {
      count,
      ttlMs: ttlMs > 0 ? ttlMs : resetAtMs - now,
      backend: 'redis',
    };
  } catch (error) {
    console.error('Upstash chat-quota error; fail-closed:', error);
    return { count: Number.MAX_SAFE_INTEGER, ttlMs: Math.ceil(span / 1000) * 1000, backend: 'redis', error: true };
  }
}

/** Generic JSON KV helpers for OTP / chat session sharing across replicas. */
export async function redisSetJson(
  key: string,
  value: unknown,
  ttlMs?: number
): Promise<{ ok: boolean; backend: 'memory' | 'redis' }> {
  if (!redis) return { ok: true, backend: 'memory' };
  const clean = key.trim().slice(0, 200);
  try {
    if (ttlMs && ttlMs > 0) {
      await redis.set(clean, value, { px: Math.floor(ttlMs) });
    } else {
      await redis.set(clean, value);
    }
    return { ok: true, backend: 'redis' };
  } catch (error) {
    console.error('Upstash redisSetJson error:', error);
    return { ok: false, backend: 'redis' };
  }
}

export async function redisGetJson<T>(
  key: string
): Promise<{ value: T | null; backend: 'memory' | 'redis'; error?: boolean }> {
  if (!redis) return { value: null, backend: 'memory' };
  const clean = key.trim().slice(0, 200);
  try {
    const raw = await redis.get<T>(clean);
    return { value: raw ?? null, backend: 'redis' };
  } catch (error) {
    console.error('Upstash redisGetJson error:', error);
    return { value: null, backend: 'redis', error: true };
  }
}

/** @returns `null` when Redis is not configured; otherwise keys removed (0 if absent). */
export async function redisDel(key: string): Promise<number | null> {
  if (!redis) return null;
  const clean = key.trim().slice(0, 200);
  try {
    return await redis.del(clean);
  } catch (error) {
    console.error('Upstash redisDel error:', error);
    return 0;
  }
}

export async function peekDistributedChatQuota(
  visitorKey: string,
  kind: string,
  windowMs: number
): Promise<ChatQuotaIncrResult> {
  const cleanKey = visitorKey.trim().slice(0, 64) || 'unknown';
  const cleanKind = kind.trim().slice(0, 32) || 'question';
  const span = Math.max(1_000, windowMs);
  const now = Date.now();
  const bucket = Math.floor(now / span);
  const resetAtMs = (bucket + 1) * span;

  if (!redis) {
    return { count: 0, ttlMs: resetAtMs - now, backend: 'memory' };
  }

  const redisKey = `chatq:${cleanKind}:${cleanKey}:${bucket}`;
  try {
    const raw = await redis.get<number>(redisKey);
    const count = typeof raw === 'number' && Number.isFinite(raw) ? raw : 0;
    const ttlMs = await redis.pttl(redisKey);
    return {
      count,
      ttlMs: ttlMs > 0 ? ttlMs : resetAtMs - now,
      backend: 'redis',
    };
  } catch (error) {
    console.error('Upstash chat-quota peek error; fail-closed:', error);
    return { count: Number.MAX_SAFE_INTEGER, ttlMs: Math.ceil(span / 1000) * 1000, backend: 'redis', error: true };
  }
}
