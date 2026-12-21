import {
  normalizeContactTriageStatus,
  sanitizeContactTriageUpdate,
  type ContactMessageLogRecord,
  type ContactTriageStatus,
  type LeadCrmFields,
} from '../src/utils/contactMessageLogValidation.ts';
import type { CvDownloadLogRecord } from '../src/utils/cvDownloadLogValidation.ts';
import {
  sanitizeOwnerAlertClass,
  type OwnerAlertClass,
} from '../src/utils/ownerGovernance.ts';
import { computeFunnelSnapshot } from '../src/utils/ownerTracking.ts';
import {
  adminDeleteFirestoreDocument,
  adminGetFirestoreDocument,
  adminListFirestoreDocuments,
  adminUpdateFirestoreDocument,
  adminFirestoreServerTimestamp,
} from './firebaseAdmin.ts';
import { planRulesAdd, type RulesAddPayload } from './ownerAssistantRules.ts';

const CONTACT_COLLECTION = 'contact_messages';
const CV_DOWNLOADS_COLLECTION = 'cv_downloads';

export const OWNER_ASSISTANT_PATCHABLE_ALERT_KEYS = new Set<string>([
  'notifyOnNewInquiry',
  'alertEmailEnabled',
  'alertEmailUrgent',
  'alertEmailWarning',
  'alertEmailDigest',
  'alertClassNewInquiry',
  'alertClassLiveChat',
  'alertClassRiskDownload',
  'alertClassUnusualTraffic',
  'alertClassChatLimit',
  'alertClassOverdueCrm',
]);

export type OwnerAssistantAlertsSnapshot = Record<string, unknown>;

export type MessagesTriageUpdatePayload = {
  messageId: string;
  triageStatus: ContactTriageStatus;
  /** Omitted means leave the existing note unchanged on apply. */
  ownerNote?: string;
};

export type MessagesCrmUpdatePayload = {
  messageId: string;
  /** Only keys present in the plan are written; omitted CRM fields are preserved. */
  crm: Partial<LeadCrmFields>;
  ownerNote?: string;
  triageStatus?: ContactTriageStatus;
};

export type MessagesSendReplyPayload = {
  messageId: string;
  subject: string;
  body: string;
};

export type DownloadsDeletePayload = { downloadId: string };

export type DownloadsQuickRulePayload = RulesAddPayload & {
  sourceDownloadId?: string;
};

export type ChatSessionMutationPayload = {
  sessionId: string;
  text?: string;
  note?: string;
};

export type AlertsPatchPayload = { patch: Record<string, boolean | OwnerAlertClass> };

function firestoreTimestampMs(data: Record<string, unknown>, field: string): number | null {
  const raw = data[field];
  if (raw && typeof raw === 'object' && raw !== null && 'toMillis' in raw) {
    const ms = (raw as { toMillis?: () => number }).toMillis?.();
    if (typeof ms === 'number' && Number.isFinite(ms)) return ms;
  }
  if (typeof data[`${field}Ms`] === 'number' && Number.isFinite(data[`${field}Ms`])) {
    return Math.floor(data[`${field}Ms`] as number);
  }
  return null;
}

