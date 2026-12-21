import {
  generateAuditId,
  sanitizeAdminAuditPayload,
  type AdminAuditEventType,
  type CompactAccessRule,
  type OwnerAlertClass,
} from '../src/utils/ownerGovernance.ts';
import { sanitizeAssistantPermissions, type AssistantPermissions } from '../src/utils/ownerAssistantPermissions.ts';
import {
  adminGetDelegateAssistantPermissions,
  adminWriteAdminAuditLog,
} from './firebaseAdmin.ts';
import type { OwnerAssistantHandlerDeps } from './ownerAssistantHandlers.ts';
import {
  applyDelegateAdd,
  applyDelegateRemove,
  applyDelegateSetAssistantPermissions,
  ownerAssistantListAuditLogs,
  ownerAssistantListDelegates,
  searchAdminAuditLogs,
} from './ownerAssistantDelegates.ts';
import { runOwnerAssistantAsk } from './ownerAssistantLlm.ts';
import {
  applyCmsRestoreSeed,
  applyCmsSoftDelete,
  applyCmsUpsert,
  ownerAssistantCmsGet,
  ownerAssistantCmsList,
} from './ownerAssistantCms.ts';
import {
  applyAccessRuleAdd,
  applyAccessRuleRemove,
  loadCompactAccessRulesFromFirestore,
  ownerAssistantListAccessRules,
} from './ownerAssistantRules.ts';
import type { OwnerAssistantAuditEvent, OwnerAssistantToolContext } from './ownerAssistantTools.ts';
import { readOwnerSettings, saveOwnerSettingsPatch } from './ownerAssistantSettings.ts';
import { readOwnerFestive, saveOwnerFestive } from './ownerAssistantFestive.ts';
import { currentBackupDescription } from './ownerBackupServer.ts';
import { countBy, countLastDays } from '../src/utils/ownerAssistantVisuals.ts';
import { countUniqueEmails, type SiteTelemetrySnapshot } from '../src/utils/ownerTracking.ts';
import { portfolioSettingLabel } from '../src/utils/ownerGovernance.ts';
import {
  OWNER_ASSISTANT_PATCHABLE_ALERT_KEYS,
  applyCvDownloadDelete,
  applyMessagesCrmUpdate,
  applyMessagesTriageUpdate,
  buildFunnelSummary,
  mapContactMessageDoc,
  mapCvDownloadDoc,
  ownerAssistantListContactMessages,
  ownerAssistantListCvDownloads,
  searchContactMessages,
  searchCvDownloads,
  type MessagesSendReplyPayload,
} from './ownerAssistantOps.ts';
import {
  appendChatMessage,
  closeChatSession,
  deleteChatSession,
  ensureChatCacheHydrated,
  flushChatCacheDurable,
  getChatSession,
  getChatStats,
  handoffChatSession,
  listChatSessions,
  publicSessionView,
} from './chatSessions.ts';
import { getChatUsageTotals } from './chatLimits.ts';
import {
  adminDeleteFirestoreDocument,
  adminGetFirestoreDocument,
} from './firebaseAdmin.ts';

export type RuntimeOwnerAssistantPolicy = {
  enableOwnerAssistant: boolean;
  enableOwnerAssistantForDelegates: boolean;
  enableBooking?: boolean;
  bookingUrl?: string;
  requireOtpForBooking?: boolean;
  enablePortfolioChat: boolean;
  enableLiveChat: boolean;
  enableChatLlm: boolean;
  enableVoiceAgent: boolean;
  enableVoiceRealtime: boolean;
  voiceRealtimeModel: string;
  voiceTtsVoiceId: string;
  voiceSttModel: string;
  enableContactForm: boolean;
  enableCvDownloads: boolean;
  enablePwaInstall: boolean;
  enablePortfolioArchitecture: boolean;
  enableSiteTelemetry: boolean;
  enableRoleFit: boolean;
  notifyOnNewInquiry: boolean;
  incidentMode: boolean;
  chatShowSuggestions: boolean;
  chatOfferLiveAgent: boolean;
  strictOtpForAll: boolean;
  requireOtpForChat: boolean;
  requireOtpForContact: boolean;
  requireOtpForCv: boolean;
  requireOtpForArchitecture: boolean;
  enableCaseStudies: boolean;
  requireOtpForCaseStudies: boolean;
  requireOtpForRoleFit: boolean;
  chatMaxQuestionsPerVisitor: number;
  chatMaxLlmPerVisitor: number;
  chatMaxLiveSessionsPerVisitor: number;
  chatMaxVoiceTurnsPerVisitor: number;
  chatMaxVoiceRealtimeSessionsPerVisitor: number;
  chatMaxVoiceRealtimeMinutesPerVisitor: number;
  chatRateWindowHours: number;
  chatLlmModel: string;
  chatVoiceLocalesEnabled: string[];
  chatVoiceLocaleDefault: string;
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
};

