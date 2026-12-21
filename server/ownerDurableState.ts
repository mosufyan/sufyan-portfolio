/**
 * Pure helpers for durable owner metrics / chat snapshots (Firestore + Redis).
 * Keeps merge/sanitize logic testable without Admin SDK or Upstash.
 */

import {
  emptyEngagement,
  emptyVitals,
  mergeEngagement,
  mergeVitals,
  sanitizeEngagement,
  sanitizeVitals,
  type EngagementState,
  type VitalsState,
} from '../src/utils/siteInsights.ts';

export const SITE_TELEMETRY_UNIQUE_EMAIL_CAP = 500;

/** Actions counted once per browser (see src/utils/uniqueVisitor.ts). */
export const UNIQUE_VISITOR_KINDS = [
  'pageview',
  'architecture_view',
  'pwa_install',
  'vcf_download',
  'qr_download',
  'social_card_download',
  'booking_click',
] as const;
export type UniqueVisitorKind = (typeof UNIQUE_VISITOR_KINDS)[number];

/**
 * Counting period. Totals saved under any other value are ignored, so changing it resets every
 * counter once, and no older server copy can merge the previous totals back in.
 * 2026-12-15: reset because local test runs had been added to the live totals.
 * 2026-12-15b: reset again. While 1.3.26 rolled out, the 1.3.25 copy flushed its old totals on
 * shutdown with a Firestore merge, which kept the new period label on the old numbers. Saves now
 * replace the whole document, so an older copy can only write its own, ignored, period.
 */
export const TELEMETRY_PERIOD = '2026-12-15b';

export interface SiteTelemetryState {
  period: string;
  pageviews: number;
  ogShares: number;
  ogByTrack: Record<string, number>;
  architectureViews: number;
  architectureUniqueEmails: string[];
  pwaInstalls: number;
  pwaUniqueEmails: string[];
  /** Digital Card studio — Save Contact (.vcf) downloads. */
  vcfDownloads: number;
  vcfUniqueEmails: string[];
  /** Digital Card studio — QR PNG downloads (URL or vCard QR). */
  qrDownloads: number;
  qrUniqueEmails: string[];
  /** Digital Card studio — 1200×630 social share PNG downloads. */
  socialCardDownloads: number;
  socialCardUniqueEmails: string[];
  /** Contact / palette "Book a call" scheduling link clicks. */
  bookingClicks: number;
  bookingUniqueEmails: string[];
  /** Browsers counted once per action, verified email or not. */
  uniqueVisitors: Partial<Record<UniqueVisitorKind, number>>;
  /** When per-browser counting began; earlier totals have no unique count. */
  uniqueSinceIso: string;
  /** Real-user Core Web Vitals histograms (see src/utils/siteInsights.ts). */
  vitals: VitalsState;
  /** Section time, scroll depth, skill filters, and role-fit runs. */
  engagement: EngagementState;
  updatedAtIso: string;
}

const OG_TRACKS = ['executive', 'security', 'platform', 'ai'] as const;

export function emptySiteTelemetry(now = new Date()): SiteTelemetryState {
  return {
    period: TELEMETRY_PERIOD,
    pageviews: 0,
    ogShares: 0,
    ogByTrack: {},
    architectureViews: 0,
    architectureUniqueEmails: [],
    pwaInstalls: 0,
    pwaUniqueEmails: [],
    vcfDownloads: 0,
    vcfUniqueEmails: [],
    qrDownloads: 0,
    qrUniqueEmails: [],
    socialCardDownloads: 0,
    socialCardUniqueEmails: [],
    bookingClicks: 0,
    bookingUniqueEmails: [],
    uniqueVisitors: {},
    uniqueSinceIso: '',
    vitals: emptyVitals(),
    engagement: emptyEngagement(),
    updatedAtIso: now.toISOString(),
  };
}

/** Lowercase unique emails, capped for durable storage. */
export function sanitizeUniqueEmails(raw: unknown, cap = SITE_TELEMETRY_UNIQUE_EMAIL_CAP): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const e = item.trim().toLowerCase();
    if (!e || e.length > 254 || !e.includes('@') || seen.has(e)) continue;
    seen.add(e);
    out.push(e);
    if (out.length >= cap) break;
  }
  return out;
}