export function mapContactMessageDoc(
  docId: string,
  data: Record<string, unknown>
): ContactMessageLogRecord | null {
  const messageId = typeof data.messageId === 'string' ? data.messageId : docId;
  const createdAtMs = firestoreTimestampMs(data, 'createdAt') ?? Date.now();
  const triagedAtMs = firestoreTimestampMs(data, 'triagedAt');
  const senderEmail = typeof data.senderEmail === 'string' ? data.senderEmail : '';
  if (!senderEmail) return null;

  const sanitized = sanitizeContactTriageUpdate({
    triageStatus: data.triageStatus,
    ownerNote: data.ownerNote,
    leadCompany: data.leadCompany,
    leadRole: data.leadRole,
    leadSource: data.leadSource,
    leadPriority: data.leadPriority,
    leadNextAction: data.leadNextAction,
    leadNextActionDueAtMs: data.leadNextActionDueAtMs,
    leadOutcome: data.leadOutcome,
  });

  return {
    messageId,
    senderName: typeof data.senderName === 'string' ? data.senderName : '',
    senderEmail,
    senderPhone: typeof data.senderPhone === 'string' ? data.senderPhone : '',
    subject: typeof data.subject === 'string' ? data.subject : '',
    message: typeof data.message === 'string' ? data.message : '',
    theme: data.theme === 'light' ? 'light' : 'dark',
    accent: data.accent === 'amber' ? 'amber' : data.accent === 'cyan' ? 'cyan' : undefined,
    ipAddress: typeof data.ipAddress === 'string' ? data.ipAddress : '',
    country: typeof data.country === 'string' ? data.country : 'Unknown',
    region: typeof data.region === 'string' ? data.region : '',
    city: typeof data.city === 'string' ? data.city : '',
    isp: typeof data.isp === 'string' ? data.isp : '',
    asn: typeof data.asn === 'string' ? data.asn : '',
    timezone: typeof data.timezone === 'string' ? data.timezone : '',
    clientTimezone: typeof data.clientTimezone === 'string' ? data.clientTimezone : '',
    isVpnSuspected: Boolean(data.isVpnSuspected),
    riskLevel:
      data.riskLevel === 'high' || data.riskLevel === 'medium' ? data.riskLevel : 'low',
    riskReasons: typeof data.riskReasons === 'string' ? data.riskReasons : '',
    referrer: typeof data.referrer === 'string' ? data.referrer : '',
    userAgent: typeof data.userAgent === 'string' ? data.userAgent : '',
    triageStatus: sanitized.triageStatus,
    ownerNote: sanitized.ownerNote,
    leadCompany: sanitized.leadCompany,
    leadRole: sanitized.leadRole,
    leadSource: sanitized.leadSource,
    leadPriority: sanitized.leadPriority,
    leadNextAction: sanitized.leadNextAction,
    leadNextActionDueAtMs: sanitized.leadNextActionDueAtMs,
    leadOutcome: sanitized.leadOutcome,
    triagedAtMs,
    createdAtMs,
    createdAtIso: new Date(createdAtMs).toISOString(),
  };
}

export function mapCvDownloadDoc(
  docId: string,
  data: Record<string, unknown>
): CvDownloadLogRecord | null {
  const downloadId = typeof data.downloadId === 'string' ? data.downloadId : docId;
  const createdAtMs = firestoreTimestampMs(data, 'createdAt') ?? Date.now();
  const visitorEmail = typeof data.visitorEmail === 'string' ? data.visitorEmail : '';
  if (!downloadId || downloadId.length < 4) return null;

  const action =
    data.action === 'pdf' ||
    data.action === 'print' ||
    data.action === 'ats' ||
    data.action === 'install' ||
    data.action === 'architecture' ||
    data.action === 'casestudies' ||
    data.action === 'rolefit' ||
    data.action === 'booking'
      ? data.action
      : 'pdf';
  const verificationStatus =
    data.verificationStatus === 'otp_verified' ||
    data.verificationStatus === 'mx_verified' ||
    data.verificationStatus === 'phone_only' ||
    data.verificationStatus === 'repeat_session'
      ? data.verificationStatus
      : 'mx_verified';
  const riskLevel =
    data.riskLevel === 'high' || data.riskLevel === 'medium' ? data.riskLevel : 'low';

  return {
    downloadId,
    sessionId: typeof data.sessionId === 'string' ? data.sessionId : '',
    visitorName: typeof data.visitorName === 'string' ? data.visitorName : '',
    visitorEmail,
    visitorPhone: typeof data.visitorPhone === 'string' ? data.visitorPhone : '',
    reason: typeof data.reason === 'string' ? data.reason : '',
    action,
    formatLabel: typeof data.formatLabel === 'string' ? data.formatLabel : '',
    theme: data.theme === 'light' ? 'light' : 'dark',
    accent: data.accent === 'amber' ? 'amber' : data.accent === 'cyan' ? 'cyan' : undefined,
    verificationStatus,
    ipAddress: typeof data.ipAddress === 'string' ? data.ipAddress : '',
    country: typeof data.country === 'string' ? data.country : 'Unknown',
    region: typeof data.region === 'string' ? data.region : '',
    city: typeof data.city === 'string' ? data.city : '',
    isp: typeof data.isp === 'string' ? data.isp : '',
    asn: typeof data.asn === 'string' ? data.asn : '',
    timezone: typeof data.timezone === 'string' ? data.timezone : '',
    clientTimezone: typeof data.clientTimezone === 'string' ? data.clientTimezone : '',
    isVpnSuspected: Boolean(data.isVpnSuspected),
    isProxy: Boolean(data.isProxy),
    isHosting: Boolean(data.isHosting),
    timezoneMismatch: Boolean(data.timezoneMismatch),
    riskLevel,
    riskReasons: typeof data.riskReasons === 'string' ? data.riskReasons : '',
    referrer: typeof data.referrer === 'string' ? data.referrer : '',
    userAgent: typeof data.userAgent === 'string' ? data.userAgent : '',
    isSubsequent: Boolean(data.isSubsequent),
    createdAtMs,
    createdAtIso: new Date(createdAtMs).toISOString(),
  };
}