export function ownerAssistantAlertsSnapshot(
  policy: object
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of OWNER_ASSISTANT_PATCHABLE_ALERT_KEYS) {
    if (key in policy) {
      out[key] = policy[key as keyof typeof policy];
    }
  }
  return out;
}

async function recordOwnerAssistantAudit(
  actorUid: string,
  actorEmail: string,
  event: OwnerAssistantAuditEvent,
  summary: string
): Promise<void> {
  await writeAdminAudit(actorUid, actorEmail, event as AdminAuditEventType, summary);
}

async function writeAdminAudit(
  actorUid: string,
  actorEmail: string,
  eventType: AdminAuditEventType,
  summary: string
): Promise<void> {
  const payload = sanitizeAdminAuditPayload({
    auditId: generateAuditId(),
    eventType,
    actorEmail,
    actorUid,
    summary,
    userAgent: 'owner-assistant-api',
    timezone: 'UTC',
    hostname: 'server',
  });
  if (!payload) return;
  await adminWriteAdminAuditLog(payload as unknown as Record<string, unknown>).catch(
    () => undefined
  );
}

export function createOwnerAssistantHandlerDeps(input: {
  verifyConsoleActorRequest: OwnerAssistantHandlerDeps['verifyActor'];
  rejectDisallowedOrigin: OwnerAssistantHandlerDeps['rejectOrigin'];
  enforceRateLimit: OwnerAssistantHandlerDeps['enforceRateLimit'];
  getRuntimePolicy: () => RuntimeOwnerAssistantPolicy;
  saveRuntimePolicy: (
    next: Partial<RuntimeOwnerAssistantPolicy>
  ) => Promise<boolean>;
  saveRuntimeAccessRules: (rules: CompactAccessRule[]) => Promise<boolean>;
  getSiteStats?: () => Promise<SiteTelemetrySnapshot>;
  getAiStatus?: () => Promise<unknown>;
  sendOwnerInquiryReply?: (
    payload: MessagesSendReplyPayload
  ) => Promise<{ ok: true; auditSummary: string } | { ok: false; error: string }>;
  resolveVoiceLocale?: OwnerAssistantHandlerDeps['resolveVoiceLocale'];
  llm?: OwnerAssistantHandlerDeps['llm'];
}): OwnerAssistantHandlerDeps {
  const resolveToolContext = async (actor: {
    uid: string;
    email: string;
    role: 'owner' | 'delegate';
  }): Promise<OwnerAssistantToolContext> => {
    const policy = input.getRuntimePolicy();
    const settings = await readOwnerSettings(policy);
    const saveSettings = (patch: Record<string, unknown>) =>
      saveOwnerSettingsPatch(actor.uid, patch, input.getRuntimePolicy(), (next) =>
        input.saveRuntimePolicy(next as Partial<RuntimeOwnerAssistantPolicy>)
      );
    let delegatePermissions: AssistantPermissions = {};
    if (actor.role === 'delegate') {
      delegatePermissions = sanitizeAssistantPermissions(
        await adminGetDelegateAssistantPermissions(actor.uid)
      );
    }

    return {
      actorUid: actor.uid,
      actorEmail: actor.email,
      role: actor.role,
      feature: {
        enableOwnerAssistant: policy.enableOwnerAssistant,
        enableOwnerAssistantForDelegates: policy.enableOwnerAssistantForDelegates,
      },
      delegatePermissions,
      // The booking link is private: delegates cannot see it in the console either.
      settingsSnapshot: actor.role === 'owner' ? { ...settings } : { ...settings, bookingUrl: undefined },
      cmsList: (collection) => ownerAssistantCmsList(collection),
      cmsGet: (collection, id) => ownerAssistantCmsGet(collection, id),
      applyCmsUpsert: (payload) => applyCmsUpsert(actor.uid, payload),
      applyCmsSoftDelete: (payload) => applyCmsSoftDelete(actor.uid, payload),
      applyCmsRestoreSeed: (payload) => applyCmsRestoreSeed(payload),
      applySettingsPatch: async (patch) => {
        const saved = await saveSettings(patch);
        if (!saved.ok) return saved;
        const audits: Array<{
          auditEvent: 'settings_updated' | 'incident_mode_toggled';
          auditSummary: string;
        }> = [
          {
            auditEvent: 'settings_updated',
            auditSummary: `Owner assistant changed: ${Object.keys(patch).map(portfolioSettingLabel).join(', ')}`.slice(0, 240),
          },
        ];
        if (saved.before.incidentMode !== saved.after.incidentMode) {
          audits.push({
            auditEvent: 'incident_mode_toggled',
            auditSummary: saved.after.incidentMode ? 'Incident mode ENABLED' : 'Incident mode DISABLED',
          });
        }
        return { ok: true as const, audits };
      },
      siteStats: async () => {
        const [site, inquiries, downloads] = await Promise.all([
          input.getSiteStats?.(),
          ownerAssistantListContactMessages(),
          ownerAssistantListCvDownloads(),
        ]);
        return {
          site: site ?? null,
          inquiries: {
            total: inquiries.length,
            new: inquiries.filter((m) => m.triageStatus === 'new').length,
            uniqueEmails: countUniqueEmails(inquiries.map((m) => m.senderEmail)),
            byStatus: countBy(inquiries.map((m) => m.triageStatus)),
            last14Days: countLastDays(inquiries.map((m) => m.createdAtMs)),
          },
          cvDownloads: {
            total: downloads.length,
            uniqueEmails: countUniqueEmails(downloads.map((d) => d.visitorEmail)),
            byCountry: countBy(downloads.map((d) => d.country)),
            byRisk: countBy(downloads.map((d) => d.riskLevel)),
            last14Days: countLastDays(downloads.map((d) => d.createdAtMs)),
          },
        };
      },
      writeReplyText: async ({ system, user }) => {
        if (!input.llm?.isConfigured()) return null;
        const step = await input.llm.completeText('ownerAssistant', { system, user, maxTokens: 900 });
        return step.ok ? step.message.content?.trim() || null : null;
      },
      aiStatus: async () => (await input.getAiStatus?.()) ?? null,
      backupSummary: () => currentBackupDescription(),
      applyMessageDelete: async (messageId) => {
        if (!(await adminGetFirestoreDocument('contact_messages', messageId))) {
          return { ok: false as const, error: 'Inquiry not found.' };
        }
        return (await adminDeleteFirestoreDocument('contact_messages', messageId))
          ? { ok: true as const, auditSummary: `Deleted inquiry ${messageId}` }
          : { ok: false as const, error: 'Unable to delete the inquiry.' };
      },
      applyChatDelete: async (payload) => {
        await ensureChatCacheHydrated().catch(() => false);
        if (!(await deleteChatSession(payload.sessionId))) {
          return { ok: false as const, error: 'Chat session not found.' };
        }
        await flushChatCacheDurable();
        return { ok: true as const, auditSummary: `Deleted chat ${payload.sessionId}` };
      },
      rulesList: () => ownerAssistantListAccessRules(),
      applyRulesAdd: async (payload) => {
        const applied = await applyAccessRuleAdd(actor.uid, payload);
        if (!applied.ok) return applied;
        const rules = await loadCompactAccessRulesFromFirestore();
        const synced = await input.saveRuntimeAccessRules(rules);
        if (!synced) {
          return { ok: false, error: 'Rule saved but runtime policy sync failed.' };
        }
        return { ok: true, auditEvent: 'rule_created', auditSummary: applied.auditSummary };
      },
      applyRulesRemove: async (payload) => {
        const applied = await applyAccessRuleRemove(payload);
        if (!applied.ok) return applied;
        const rules = await loadCompactAccessRulesFromFirestore();
        const synced = await input.saveRuntimeAccessRules(rules);
        if (!synced) {
          return { ok: false, error: 'Rule removed but runtime policy sync failed.' };
        }
        return { ok: true, auditEvent: 'rule_deleted', auditSummary: applied.auditSummary };
      },
      recordAudit: (event, summary) =>
        recordOwnerAssistantAudit(actor.uid, actor.email, event, summary),
      recordAdminMutationAudit: (event, summary) =>
        writeAdminAudit(actor.uid, actor.email, event, summary),
      messagesSearch: async (searchArgs) => {
        const all = await ownerAssistantListContactMessages();
        return searchContactMessages(all, searchArgs);
      },
      messagesGet: async (messageId) => {
        const data = await adminGetFirestoreDocument('contact_messages', messageId);
        if (!data) return { ok: false as const, error: 'Inquiry not found.' };
        const item = mapContactMessageDoc(messageId, data);
        if (!item) return { ok: false as const, error: 'Inquiry record invalid.' };
        return { ok: true as const, item };
      },
      downloadsSearch: async (searchArgs) => {
        const all = await ownerAssistantListCvDownloads();
        return searchCvDownloads(all, searchArgs);
      },
      downloadsGet: async (downloadId) => {
        const data = await adminGetFirestoreDocument('cv_downloads', downloadId);
        if (!data) return { ok: false as const, error: 'Download log not found.' };
        const item = mapCvDownloadDoc(downloadId, data);
        if (!item) return { ok: false as const, error: 'Download log invalid.' };
        return { ok: true as const, item };
      },
      downloadsGetForRule: async (downloadId) => {
        const got = await adminGetFirestoreDocument('cv_downloads', downloadId);
        if (!got) return null;
        return mapCvDownloadDoc(downloadId, got);
      },
      applyMessagesTriageUpdate: async (payload) => {
        const applied = await applyMessagesTriageUpdate(payload);
        if (!applied.ok) return applied;
        return {
          ok: true as const,
          auditEvent: 'triage_updated' as const,
          auditSummary: applied.auditSummary,
        };
      },
      applyMessagesCrmUpdate: async (payload) => {
        const applied = await applyMessagesCrmUpdate(payload);
        if (!applied.ok) return applied;
        return {
          ok: true as const,
          auditEvent: 'triage_updated' as const,
          auditSummary: applied.auditSummary,
        };
      },
      applyMessagesSendOwnerReply: async (payload) => {
        if (!input.sendOwnerInquiryReply) {
          return { ok: false as const, error: 'Owner reply email is not configured on this server.' };
        }
        const applied = await input.sendOwnerInquiryReply(payload);
        if (!applied.ok) return applied;
        return {
          ok: true as const,
          auditEvent: 'owner_reply_sent' as const,
          auditSummary: applied.auditSummary,
        };
      },
      applyCvDownloadDelete: (payload) => applyCvDownloadDelete(payload),
      chatListSessions: async () => {
        await ensureChatCacheHydrated().catch(() => false);
        return {
          stats: { ...getChatStats(), usage: getChatUsageTotals() },
          sessions: listChatSessions().map((s) => publicSessionView(s)),
        };
      },
      chatGetTranscript: async (sessionId) => {
        await ensureChatCacheHydrated().catch(() => false);
        const session = getChatSession(sessionId);
        if (!session) return { ok: false as const, error: 'Chat session not found.' };
        return { ok: true as const, session: publicSessionView(session) };
      },
      applyChatClose: async (payload) => {
        await ensureChatCacheHydrated().catch(() => false);
        const closed = closeChatSession(payload.sessionId);
        if (!closed) return { ok: false as const, error: 'Chat session not found.' };
        await flushChatCacheDurable().catch(() => undefined);
        return { ok: true as const, auditSummary: `Closed chat ${payload.sessionId}` };
      },
      applyChatOwnerReply: async (payload) => {
        await ensureChatCacheHydrated().catch(() => false);
        const text = payload.text?.trim() || '';
        if (text.length < 1) return { ok: false as const, error: 'Reply text is required.' };
        const updated = appendChatMessage(payload.sessionId, 'owner', text);
        if (!updated) {
          return { ok: false as const, error: 'Unable to reply (invalid or closed session).' };
        }
        await flushChatCacheDurable().catch(() => undefined);
        return { ok: true as const, auditSummary: `Owner replied in chat ${payload.sessionId}` };
      },
      applyChatHandoff: async (payload) => {
        await ensureChatCacheHydrated().catch(() => false);
        const handed = handoffChatSession(payload.sessionId, payload.note);
        if (!handed) return { ok: false as const, error: 'Chat session not found or closed.' };
        await flushChatCacheDurable().catch(() => undefined);
        return { ok: true as const, auditSummary: `Handoff chat ${payload.sessionId}` };
      },
      funnelCompute: async (windowDays) => {
        const messages = await ownerAssistantListContactMessages();
        const downloads = await ownerAssistantListCvDownloads();
        return buildFunnelSummary(messages, downloads, windowDays);
      },
      readFestive: () => readOwnerFestive(),
      applyFestive: (next) => saveOwnerFestive(actor.uid, next),
      alertsSnapshot: ownerAssistantAlertsSnapshot(settings),
      applyAlertsPatch: async (patch) => {
        const saved = await saveSettings(patch);
        if (!saved.ok) return saved;
        return {
          ok: true as const,
          audits: [
            {
              auditEvent: 'settings_updated' as const,
              auditSummary: `Owner assistant changed: ${Object.keys(patch).map(portfolioSettingLabel).join(', ')}`.slice(0, 240),
            },
          ],
        };
      },
      auditSearch: async (searchArgs) => {
        const all = await ownerAssistantListAuditLogs();
        return searchAdminAuditLogs(all, searchArgs);
      },
      delegatesList: () => ownerAssistantListDelegates(),
      applyDelegateAdd: (payload) => applyDelegateAdd(actor.uid, actor.email, payload),
      applyDelegateRemove: (payload, emailHint) =>
        applyDelegateRemove(actor.uid, actor.email, payload, emailHint),
      applyDelegateSetAssistantPermissions: (payload) =>
        applyDelegateSetAssistantPermissions(actor.uid, actor.email, payload),
    };
  };

  return {
    verifyActor: input.verifyConsoleActorRequest,
    rejectOrigin: input.rejectDisallowedOrigin,
    enforceRateLimit: input.enforceRateLimit,
    featureEnabled: () => input.getRuntimePolicy().enableOwnerAssistant,
    delegatesAssistantEnabled: () =>
      input.getRuntimePolicy().enableOwnerAssistantForDelegates,
    voiceAgentEnabled: () => input.getRuntimePolicy().enableVoiceAgent,
    voiceRealtimeEnabled: () => input.getRuntimePolicy().enableVoiceRealtime,
    voiceRealtimeModel: () => input.getRuntimePolicy().voiceRealtimeModel ?? '',
    voiceTtsVoiceId: () => input.getRuntimePolicy().voiceTtsVoiceId ?? '',
    resolveToolContext,
    runAsk: runOwnerAssistantAsk,
    llm: input.llm,
    grokApiKey: process.env.GROK_API_KEY,
    resolveVoiceLocale: input.resolveVoiceLocale,
  };
}