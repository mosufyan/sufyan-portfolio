import { vi } from 'vitest';
import type { OwnerAssistantToolContext } from './ownerAssistantTools.ts';
import { DEFAULT_FESTIVE_SETTINGS } from '../src/utils/festiveCalendar.ts';

/** Complete OwnerAssistantToolContext stub for unit tests. */
export function primaryOwnerAssistantToolContext(
  overrides: Partial<OwnerAssistantToolContext> = {}
): OwnerAssistantToolContext {
  return {
    actorUid: 'owner-uid',
    actorEmail: 'owner@example.com',
    role: 'owner',
    feature: { enableOwnerAssistant: true, enableOwnerAssistantForDelegates: false },
    delegatePermissions: {},
    settingsSnapshot: {
      enableOwnerAssistant: true,
      enablePortfolioChat: true,
      incidentMode: false,
    },
    cmsList: vi.fn(async () => ({ collections: ['experience'], items: { experience: [] } })),
    cmsGet: vi.fn(async () => ({ ok: false as const, error: 'CMS document not found.' })),
    applySettingsPatch: vi.fn(async () => ({ ok: true as const })),
    rulesList: vi.fn(async () => []),
    applyRulesAdd: vi.fn(async () => ({
      ok: true as const,
      auditEvent: 'rule_created' as const,
      auditSummary: 'ok',
    })),
    applyRulesRemove: vi.fn(async () => ({
      ok: true as const,
      auditEvent: 'rule_deleted' as const,
      auditSummary: 'ok',
    })),
    applyCmsUpsert: vi.fn(async () => ({
      ok: true as const,
      auditEvent: 'cms_mutated' as const,
      auditSummary: 'ok',
    })),
    applyCmsSoftDelete: vi.fn(async () => ({
      ok: true as const,
      auditEvent: 'cms_mutated' as const,
      auditSummary: 'ok',
    })),
    applyCmsRestoreSeed: vi.fn(async () => ({
      ok: true as const,
      auditEvent: 'cms_mutated' as const,
      auditSummary: 'ok',
    })),
    recordAudit: vi.fn(async () => undefined),
    recordAdminMutationAudit: vi.fn(async () => undefined),
    messagesSearch: vi.fn(async () => []),
    messagesGet: vi.fn(async () => ({ ok: false as const, error: 'Inquiry not found.' })),
    downloadsSearch: vi.fn(async () => []),
    downloadsGet: vi.fn(async () => ({ ok: false as const, error: 'Download log not found.' })),
    downloadsGetForRule: vi.fn(async () => null),
    applyMessagesTriageUpdate: vi.fn(async () => ({
      ok: true as const,
      auditEvent: 'triage_updated' as const,
      auditSummary: 'Triaged',
    })),
    applyMessagesCrmUpdate: vi.fn(async () => ({
      ok: true as const,
      auditEvent: 'triage_updated' as const,
      auditSummary: 'CRM',
    })),
    applyMessagesSendOwnerReply: vi.fn(async () => ({
      ok: true as const,
      auditEvent: 'owner_reply_sent' as const,
      auditSummary: 'Sent',
    })),
    applyCvDownloadDelete: vi.fn(async () => ({
      ok: true as const,
      auditSummary: 'Deleted',
    })),
    chatListSessions: vi.fn(async () => ({ stats: {}, sessions: [] })),
    chatGetTranscript: vi.fn(async () => ({ ok: false as const, error: 'missing' })),
    applyChatClose: vi.fn(async () => ({ ok: true as const, auditSummary: 'closed' })),
    applyChatDelete: vi.fn(async () => ({ ok: true as const, auditSummary: 'deleted' })),
    applyMessageDelete: vi.fn(async () => ({ ok: true as const, auditSummary: 'deleted' })),
    siteStats: vi.fn(async () => ({ site: null })),
    writeReplyText: vi.fn(async () => null),
    aiStatus: vi.fn(async () => null),
    backupSummary: vi.fn(async () => ({ cms: { announcements: 2 }, accessRules: 1 })),
    applyChatOwnerReply: vi.fn(async () => ({ ok: true as const, auditSummary: 'replied' })),
    applyChatHandoff: vi.fn(async () => ({ ok: true as const, auditSummary: 'handoff' })),
    funnelCompute: vi.fn(async () => ({
      windowDays: 30,
      contactMessages: 0,
      contactReplied: 0,
      contactShortlisted: 0,
      cvExports: 0,
      cvOtpVerified: 0,
      cvHighRisk: 0,
      uniqueVisitorEmails: 0,
      replyRate: 0,
      otpShareOfExports: 0,
    })),
    alertsSnapshot: { alertEmailEnabled: true, alertClassNewInquiry: 'digest' },
    applyAlertsPatch: vi.fn(async () => ({ ok: true as const })),
    readFestive: vi.fn(async () => DEFAULT_FESTIVE_SETTINGS),
    applyFestive: vi.fn(async () => ({ ok: true as const })),
    auditSearch: vi.fn(async () => []),
    delegatesList: vi.fn(async () => []),
    applyDelegateAdd: vi.fn(async () => ({
      ok: true as const,
      auditEvent: 'delegate_added' as const,
      auditSummary: 'Added delegate',
    })),
    applyDelegateRemove: vi.fn(async () => ({
      ok: true as const,
      auditEvent: 'delegate_removed' as const,
      auditSummary: 'Removed delegate',
    })),
    applyDelegateSetAssistantPermissions: vi.fn(async () => ({
      ok: true as const,
      auditEvent: 'delegate_assistant_permissions_updated' as const,
      auditSummary: 'Updated perms',
    })),
    ...overrides,
  };
}