export async function ownerAssistantListContactMessages(): Promise<ContactMessageLogRecord[]> {
  const docs = await adminListFirestoreDocuments(CONTACT_COLLECTION);
  const items: ContactMessageLogRecord[] = [];
  for (const row of docs) {
    const mapped = mapContactMessageDoc(row.id, row.data);
    if (mapped) items.push(mapped);
  }
  items.sort((a, b) => b.createdAtMs - a.createdAtMs);
  return items.slice(0, 250);
}

export async function ownerAssistantListCvDownloads(): Promise<CvDownloadLogRecord[]> {
  const docs = await adminListFirestoreDocuments(CV_DOWNLOADS_COLLECTION);
  const items: CvDownloadLogRecord[] = [];
  for (const row of docs) {
    const mapped = mapCvDownloadDoc(row.id, row.data);
    if (mapped) items.push(mapped);
  }
  items.sort((a, b) => b.createdAtMs - a.createdAtMs);
  return items.slice(0, 250);
}

function matchesSearch(haystack: string[], term: string): boolean {
  if (!term) return true;
  const q = term.toLowerCase();
  return haystack.some((part) => part.toLowerCase().includes(q));
}

export function searchContactMessages(
  items: ContactMessageLogRecord[],
  args: Record<string, unknown>
): ContactMessageLogRecord[] {
  const query = typeof args.query === 'string' ? args.query.trim() : '';
  const triage =
    typeof args.triageStatus === 'string' ? normalizeContactTriageStatus(args.triageStatus) : null;
  const limit = Math.min(100, Math.max(1, Number(args.limit) || 25));
  let out = items;
  if (triage && args.triageStatus !== 'any') {
    out = out.filter((m) => m.triageStatus === triage);
  }
  if (query) {
    out = out.filter((m) =>
      matchesSearch(
        [m.messageId, m.senderEmail, m.senderName, m.subject, m.message, m.ownerNote],
        query
      )
    );
  }
  return out.slice(0, limit);
}

export function searchCvDownloads(
  items: CvDownloadLogRecord[],
  args: Record<string, unknown>
): CvDownloadLogRecord[] {
  const query = typeof args.query === 'string' ? args.query.trim() : '';
  const limit = Math.min(100, Math.max(1, Number(args.limit) || 25));
  let out = items;
  if (query) {
    out = out.filter((d) =>
      matchesSearch(
        [d.downloadId, d.visitorEmail, d.visitorName, d.reason, d.ipAddress, d.country],
        query
      )
    );
  }
  return out.slice(0, limit);
}

