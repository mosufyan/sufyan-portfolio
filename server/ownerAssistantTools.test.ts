import { describe, expect, it, vi, beforeEach } from 'vitest';
import { DEFAULT_FESTIVE_SETTINGS } from '../src/utils/festiveCalendar.ts';
import {
  executeOwnerAssistantTool,
  confirmOwnerAssistantPending,
  toPendingActionCard,
  buildAssistantAccessActor,
  type OwnerAssistantToolContext,
} from './ownerAssistantTools.ts';
import {
  __resetPendingActionsForTests,
  createPendingAction,
  getPendingAction,
} from './ownerAssistantPending.ts';
import type { Request, Response } from 'express';
import {
  handleOwnerAssistantAsk,
  handleOwnerAssistantCancel,
  handleOwnerAssistantConfirm,
  handleOwnerAssistantVoiceTurn,
  handleOwnerAssistantRealtimeSession,
  handleOwnerAssistantRealtimeTool,
  type OwnerAssistantHandlerDeps,
} from './ownerAssistantHandlers.ts';

function primaryCtx(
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
    rulesList: vi.fn(async () => [
      {
        ruleId: 'RULE-1',
        ruleType: 'block' as const,
        matchType: 'ip' as const,
        value: '203.0.113.9',
        note: '',
        createdByUid: 'owner-uid',
        createdAtMs: 1,
        createdAtIso: new Date(1).toISOString(),
      },
    ]),
    applyRulesAdd: vi.fn(async () => ({
      ok: true as const,
      auditEvent: 'rule_created' as const,
      auditSummary: 'BLOCK ip: 203.0.113.10',
    })),
    applyRulesRemove: vi.fn(async () => ({
      ok: true as const,
      auditEvent: 'rule_deleted' as const,
      auditSummary: 'Removed block ip (203.0.113.9)',
    })),
    applyCmsUpsert: vi.fn(async () => ({
      ok: true as const,
      auditEvent: 'cms_mutated' as const,
      auditSummary: 'Upserted certification cert-1',
    })),
    applyCmsSoftDelete: vi.fn(async () => ({
      ok: true as const,
      auditEvent: 'cms_mutated' as const,
      auditSummary: 'Deleted certification cert-1',
    })),
    applyCmsRestoreSeed: vi.fn(async () => ({
      ok: true as const,
      auditEvent: 'cms_mutated' as const,
      auditSummary: 'Restored seed',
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
    applyChatDelete: vi.fn(async () => ({ ok: true as const, auditSummary: 'deleted' })),
    applyMessageDelete: vi.fn(async () => ({ ok: true as const, auditSummary: 'deleted' })),
    siteStats: vi.fn(async () => ({ site: { pageviews: 12, bookingClicks: 3 } })),
    writeReplyText: vi.fn(async () => null),
    aiStatus: vi.fn(async () => ({ providers: [] })),
    backupSummary: vi.fn(async () => ({ cms: { announcements: 2 }, accessRules: 1 })),
    applyChatClose: vi.fn(async () => ({ ok: true as const, auditSummary: 'closed' })),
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
    readFestive: vi.fn(async () => DEFAULT_FESTIVE_SETTINGS),
    applyFestive: vi.fn(async () => ({ ok: true as const })),
    applyAlertsPatch: vi.fn(async () => ({ ok: true as const })),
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

const sampleMessage = {
  messageId: 'MSG-1',
  senderName: 'Ada Lovelace',
  senderEmail: 'ada@example.com',
  senderPhone: '',
  subject: 'Role inquiry',
  message: 'Interested in platform engineering.',
  theme: 'dark' as const,
  ipAddress: '203.0.113.1',
  country: 'GB',
  region: '',
  city: '',
  isp: '',
  asn: '',
  timezone: '',
  clientTimezone: '',
  isVpnSuspected: false,
  riskLevel: 'low' as const,
  riskReasons: '',
  referrer: '',
  userAgent: '',
  triageStatus: 'new' as const,
  ownerNote: '',
  leadCompany: '',
  leadRole: '',
  leadSource: '' as const,
  leadPriority: '' as const,
  leadNextAction: '',
  leadNextActionDueAtMs: null,
  leadOutcome: '' as const,
  triagedAtMs: null,
  createdAtMs: 1,
  createdAtIso: new Date(1).toISOString(),
};

const sampleDownload = {
  downloadId: 'CV-1',
  sessionId: 'SES-1',
  visitorName: 'Bob',
  visitorEmail: 'bob@corp.com',
  visitorPhone: '',
  reason: 'Interview',
  action: 'pdf' as const,
  formatLabel: 'PDF',
  theme: 'dark' as const,
  verificationStatus: 'otp_verified' as const,
  ipAddress: '198.51.100.2',
  country: 'US',
  region: '',
  city: '',
  isp: '',
  asn: '',
  timezone: '',
  clientTimezone: '',
  isVpnSuspected: false,
  isProxy: false,
  isHosting: false,
  timezoneMismatch: false,
  riskLevel: 'low' as const,
  riskReasons: '',
  referrer: '',
  userAgent: '',
  isSubsequent: false,
  createdAtMs: 2,
  createdAtIso: new Date(2).toISOString(),
};

const validCertDraft = {
  title: 'AWS Solutions Architect',
  issuer: 'Amazon',
  issueDate: 'JAN 2026',
  expiryDate: '',
  credentialId: '',
  credentialUrl: '',
  category: 'cloud',
  skills: ['AWS'],
};

describe('ownerAssistantTools', () => {
  beforeEach(() => {
    __resetPendingActionsForTests();
  });

  it('buildAssistantAccessActor grants primary read when feature on', () => {
    const actor = buildAssistantAccessActor(primaryCtx());
    expect(actor.kind).toBe('primary');
  });

  it('settings.get returns snapshot for primary', async () => {
    const ctx = primaryCtx();
    const result = await executeOwnerAssistantTool('settings.get', {}, ctx);
    expect(result.ok).toBe(true);
    if (result.ok && result.kind === 'read') {
      expect(result.data).toMatchObject({ enablePortfolioChat: true });
    }
  });

  it('settings.patch accepts OTP gate keys', async () => {
    const ctx = primaryCtx({
      settingsSnapshot: {
        enablePortfolioChat: true,
        requireOtpForChat: true,
        requireOtpForContact: true,
        requireOtpForCv: true,
        requireOtpForArchitecture: true,
      },
    });
    const result = await executeOwnerAssistantTool(
      'settings.patch',
      { patch: { requireOtpForChat: false, requireOtpForCv: false } },
      ctx
    );
    expect(result.ok).toBe(true);
    if (result.ok && result.kind === 'pending') {
      expect(result.pending.op).toBe('settings.patch');
      expect(result.pending.after).toMatchObject({
        requireOtpForChat: false,
        requireOtpForCv: false,
      });
    }
    expect(ctx.applySettingsPatch).not.toHaveBeenCalled();
  });

  it('settings.patch accepts the case-studies OTP gate key', async () => {
    const ctx = primaryCtx({
      settingsSnapshot: {
        enableCaseStudies: true,
        requireOtpForCaseStudies: true,
      },
    });
    const result = await executeOwnerAssistantTool(
      'settings.patch',
      { patch: { requireOtpForCaseStudies: false } },
      ctx
    );
    expect(result.ok).toBe(true);
    if (result.ok && result.kind === 'pending') {
      expect(result.pending.after).toMatchObject({ requireOtpForCaseStudies: false });
    }
    expect(ctx.applySettingsPatch).not.toHaveBeenCalled();
  });

  it('settings.patch turns the role-fit email code on or off as a high-risk change', async () => {
    const ctx = primaryCtx({ settingsSnapshot: { enableRoleFit: true, requireOtpForRoleFit: true } });
    const result = await executeOwnerAssistantTool('settings.patch', { patch: { requireOtpForRoleFit: false } }, ctx);
    expect(result.ok && result.kind === 'pending' && result.pending.after).toMatchObject({ requireOtpForRoleFit: false });
    expect(ctx.applySettingsPatch).not.toHaveBeenCalled();
  });

  it('profile.get returns actor and ops snapshot', async () => {
    const ctx = primaryCtx({
      settingsSnapshot: {
        enablePortfolioChat: true,
        requireOtpForChat: false,
        requireOtpForCaseStudies: false,
        requireOtpForRoleFit: true,
        incidentMode: false,
        chatVoiceLocaleDefault: 'en-US',
        chatVoiceLocalesEnabled: ['en-US'],
      },
    });
    const result = await executeOwnerAssistantTool('profile.get', {}, ctx);
    expect(result.ok).toBe(true);
    if (result.ok && result.kind === 'read') {
      const data = result.data as {
        actor?: { email?: string; role?: string };
        ops?: {
          requireOtpForChat?: boolean;
          requireOtpForCaseStudies?: boolean;
          requireOtpForRoleFit?: boolean;
          chatVoiceLocaleDefault?: string;
        };
      };
      expect(data.actor?.email).toBe('owner@example.com');
      expect(data.actor?.role).toBe('owner');
      expect(data.ops?.requireOtpForChat).toBe(false);
      expect(data.ops?.requireOtpForCaseStudies).toBe(false);
      expect(data.ops?.requireOtpForRoleFit).toBe(true);
      expect(data.ops?.chatVoiceLocaleDefault).toBe('en-US');
    }
  });

  it('architecture.overview tool is removed', async () => {
    const result = await executeOwnerAssistantTool('architecture.overview', {}, primaryCtx());
    expect(result.ok).toBe(false);
  });

  it('portfolio.facts returns grounded portfolio answer', async () => {
    const result = await executeOwnerAssistantTool(
      'portfolio.facts',
      { question: 'What is Mohammed’s current role at Cisco?' },
      primaryCtx()
    );
    expect(result.ok).toBe(true);
    if (result.ok && result.kind === 'read') {
      const data = result.data as {
        answer?: string;
        sources?: string[];
        followUps?: string[];
      };
      expect(data.answer?.toLowerCase()).toMatch(/cisco|software engineer/);
      expect(Array.isArray(data.sources)).toBe(true);
      expect((data.followUps || []).length).toBeGreaterThan(0);
    }
  });

  it('settings.get denied when delegate lacks read perm', async () => {
    const ctx = primaryCtx({
      role: 'delegate',
      feature: { enableOwnerAssistant: true, enableOwnerAssistantForDelegates: true },
      delegatePermissions: {},
    });
    const result = await executeOwnerAssistantTool('settings.get', {}, ctx);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/denied/i);
  });

  it('cms.list works for primary', async () => {
    const list = vi.fn(async () => ({
      collections: ['experience'],
      items: { experience: [{ id: '1' }] },
    }));
    const ctx = primaryCtx({ cmsList: list });
    const result = await executeOwnerAssistantTool('cms.list', { collection: 'experience' }, ctx);
    expect(result.ok).toBe(true);
    expect(list).toHaveBeenCalled();
  });

  it('cms.get returns document when present', async () => {
    const cmsGet = vi.fn(async () => ({
      ok: true as const,
      item: { id: 'cert-1', title: 'Existing cert' },
    }));
    const ctx = primaryCtx({ cmsGet });
    const result = await executeOwnerAssistantTool(
      'cms.get',
      { collection: 'credentials', id: 'cert-1' },
      ctx
    );
    expect(result.ok).toBe(true);
    if (result.ok && result.kind === 'read') {
      expect(result.data).toMatchObject({ title: 'Existing cert' });
    }
  });

  it('cms.upsert returns pending without writing', async () => {
    const ctx = primaryCtx();
    const result = await executeOwnerAssistantTool(
      'cms.upsert',
      { collection: 'credentials', draft: validCertDraft },
      ctx
    );
    expect(result.ok).toBe(true);
    expect(ctx.applyCmsUpsert).not.toHaveBeenCalled();
    if (result.ok && result.kind === 'pending') {
      expect(result.pending.op).toBe('cms.upsert');
    }
  });

  it('cms.upsert rejects invalid draft', async () => {
    const ctx = primaryCtx();
    const result = await executeOwnerAssistantTool(
      'cms.upsert',
      { collection: 'credentials', draft: { title: 'x' } },
      ctx
    );
    expect(result.ok).toBe(false);
  });

  it('confirm applies cms.upsert and records mutation audit', async () => {
    const ctx = primaryCtx();
    const pending = await createPendingAction({
      actorUid: 'owner-uid',
      area: 'cms',
      op: 'cms.upsert',
      summary: 'Upsert cert',
      before: null,
      after: { id: 'cert-1', title: validCertDraft.title },
      risk: 'medium',
      payload: { collection: 'credentials', draft: validCertDraft },
      ttlMs: 60_000,
    });
    const out = await confirmOwnerAssistantPending(pending, ctx);
    expect(out.ok).toBe(true);
    expect(ctx.applyCmsUpsert).toHaveBeenCalled();
    expect(ctx.recordAdminMutationAudit).toHaveBeenCalledWith(
      'cms_mutated',
      expect.stringContaining('cert')
    );
    expect(ctx.recordAudit).toHaveBeenCalledWith(
      'owner_assistant_confirmed',
      expect.stringContaining('cms.upsert')
    );
  });

  it('cms.softDelete returns pending', async () => {
    const ctx = primaryCtx();
    const result = await executeOwnerAssistantTool(
      'cms.softDelete',
      { collection: 'credentials', id: 'cert-seed-1' },
      ctx
    );
    expect(result.ok).toBe(true);
    expect(ctx.applyCmsSoftDelete).not.toHaveBeenCalled();
    if (result.ok && result.kind === 'pending') {
      expect(result.pending.op).toBe('cms.softDelete');
      expect(result.pending.risk).toBe('high');
    }
  });

  it('confirm applies cms.softDelete', async () => {
    const ctx = primaryCtx();
    const pending = await createPendingAction({
      actorUid: 'owner-uid',
      area: 'cms',
      op: 'cms.softDelete',
      summary: 'Delete cert',
      before: { id: 'cert-1' },
      after: null,
      risk: 'high',
      payload: { collection: 'credentials', id: 'cert-1' },
      ttlMs: 60_000,
    });
    const out = await confirmOwnerAssistantPending(pending, ctx);
    expect(out.ok).toBe(true);
    expect(ctx.applyCmsSoftDelete).toHaveBeenCalledWith({ collection: 'credentials', id: 'cert-1' });
  });

  it('settings.patch rejects secret or non-boolean keys', async () => {
    const ctx = primaryCtx();
    const result = await executeOwnerAssistantTool(
      'settings.patch',
      {
        patch: {
          grokApiKey: 'sk-secret',
          chatLlmModel: 'gpt-4',
          enablePortfolioChat: false,
        },
      },
      ctx
    );
    expect(result.ok).toBe(true);
    if (result.ok && result.kind === 'pending') {
      const patch = (result.pending.payload as { patch: Record<string, unknown> }).patch;
      expect(patch).toEqual({ enablePortfolioChat: false });
      expect(patch.grokApiKey).toBeUndefined();
      expect(patch.chatLlmModel).toBeUndefined();
    }
  });

  it('settings.patch returns error when only invalid keys', async () => {
    const ctx = primaryCtx();
    const result = await executeOwnerAssistantTool(
      'settings.patch',
      { patch: { grokApiKey: 'x', chatLlmModel: 'y' } },
      ctx
    );
    expect(result.ok).toBe(false);
  });

  it('settings.patch returns pending without mutating', async () => {
    const ctx = primaryCtx();
    const result = await executeOwnerAssistantTool(
      'settings.patch',
      { patch: { enablePortfolioChat: false } },
      ctx
    );
    expect(result.ok).toBe(true);
    expect(ctx.applySettingsPatch).not.toHaveBeenCalled();
    if (result.ok && result.kind === 'pending') {
      expect(result.pending.actionId).toMatch(/^oa_/);
      expect(result.pending.op).toBe('settings.patch');
      const card = toPendingActionCard(result.pending);
      expect(card.area).toBe('settings');
    }
  });

  it('confirm permission denial does not imply consume (handler leaves pending)', async () => {
    const pending = await createPendingAction({
      actorUid: 'owner-uid',
      area: 'settings',
      op: 'settings.patch',
      summary: 'Disable portfolio chat',
      before: { enablePortfolioChat: true },
      after: { enablePortfolioChat: false },
      risk: 'medium',
      payload: { patch: { enablePortfolioChat: false } },
      ttlMs: 60_000,
    });
    const ctx = primaryCtx({
      role: 'delegate',
      feature: { enableOwnerAssistant: true, enableOwnerAssistantForDelegates: true },
      delegatePermissions: { settings: { read: true, write: false } },
    });
    const out = await confirmOwnerAssistantPending(pending, ctx);
    expect(out.ok).toBe(false);
    if (!out.ok) expect(out.code).toBe('permission_denied');
    expect(await getPendingAction(pending.actionId, 'owner-uid')).not.toBeNull();
  });

  it('confirm apply failure returns apply_failed code', async () => {
    const pending = await createPendingAction({
      actorUid: 'owner-uid',
      area: 'settings',
      op: 'settings.patch',
      summary: 'Disable portfolio chat',
      before: { enablePortfolioChat: true },
      after: { enablePortfolioChat: false },
      risk: 'medium',
      payload: { patch: { enablePortfolioChat: false } },
      ttlMs: 60_000,
    });
    const ctx = primaryCtx({
      applySettingsPatch: vi.fn(async () => ({ ok: false, error: 'Firestore write failed' })),
    });
    const out = await confirmOwnerAssistantPending(pending, ctx);
    expect(out.ok).toBe(false);
    if (!out.ok) expect(out.code).toBe('apply_failed');
  });

  it('settings.patch denies delegate changing primary-only keys', async () => {
    const ctx = primaryCtx({
      role: 'delegate',
      feature: { enableOwnerAssistant: true, enableOwnerAssistantForDelegates: true },
      delegatePermissions: { settings: { read: true, write: true } },
    });
    const result = await executeOwnerAssistantTool(
      'settings.patch',
      { patch: { incidentMode: true, enablePortfolioChat: false } },
      ctx
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('permission_denied');
  });

  it('confirm rules.add denied for delegate at confirm', async () => {
    const pending = await createPendingAction({
      actorUid: 'owner-uid',
      area: 'rules',
      op: 'rules.add',
      summary: 'Add block',
      before: null,
      after: {},
      risk: 'high',
      payload: {
        ruleId: 'RULE-NEW',
        ruleType: 'block',
        matchType: 'ip',
        value: '203.0.113.10',
      },
      ttlMs: 60_000,
    });
    const ctx = primaryCtx({
      role: 'delegate',
      feature: { enableOwnerAssistant: true, enableOwnerAssistantForDelegates: true },
      delegatePermissions: { rules: { read: true, write: true } },
    });
    const out = await confirmOwnerAssistantPending(pending, ctx);
    expect(out.ok).toBe(false);
    if (!out.ok) expect(out.code).toBe('permission_denied');
  });

  it('rules.list returns rules for primary', async () => {
    const list = vi.fn(async () => []);
    const ctx = primaryCtx({ rulesList: list });
    const result = await executeOwnerAssistantTool('rules.list', {}, ctx);
    expect(result.ok).toBe(true);
    expect(list).toHaveBeenCalled();
  });

  it('rules.add returns pending without applying', async () => {
    const ctx = primaryCtx();
    const result = await executeOwnerAssistantTool(
      'rules.add',
      { ruleType: 'block', matchType: 'ip', value: '203.0.113.10', note: 'test' },
      ctx
    );
    expect(result.ok).toBe(true);
    expect(ctx.applyRulesAdd).not.toHaveBeenCalled();
    if (result.ok && result.kind === 'pending') {
      expect(result.pending.op).toBe('rules.add');
      expect(result.pending.risk).toBe('high');
    }
  });

  it('rules.add denied for delegate even with write perm', async () => {
    const ctx = primaryCtx({
      role: 'delegate',
      feature: { enableOwnerAssistant: true, enableOwnerAssistantForDelegates: true },
      delegatePermissions: { rules: { read: true, write: true } },
    });
    const result = await executeOwnerAssistantTool(
      'rules.add',
      { ruleType: 'block', matchType: 'ip', value: '203.0.113.10' },
      ctx
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('permission_denied');
  });

  it('rules.remove returns pending when rule exists', async () => {
    const ctx = primaryCtx();
    const result = await executeOwnerAssistantTool('rules.remove', { ruleId: 'RULE-1' }, ctx);
    expect(result.ok).toBe(true);
    expect(ctx.applyRulesRemove).not.toHaveBeenCalled();
    if (result.ok && result.kind === 'pending') {
      expect(result.pending.op).toBe('rules.remove');
    }
  });

  it('confirm applies rules.add and records rule audit', async () => {
    const ctx = primaryCtx();
    const pending = await createPendingAction({
      actorUid: 'owner-uid',
      area: 'rules',
      op: 'rules.add',
      summary: 'Add block',
      before: null,
      after: { ruleId: 'RULE-NEW', ruleType: 'block', matchType: 'ip', value: '203.0.113.10' },
      risk: 'high',
      payload: {
        ruleId: 'RULE-NEW',
        ruleType: 'block',
        matchType: 'ip',
        value: '203.0.113.10',
        note: '',
      },
      ttlMs: 60_000,
    });
    const out = await confirmOwnerAssistantPending(pending, ctx);
    expect(out.ok).toBe(true);
    expect(ctx.applyRulesAdd).toHaveBeenCalled();
    expect(ctx.recordAdminMutationAudit).toHaveBeenCalledWith(
      'rule_created',
      expect.stringContaining('BLOCK')
    );
  });

  it('confirm applies rules.remove', async () => {
    const ctx = primaryCtx();
    const pending = await createPendingAction({
      actorUid: 'owner-uid',
      area: 'rules',
      op: 'rules.remove',
      summary: 'Remove rule',
      before: { ruleId: 'RULE-1' },
      after: null,
      risk: 'high',
      payload: { ruleId: 'RULE-1' },
      ttlMs: 60_000,
    });
    const out = await confirmOwnerAssistantPending(pending, ctx);
    expect(out.ok).toBe(true);
    expect(ctx.applyRulesRemove).toHaveBeenCalledWith({ ruleId: 'RULE-1' });
  });

  it('messages.search succeeds with messages read perm', async () => {
    const search = vi.fn(async () => [sampleMessage]);
    const ctx = primaryCtx({
      delegatePermissions: { messages: { read: true, write: false } },
      role: 'delegate',
      feature: { enableOwnerAssistant: true, enableOwnerAssistantForDelegates: true },
      messagesSearch: search,
    });
    const result = await executeOwnerAssistantTool('messages.search', { query: 'ada' }, ctx);
    expect(result.ok).toBe(true);
    expect(search).toHaveBeenCalled();
  });

  it('messages.updateTriage pending without write apply', async () => {
    const ctx = primaryCtx({
      messagesGet: vi.fn(async () => ({ ok: true as const, item: sampleMessage })),
    });
    const result = await executeOwnerAssistantTool(
      'messages.updateTriage',
      { messageId: 'MSG-1', triageStatus: 'shortlisted', ownerNote: 'VIP' },
      ctx
    );
    expect(result.ok).toBe(true);
    expect(ctx.applyMessagesTriageUpdate).not.toHaveBeenCalled();
    if (result.ok && result.kind === 'pending') {
      expect(result.pending.op).toBe('messages.updateTriage');
    }
  });

  it('messages.write denied for delegate without write perm', async () => {
    const ctx = primaryCtx({
      role: 'delegate',
      feature: { enableOwnerAssistant: true, enableOwnerAssistantForDelegates: true },
      delegatePermissions: { messages: { read: true, write: false } },
    });
    const result = await executeOwnerAssistantTool(
      'messages.updateTriage',
      { messageId: 'MSG-1', triageStatus: 'archived' },
      ctx
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('permission_denied');
  });

  it('messages.draftOwnerReply returns draft text', async () => {
    const ctx = primaryCtx({
      messagesGet: vi.fn(async () => ({ ok: true as const, item: sampleMessage })),
    });
    const result = await executeOwnerAssistantTool(
      'messages.draftOwnerReply',
      { messageId: 'MSG-1' },
      ctx
    );
    expect(result.ok).toBe(true);
    if (result.ok && result.kind === 'read') {
      expect(result.data).toMatchObject({ subject: expect.stringContaining('Re:') });
    }
  });

  it('downloads.delete returns pending', async () => {
    const ctx = primaryCtx({
      downloadsGet: vi.fn(async () => ({ ok: true as const, item: sampleDownload })),
    });
    const result = await executeOwnerAssistantTool('downloads.delete', { downloadId: 'CV-1' }, ctx);
    expect(result.ok).toBe(true);
    expect(ctx.applyCvDownloadDelete).not.toHaveBeenCalled();
  });

  it('downloads.quickRule denied for delegate', async () => {
    const ctx = primaryCtx({
      role: 'delegate',
      feature: { enableOwnerAssistant: true, enableOwnerAssistantForDelegates: true },
      delegatePermissions: { downloads: { read: true, write: true } },
      downloadsGetForRule: vi.fn(async () => sampleDownload),
    });
    const result = await executeOwnerAssistantTool(
      'downloads.quickRule',
      { downloadId: 'CV-1', ruleType: 'block', matchType: 'email' },
      ctx
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('permission_denied');
  });

  it('chat.listSessions read works', async () => {
    const list = vi.fn(async () => ({ stats: { openSessions: 1 }, sessions: [{ sessionId: 'CHAT-1' }] }));
    const ctx = primaryCtx({ chatListSessions: list });
    const result = await executeOwnerAssistantTool('chat.listSessions', {}, ctx);
    expect(result.ok).toBe(true);
    expect(list).toHaveBeenCalled();
  });

  it('funnel.summary read works', async () => {
    const ctx = primaryCtx();
    const result = await executeOwnerAssistantTool('funnel.summary', { windowDays: 14 }, ctx);
    expect(result.ok).toBe(true);
    expect(ctx.funnelCompute).toHaveBeenCalledWith(14);
  });

  it('alerts.patchConfig returns pending', async () => {
    const ctx = primaryCtx();
    const result = await executeOwnerAssistantTool(
      'alerts.patchConfig',
      { patch: { alertEmailEnabled: false, alertClassLiveChat: 'urgent', grokApiKey: 'x' } },
      ctx
    );
    expect(result.ok).toBe(true);
    expect(ctx.applyAlertsPatch).not.toHaveBeenCalled();
    if (result.ok && result.kind === 'pending') {
      const patch = (result.pending.payload as { patch: Record<string, unknown> }).patch;
      expect(patch.alertEmailEnabled).toBe(false);
      expect(patch.grokApiKey).toBeUndefined();
    }
  });

  it('festive.patch proposes a change, and confirming saves it', async () => {
    const ctx = primaryCtx();
    const result = await executeOwnerAssistantTool(
      'festive.patch',
      { patch: { festivals: { christmas: { mode: 'on' }, diwali: { mode: 'sometimes' } }, colour: 'red' } },
      ctx
    );
    expect(result.ok).toBe(true);
    expect(ctx.applyFestive).not.toHaveBeenCalled();
    if (result.ok && result.kind === 'pending') {
      expect(result.pending.after).toEqual({ Christmas: 'on' });
      const out = await confirmOwnerAssistantPending(result.pending, ctx);
      expect(out.ok).toBe(true);
      expect(ctx.applyFestive).toHaveBeenCalledWith(
        expect.objectContaining({ festivals: expect.objectContaining({ christmas: expect.objectContaining({ mode: 'on' }) }) })
      );
    }
  });

  it('festive tools are for the primary owner only', async () => {
    const ctx = primaryCtx({
      role: 'delegate',
      delegatePermissions: { settings: { read: true, write: true } },
    });
    expect((await executeOwnerAssistantTool('festive.get', {}, ctx)).ok).toBe(false);
    expect((await executeOwnerAssistantTool('festive.patch', { patch: { enabled: false } }, ctx)).ok).toBe(false);
  });

  it('confirm applies messages.sendOwnerReply', async () => {
    const ctx = primaryCtx();
    const pending = await createPendingAction({
      actorUid: 'owner-uid',
      area: 'messages',
      op: 'messages.sendOwnerReply',
      summary: 'Send reply',
      before: null,
      after: null,
      risk: 'high',
      payload: { messageId: 'MSG-1', subject: 'Re: Hi', body: 'Thanks for writing.' },
      ttlMs: 60_000,
    });
    const out = await confirmOwnerAssistantPending(pending, ctx);
    expect(out.ok).toBe(true);
    expect(ctx.applyMessagesSendOwnerReply).toHaveBeenCalled();
  });

  it('confirm applies settings.patch via executor', async () => {
    const ctx = primaryCtx();
    const pending = await createPendingAction({
      actorUid: 'owner-uid',
      area: 'settings',
      op: 'settings.patch',
      summary: 'Disable portfolio chat',
      before: { enablePortfolioChat: true },
      after: { enablePortfolioChat: false },
      risk: 'medium',
      payload: { patch: { enablePortfolioChat: false } },
      ttlMs: 60_000,
    });
    const out = await confirmOwnerAssistantPending(pending, ctx);
    expect(out.ok).toBe(true);
    expect(ctx.applySettingsPatch).toHaveBeenCalledWith({ enablePortfolioChat: false });
    expect(ctx.recordAudit).toHaveBeenCalledWith(
      'owner_assistant_confirmed',
      expect.stringContaining('settings.patch')
    );
  });

  it('audit.search returns filtered audit rows', async () => {
    const auditSearch = vi.fn(async () => [
      {
        auditId: 'AUD-1',
        eventType: 'delegate_added' as const,
        actorEmail: 'owner@example.com',
        actorUid: 'owner-uid',
        summary: 'Added delegate',
        userAgent: '',
        timezone: 'UTC',
        hostname: 'server',
        createdAtMs: 1,
        createdAtIso: new Date(1).toISOString(),
      },
    ]);
    const ctx = primaryCtx({
      role: 'delegate',
      feature: { enableOwnerAssistant: true, enableOwnerAssistantForDelegates: true },
      delegatePermissions: { audit: { read: true, write: false } },
      auditSearch,
    });
    const result = await executeOwnerAssistantTool(
      'audit.search',
      { query: 'delegate', limit: 10 },
      ctx
    );
    expect(result.ok).toBe(true);
    expect(auditSearch).toHaveBeenCalled();
  });

  it('delegates.add denied for delegate (no delegates write)', async () => {
    const ctx = primaryCtx({
      role: 'delegate',
      feature: { enableOwnerAssistant: true, enableOwnerAssistantForDelegates: true },
      delegatePermissions: {
        delegates: { read: true, write: true },
        cms: { read: true, write: true },
      },
      delegatesList: vi.fn(async () => []),
    });
    const result = await executeOwnerAssistantTool(
      'delegates.add',
      { uid: 'del-1', email: 'del@example.com' },
      ctx
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('permission_denied');
  });

  it('delegates.add pending for primary owner', async () => {
    const ctx = primaryCtx({
      delegatesList: vi.fn(async () => []),
    });
    const result = await executeOwnerAssistantTool(
      'delegates.add',
      { uid: 'del-uid-9', email: 'del@example.com' },
      ctx
    );
    expect(result.ok).toBe(true);
    expect(ctx.applyDelegateAdd).not.toHaveBeenCalled();
    if (result.ok && result.kind === 'pending') {
      expect(result.pending.op).toBe('delegates.add');
    }
  });

  it('confirm applies delegates.setAssistantPermissions', async () => {
    const ctx = primaryCtx();
    const pending = await createPendingAction({
      actorUid: 'owner-uid',
      area: 'delegates',
      op: 'delegates.setAssistantPermissions',
      summary: 'Set perms',
      before: {},
      after: { messages: { read: true, write: false } },
      risk: 'medium',
      payload: {
        uid: 'del-1',
        assistantPermissions: { messages: { read: true, write: false } },
      },
      ttlMs: 60_000,
    });
    const out = await confirmOwnerAssistantPending(pending, ctx);
    expect(out.ok).toBe(true);
    expect(ctx.applyDelegateSetAssistantPermissions).toHaveBeenCalled();
    expect(ctx.recordAdminMutationAudit).toHaveBeenCalledWith(
      'delegate_assistant_permissions_updated',
      expect.any(String)
    );
  });
});

function mockRes(): Response & { statusCode: number; body: unknown } {
  const res = {
    statusCode: 200,
    body: undefined as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      this.body = payload;
      return this;
    },
    setHeader: vi.fn(),
  };
  return res as unknown as Response & { statusCode: number; body: unknown };
}

function mockReq(body: unknown): Request {
  return {
    body,
    headers: { 'content-type': 'application/json' },
    is: (type: string) => (type === 'application/json' ? 'application/json' : false),
  } as unknown as Request;
}

describe('ownerAssistantHandlers auth + feature gate', () => {
  beforeEach(() => {
    __resetPendingActionsForTests();
  });

  const baseDeps = (): OwnerAssistantHandlerDeps => ({
    verifyActor: vi.fn(async () => ({ ok: false as const, error: 'No session' })),
    featureEnabled: () => true,
    delegatesAssistantEnabled: () => true,
    resolveToolContext: vi.fn(async () => primaryCtx()),
    runAsk: vi.fn(async () => ({ reply: 'ok', provider: 'grok' as const })),
    rejectOrigin: () => false,
    enforceRateLimit: vi.fn(async () => false),
  });

  it('realtime session returns 401 without session', async () => {
    const deps = baseDeps();
    const res = mockRes();
    await handleOwnerAssistantRealtimeSession(mockReq({}), res, deps);
    expect(res.statusCode).toBe(401);
  });

  it('realtime session returns 503 when live S2S disabled', async () => {
    const deps = baseDeps();
    deps.verifyActor = vi.fn(async () => ({
      ok: true as const,
      uid: 'owner-uid',
      email: 'owner@example.com',
      role: 'owner' as const,
      via: 'session' as const,
    }));
    deps.voiceRealtimeEnabled = () => false;
    const res = mockRes();
    await handleOwnerAssistantRealtimeSession(mockReq({}), res, deps);
    expect(res.statusCode).toBe(503);
  });

  it('realtime tool returns pendingAction for write tools', async () => {
    const deps = baseDeps();
    deps.verifyActor = vi.fn(async () => ({
      ok: true as const,
      uid: 'owner-uid',
      email: 'owner@example.com',
      role: 'owner' as const,
      via: 'session' as const,
    }));
    deps.resolveToolContext = vi.fn(async () => primaryCtx());
    const res = mockRes();
    await handleOwnerAssistantRealtimeTool(
      mockReq({
        name: 'settings.patch',
        arguments: { patch: { enablePortfolioChat: false } },
      }),
      res,
      deps
    );
    expect(res.statusCode).toBe(200);
    const body = res.body as { pendingAction?: { op?: string }; output?: string };
    expect(body.pendingAction?.op).toBe('settings.patch');
    expect(body.output).toMatch(/not via voice/i);
  });

  it('voice turn returns 401 without session', async () => {
    const deps = baseDeps();
    const res = mockRes();
    await handleOwnerAssistantVoiceTurn(
      mockReq({}),
      res,
      deps,
      { buffer: Buffer.from('x'), mimeType: 'audio/webm' }
    );
    expect(res.statusCode).toBe(401);
  });

  it('ask returns 401 without session', async () => {
    const deps = baseDeps();
    const res = mockRes();
    await handleOwnerAssistantAsk(mockReq({ message: 'hi' }), res, deps);
    expect(res.statusCode).toBe(401);
  });

  it('ask forwards resolved locale reply instruction to runAsk', async () => {
    const deps = baseDeps();
    const runAsk = vi.fn(async () => ({ reply: 'ok', provider: 'grok' as const }));
    deps.runAsk = runAsk;
    deps.resolveVoiceLocale = () => 'hi-IN';
    deps.verifyActor = vi.fn(async () => ({
      ok: true as const,
      uid: 'owner-uid',
      email: 'owner@example.com',
      role: 'owner' as const,
      via: 'session' as const,
    }));
    const res = mockRes();
    await handleOwnerAssistantAsk(
      mockReq({
        message: 'What is Mohammed’s current role at Cisco?',
        locale: 'hi-IN',
        history: [
          { role: 'user', content: 'hi' },
          { role: 'assistant', content: 'hello' },
          { role: 'tool', content: 'drop me' },
        ],
      }),
      res,
      deps
    );
    expect(res.statusCode).toBe(200);
    expect(runAsk).toHaveBeenCalledWith(
      'What is Mohammed’s current role at Cisco?',
      expect.objectContaining({
        replyLocaleInstruction: expect.stringMatching(/Hindi/i),
        history: [
          { role: 'user', content: 'hi' },
          { role: 'assistant', content: 'hello' },
        ],
      })
    );
    const body = res.body as {
      locale?: string;
      followUps?: string[];
      suggestions?: string[];
    };
    expect(body.locale).toBe('hi-IN');
    expect(Array.isArray(body.suggestions)).toBe(true);
    expect((body.suggestions || []).length).toBeGreaterThanOrEqual(4);
    expect(Array.isArray(body.followUps)).toBe(true);
    expect((body.followUps || []).length).toBeGreaterThanOrEqual(3);
    expect((body.followUps || []).length).toBeLessThanOrEqual(4);
    expect((body.followUps || []).join(' ').toLowerCase()).toMatch(
      /cisco|before|hcl|security|cloud|cert/
    );
  });

  it('ask returns 503 when feature off', async () => {
    const deps = baseDeps();
    deps.verifyActor = vi.fn(async () => ({
      ok: true as const,
      uid: 'owner-uid',
      email: 'owner@example.com',
      role: 'owner' as const,
      via: 'session' as const,
    }));
    deps.featureEnabled = () => false;
    const res = mockRes();
    await handleOwnerAssistantAsk(mockReq({ message: 'hi' }), res, deps);
    expect(res.statusCode).toBe(503);
  });

  it('cancel returns 401 without session', async () => {
    const deps = baseDeps();
    const res = mockRes();
    await handleOwnerAssistantCancel(mockReq({ actionId: 'oa_x' }), res, deps);
    expect(res.statusCode).toBe(401);
  });

  it('confirm returns 401 without session', async () => {
    const deps = baseDeps();
    const res = mockRes();
    await handleOwnerAssistantConfirm(mockReq({ actionId: 'oa_x' }), res, deps);
    expect(res.statusCode).toBe(401);
  });

  it('ask returns 403 for delegate when delegate assistant disabled', async () => {
    const deps = baseDeps();
    deps.verifyActor = vi.fn(async () => ({
      ok: true as const,
      uid: 'del-uid',
      email: 'del@example.com',
      role: 'delegate' as const,
      via: 'session' as const,
    }));
    deps.delegatesAssistantEnabled = () => false;
    const res = mockRes();
    await handleOwnerAssistantAsk(mockReq({ message: 'hi' }), res, deps);
    expect(res.statusCode).toBe(403);
  });

  it('confirm returns 403 on permission failure after claim consumes pending', async () => {
    const pending = await createPendingAction({
      actorUid: 'owner-uid',
      area: 'settings',
      op: 'settings.patch',
      summary: 'Disable portfolio chat',
      before: { enablePortfolioChat: true },
      after: { enablePortfolioChat: false },
      risk: 'medium',
      payload: { patch: { enablePortfolioChat: false } },
      ttlMs: 60_000,
    });
    const deps = baseDeps();
    deps.verifyActor = vi.fn(async () => ({
      ok: true as const,
      uid: 'owner-uid',
      email: 'owner@example.com',
      role: 'delegate' as const,
      via: 'session' as const,
    }));
    deps.resolveToolContext = vi.fn(async () =>
      primaryCtx({
        role: 'delegate',
        feature: { enableOwnerAssistant: true, enableOwnerAssistantForDelegates: true },
        delegatePermissions: { settings: { read: true, write: false } },
      })
    );
    const res = mockRes();
    await handleOwnerAssistantConfirm(mockReq({ actionId: pending.actionId }), res, deps);
    expect(res.statusCode).toBe(403);
    expect(await getPendingAction(pending.actionId, 'owner-uid')).toBeNull();
  });

  it('confirm returns 500 when apply fails after claim', async () => {
    const pending = await createPendingAction({
      actorUid: 'owner-uid',
      area: 'settings',
      op: 'settings.patch',
      summary: 'Disable portfolio chat',
      before: { enablePortfolioChat: true },
      after: { enablePortfolioChat: false },
      risk: 'medium',
      payload: { patch: { enablePortfolioChat: false } },
      ttlMs: 60_000,
    });
    const deps = baseDeps();
    deps.verifyActor = vi.fn(async () => ({
      ok: true as const,
      uid: 'owner-uid',
      email: 'owner@example.com',
      role: 'owner' as const,
      via: 'session' as const,
    }));
    deps.resolveToolContext = vi.fn(async () =>
      primaryCtx({
        applySettingsPatch: vi.fn(async () => ({ ok: false, error: 'persist failed' })),
      })
    );
    const res = mockRes();
    await handleOwnerAssistantConfirm(mockReq({ actionId: pending.actionId }), res, deps);
    expect(res.statusCode).toBe(500);
    const body = res.body as { error?: string };
    expect(body.error).toMatch(/already claimed/i);
    expect(await getPendingAction(pending.actionId, 'owner-uid')).toBeNull();
  });

  it('confirm claims pending before apply (single-use)', async () => {
    const pending = await createPendingAction({
      actorUid: 'owner-uid',
      area: 'settings',
      op: 'settings.patch',
      summary: 'Disable portfolio chat',
      before: { enablePortfolioChat: true },
      after: { enablePortfolioChat: false },
      risk: 'medium',
      payload: { patch: { enablePortfolioChat: false } },
      ttlMs: 60_000,
    });
    const deps = baseDeps();
    deps.verifyActor = vi.fn(async () => ({
      ok: true as const,
      uid: 'owner-uid',
      email: 'owner@example.com',
      role: 'owner' as const,
      via: 'session' as const,
    }));
    deps.resolveToolContext = vi.fn(async () => primaryCtx());
    const res = mockRes();
    await handleOwnerAssistantConfirm(mockReq({ actionId: pending.actionId }), res, deps);
    expect(res.statusCode).toBe(200);
    expect(await getPendingAction(pending.actionId, 'owner-uid')).toBeNull();
    const body = res.body as { ok?: boolean; op?: string; followUps?: string[] };
    expect(body.ok).toBe(true);
    expect(body.op).toBe('settings.patch');
    expect(Array.isArray(body.followUps)).toBe(true);
    expect((body.followUps || []).length).toBeGreaterThanOrEqual(3);
    expect((body.followUps || []).join(' ').toLowerCase()).toMatch(
      /site controls|locale|delegate|funnel/
    );
  });

  it('cancel returns cancelled-stage follow-ups', async () => {
    const pending = await createPendingAction({
      actorUid: 'owner-uid',
      area: 'messages',
      op: 'messages.sendOwnerReply',
      summary: 'Send owner reply',
      before: {},
      after: { messageId: 'MSG-AAA' },
      risk: 'medium',
      payload: { messageId: 'MSG-AAA', subject: 'Re: Hi', body: 'Thanks' },
      ttlMs: 60_000,
    });
    const deps = baseDeps();
    deps.verifyActor = vi.fn(async () => ({
      ok: true as const,
      uid: 'owner-uid',
      email: 'owner@example.com',
      role: 'owner' as const,
      via: 'session' as const,
    }));
    deps.resolveToolContext = vi.fn(async () => primaryCtx());
    const res = mockRes();
    await handleOwnerAssistantCancel(mockReq({ actionId: pending.actionId }), res, deps);
    expect(res.statusCode).toBe(200);
    expect(await getPendingAction(pending.actionId, 'owner-uid')).toBeNull();
    const body = res.body as { ok?: boolean; op?: string; followUps?: string[] };
    expect(body.ok).toBe(true);
    expect(body.op).toBe('messages.sendOwnerReply');
    expect(Array.isArray(body.followUps)).toBe(true);
    expect((body.followUps || []).join(' ').toLowerCase()).toMatch(/revise|propose|draft/);
  });
});