export function unionUniqueEmails(
  a: string[],
  b: string[],
  cap = SITE_TELEMETRY_UNIQUE_EMAIL_CAP
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const e of [...a, ...b]) {
    if (seen.has(e)) continue;
    seen.add(e);
    out.push(e);
    if (out.length >= cap) break;
  }
  return out;
}

export function addUniqueEmail(
  list: string[],
  email: string,
  cap = SITE_TELEMETRY_UNIQUE_EMAIL_CAP
): string[] {
  const e = email.trim().toLowerCase();
  if (!e || !e.includes('@') || list.includes(e) || list.length >= cap) return list;
  return [...list, e];
}

export function sanitizeOgByTrack(raw: unknown): Record<string, number> {
  const out: Record<string, number> = Object.create(null);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  const src = raw as Record<string, unknown>;
  for (const id of OG_TRACKS) {
    const n = Number(src[id]);
    if (Number.isFinite(n) && n > 0) out[id] = Math.floor(n);
  }
  return out;
}

export function sanitizeUniqueVisitors(raw: unknown): SiteTelemetryState['uniqueVisitors'] {
  const out: SiteTelemetryState['uniqueVisitors'] = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  const src = raw as Record<string, unknown>;
  for (const kind of UNIQUE_VISITOR_KINDS) {
    const n = Math.floor(Number(src[kind]));
    if (Number.isFinite(n) && n > 0) out[kind] = n;
  }
  return out;
}

/** Add one browser that has not been counted for this action before. */
export function addUniqueVisitor(
  state: SiteTelemetryState,
  kind: UniqueVisitorKind,
  now = new Date()
): SiteTelemetryState {
  return {
    ...state,
    uniqueVisitors: { ...state.uniqueVisitors, [kind]: (state.uniqueVisitors[kind] || 0) + 1 },
    uniqueSinceIso: state.uniqueSinceIso || now.toISOString(),
  };
}

/** Browsers counted for an action, never below the verified emails recorded for it. */
export function uniqueVisitorTotal(
  state: SiteTelemetryState,
  kind: UniqueVisitorKind,
  verifiedEmails: string[] = []
): number {
  return Math.max(state.uniqueVisitors[kind] || 0, verifiedEmails.length);
}

export function sanitizeSiteTelemetry(raw: unknown): SiteTelemetryState {
  const defaults = emptySiteTelemetry();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return defaults;
  const parsed = raw as Partial<SiteTelemetryState>;
  if (parsed.period !== TELEMETRY_PERIOD) return defaults;
  return {
    period: TELEMETRY_PERIOD,
    pageviews: Math.max(0, Math.floor(Number(parsed.pageviews) || 0)),
    ogShares: Math.max(0, Math.floor(Number(parsed.ogShares) || 0)),
    ogByTrack: sanitizeOgByTrack(parsed.ogByTrack),
    architectureViews: Math.max(0, Math.floor(Number(parsed.architectureViews) || 0)),
    architectureUniqueEmails: sanitizeUniqueEmails(parsed.architectureUniqueEmails),
    pwaInstalls: Math.max(0, Math.floor(Number(parsed.pwaInstalls) || 0)),
    pwaUniqueEmails: sanitizeUniqueEmails(parsed.pwaUniqueEmails),
    vcfDownloads: Math.max(0, Math.floor(Number(parsed.vcfDownloads) || 0)),
    vcfUniqueEmails: sanitizeUniqueEmails(parsed.vcfUniqueEmails),
    qrDownloads: Math.max(0, Math.floor(Number(parsed.qrDownloads) || 0)),
    qrUniqueEmails: sanitizeUniqueEmails(parsed.qrUniqueEmails),
    socialCardDownloads: Math.max(0, Math.floor(Number(parsed.socialCardDownloads) || 0)),
    socialCardUniqueEmails: sanitizeUniqueEmails(parsed.socialCardUniqueEmails),
    bookingClicks: Math.max(0, Math.floor(Number(parsed.bookingClicks) || 0)),
    bookingUniqueEmails: sanitizeUniqueEmails(parsed.bookingUniqueEmails),
    uniqueVisitors: sanitizeUniqueVisitors(parsed.uniqueVisitors),
    uniqueSinceIso:
      typeof parsed.uniqueSinceIso === 'string' && Date.parse(parsed.uniqueSinceIso)
        ? parsed.uniqueSinceIso
        : '',
    vitals: sanitizeVitals(parsed.vitals),
    engagement: sanitizeEngagement(parsed.engagement),
    updatedAtIso:
      typeof parsed.updatedAtIso === 'string' && parsed.updatedAtIso
        ? parsed.updatedAtIso
        : defaults.updatedAtIso,
  };
}