export function composeDraftOwnerReply(
  msg: ContactMessageLogRecord,
  hints?: { instructions?: string }
): { subject: string; body: string } {
  const first = msg.senderName.split(/\s+/)[0] || 'there';
  const baseSubject = msg.subject?.trim() || 'Your inquiry';
  const subject = /^re:/i.test(baseSubject) ? baseSubject : `Re: ${baseSubject}`.slice(0, 200);
  const instructionLine = hints?.instructions?.trim()
    ? `\n\n(${hints.instructions.trim().slice(0, 400)})\n`
    : '\n';
  const body = [
    `Hi ${first},`,
    '',
    'Thank you for your message on mohammedsufyan.com.',
    instructionLine,
    'Best regards,',
    'Mohammed Sufyan',
  ]
    .join('\n')
    .slice(0, 5000);
  return { subject, body };
}

export function planMessagesTriageUpdate(
  args: Record<string, unknown>
): MessagesTriageUpdatePayload | null {
  const messageId = typeof args.messageId === 'string' ? args.messageId.trim() : '';
  if (messageId.length < 4) return null;
  const hasOwnerNote = Object.prototype.hasOwnProperty.call(args, 'ownerNote');
  const sanitized = sanitizeContactTriageUpdate({
    triageStatus: args.triageStatus,
    ownerNote: hasOwnerNote ? args.ownerNote : '',
  });
  const plan: MessagesTriageUpdatePayload = {
    messageId,
    triageStatus: sanitized.triageStatus,
  };
  if (hasOwnerNote) plan.ownerNote = sanitized.ownerNote;
  return plan;
}

const CRM_PLAN_KEYS = [
  'leadCompany',
  'leadRole',
  'leadSource',
  'leadPriority',
  'leadNextAction',
  'leadNextActionDueAtMs',
  'leadOutcome',
] as const;

export function planMessagesCrmUpdate(
  args: Record<string, unknown>
): MessagesCrmUpdatePayload | null {
  const messageId = typeof args.messageId === 'string' ? args.messageId.trim() : '';
  if (messageId.length < 4) return null;
  const crmInput = (args.crm && typeof args.crm === 'object' && !Array.isArray(args.crm)
    ? args.crm
    : args) as Record<string, unknown>;

  const providedCrm: Record<string, unknown> = {};
  for (const key of CRM_PLAN_KEYS) {
    if (Object.prototype.hasOwnProperty.call(crmInput, key)) {
      providedCrm[key] = crmInput[key];
    }
  }

  const hasTriage = Object.prototype.hasOwnProperty.call(args, 'triageStatus');
  const hasOwnerNote = Object.prototype.hasOwnProperty.call(args, 'ownerNote');
  if (!hasTriage && !hasOwnerNote && Object.keys(providedCrm).length === 0) {
    return null;
  }

  const sanitized = sanitizeContactTriageUpdate({
    triageStatus: hasTriage ? args.triageStatus : 'new',
    ownerNote: hasOwnerNote ? args.ownerNote : '',
    ...providedCrm,
  });

  const crm: Partial<LeadCrmFields> = {};
  for (const key of CRM_PLAN_KEYS) {
    if (!(key in providedCrm)) continue;
    (crm as Record<string, unknown>)[key] = sanitized[key];
  }

  const plan: MessagesCrmUpdatePayload = { messageId, crm };
  if (hasTriage) plan.triageStatus = sanitized.triageStatus;
  if (hasOwnerNote) plan.ownerNote = sanitized.ownerNote;
  return plan;
}

export function planMessagesSendReply(args: Record<string, unknown>): MessagesSendReplyPayload | null {
  const messageId = typeof args.messageId === 'string' ? args.messageId.trim() : '';
  const subject = typeof args.subject === 'string' ? args.subject.trim() : '';
  const body = typeof args.body === 'string' ? args.body.trim() : '';
  if (messageId.length < 4 || subject.length < 3 || body.length < 3) return null;
  return { messageId, subject: subject.slice(0, 200), body: body.slice(0, 5000) };
}

export function planDownloadsQuickRule(
  args: Record<string, unknown>,
  download?: CvDownloadLogRecord | null
): DownloadsQuickRulePayload | null {
  const downloadId = typeof args.downloadId === 'string' ? args.downloadId.trim() : '';
  const ruleType = args.ruleType === 'allow' ? 'allow' : args.ruleType === 'block' ? 'block' : 'block';
  const matchType =
    args.matchType === 'email' || args.matchType === 'domain' || args.matchType === 'ip'
      ? args.matchType
      : 'email';
  let value = typeof args.value === 'string' ? args.value.trim() : '';
  if (!value && download) {
    if (matchType === 'email') value = download.visitorEmail;
    else if (matchType === 'ip') value = download.ipAddress;
    else if (matchType === 'domain' && download.visitorEmail.includes('@')) {
      value = download.visitorEmail.split('@')[1] || '';
    }
  }
  const planned = planRulesAdd({ ruleType, matchType, value, note: args.note });
  if (!planned) return null;
  const note =
    typeof args.note === 'string' && args.note.trim()
      ? args.note.trim()
      : downloadId
        ? `From CV log ${downloadId}`
        : planned.note;
  return { ...planned, note, sourceDownloadId: downloadId || undefined };
}

export function sanitizeAlertsPatch(
  input: unknown,
  current: OwnerAssistantAlertsSnapshot
): Record<string, boolean | OwnerAlertClass> | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const out: Record<string, boolean | OwnerAlertClass> = {};
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (!OWNER_ASSISTANT_PATCHABLE_ALERT_KEYS.has(key)) continue;
    if (key === 'notifyOnNewInquiry') {
      if (typeof value !== 'boolean') continue;
      out[key] = value;
      continue;
    }
    if (key.startsWith('alertEmail')) {
      if (typeof value !== 'boolean') continue;
      out[key] = value;
      continue;
    }
    if (key.startsWith('alertClass')) {
      const fallback =
        typeof current[key] === 'string'
          ? (current[key] as OwnerAlertClass)
          : ('digest' as OwnerAlertClass);
      out[key] = sanitizeOwnerAlertClass(value, fallback);
    }
  }
  return Object.keys(out).length > 0 ? out : null;
}

export async function applyMessagesTriageUpdate(
  payload: MessagesTriageUpdatePayload
): Promise<{ ok: true; auditSummary: string } | { ok: false; error: string }> {
  const existing = await adminGetFirestoreDocument(CONTACT_COLLECTION, payload.messageId);
  if (!existing) return { ok: false, error: 'Inquiry not found.' };
  const prior = mapContactMessageDoc(payload.messageId, existing);
  const ownerNote =
    payload.ownerNote !== undefined
      ? payload.ownerNote
      : prior?.ownerNote || (typeof existing.ownerNote === 'string' ? existing.ownerNote : '');
  const merged = sanitizeContactTriageUpdate({
    triageStatus: payload.triageStatus,
    ownerNote,
    leadCompany: prior?.leadCompany,
    leadRole: prior?.leadRole,
    leadSource: prior?.leadSource,
    leadPriority: prior?.leadPriority,
    leadNextAction: prior?.leadNextAction,
    leadNextActionDueAtMs: prior?.leadNextActionDueAtMs,
    leadOutcome: prior?.leadOutcome,
  });
  const patch = {
    triageStatus: merged.triageStatus,
    ownerNote: merged.ownerNote || '',
    leadCompany: merged.leadCompany || '',
    leadRole: merged.leadRole || '',
    leadSource: merged.leadSource || '',
    leadPriority: merged.leadPriority || '',
    leadNextAction: merged.leadNextAction || '',
    leadNextActionDueAtMs:
      typeof merged.leadNextActionDueAtMs === 'number' &&
      Number.isFinite(merged.leadNextActionDueAtMs)
        ? Math.floor(merged.leadNextActionDueAtMs)
        : 0,
    leadOutcome: merged.leadOutcome || '',
    triagedAt: adminFirestoreServerTimestamp(),
  };
  const updated = await adminUpdateFirestoreDocument(CONTACT_COLLECTION, payload.messageId, patch);
  if (!updated) return { ok: false, error: 'Unable to update inquiry triage.' };
  return {
    ok: true,
    auditSummary: `Triaged ${payload.messageId} as ${merged.triageStatus.toUpperCase()}`,
  };
}