/** Prefer the higher counters so a stale empty replica cannot wipe durable state. */
export function mergeSiteTelemetry(
  local: SiteTelemetryState,
  remote: SiteTelemetryState
): SiteTelemetryState {
  const ogByTrack: Record<string, number> = { ...local.ogByTrack };
  for (const id of OG_TRACKS) {
    const a = Number(local.ogByTrack[id]) || 0;
    const b = Number(remote.ogByTrack[id]) || 0;
    const max = Math.max(a, b);
    if (max > 0) ogByTrack[id] = max;
    else delete ogByTrack[id];
  }
  const uniqueVisitors: SiteTelemetryState['uniqueVisitors'] = {};
  for (const kind of UNIQUE_VISITOR_KINDS) {
    const max = Math.max(local.uniqueVisitors[kind] || 0, remote.uniqueVisitors[kind] || 0);
    if (max > 0) uniqueVisitors[kind] = max;
  }
  const localTs = Date.parse(local.updatedAtIso) || 0;
  const remoteTs = Date.parse(remote.updatedAtIso) || 0;
  return {
    period: TELEMETRY_PERIOD,
    pageviews: Math.max(local.pageviews, remote.pageviews),
    ogShares: Math.max(local.ogShares, remote.ogShares),
    ogByTrack,
    architectureViews: Math.max(local.architectureViews, remote.architectureViews),
    architectureUniqueEmails: unionUniqueEmails(
      local.architectureUniqueEmails,
      remote.architectureUniqueEmails
    ),
    pwaInstalls: Math.max(local.pwaInstalls, remote.pwaInstalls),
    pwaUniqueEmails: unionUniqueEmails(local.pwaUniqueEmails, remote.pwaUniqueEmails),
    vcfDownloads: Math.max(local.vcfDownloads, remote.vcfDownloads),
    vcfUniqueEmails: unionUniqueEmails(local.vcfUniqueEmails, remote.vcfUniqueEmails),
    qrDownloads: Math.max(local.qrDownloads, remote.qrDownloads),
    qrUniqueEmails: unionUniqueEmails(local.qrUniqueEmails, remote.qrUniqueEmails),
    socialCardDownloads: Math.max(local.socialCardDownloads, remote.socialCardDownloads),
    socialCardUniqueEmails: unionUniqueEmails(
      local.socialCardUniqueEmails,
      remote.socialCardUniqueEmails
    ),
    bookingClicks: Math.max(local.bookingClicks, remote.bookingClicks),
    bookingUniqueEmails: unionUniqueEmails(local.bookingUniqueEmails, remote.bookingUniqueEmails),
    uniqueVisitors,
    uniqueSinceIso: [local.uniqueSinceIso, remote.uniqueSinceIso].filter(Boolean).sort()[0] || '',
    vitals: mergeVitals(local.vitals, remote.vitals),
    engagement: mergeEngagement(local.engagement, remote.engagement),
    updatedAtIso: remoteTs >= localTs ? remote.updatedAtIso : local.updatedAtIso,
  };
}

export const OWNER_METRICS_SITE_DOC = 'site';
export const OWNER_METRICS_CHAT_DOC = 'chat_cache';
export const OWNER_METRICS_COLLECTION = 'owner_metrics';
export const SITE_TELEMETRY_REDIS_KEY = 'owner:site-telemetry';