export async function applyMessagesCrmUpdate(
  payload: MessagesCrmUpdatePayload
): Promise<{ ok: true; auditSummary: string } | { ok: false; error: string }> {
  const existing = await adminGetFirestoreDocument(CONTACT_COLLECTION, payload.messageId);
  if (!existing) return { ok: false, error: 'Inquiry not found.' };
  const prior = mapContactMessageDoc(payload.messageId, existing);
  const triageStatus =
    payload.triageStatus ??
    normalizeContactTriageStatus(existing.triageStatus) ??
    'new';
  const ownerNote =
    payload.ownerNote !== undefined
      ? payload.ownerNote
      : prior?.ownerNote || (typeof existing.ownerNote === 'string' ? existing.ownerNote : '');
  const crmPatch = payload.crm || {};
  const merged = sanitizeContactTriageUpdate({
    triageStatus,
    ownerNote,
    leadCompany:
      'leadCompany' in crmPatch ? crmPatch.leadCompany : prior?.leadCompany,
    leadRole: 'leadRole' in crmPatch ? crmPatch.leadRole : prior?.leadRole,
    leadSource: 'leadSource' in crmPatch ? crmPatch.leadSource : prior?.leadSource,
    leadPriority:
      'leadPriority' in crmPatch ? crmPatch.leadPriority : prior?.leadPriority,
    leadNextAction:
      'leadNextAction' in crmPatch ? crmPatch.leadNextAction : prior?.leadNextAction,
    leadNextActionDueAtMs:
      'leadNextActionDueAtMs' in crmPatch
        ? crmPatch.leadNextActionDueAtMs
        : prior?.leadNextActionDueAtMs,
    leadOutcome: 'leadOutcome' in crmPatch ? crmPatch.leadOutcome : prior?.leadOutcome,
  });
  const patch = {
    triageStatus: merged.triageStatus,
    ownerNote: merged.ownerNote || '',
    leadCompany: merged.leadCompany || '',
    leadRole: merged.leadRole || '',
    leadSource: merged.leadSource || '',
    leadPriority: merged.leadPriority || '',
    leadNextAction: merged.leadNextAction || '',
    leadNextActionDueAtMs:
      typeof merged.leadNextActionDueAtMs === 'number' &&
      Number.isFinite(merged.leadNextActionDueAtMs)
        ? Math.floor(merged.leadNextActionDueAtMs)
        : 0,
    leadOutcome: merged.leadOutcome || '',
    triagedAt: adminFirestoreServerTimestamp(),
  };
  const updated = await adminUpdateFirestoreDocument(CONTACT_COLLECTION, payload.messageId, patch);
  if (!updated) return { ok: false, error: 'Unable to update inquiry CRM fields.' };
  return { ok: true, auditSummary: `Updated CRM for ${payload.messageId}` };
}

export async function applyCvDownloadDelete(
  payload: DownloadsDeletePayload
): Promise<{ ok: true; auditSummary: string } | { ok: false; error: string }> {
  const id = payload.downloadId.trim();
  if (id.length < 4) return { ok: false, error: 'Invalid download id.' };
  const exists = await adminGetFirestoreDocument(CV_DOWNLOADS_COLLECTION, id);
  if (!exists) return { ok: false, error: 'Download log not found.' };
  const deleted = await adminDeleteFirestoreDocument(CV_DOWNLOADS_COLLECTION, id);
  if (!deleted) return { ok: false, error: 'Unable to delete download log.' };
  return { ok: true, auditSummary: `Deleted CV download log ${id}` };
}

export function buildFunnelSummary(
  messages: ContactMessageLogRecord[],
  downloads: CvDownloadLogRecord[],
  windowDays = 30
): ReturnType<typeof computeFunnelSnapshot> {
  const days =
    typeof windowDays === 'number' && Number.isFinite(windowDays)
      ? Math.min(365, Math.max(1, Math.floor(windowDays)))
      : 30;
  return computeFunnelSnapshot(messages, downloads, days);
}