import { answerPortfolioQuestion } from './chatKnowledge.ts';
import { explainArchitecture } from './ownerAssistantArchitecture.ts';
import {
  canAssistantAccess,
  sanitizeAssistantPermissions,
  type AssistantAccessActor,
  type AssistantPermissions,
  type OwnerAssistantArea,
} from '../src/utils/ownerAssistantPermissions.ts';
import {
  chatRow,
  draftChatReply,
  draftInquiryReply,
  findChat,
  findInquiry,
  inquiryRow,
  type WriteReplyText,
} from './ownerAssistantReplies.ts';
import { assistantVisualBlocks, withoutAssistantVisuals } from '../src/utils/assistantVisualMarkdown.ts';
import { auditChart, STATS_TOPICS, statsCharts } from '../src/utils/ownerAssistantVisuals.ts';
import { describeOwnerAction, settingsPatchRisk } from '../src/utils/ownerAssistantActions.ts';
import { sanitizeFestiveSettings, type FestiveSettings } from '../src/utils/festiveCalendar.ts';
import { describeFestive, festivePatchSchema, sanitizeFestivePatch } from './ownerAssistantFestive.ts';
import {
  PRIMARY_OWNER_ONLY_SETTINGS_KEYS,
  sanitizeSettingsPatch,
  settingsPatchSchema,
} from './ownerAssistantSettings.ts';
import {
  createPendingAction,
  type PendingOwnerAction,
  type PendingOwnerActionRisk,
} from './ownerAssistantPending.ts';
import {
  OWNER_ASSISTANT_CMS_COLLECTIONS,
  type CmsRestoreSeedPayload,
  type CmsSoftDeletePayload,
  type CmsUpsertPayload,
  type OwnerAssistantCmsCollection,
  planCmsUpsert,
} from './ownerAssistantCms.ts';
import {
  planRulesAdd,
  type RulesAddPayload,
  type RulesRemovePayload,
} from './ownerAssistantRules.ts';
import type {
  AccessRuleRecord,
  AdminAuditEventType,
  AdminAuditLogRecord,
  AdminDelegateRecord,
} from '../src/utils/ownerGovernance.ts';
import {
  planDelegateAdd,
  planDelegateRemove,
  planDelegateSetAssistantPermissions,
  searchAdminAuditLogs,
  type DelegateAddPayload,
  type DelegateRemovePayload,
  type DelegateSetPermissionsPayload,
} from './ownerAssistantDelegates.ts';
import type { ContactMessageLogRecord } from '../src/utils/contactMessageLogValidation.ts';
import type { CvDownloadLogRecord } from '../src/utils/cvDownloadLogValidation.ts';
import {
  buildFunnelSummary,
  planDownloadsQuickRule,
  planMessagesCrmUpdate,
  planMessagesSendReply,
  planMessagesTriageUpdate,
  sanitizeAlertsPatch,
  type AlertsPatchPayload,
  type ChatSessionMutationPayload,
  type DownloadsDeletePayload,
  type DownloadsQuickRulePayload,
  type MessagesCrmUpdatePayload,
  type MessagesSendReplyPayload,
  type MessagesTriageUpdatePayload,
  type OwnerAssistantAlertsSnapshot,
} from './ownerAssistantOps.ts';

export type OwnerAssistantFeatureFlags = {
  enableOwnerAssistant: boolean;
  enableOwnerAssistantForDelegates: boolean;
};

export type OwnerAssistantSettingsSnapshot = Record<string, unknown>;

export type OwnerAssistantAuditEvent =
  | 'owner_assistant_proposed'
  | 'owner_assistant_confirmed'
  | 'owner_assistant_cancelled';

export interface OwnerAssistantToolContext {
  actorUid: string;
  actorEmail: string;
  role: 'owner' | 'delegate';
  feature: OwnerAssistantFeatureFlags;
  delegatePermissions: AssistantPermissions;
  settingsSnapshot: OwnerAssistantSettingsSnapshot;
  cmsList: (collection?: string) => Promise<{
    collections: string[];
    items: Record<string, unknown[]>;
  }>;
  cmsGet: (
    collection: string,
    id: string
  ) => Promise<{ ok: true; item: unknown } | { ok: false; error: string }>;
  applySettingsPatch: (
    patch: Record<string, unknown>
  ) => Promise<
    | {
        ok: true;
        audits?: Array<{
          auditEvent: 'settings_updated' | 'incident_mode_toggled';
          auditSummary: string;
        }>;
      }
    | { ok: false; error: string }
  >;
  rulesList: () => Promise<AccessRuleRecord[]>;
  applyRulesAdd: (
    payload: RulesAddPayload
  ) => Promise<
    | { ok: true; auditEvent: 'rule_created'; auditSummary: string }
    | { ok: false; error: string }
  >;
  applyRulesRemove: (
    payload: RulesRemovePayload
  ) => Promise<
    | { ok: true; auditEvent: 'rule_deleted'; auditSummary: string }
    | { ok: false; error: string }
  >;
  applyCmsUpsert: (
    payload: CmsUpsertPayload
  ) => Promise<
    | { ok: true; auditEvent: 'cms_mutated' | 'announcement_mutated'; auditSummary: string }
    | { ok: false; error: string }
  >;
  applyCmsSoftDelete: (
    payload: CmsSoftDeletePayload
  ) => Promise<
    | { ok: true; auditEvent: 'cms_mutated' | 'announcement_mutated'; auditSummary: string }
    | { ok: false; error: string }
  >;
  applyCmsRestoreSeed: (
    payload: CmsRestoreSeedPayload
  ) => Promise<
    | { ok: true; auditEvent: 'cms_mutated'; auditSummary: string }
    | { ok: false; error: string }
  >;
  recordAudit: (event: OwnerAssistantAuditEvent, summary: string) => Promise<void>;
  recordAdminMutationAudit: (
    event: Extract<
      AdminAuditEventType,
      | 'cms_mutated'
      | 'announcement_mutated'
      | 'rule_created'
      | 'rule_deleted'
      | 'triage_updated'
      | 'owner_reply_sent'
      | 'delegate_added'
      | 'delegate_removed'
      | 'delegate_assistant_permissions_updated'
      | 'settings_updated'
      | 'incident_mode_toggled'
    >,
    summary: string
  ) => Promise<void>;
  messagesSearch: (args: Record<string, unknown>) => Promise<ContactMessageLogRecord[]>;
  messagesGet: (
    messageId: string
  ) => Promise<{ ok: true; item: ContactMessageLogRecord } | { ok: false; error: string }>;
  downloadsSearch: (args: Record<string, unknown>) => Promise<CvDownloadLogRecord[]>;
  downloadsGet: (
    downloadId: string
  ) => Promise<{ ok: true; item: CvDownloadLogRecord } | { ok: false; error: string }>;
  downloadsGetForRule: (downloadId: string) => Promise<CvDownloadLogRecord | null>;
  applyMessagesTriageUpdate: (
    payload: MessagesTriageUpdatePayload
  ) => Promise<
    | { ok: true; auditEvent: 'triage_updated'; auditSummary: string }
    | { ok: false; error: string }
  >;
  applyMessagesCrmUpdate: (
    payload: MessagesCrmUpdatePayload
  ) => Promise<
    | { ok: true; auditEvent: 'triage_updated'; auditSummary: string }
    | { ok: false; error: string }
  >;
  applyMessagesSendOwnerReply: (
    payload: MessagesSendReplyPayload
  ) => Promise<
    | { ok: true; auditEvent: 'owner_reply_sent'; auditSummary: string }
    | { ok: false; error: string }
  >;
  applyCvDownloadDelete: (
    payload: DownloadsDeletePayload
  ) => Promise<{ ok: true; auditSummary: string } | { ok: false; error: string }>;
  chatListSessions: () => Promise<{ stats: unknown; sessions: unknown[] }>;
  chatGetTranscript: (
    sessionId: string
  ) => Promise<{ ok: true; session: unknown } | { ok: false; error: string }>;
  applyChatClose: (
    payload: ChatSessionMutationPayload
  ) => Promise<{ ok: true; auditSummary: string } | { ok: false; error: string }>;
  applyChatDelete: (
    payload: ChatSessionMutationPayload
  ) => Promise<{ ok: true; auditSummary: string } | { ok: false; error: string }>;
  applyMessageDelete: (
    messageId: string
  ) => Promise<{ ok: true; auditSummary: string } | { ok: false; error: string }>;
  /** Owner Profile counters, with inquiry and CV download totals. */
  siteStats: () => Promise<Record<string, unknown>>;
  /** One plain AI reply, or null when no provider answers. */
  writeReplyText: WriteReplyText;
  /** AI provider health and failover settings (never keys). */
  aiStatus: () => Promise<unknown>;
  /** Counts for a backup made now (no content). */
  backupSummary: () => Promise<Record<string, unknown>>;
  applyChatOwnerReply: (
    payload: ChatSessionMutationPayload
  ) => Promise<{ ok: true; auditSummary: string } | { ok: false; error: string }>;
  applyChatHandoff: (
    payload: ChatSessionMutationPayload
  ) => Promise<{ ok: true; auditSummary: string } | { ok: false; error: string }>;
  funnelCompute: (windowDays?: number) => Promise<ReturnType<typeof buildFunnelSummary>>;
  alertsSnapshot: OwnerAssistantAlertsSnapshot;
  applyAlertsPatch: (
    patch: Record<string, boolean | string>
  ) => Promise<
    | {
        ok: true;
        audits?: Array<{
          auditEvent: 'settings_updated';
          auditSummary: string;
        }>;
      }
    | { ok: false; error: string }
  >;
  /** Saved festive themes, or null when they could not be read. */
  readFestive: () => Promise<FestiveSettings | null>;
  applyFestive: (next: FestiveSettings) => Promise<{ ok: true } | { ok: false; error: string }>;
  auditSearch: (args: Record<string, unknown>) => Promise<AdminAuditLogRecord[]>;
  delegatesList: () => Promise<AdminDelegateRecord[]>;
  applyDelegateAdd: (
    payload: DelegateAddPayload
  ) => Promise<
    | { ok: true; auditEvent: 'delegate_added'; auditSummary: string }
    | { ok: false; error: string }
  >;
  applyDelegateRemove: (
    payload: DelegateRemovePayload,
    emailHint?: string
  ) => Promise<
    | { ok: true; auditEvent: 'delegate_removed'; auditSummary: string }
    | { ok: false; error: string }
  >;
  applyDelegateSetAssistantPermissions: (
    payload: DelegateSetPermissionsPayload
  ) => Promise<
    | {
        ok: true;
        auditEvent: 'delegate_assistant_permissions_updated';
        auditSummary: string;
      }
    | { ok: false; error: string }
  >;
}

export type PendingActionCard = {
  actionId: string;
  area: OwnerAssistantArea;
  op: string;
  summary: string;
  before: unknown;
  after: unknown;
  risk: PendingOwnerActionRisk;
  expiresAtMs: number;
  actorUid: string;
};

export function toPendingActionCard(pending: PendingOwnerAction): PendingActionCard {
  return {
    actionId: pending.actionId,
    area: pending.area,
    op: pending.op,
    summary: pending.summary,
    before: pending.before,
    after: pending.after,
    risk: pending.risk,
    expiresAtMs: pending.expiresAtMs,
    actorUid: pending.actorUid,
  };
}

export function buildAssistantAccessActor(ctx: OwnerAssistantToolContext): AssistantAccessActor {
  if (ctx.role === 'owner') {
    return { kind: 'primary', featureEnabled: ctx.feature.enableOwnerAssistant };
  }
  return {
    kind: 'delegate',
    featureEnabled: ctx.feature.enableOwnerAssistant,
    delegatesEnabled: ctx.feature.enableOwnerAssistantForDelegates,
    permissions: sanitizeAssistantPermissions(ctx.delegatePermissions),
  };
}

const CMS_COLLECTIONS = OWNER_ASSISTANT_CMS_COLLECTIONS;

export {
  OWNER_ASSISTANT_PATCHABLE_SETTINGS_KEYS,
  OWNER_ASSISTANT_READABLE_SETTINGS_KEYS,
  PRIMARY_OWNER_ONLY_SETTINGS_KEYS,
} from './ownerAssistantSettings.ts';

export type OwnerAssistantToolReadResult = {
  ok: true;
  kind: 'read';
  data: unknown;
};

export type OwnerAssistantToolPendingResult = {
  ok: true;
  kind: 'pending';
  pending: PendingOwnerAction;
  card: PendingActionCard;
};

export type OwnerAssistantToolError = { ok: false; error: string; code?: string };

export type OwnerAssistantToolResult =
  | OwnerAssistantToolReadResult
  | OwnerAssistantToolPendingResult
  | OwnerAssistantToolError;

function denied(area: OwnerAssistantArea, access: 'read' | 'write'): OwnerAssistantToolError {
  return {
    ok: false,
    error: `Permission denied for ${area} (${access}).`,
    code: 'permission_denied',
  };
}

function delegateSettingsPatchDenied(
  ctx: OwnerAssistantToolContext,
  patch: Record<string, unknown>
): OwnerAssistantToolError | null {
  if (ctx.role === 'owner') return null;
  for (const key of Object.keys(patch)) {
    if (PRIMARY_OWNER_ONLY_SETTINGS_KEYS.has(key)) {
      return {
        ok: false,
        error: `Only the primary portfolio owner can change ${key}.`,
        code: 'permission_denied',
      };
    }
  }
  return null;
}

export function ownerAssistantOpenAiTools() {
  return [
    {
      type: 'function',
      function: {
        name: 'settings.get',
        description:
          'Read every Site Controls setting: Book a call, availability, maintenance, incident mode, OTP gates, chat/voice, site features (including the Engineering Arcade: enableArcade, arcadeGamesEnabled, arcadeFeaturedGame, and case studies: enableCaseStudies, caseStudiesEnabled, and the role-fit check “Does he fit your role?”: enableRoleFit, requireOtpForRoleFit), languages and limits (read-only).',
        parameters: { type: 'object', properties: {}, additionalProperties: false },
      },
    },
    {
      type: 'function',
      function: {
        name: 'settings.patch',
        description:
          'Propose changes to any Site Controls setting (Book a call is enableBooking; the arcade is enableArcade, its game list arcadeGamesEnabled with game ids such as techle or scale-it, and arcadeFeaturedGame; case studies are enableCaseStudies and caseStudiesEnabled; “Does he fit your role?” is enableRoleFit; email codes (OTP) are separate switches for chat, contact, CV, architecture, case studies, role fit and Book a call: requireOtpForChat, requireOtpForContact, requireOtpForCv, requireOtpForArchitecture, requireOtpForCaseStudies, requireOtpForRoleFit, requireOtpForBooking). Does not apply until the owner confirms. Send only the keys that change.',
        parameters: {
          type: 'object',
          properties: {
            patch: settingsPatchSchema(),
          },
          required: ['patch'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'profile.get',
        description:
          'Owner Console profile / ops snapshot: signed-in actor, role, assistant feature flags, and key Site Controls toggles (read-only).',
        parameters: { type: 'object', properties: {}, additionalProperties: false },
      },
    },
    {
      type: 'function',
      function: {
        name: 'stats.get',
        description:
          'Owner Profile statistics (read-only): real-user performance (Core Web Vitals), section engagement and Engineering Arcade activity per game (players, plays, finished runs, average run time, top score) (site.insights), pageviews, Book a call clicks, architecture views, PWA installs, .vcf / QR / social card downloads, OG shares, inquiries (by status, per day) and CV downloads (by country, risk, per day), each with unique counts, plus chat totals. A chart for the topic is shown to the owner automatically. Use topic arcade for arcade statistics.',
        parameters: {
          type: 'object',
          properties: {
            topic: {
              type: 'string',
              enum: [...STATS_TOPICS],
              description: 'What the owner asked about; picks the chart. overview: everything. site: page views, clicks, installs, unique visitors. shares: link shares by track. inquiries and cv: totals, breakdown and the last 14 days. cv_risk: risky CV downloads. performance: real-user Core Web Vitals (LCP, INP, CLS, FCP, TTFB) by device. engagement: time per section, scroll depth, skill filters used, role-fit checks. arcade: Engineering Arcade players, plays, finished runs and top scores.',
            },
          },
          additionalProperties: false,
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'ai.getStatus',
        description: 'AI provider health, models and automatic failover settings (read-only, primary owner only).',
        parameters: { type: 'object', properties: {}, additionalProperties: false },
      },
    },
    {
      type: 'function',
      function: {
        name: 'backup.summary',
        description:
          'What a content backup made now would contain: Site Controls, CMS item counts, hidden built-in items and access rules (read-only, primary owner only). Downloading and restoring happen in Owner Console → Backup & Restore.',
        parameters: { type: 'object', properties: {}, additionalProperties: false },
      },
    },
    {
      type: 'function',
      function: {
        name: 'messages.delete',
        description: 'Propose permanently deleting a contact inquiry. Requires confirmation.',
        parameters: {
          type: 'object',
          properties: { messageId: {
              type: 'string',
              description: 'Message ID, sender name or email, "latest", or "latest unreplied".',
            } },
          required: ['messageId'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'chat.deleteSession',
        description: 'Propose permanently deleting a chat session and its messages. Requires confirmation.',
        parameters: {
          type: 'object',
          properties: { sessionId: {
              type: 'string',
              description: 'Session ID, visitor name or email, "latest", or "latest open".',
            } },
          required: ['sessionId'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'rules.list',
        description: 'List portfolio access allow/block rules (read-only).',
        parameters: { type: 'object', properties: {}, additionalProperties: false },
      },
    },
    {
      type: 'function',
      function: {
        name: 'rules.add',
        description:
          'Propose a new allow or block rule (email, domain, or IP). Requires primary owner confirmation.',
        parameters: {
          type: 'object',
          properties: {
            ruleType: { type: 'string', enum: ['allow', 'block'] },
            matchType: { type: 'string', enum: ['email', 'domain', 'ip'] },
            value: { type: 'string' },
            note: { type: 'string' },
          },
          required: ['ruleType', 'matchType', 'value'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'rules.remove',
        description: 'Propose removing an access rule by ruleId. Requires confirmation.',
        parameters: {
          type: 'object',
          properties: {
            ruleId: { type: 'string' },
          },
          required: ['ruleId'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'cms.list',
        description: 'List CMS collections or items in a collection (read-only).',
        parameters: {
          type: 'object',
          properties: {
            collection: {
              type: 'string',
              enum: [...CMS_COLLECTIONS],
            },
          },
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'cms.get',
        description: 'Get one CMS document by collection and id (read-only).',
        parameters: {
          type: 'object',
          properties: {
            collection: { type: 'string', enum: [...CMS_COLLECTIONS] },
            id: { type: 'string' },
          },
          required: ['collection', 'id'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'cms.upsert',
        description: 'Propose creating or updating a CMS entity. Requires owner confirmation.',
        parameters: {
          type: 'object',
          properties: {
            collection: { type: 'string', enum: [...CMS_COLLECTIONS] },
            id: { type: 'string' },
            draft: { type: 'object', additionalProperties: true },
          },
          required: ['collection', 'draft'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'cms.softDelete',
        description:
          'Propose soft-deleting a CMS item (seed hide or cloud removal). Requires confirmation.',
        parameters: {
          type: 'object',
          properties: {
            collection: { type: 'string', enum: [...CMS_COLLECTIONS] },
            id: { type: 'string' },
          },
          required: ['collection', 'id'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'messages.search',
        description: 'Search contact inquiry logs (read-only).',
        parameters: {
          type: 'object',
          properties: {
            query: { type: 'string' },
            triageStatus: {
              type: 'string',
              enum: ['any', 'new', 'replied', 'shortlisted', 'archived'],
            },
            limit: { type: 'number' },
          },
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'messages.get',
        description: 'Get one contact inquiry by messageId (read-only).',
        parameters: {
          type: 'object',
          properties: { messageId: {
              type: 'string',
              description: 'Message ID, sender name or email, "latest", or "latest unreplied".',
            } },
          required: ['messageId'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'messages.updateTriage',
        description: 'Propose triage status / owner note update for an inquiry.',
        parameters: {
          type: 'object',
          properties: {
            messageId: {
              type: 'string',
              description: 'Message ID, sender name or email, "latest", or "latest unreplied".',
            },
            triageStatus: { type: 'string', enum: ['new', 'replied', 'shortlisted', 'archived'] },
            ownerNote: { type: 'string' },
          },
          required: ['messageId', 'triageStatus'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'messages.updateCrm',
        description: 'Propose CRM field updates on an inquiry.',
        parameters: {
          type: 'object',
          properties: {
            messageId: {
              type: 'string',
              description: 'Message ID, sender name or email, "latest", or "latest unreplied".',
            },
            triageStatus: { type: 'string', enum: ['new', 'replied', 'shortlisted', 'archived'] },
            ownerNote: { type: 'string' },
            crm: { type: 'object', additionalProperties: true },
          },
          required: ['messageId'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'messages.draftOwnerReply',
        description:
          'Write a reply email to an inquiry, based on what the person wrote. Call it whenever the owner asks to draft, write or prepare a reply, and again with new instructions to revise. Does not send.',
        parameters: {
          type: 'object',
          properties: {
            messageId: {
              type: 'string',
              description: 'Message ID, sender name or email, "latest", or "latest unreplied".',
            },
            instructions: {
              type: 'string',
              description: 'What the owner wants to say, or how to change the previous draft (include that draft).',
            },
          },
          required: ['messageId'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'messages.sendOwnerReply',
        description:
          'Propose sending an owner reply email to the inquiry sender (requires Confirm in the UI). Use after messages.draftOwnerReply when the owner asks to send/post the draft — pass the same messageId, subject, and body from that draft.',
        parameters: {
          type: 'object',
          properties: {
            messageId: {
              type: 'string',
              description: 'Message ID, sender name or email, "latest", or "latest unreplied".',
            },
            subject: { type: 'string' },
            body: { type: 'string' },
          },
          required: ['messageId', 'subject', 'body'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'downloads.search',
        description: 'Search CV download / analytics logs (read-only).',
        parameters: {
          type: 'object',
          properties: {
            query: { type: 'string' },
            limit: { type: 'number' },
          },
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'downloads.get',
        description: 'Get one CV download log by downloadId (read-only).',
        parameters: {
          type: 'object',
          properties: { downloadId: { type: 'string' } },
          required: ['downloadId'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'downloads.delete',
        description: 'Propose deleting a CV download log row.',
        parameters: {
          type: 'object',
          properties: { downloadId: { type: 'string' } },
          required: ['downloadId'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'downloads.quickRule',
        description:
          'Propose an allow/block access rule inferred from a download log (primary owner confirm).',
        parameters: {
          type: 'object',
          properties: {
            downloadId: { type: 'string' },
            ruleType: { type: 'string', enum: ['allow', 'block'] },
            matchType: { type: 'string', enum: ['email', 'domain', 'ip'] },
            value: { type: 'string' },
            note: { type: 'string' },
          },
          required: ['downloadId', 'ruleType', 'matchType'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'chat.listSessions',
        description: 'List live chat sessions and stats (read-only).',
        parameters: { type: 'object', properties: {}, additionalProperties: false },
      },
    },
    {
      type: 'function',
      function: {
        name: 'chat.getTranscript',
        description: 'Get full transcript for one chat session (read-only).',
        parameters: {
          type: 'object',
          properties: { sessionId: {
              type: 'string',
              description: 'Session ID, visitor name or email, "latest", or "latest open".',
            } },
          required: ['sessionId'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'chat.closeSession',
        description: 'Propose closing a live chat session.',
        parameters: {
          type: 'object',
          properties: { sessionId: {
              type: 'string',
              description: 'Session ID, visitor name or email, "latest", or "latest open".',
            } },
          required: ['sessionId'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'chat.draftReply',
        description:
          'Write a reply to a visitor chat from its conversation. Call it whenever the owner asks to draft or prepare a chat reply. Does not send; use chat.ownerReply to send it.',
        parameters: {
          type: 'object',
          properties: {
            sessionId: {
              type: 'string',
              description: 'Session ID, visitor name or email, "latest", or "latest open".',
            },
            instructions: { type: 'string', description: 'What the owner wants to say, if they said.' },
          },
          required: ['sessionId'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'chat.ownerReply',
        description: 'Propose posting an owner message into a live chat session.',
        parameters: {
          type: 'object',
          properties: {
            sessionId: {
              type: 'string',
              description: 'Session ID, visitor name or email, "latest", or "latest open".',
            },
            text: { type: 'string' },
          },
          required: ['sessionId', 'text'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'chat.handoff',
        description: 'Propose taking over a queued chat (live owner handoff).',
        parameters: {
          type: 'object',
          properties: {
            sessionId: {
              type: 'string',
              description: 'Session ID, visitor name or email, "latest", or "latest open".',
            },
            note: { type: 'string' },
          },
          required: ['sessionId'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'funnel.summary',
        description:
          'Funnel snapshot for inquiries and CV exports over a number of days (read-only). A chart and a flow diagram are shown to the owner automatically.',
        parameters: {
          type: 'object',
          properties: { windowDays: { type: 'number' } },
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'portfolio.facts',
        description:
          'Answer questions about Mohammed’s published portfolio (experience, skills, certifications, awards, education, contact, open-to) using the same grounded knowledge as the visitor assistant. Read-only. For how the site itself is built, use architecture.explain.',
        parameters: {
          type: 'object',
          properties: {
            question: {
              type: 'string',
              description: 'Portfolio question to answer from published facts.',
            },
          },
          required: ['question'],
          additionalProperties: false,
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'architecture.explain',
        description:
          'Explain the published Portfolio Architecture (tech stack, integrations, request security, chat/RAG, PTT and Live S2S voice, OTP, Owner Assistant, role fit, Web Vitals insights, SEO, backup). Read-only. Returns grounded text plus a matching flow diagram and, for stack questions, an integrations chart.',
        parameters: {
          type: 'object',
          properties: {
            question: {
              type: 'string',
              description: 'Architecture question, such as "how does Live S2S work?" or "what is the stack?".',
            },
          },
          required: ['question'],
          additionalProperties: false,
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'alerts.getConfig',
        description: 'Read alert email routing configuration (read-only).',
        parameters: { type: 'object', properties: {}, additionalProperties: false },
      },
    },
    {
      type: 'function',
      function: {
        name: 'alerts.patchConfig',
        description: 'Propose changes to alert routing toggles and per-event classes.',
        parameters: {
          type: 'object',
          properties: {
            patch: { type: 'object', additionalProperties: true },
          },
          required: ['patch'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'festive.get',
        description:
          'Read Festive Themes (primary owner only): the master switch, which festival visitors see right now, and each festival\'s mode (auto / on / off), banner and custom text (read-only).',
        parameters: { type: 'object', properties: {}, additionalProperties: false },
      },
    },
    {
      type: 'function',
      function: {
        name: 'festive.patch',
        description:
          'Propose Festive Themes changes (primary owner only, Confirm required): enabled turns every festive theme on or off; festivals.<id>.mode auto / on / off (on shows it now; only one festival can be on), plus banner, title and subtitle. Festival ids: christmas, thanksgiving, diwali, newyear, eidfitr, eidadha, muharram. Send only what changes.',
        parameters: {
          type: 'object',
          properties: { patch: festivePatchSchema() },
          required: ['patch'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'audit.search',
        description: 'Search the owner audit log (read-only).',
        parameters: {
          type: 'object',
          properties: {
            query: { type: 'string' },
            eventType: { type: 'string' },
            limit: { type: 'number' },
          },
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'delegates.list',
        description: 'List secondary admin delegates and assistant permission matrix (read-only).',
        parameters: { type: 'object', properties: {}, additionalProperties: false },
      },
    },
    {
      type: 'function',
      function: {
        name: 'delegates.add',
        description:
          'Propose adding a delegate admin by Firebase UID and email. Primary owner confirmation required.',
        parameters: {
          type: 'object',
          properties: {
            uid: { type: 'string' },
            email: { type: 'string' },
          },
          required: ['uid', 'email'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'delegates.remove',
        description: 'Propose removing a delegate admin. Primary owner confirmation required.',
        parameters: {
          type: 'object',
          properties: { uid: { type: 'string' } },
          required: ['uid'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'delegates.setAssistantPermissions',
        description:
          'Propose per-area read/write assistant permissions for a delegate. Primary owner confirmation required.',
        parameters: {
          type: 'object',
          properties: {
            uid: { type: 'string' },
            assistantPermissions: {
              type: 'object',
              additionalProperties: {
                type: 'object',
                properties: {
                  read: { type: 'boolean' },
                  write: { type: 'boolean' },
                },
              },
            },
          },
          required: ['uid', 'assistantPermissions'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'cms.restoreSeed',
        description:
          'Propose restoring a static seed hidden via portfolio_seed_hides. Requires confirmation.',
        parameters: {
          type: 'object',
          properties: {
            collection: {
              type: 'string',
              enum: ['credentials', 'recognition', 'recommendations', 'disciplines'],
            },
            entityId: { type: 'string' },
          },
          required: ['collection', 'entityId'],
        },
      },
    },
  ];
}

function parseCmsCollection(value: unknown): OwnerAssistantCmsCollection | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return (CMS_COLLECTIONS as readonly string[]).includes(trimmed)
    ? (trimmed as OwnerAssistantCmsCollection)
    : null;
}

function primaryOwnerRulesWriteDenied(ctx: OwnerAssistantToolContext): OwnerAssistantToolError | null {
  if (ctx.role !== 'owner') {
    return {
      ok: false,
      error: 'Only the primary portfolio owner can modify access rules.',
      code: 'permission_denied',
    };
  }
  return null;
}

function primaryOwnerDelegatesWriteDenied(
  ctx: OwnerAssistantToolContext
): OwnerAssistantToolError | null {
  if (ctx.role !== 'owner') {
    return {
      ok: false,
      error: 'Only the primary portfolio owner can manage delegate admins.',
      code: 'permission_denied',
    };
  }
  return null;
}

function parseChatSessionMutation(args: Record<string, unknown>): ChatSessionMutationPayload | null {
  const sessionId = typeof args.sessionId === 'string' ? args.sessionId.trim() : '';
  if (sessionId.length < 4) return null;
  const text = typeof args.text === 'string' ? args.text.trim() : undefined;
  const note = typeof args.note === 'string' ? args.note.trim() : undefined;
  return { sessionId, text, note };
}

/** Enough to recognise the chat on the Confirm card, without its whole transcript. */
function chatCardFields(session: unknown): Record<string, unknown> {
  const { visitorName, visitorEmail, company, status, messages } = (session || {}) as Record<string, unknown>;
  return {
    visitorName,
    visitorEmail,
    company,
    status,
    ...(Array.isArray(messages) ? { messageCount: messages.length } : {}),
  };
}

function parseCmsUpsertArgs(args: Record<string, unknown>): CmsUpsertPayload | null {
  const collection = parseCmsCollection(args.collection);
  if (!collection) return null;
  const draft = args.draft;
  if (!draft || typeof draft !== 'object' || Array.isArray(draft)) return null;
  const id = typeof args.id === 'string' && args.id.trim() ? args.id.trim() : undefined;
  return { collection, id, draft: draft as Record<string, unknown> };
}

export async function executeOwnerAssistantTool(
  name: string,
  args: Record<string, unknown>,
  ctx: OwnerAssistantToolContext
): Promise<OwnerAssistantToolResult> {
  const actor = buildAssistantAccessActor(ctx);

  if (name === 'settings.get') {
    if (!canAssistantAccess(actor, 'settings', 'read')) return denied('settings', 'read');
    return { ok: true, kind: 'read', data: { ...ctx.settingsSnapshot } };
  }

  if (name === 'profile.get') {
    if (!canAssistantAccess(actor, 'settings', 'read')) return denied('settings', 'read');
    const snap = ctx.settingsSnapshot;
    return {
      ok: true,
      kind: 'read',
      data: {
        actor: {
          uid: ctx.actorUid,
          email: ctx.actorEmail,
          role: ctx.role,
        },
        feature: { ...ctx.feature },
        ops: {
          incidentMode: Boolean(snap.incidentMode),
          enableOwnerAssistant: Boolean(snap.enableOwnerAssistant),
          enableOwnerAssistantForDelegates: Boolean(snap.enableOwnerAssistantForDelegates),
          enablePortfolioChat: Boolean(snap.enablePortfolioChat),
          enableLiveChat: Boolean(snap.enableLiveChat),
          enableVoiceAgent: Boolean(snap.enableVoiceAgent),
          enableVoiceRealtime: Boolean(snap.enableVoiceRealtime),
          requireOtpForChat: Boolean(snap.requireOtpForChat),
          requireOtpForContact: Boolean(snap.requireOtpForContact),
          requireOtpForCv: Boolean(snap.requireOtpForCv),
          requireOtpForArchitecture: Boolean(snap.requireOtpForArchitecture),
          requireOtpForCaseStudies: Boolean(snap.requireOtpForCaseStudies),
          requireOtpForBooking: Boolean(snap.requireOtpForBooking),
          requireOtpForRoleFit: Boolean(snap.requireOtpForRoleFit),
          chatVoiceLocaleDefault: snap.chatVoiceLocaleDefault ?? null,
          chatVoiceLocalesEnabled: Array.isArray(snap.chatVoiceLocalesEnabled)
            ? snap.chatVoiceLocalesEnabled
            : [],
        },
        note: 'For funnel KPIs use funnel.summary; for full Site Controls use settings.get.',
      },
    };
  }

  if (name === 'portfolio.facts' || name === 'architecture.explain') {
    // Published facts and architecture — available whenever Owner Assistant is on.
    if (!ctx.feature.enableOwnerAssistant) {
      return {
        ok: false,
        error: 'Owner assistant is disabled.',
        code: 'permission_denied',
      };
    }
    if (ctx.role === 'delegate' && !ctx.feature.enableOwnerAssistantForDelegates) {
      return {
        ok: false,
        error: 'Owner assistant is not enabled for delegate admins.',
        code: 'permission_denied',
      };
    }
    const question =
      typeof args.question === 'string' ? args.question.trim().slice(0, 500) : '';
    if (!question) {
      return { ok: false, error: 'question is required.' };
    }
    if (name === 'architecture.explain') {
      return { ok: true, kind: 'read', data: explainArchitecture(question) };
    }
    const grounded = answerPortfolioQuestion(question);
    return {
      ok: true,
      kind: 'read',
      data: {
        answer: withoutAssistantVisuals(grounded.answer),
        displayMarkdown: assistantVisualBlocks(grounded.answer).join('\n\n'),
        sources: grounded.sources,
        confidence: grounded.confidence,
        followUps: grounded.followUps,
        retrieval: grounded.retrieval,
      },
    };
  }

  if (name === 'stats.get') {
    if (!canAssistantAccess(actor, 'funnel', 'read')) return denied('funnel', 'read');
    const [stats, chat] = await Promise.all([
      ctx.siteStats(),
      canAssistantAccess(actor, 'chat', 'read') ? ctx.chatListSessions() : null,
    ]);
    const topic = STATS_TOPICS.find((t) => t === args.topic) ?? 'overview';
    const data = { ...stats, ...(chat ? { chat: chat.stats } : {}) };
    return {
      ok: true,
      kind: 'read',
      data: {
        ...data,
        displayMarkdown: statsCharts(topic, data),
        note: 'Site "unique" values count browsers since uniqueSinceIso. OG shares have no unique count.',
      },
    };
  }

  if (name === 'backup.summary') {
    if (ctx.role !== 'owner' || !canAssistantAccess(actor, 'settings', 'read')) return denied('settings', 'read');
    return {
      ok: true,
      kind: 'read',
      data: {
        ...(await ctx.backupSummary()),
        howTo: 'Owner Console → Governance → Backup & Restore. Restore shows a preview and never deletes anything.',
      },
    };
  }

  if (name === 'ai.getStatus') {
    if (ctx.role !== 'owner' || !canAssistantAccess(actor, 'settings', 'read')) return denied('settings', 'read');
    return { ok: true, kind: 'read', data: await ctx.aiStatus() };
  }

  if (name === 'messages.delete') {
    if (!canAssistantAccess(actor, 'messages', 'write')) return denied('messages', 'write');
    if (!String(args.messageId ?? '').trim()) return { ok: false, error: 'messageId is required.' };
    const got = await findInquiry(args.messageId, ctx);
    if (!got.ok) return { ok: false, error: got.error };
    const { messageId } = got.item;
    const { senderName, senderEmail, subject, triageStatus } = got.item;
    const pending = await createPendingAction({
      actorUid: ctx.actorUid,
      area: 'messages',
      op: 'messages.delete',
      summary: `Delete inquiry ${messageId}`,
      before: { senderName, senderEmail, subject, triageStatus },
      after: null,
      risk: 'high',
      payload: { messageId },
    });
    await ctx.recordAudit('owner_assistant_proposed', pending.summary.slice(0, 240));
    return { ok: true, kind: 'pending', pending, card: toPendingActionCard(pending) };
  }

  if (name === 'chat.deleteSession') {
    if (!canAssistantAccess(actor, 'chat', 'write')) return denied('chat', 'write');
    if (!String(args.sessionId ?? '').trim()) return { ok: false, error: 'sessionId is required.' };
    const found = await findChat(args.sessionId, ctx);
    if (!found.ok) return { ok: false, error: found.error };
    const payload = parseChatSessionMutation({ ...args, sessionId: found.item.sessionId });
    if (!payload) return { ok: false, error: 'sessionId is required.' };
    const pending = await createPendingAction({
      actorUid: ctx.actorUid,
      area: 'chat',
      op: 'chat.deleteSession',
      summary: `Delete chat ${payload.sessionId}`,
      before: chatCardFields(found.item),
      after: null,
      risk: 'high',
      payload: { sessionId: payload.sessionId },
    });
    await ctx.recordAudit('owner_assistant_proposed', pending.summary.slice(0, 240));
    return { ok: true, kind: 'pending', pending, card: toPendingActionCard(pending) };
  }

  if (name === 'rules.list') {
    if (!canAssistantAccess(actor, 'rules', 'read')) return denied('rules', 'read');
    const rules = await ctx.rulesList();
    return { ok: true, kind: 'read', data: { rules } };
  }

  if (name === 'rules.add') {
    if (!canAssistantAccess(actor, 'rules', 'write')) return denied('rules', 'write');
    const primaryDeny = primaryOwnerRulesWriteDenied(ctx);
    if (primaryDeny) return primaryDeny;
    const planned = planRulesAdd(args);
    if (!planned) {
      return { ok: false, error: 'Invalid access rule draft.' };
    }
    const after = {
      ruleId: planned.ruleId,
      ruleType: planned.ruleType,
      matchType: planned.matchType,
      value: planned.value,
      note: planned.note,
    };
    const summary = `Add ${planned.ruleType} rule ${planned.matchType}: ${planned.value}`;
    const payload: RulesAddPayload = { ...planned };
    const pending = await createPendingAction({
      actorUid: ctx.actorUid,
      area: 'rules',
      op: 'rules.add',
      summary,
      before: null,
      after,
      risk: 'high',
      payload,
    });
    await ctx.recordAudit('owner_assistant_proposed', summary.slice(0, 240));
    return { ok: true, kind: 'pending', pending, card: toPendingActionCard(pending) };
  }

  if (name === 'rules.remove') {
    if (!canAssistantAccess(actor, 'rules', 'write')) return denied('rules', 'write');
    const primaryDeny = primaryOwnerRulesWriteDenied(ctx);
    if (primaryDeny) return primaryDeny;
    const ruleId = typeof args.ruleId === 'string' ? args.ruleId.trim() : '';
    if (!ruleId) return { ok: false, error: 'ruleId is required.' };
    const rules = await ctx.rulesList();
    const target = rules.find((r) => r.ruleId === ruleId);
    if (!target) {
      return { ok: false, error: 'Access rule not found.' };
    }
    const summary = `Remove access rule ${ruleId}`;
    const payload: RulesRemovePayload = { ruleId };
    const pending = await createPendingAction({
      actorUid: ctx.actorUid,
      area: 'rules',
      op: 'rules.remove',
      summary,
      before: target,
      after: null,
      risk: 'high',
      payload,
    });
    await ctx.recordAudit('owner_assistant_proposed', summary.slice(0, 240));
    return { ok: true, kind: 'pending', pending, card: toPendingActionCard(pending) };
  }

  if (name === 'cms.list') {
    if (!canAssistantAccess(actor, 'cms', 'read')) return denied('cms', 'read');
    const collection =
      typeof args.collection === 'string' ? args.collection.trim() : undefined;
    const listed = await ctx.cmsList(collection);
    return { ok: true, kind: 'read', data: listed };
  }

  if (name === 'cms.get') {
    if (!canAssistantAccess(actor, 'cms', 'read')) return denied('cms', 'read');
    const collection = typeof args.collection === 'string' ? args.collection.trim() : '';
    const id = typeof args.id === 'string' ? args.id.trim() : '';
    if (!collection || !id) return { ok: false, error: 'collection and id are required.' };
    const got = await ctx.cmsGet(collection, id);
    if (!got.ok) return { ok: false, error: got.error };
    return { ok: true, kind: 'read', data: got.item };
  }

  if (name === 'cms.upsert') {
    if (!canAssistantAccess(actor, 'cms', 'write')) return denied('cms', 'write');
    const payload = parseCmsUpsertArgs(args);
    if (!payload) return { ok: false, error: 'Invalid cms.upsert payload.' };
    const planned = planCmsUpsert(payload);
    if (!planned.ok) return { ok: false, error: planned.error };
    const { plan } = planned;
    const beforeGot = await ctx.cmsGet(plan.collection, plan.docId);
    const before = beforeGot.ok ? beforeGot.item : null;
    const after = { id: plan.docId, ...plan.payload };
    const summary = `CMS upsert ${plan.collection}/${plan.docId}`;
    const pending = await createPendingAction({
      actorUid: ctx.actorUid,
      area: 'cms',
      op: 'cms.upsert',
      summary,
      before,
      after,
      risk: 'medium',
      payload,
    });
    await ctx.recordAudit('owner_assistant_proposed', summary.slice(0, 240));
    return { ok: true, kind: 'pending', pending, card: toPendingActionCard(pending) };
  }

  if (name === 'cms.softDelete') {
    if (!canAssistantAccess(actor, 'cms', 'write')) return denied('cms', 'write');
    const collection = parseCmsCollection(args.collection);
    const id = typeof args.id === 'string' ? args.id.trim() : '';
    if (!collection || !id) return { ok: false, error: 'collection and id are required.' };
    const beforeGot = await ctx.cmsGet(collection, id);
    const before = beforeGot.ok ? beforeGot.item : { id };
    const summary = `CMS delete ${collection}/${id}`;
    const payload: CmsSoftDeletePayload = { collection, id };
    const pending = await createPendingAction({
      actorUid: ctx.actorUid,
      area: 'cms',
      op: 'cms.softDelete',
      summary,
      before,
      after: null,
      risk: 'high',
      payload,
    });
    await ctx.recordAudit('owner_assistant_proposed', summary.slice(0, 240));
    return { ok: true, kind: 'pending', pending, card: toPendingActionCard(pending) };
  }

  if (name === 'cms.restoreSeed') {
    if (!canAssistantAccess(actor, 'cms', 'write')) return denied('cms', 'write');
    const collection = parseCmsCollection(args.collection);
    const entityId = typeof args.entityId === 'string' ? args.entityId.trim() : '';
    if (
      !collection ||
      !entityId ||
      !(['credentials', 'recognition', 'recommendations', 'disciplines'] as const).includes(
        collection as 'credentials' | 'recognition' | 'recommendations' | 'disciplines'
      )
    ) {
      return { ok: false, error: 'Invalid restoreSeed collection or entityId.' };
    }
    const summary = `CMS restore seed ${collection}/${entityId}`;
    const payload: CmsRestoreSeedPayload = { collection, entityId };
    const pending = await createPendingAction({
      actorUid: ctx.actorUid,
      area: 'cms',
      op: 'cms.restoreSeed',
      summary,
      before: { entityId, hidden: true },
      after: { entityId, hidden: false },
      risk: 'medium',
      payload,
    });
    await ctx.recordAudit('owner_assistant_proposed', summary.slice(0, 240));
    return { ok: true, kind: 'pending', pending, card: toPendingActionCard(pending) };
  }

  if (name === 'messages.search') {
    if (!canAssistantAccess(actor, 'messages', 'read')) return denied('messages', 'read');
    const items = await ctx.messagesSearch(args);
    return { ok: true, kind: 'read', data: { items: items.map(inquiryRow), count: items.length } };
  }

  if (name === 'messages.get') {
    if (!canAssistantAccess(actor, 'messages', 'read')) return denied('messages', 'read');
    const got = await findInquiry(args.messageId, ctx);
    if (!got.ok) return { ok: false, error: got.error };
    return { ok: true, kind: 'read', data: got.item };
  }

  if (name === 'messages.updateTriage') {
    if (!canAssistantAccess(actor, 'messages', 'write')) return denied('messages', 'write');
    const got = await findInquiry(args.messageId, ctx);
    if (!got.ok) return { ok: false, error: got.error };
    const planned = planMessagesTriageUpdate({ ...args, messageId: got.item.messageId });
    if (!planned) return { ok: false, error: 'Invalid triage update.' };
    const before = got.item;
    const after = {
      ...before,
      triageStatus: planned.triageStatus,
      ownerNote: planned.ownerNote,
    };
    const summary = `Triage ${planned.messageId} → ${planned.triageStatus}`;
    const pending = await createPendingAction({
      actorUid: ctx.actorUid,
      area: 'messages',
      op: 'messages.updateTriage',
      summary,
      before,
      after,
      risk: 'medium',
      payload: planned,
    });
    await ctx.recordAudit('owner_assistant_proposed', summary.slice(0, 240));
    return { ok: true, kind: 'pending', pending, card: toPendingActionCard(pending) };
  }

  if (name === 'messages.updateCrm') {
    if (!canAssistantAccess(actor, 'messages', 'write')) return denied('messages', 'write');
    const got = await findInquiry(args.messageId, ctx);
    if (!got.ok) return { ok: false, error: got.error };
    const planned = planMessagesCrmUpdate({ ...args, messageId: got.item.messageId });
    if (!planned) return { ok: false, error: 'Invalid CRM update.' };
    const before = got.item;
    const after = { ...before, ...planned.crm, ownerNote: planned.ownerNote };
    const summary = `CRM update ${planned.messageId}`;
    const pending = await createPendingAction({
      actorUid: ctx.actorUid,
      area: 'messages',
      op: 'messages.updateCrm',
      summary,
      before,
      after,
      risk: 'medium',
      payload: planned,
    });
    await ctx.recordAudit('owner_assistant_proposed', summary.slice(0, 240));
    return { ok: true, kind: 'pending', pending, card: toPendingActionCard(pending) };
  }

  if (name === 'messages.draftOwnerReply') {
    if (!canAssistantAccess(actor, 'messages', 'read')) return denied('messages', 'read');
    const got = await findInquiry(args.messageId, ctx);
    if (!got.ok) return { ok: false, error: got.error };
    const instructions = typeof args.instructions === 'string' ? args.instructions : undefined;
    const draft = await draftInquiryReply(got.item, ctx.writeReplyText, instructions);
    return {
      ok: true,
      kind: 'read',
      data: {
        messageId: got.item.messageId,
        to: `${got.item.senderName} <${got.item.senderEmail}>`,
        ...draft,
        status: 'Draft only, not sent. To send it, call messages.sendOwnerReply.',
      },
    };
  }

  if (name === 'messages.sendOwnerReply') {
    if (!canAssistantAccess(actor, 'messages', 'write')) return denied('messages', 'write');
    const beforeGot = await findInquiry(args.messageId, ctx);
    if (!beforeGot.ok) return { ok: false, error: beforeGot.error };
    const planned = planMessagesSendReply({ ...args, messageId: beforeGot.item.messageId });
    if (!planned) return { ok: false, error: 'A subject and a message are required.' };
    const summary = `Send owner reply to ${beforeGot.item.senderEmail}`;
    const pending = await createPendingAction({
      actorUid: ctx.actorUid,
      area: 'messages',
      op: 'messages.sendOwnerReply',
      summary,
      before: { triageStatus: beforeGot.item.triageStatus },
      after: {
        to: beforeGot.item.senderEmail,
        subject: planned.subject,
        body: planned.body,
        triageStatus: 'replied',
      },
      risk: 'high',
      payload: planned,
    });
    await ctx.recordAudit('owner_assistant_proposed', summary.slice(0, 240));
    return { ok: true, kind: 'pending', pending, card: toPendingActionCard(pending) };
  }

  if (name === 'downloads.search') {
    if (!canAssistantAccess(actor, 'downloads', 'read')) return denied('downloads', 'read');
    const items = await ctx.downloadsSearch(args);
    return { ok: true, kind: 'read', data: { items, count: items.length } };
  }

  if (name === 'downloads.get') {
    if (!canAssistantAccess(actor, 'downloads', 'read')) return denied('downloads', 'read');
    const downloadId = typeof args.downloadId === 'string' ? args.downloadId.trim() : '';
    if (!downloadId) return { ok: false, error: 'downloadId is required.' };
    const got = await ctx.downloadsGet(downloadId);
    if (!got.ok) return { ok: false, error: got.error };
    return { ok: true, kind: 'read', data: got.item };
  }

  if (name === 'downloads.delete') {
    if (!canAssistantAccess(actor, 'downloads', 'write')) return denied('downloads', 'write');
    const downloadId = typeof args.downloadId === 'string' ? args.downloadId.trim() : '';
    if (downloadId.length < 4) return { ok: false, error: 'downloadId is required.' };
    const beforeGot = await ctx.downloadsGet(downloadId);
    const before = beforeGot.ok ? beforeGot.item : { downloadId };
    const summary = `Delete CV download log ${downloadId}`;
    const payload: DownloadsDeletePayload = { downloadId };
    const pending = await createPendingAction({
      actorUid: ctx.actorUid,
      area: 'downloads',
      op: 'downloads.delete',
      summary,
      before,
      after: null,
      risk: 'high',
      payload,
    });
    await ctx.recordAudit('owner_assistant_proposed', summary.slice(0, 240));
    return { ok: true, kind: 'pending', pending, card: toPendingActionCard(pending) };
  }

  if (name === 'downloads.quickRule') {
    if (!canAssistantAccess(actor, 'downloads', 'write')) return denied('downloads', 'write');
    const primaryDeny = primaryOwnerRulesWriteDenied(ctx);
    if (primaryDeny) return primaryDeny;
    const downloadId = typeof args.downloadId === 'string' ? args.downloadId.trim() : '';
    const download = downloadId ? await ctx.downloadsGetForRule(downloadId) : null;
    if (downloadId && !download) return { ok: false, error: 'Download log not found.' };
    const planned = planDownloadsQuickRule(args, download);
    if (!planned) return { ok: false, error: 'Invalid quick rule draft.' };
    const after = {
      ruleId: planned.ruleId,
      ruleType: planned.ruleType,
      matchType: planned.matchType,
      value: planned.value,
      note: planned.note,
    };
    const summary = `Quick ${planned.ruleType} ${planned.matchType} from download`;
    const payload: DownloadsQuickRulePayload = planned;
    const pending = await createPendingAction({
      actorUid: ctx.actorUid,
      area: 'downloads',
      op: 'downloads.quickRule',
      summary,
      before: download,
      after,
      risk: 'high',
      payload,
    });
    await ctx.recordAudit('owner_assistant_proposed', summary.slice(0, 240));
    return { ok: true, kind: 'pending', pending, card: toPendingActionCard(pending) };
  }

  if (name === 'chat.listSessions') {
    if (!canAssistantAccess(actor, 'chat', 'read')) return denied('chat', 'read');
    const { stats, sessions } = await ctx.chatListSessions();
    return { ok: true, kind: 'read', data: { stats, count: sessions.length, sessions: sessions.slice(0, 20).map(chatRow) } };
  }

  if (name === 'chat.draftReply') {
    if (!canAssistantAccess(actor, 'chat', 'read')) return denied('chat', 'read');
    const got = await findChat(args.sessionId, ctx);
    if (!got.ok) return { ok: false, error: got.error };
    if (got.item.status === 'closed') return { ok: false, error: `The chat with ${got.item.visitorName} is closed, so it cannot be replied to.` };
    const text = await draftChatReply(
      got.item,
      ctx.writeReplyText,
      typeof args.instructions === 'string' ? args.instructions : undefined
    );
    if (!text) return { ok: false, error: 'The AI writer is unavailable. Read chat.getTranscript and write the reply yourself.' };
    return {
      ok: true,
      kind: 'read',
      data: {
        sessionId: got.item.sessionId,
        to: got.item.visitorName,
        body: text,
        status: 'Draft only, not sent. To send it, call chat.ownerReply.',
      },
    };
  }

  if (name === 'chat.getTranscript') {
    if (!canAssistantAccess(actor, 'chat', 'read')) return denied('chat', 'read');
    const found = await findChat(args.sessionId, ctx);
    if (!found.ok) return { ok: false, error: found.error };
    const got = await ctx.chatGetTranscript(found.item.sessionId);
    if (!got.ok) return { ok: false, error: got.error };
    return { ok: true, kind: 'read', data: got.session };
  }

  if (name === 'chat.closeSession') {
    if (!canAssistantAccess(actor, 'chat', 'write')) return denied('chat', 'write');
    const found = await findChat(args.sessionId, ctx);
    if (!found.ok) return { ok: false, error: found.error };
    const payload = parseChatSessionMutation({ ...args, sessionId: found.item.sessionId });
    if (!payload) return { ok: false, error: 'sessionId is required.' };
    const summary = `Close chat ${payload.sessionId}`;
    const pending = await createPendingAction({
      actorUid: ctx.actorUid,
      area: 'chat',
      op: 'chat.closeSession',
      summary,
      before: chatCardFields(found.item),
      after: { status: 'closed' },
      risk: 'medium',
      payload,
    });
    await ctx.recordAudit('owner_assistant_proposed', summary.slice(0, 240));
    return { ok: true, kind: 'pending', pending, card: toPendingActionCard(pending) };
  }

  if (name === 'chat.ownerReply') {
    if (!canAssistantAccess(actor, 'chat', 'write')) return denied('chat', 'write');
    const found = await findChat(args.sessionId, ctx);
    if (!found.ok) return { ok: false, error: found.error };
    if (found.item.status === 'closed') {
      return { ok: false, error: `The chat with ${found.item.visitorName} is closed, so it cannot be replied to.` };
    }
    const payload = parseChatSessionMutation({ ...args, sessionId: found.item.sessionId });
    if (!payload?.text || payload.text.length < 1) {
      return { ok: false, error: 'The message text is required.' };
    }
    const summary = `Owner chat reply in ${payload.sessionId}`;
    const pending = await createPendingAction({
      actorUid: ctx.actorUid,
      area: 'chat',
      op: 'chat.ownerReply',
      summary,
      before: null,
      after: { to: found.item.visitorName, text: payload.text },
      risk: 'medium',
      payload,
    });
    await ctx.recordAudit('owner_assistant_proposed', summary.slice(0, 240));
    return { ok: true, kind: 'pending', pending, card: toPendingActionCard(pending) };
  }

  if (name === 'chat.handoff') {
    if (!canAssistantAccess(actor, 'chat', 'write')) return denied('chat', 'write');
    const found = await findChat(args.sessionId, ctx);
    if (!found.ok) return { ok: false, error: found.error };
    const payload = parseChatSessionMutation({ ...args, sessionId: found.item.sessionId });
    if (!payload) return { ok: false, error: 'sessionId is required.' };
    const summary = `Handoff chat ${payload.sessionId}`;
    const pending = await createPendingAction({
      actorUid: ctx.actorUid,
      area: 'chat',
      op: 'chat.handoff',
      summary,
      before: { ...chatCardFields(found.item) },
      after: { ...chatCardFields(found.item), status: 'active' },
      risk: 'medium',
      payload,
    });
    await ctx.recordAudit('owner_assistant_proposed', summary.slice(0, 240));
    return { ok: true, kind: 'pending', pending, card: toPendingActionCard(pending) };
  }

  if (name === 'audit.search') {
    if (!canAssistantAccess(actor, 'audit', 'read')) return denied('audit', 'read');
    const rows = await ctx.auditSearch(args);
    return { ok: true, kind: 'read', data: { items: rows, displayMarkdown: auditChart(rows) } };
  }

  if (name === 'delegates.list') {
    if (!canAssistantAccess(actor, 'delegates', 'read')) return denied('delegates', 'read');
    const delegates = await ctx.delegatesList();
    return { ok: true, kind: 'read', data: { delegates } };
  }

  if (name === 'delegates.add') {
    if (!canAssistantAccess(actor, 'delegates', 'write')) return denied('delegates', 'write');
    const primaryDeny = primaryOwnerDelegatesWriteDenied(ctx);
    if (primaryDeny) return primaryDeny;
    const planned = planDelegateAdd(args);
    if (!planned) return { ok: false, error: 'Invalid delegate draft.' };
    const delegates = await ctx.delegatesList();
    if (delegates.some((d) => d.uid === planned.uid)) {
      return { ok: false, error: 'Delegate UID is already registered.' };
    }
    const summary = `Add delegate admin ${planned.email}`;
    const pending = await createPendingAction({
      actorUid: ctx.actorUid,
      area: 'delegates',
      op: 'delegates.add',
      summary,
      before: null,
      after: planned,
      risk: 'high',
      payload: planned,
    });
    await ctx.recordAudit('owner_assistant_proposed', summary.slice(0, 240));
    return { ok: true, kind: 'pending', pending, card: toPendingActionCard(pending) };
  }

  if (name === 'delegates.remove') {
    if (!canAssistantAccess(actor, 'delegates', 'write')) return denied('delegates', 'write');
    const primaryDeny = primaryOwnerDelegatesWriteDenied(ctx);
    if (primaryDeny) return primaryDeny;
    const planned = planDelegateRemove(args);
    if (!planned) return { ok: false, error: 'uid is required.' };
    const delegates = await ctx.delegatesList();
    const target = delegates.find((d) => d.uid === planned.uid);
    if (!target) return { ok: false, error: 'Delegate admin not found.' };
    const summary = `Remove delegate admin ${target.email}`;
    const pending = await createPendingAction({
      actorUid: ctx.actorUid,
      area: 'delegates',
      op: 'delegates.remove',
      summary,
      before: target,
      after: null,
      risk: 'high',
      payload: planned,
    });
    await ctx.recordAudit('owner_assistant_proposed', summary.slice(0, 240));
    return { ok: true, kind: 'pending', pending, card: toPendingActionCard(pending) };
  }

  if (name === 'delegates.setAssistantPermissions') {
    if (!canAssistantAccess(actor, 'delegates', 'write')) return denied('delegates', 'write');
    const primaryDeny = primaryOwnerDelegatesWriteDenied(ctx);
    if (primaryDeny) return primaryDeny;
    const planned = planDelegateSetAssistantPermissions(args);
    if (!planned) return { ok: false, error: 'Invalid assistant permissions payload.' };
    const delegates = await ctx.delegatesList();
    const target = delegates.find((d) => d.uid === planned.uid);
    if (!target) return { ok: false, error: 'Delegate admin not found.' };
    const afterPerms = sanitizeAssistantPermissions(planned.assistantPermissions);
    const summary = `Set assistant permissions for ${target.email}`;
    const pending = await createPendingAction({
      actorUid: ctx.actorUid,
      area: 'delegates',
      op: 'delegates.setAssistantPermissions',
      summary,
      before: target.assistantPermissions || {},
      after: afterPerms,
      risk: 'medium',
      payload: planned,
    });
    await ctx.recordAudit('owner_assistant_proposed', summary.slice(0, 240));
    return { ok: true, kind: 'pending', pending, card: toPendingActionCard(pending) };
  }

  if (name === 'funnel.summary') {
    if (!canAssistantAccess(actor, 'funnel', 'read')) return denied('funnel', 'read');
    const windowDays =
      typeof args.windowDays === 'number' && Number.isFinite(args.windowDays)
        ? args.windowDays
        : 30;
    const funnel = await ctx.funnelCompute(windowDays);
    const { buildFunnelAssistantVisuals } = await import('../src/utils/assistantFunnelVisuals.ts');
    const visuals = buildFunnelAssistantVisuals(funnel);
    return {
      ok: true,
      kind: 'read',
      data: {
        ...funnel,
        /** Added to the reply by the server; the model only sees the numbers. */
        displayMarkdown: visuals.markdown,
      },
    };
  }

  if (name === 'festive.get' || name === 'festive.patch') {
    if (ctx.role !== 'owner') {
      return { ok: false, error: 'Only the primary portfolio owner can see or change Festive Themes.', code: 'permission_denied' };
    }
    if (!canAssistantAccess(actor, 'settings', name === 'festive.get' ? 'read' : 'write')) {
      return denied('settings', name === 'festive.get' ? 'read' : 'write');
    }
    const current = await ctx.readFestive();
    if (!current) return { ok: false, error: 'Festive themes could not be loaded, so nothing was changed.' };
    if (name === 'festive.get') return { ok: true, kind: 'read', data: describeFestive(current) };
    const change = sanitizeFestivePatch((args as { patch?: unknown }).patch, current);
    if (!change) return { ok: false, error: 'No valid festive theme changes. Use festive.get to see the fields.' };
    if (!Object.keys(change.after).length) {
      return { ok: true, kind: 'read', data: { message: 'Nothing to change.', ...describeFestive(current) } };
    }
    const summary = describeOwnerAction({ op: 'festive.patch', summary: '', before: change.before, after: change.after }).title;
    const pending = await createPendingAction({
      actorUid: ctx.actorUid,
      area: 'settings',
      op: 'festive.patch',
      summary,
      before: change.before,
      after: change.after,
      risk: change.after['Festive themes'] === false ? 'medium' : 'low',
      payload: { next: change.next },
    });
    await ctx.recordAudit('owner_assistant_proposed', summary.slice(0, 240));
    return { ok: true, kind: 'pending', pending, card: toPendingActionCard(pending) };
  }

  if (name === 'alerts.getConfig') {
    if (!canAssistantAccess(actor, 'alerts', 'read')) return denied('alerts', 'read');
    return { ok: true, kind: 'read', data: { ...ctx.alertsSnapshot } };
  }

  if (name === 'alerts.patchConfig') {
    if (!canAssistantAccess(actor, 'alerts', 'write')) return denied('alerts', 'write');
    const patch = sanitizeAlertsPatch((args as { patch?: unknown }).patch, ctx.alertsSnapshot);
    if (!patch) return { ok: false, error: 'No valid alert config keys in patch.' };
    const before: Record<string, unknown> = {};
    const after: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(patch)) {
      before[key] = ctx.alertsSnapshot[key];
      after[key] = value;
    }
    const summary = `Update alerts: ${Object.keys(patch).join(', ')}`;
    const payload: AlertsPatchPayload = { patch };
    const pending = await createPendingAction({
      actorUid: ctx.actorUid,
      area: 'alerts',
      op: 'alerts.patchConfig',
      summary,
      before,
      after,
      risk: 'medium',
      payload,
    });
    await ctx.recordAudit('owner_assistant_proposed', summary.slice(0, 240));
    return { ok: true, kind: 'pending', pending, card: toPendingActionCard(pending) };
  }

  if (name === 'settings.patch') {
    if (!canAssistantAccess(actor, 'settings', 'write')) return denied('settings', 'write');
    const requested = sanitizeSettingsPatch((args as { patch?: unknown }).patch, ctx.settingsSnapshot);
    if (!requested) {
      return {
        ok: false,
        error: 'No valid settings in patch. Use the keys and value types from settings.get.',
      };
    }
    const primarySettingsDeny = delegateSettingsPatchDenied(ctx, requested);
    if (primarySettingsDeny) return primarySettingsDeny;
    const before: Record<string, unknown> = {};
    const patch: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(requested)) {
      if (JSON.stringify(ctx.settingsSnapshot[key]) === JSON.stringify(value)) continue;
      before[key] = ctx.settingsSnapshot[key];
      patch[key] = value;
    }
    if (!Object.keys(patch).length) {
      return { ok: true, kind: 'read', data: { alreadySet: requested, message: 'Nothing to change.' } };
    }
    if (patch.enableBooking === true && !(patch.bookingUrl ?? ctx.settingsSnapshot.bookingUrl)) {
      return { ok: false, error: 'Book a call needs a booking link first. Ask the owner for their https link.' };
    }
    const summary = describeOwnerAction({ op: 'settings.patch', summary: '', before, after: patch }).title;
    const pending = await createPendingAction({
      actorUid: ctx.actorUid,
      area: 'settings',
      op: 'settings.patch',
      summary,
      before,
      after: patch,
      risk: settingsPatchRisk(patch),
      payload: { patch },
    });
    await ctx.recordAudit('owner_assistant_proposed', summary.slice(0, 240));
    const card = toPendingActionCard(pending);
    return { ok: true, kind: 'pending', pending, card };
  }

  return { ok: false, error: `Unknown tool: ${name}` };
}

export type ConfirmOwnerAssistantPendingResult =
  | { ok: true }
  | { ok: false; error: string; code: 'permission_denied' | 'validation_error' | 'apply_failed' };

export async function confirmOwnerAssistantPending(
  pending: PendingOwnerAction,
  ctx: OwnerAssistantToolContext
): Promise<ConfirmOwnerAssistantPendingResult> {
  const actor = buildAssistantAccessActor(ctx);
  if (!canAssistantAccess(actor, pending.area, 'write')) {
    return {
      ok: false,
      error: 'Permission denied for confirmed action.',
      code: 'permission_denied',
    };
  }

  if (pending.op === 'settings.patch') {
    const payload = pending.payload as { patch?: unknown };
    const patch = sanitizeSettingsPatch(payload?.patch, ctx.settingsSnapshot);
    if (!patch) {
      return { ok: false, error: 'Invalid pending settings patch.', code: 'validation_error' };
    }
    const primarySettingsDeny = delegateSettingsPatchDenied(ctx, patch);
    if (primarySettingsDeny) {
      return {
        ok: false,
        error: primarySettingsDeny.error,
        code: 'permission_denied',
      };
    }
    const applied = await ctx.applySettingsPatch(patch);
    if (!applied.ok) {
      return {
        ok: false,
        error: applied.error || 'Unable to apply settings.',
        code: 'apply_failed',
      };
    }
    for (const audit of applied.audits || []) {
      await ctx.recordAdminMutationAudit(audit.auditEvent, audit.auditSummary);
    }
  } else if (pending.op === 'cms.upsert') {
    const payload = pending.payload as CmsUpsertPayload;
    if (!payload?.collection || !payload.draft) {
      return { ok: false, error: 'Invalid pending CMS upsert.', code: 'validation_error' };
    }
    const applied = await ctx.applyCmsUpsert(payload);
    if (!applied.ok) {
      return { ok: false, error: applied.error, code: 'apply_failed' };
    }
    await ctx.recordAdminMutationAudit(applied.auditEvent, applied.auditSummary);
  } else if (pending.op === 'cms.softDelete') {
    const payload = pending.payload as CmsSoftDeletePayload;
    if (!payload?.collection || !payload.id) {
      return { ok: false, error: 'Invalid pending CMS delete.', code: 'validation_error' };
    }
    const applied = await ctx.applyCmsSoftDelete(payload);
    if (!applied.ok) {
      return { ok: false, error: applied.error, code: 'apply_failed' };
    }
    await ctx.recordAdminMutationAudit(applied.auditEvent, applied.auditSummary);
  } else if (pending.op === 'cms.restoreSeed') {
    const payload = pending.payload as CmsRestoreSeedPayload;
    if (!payload?.collection || !payload.entityId) {
      return { ok: false, error: 'Invalid pending seed restore.', code: 'validation_error' };
    }
    const applied = await ctx.applyCmsRestoreSeed(payload);
    if (!applied.ok) {
      return { ok: false, error: applied.error, code: 'apply_failed' };
    }
    await ctx.recordAdminMutationAudit(applied.auditEvent, applied.auditSummary);
  } else if (pending.op === 'rules.add') {
    const primaryDeny = primaryOwnerRulesWriteDenied(ctx);
    if (primaryDeny) {
      return { ok: false, error: primaryDeny.error, code: 'permission_denied' };
    }
    const payload = pending.payload as RulesAddPayload;
    if (!payload?.ruleId || !payload.value) {
      return { ok: false, error: 'Invalid pending access rule.', code: 'validation_error' };
    }
    const applied = await ctx.applyRulesAdd(payload);
    if (!applied.ok) {
      return { ok: false, error: applied.error, code: 'apply_failed' };
    }
    await ctx.recordAdminMutationAudit(applied.auditEvent, applied.auditSummary);
  } else if (pending.op === 'rules.remove') {
    const primaryDeny = primaryOwnerRulesWriteDenied(ctx);
    if (primaryDeny) {
      return { ok: false, error: primaryDeny.error, code: 'permission_denied' };
    }
    const payload = pending.payload as RulesRemovePayload;
    if (!payload?.ruleId) {
      return { ok: false, error: 'Invalid pending rule removal.', code: 'validation_error' };
    }
    const applied = await ctx.applyRulesRemove(payload);
    if (!applied.ok) {
      return { ok: false, error: applied.error, code: 'apply_failed' };
    }
    await ctx.recordAdminMutationAudit(applied.auditEvent, applied.auditSummary);
  } else if (pending.op === 'messages.updateTriage') {
    const payload = pending.payload as MessagesTriageUpdatePayload;
    if (!payload?.messageId) {
      return { ok: false, error: 'Invalid pending triage update.', code: 'validation_error' };
    }
    const applied = await ctx.applyMessagesTriageUpdate(payload);
    if (!applied.ok) {
      return { ok: false, error: applied.error, code: 'apply_failed' };
    }
    await ctx.recordAdminMutationAudit(applied.auditEvent, applied.auditSummary);
  } else if (pending.op === 'messages.updateCrm') {
    const payload = pending.payload as MessagesCrmUpdatePayload;
    if (!payload?.messageId) {
      return { ok: false, error: 'Invalid pending CRM update.', code: 'validation_error' };
    }
    const applied = await ctx.applyMessagesCrmUpdate(payload);
    if (!applied.ok) {
      return { ok: false, error: applied.error, code: 'apply_failed' };
    }
    await ctx.recordAdminMutationAudit(applied.auditEvent, applied.auditSummary);
  } else if (pending.op === 'messages.sendOwnerReply') {
    const payload = pending.payload as MessagesSendReplyPayload;
    if (!payload?.messageId || !payload.subject) {
      return { ok: false, error: 'Invalid pending owner reply.', code: 'validation_error' };
    }
    const applied = await ctx.applyMessagesSendOwnerReply(payload);
    if (!applied.ok) {
      return { ok: false, error: applied.error, code: 'apply_failed' };
    }
    await ctx.recordAdminMutationAudit(applied.auditEvent, applied.auditSummary);
  } else if (pending.op === 'downloads.delete') {
    const payload = pending.payload as DownloadsDeletePayload;
    if (!payload?.downloadId) {
      return { ok: false, error: 'Invalid pending download delete.', code: 'validation_error' };
    }
    const applied = await ctx.applyCvDownloadDelete(payload);
    if (!applied.ok) {
      return { ok: false, error: applied.error, code: 'apply_failed' };
    }
  } else if (pending.op === 'downloads.quickRule') {
    if (ctx.role !== 'owner') {
      return {
        ok: false,
        error: 'Only the primary portfolio owner can create access rules.',
        code: 'permission_denied',
      };
    }
    const payload = pending.payload as DownloadsQuickRulePayload;
    if (!payload?.ruleId || !payload.value) {
      return { ok: false, error: 'Invalid pending quick rule.', code: 'validation_error' };
    }
    const rulePayload: RulesAddPayload = {
      ruleId: payload.ruleId,
      ruleType: payload.ruleType,
      matchType: payload.matchType,
      value: payload.value,
      note: payload.note,
    };
    const applied = await ctx.applyRulesAdd(rulePayload);
    if (!applied.ok) {
      return { ok: false, error: applied.error, code: 'apply_failed' };
    }
    await ctx.recordAdminMutationAudit(applied.auditEvent, applied.auditSummary);
  } else if (pending.op === 'chat.closeSession') {
    const payload = pending.payload as ChatSessionMutationPayload;
    if (!payload?.sessionId) {
      return { ok: false, error: 'Invalid pending chat close.', code: 'validation_error' };
    }
    const applied = await ctx.applyChatClose(payload);
    if (!applied.ok) {
      return { ok: false, error: applied.error, code: 'apply_failed' };
    }
  } else if (pending.op === 'chat.deleteSession') {
    const payload = pending.payload as ChatSessionMutationPayload;
    if (!payload?.sessionId) {
      return { ok: false, error: 'Invalid pending chat delete.', code: 'validation_error' };
    }
    const applied = await ctx.applyChatDelete(payload);
    if (!applied.ok) {
      return { ok: false, error: applied.error, code: 'apply_failed' };
    }
  } else if (pending.op === 'messages.delete') {
    const messageId = (pending.payload as { messageId?: string })?.messageId;
    if (!messageId) {
      return { ok: false, error: 'Invalid pending inquiry delete.', code: 'validation_error' };
    }
    const applied = await ctx.applyMessageDelete(messageId);
    if (!applied.ok) {
      return { ok: false, error: applied.error, code: 'apply_failed' };
    }
  } else if (pending.op === 'chat.ownerReply') {
    const payload = pending.payload as ChatSessionMutationPayload;
    if (!payload?.sessionId || !payload.text) {
      return { ok: false, error: 'Invalid pending chat reply.', code: 'validation_error' };
    }
    const applied = await ctx.applyChatOwnerReply(payload);
    if (!applied.ok) {
      return { ok: false, error: applied.error, code: 'apply_failed' };
    }
  } else if (pending.op === 'chat.handoff') {
    const payload = pending.payload as ChatSessionMutationPayload;
    if (!payload?.sessionId) {
      return { ok: false, error: 'Invalid pending chat handoff.', code: 'validation_error' };
    }
    const applied = await ctx.applyChatHandoff(payload);
    if (!applied.ok) {
      return { ok: false, error: applied.error, code: 'apply_failed' };
    }
  } else if (pending.op === 'festive.patch') {
    if (ctx.role !== 'owner') {
      return { ok: false, error: 'Only the primary portfolio owner can change Festive Themes.', code: 'permission_denied' };
    }
    const next = (pending.payload as { next?: unknown })?.next;
    if (!next || typeof next !== 'object') {
      return { ok: false, error: 'Invalid pending festive change.', code: 'validation_error' };
    }
    const applied = await ctx.applyFestive(sanitizeFestiveSettings(next));
    if (!applied.ok) {
      return { ok: false, error: applied.error || 'Unable to save festive themes.', code: 'apply_failed' };
    }
    await ctx.recordAdminMutationAudit('settings_updated', `Owner assistant changed Festive Themes: ${pending.summary}`.slice(0, 240));
  } else if (pending.op === 'alerts.patchConfig') {
    const payload = pending.payload as AlertsPatchPayload;
    const patch = sanitizeAlertsPatch(payload?.patch, ctx.alertsSnapshot);
    if (!patch) {
      return { ok: false, error: 'Invalid pending alerts patch.', code: 'validation_error' };
    }
    const applied = await ctx.applyAlertsPatch(patch);
    if (!applied.ok) {
      return {
        ok: false,
        error: applied.error || 'Unable to apply alerts.',
        code: 'apply_failed',
      };
    }
    for (const audit of applied.audits || []) {
      await ctx.recordAdminMutationAudit(audit.auditEvent, audit.auditSummary);
    }
  } else if (pending.op === 'delegates.add') {
    const primaryDeny = primaryOwnerDelegatesWriteDenied(ctx);
    if (primaryDeny) {
      return { ok: false, error: primaryDeny.error, code: 'permission_denied' };
    }
    const payload = pending.payload as DelegateAddPayload;
    if (!payload?.uid || !payload.email) {
      return { ok: false, error: 'Invalid pending delegate add.', code: 'validation_error' };
    }
    const applied = await ctx.applyDelegateAdd(payload);
    if (!applied.ok) {
      return { ok: false, error: applied.error, code: 'apply_failed' };
    }
    await ctx.recordAdminMutationAudit(applied.auditEvent, applied.auditSummary);
  } else if (pending.op === 'delegates.remove') {
    const primaryDeny = primaryOwnerDelegatesWriteDenied(ctx);
    if (primaryDeny) {
      return { ok: false, error: primaryDeny.error, code: 'permission_denied' };
    }
    const payload = pending.payload as DelegateRemovePayload;
    if (!payload?.uid) {
      return { ok: false, error: 'Invalid pending delegate removal.', code: 'validation_error' };
    }
    const before = pending.before as AdminDelegateRecord | null;
    const applied = await ctx.applyDelegateRemove(payload, before?.email);
    if (!applied.ok) {
      return { ok: false, error: applied.error, code: 'apply_failed' };
    }
    await ctx.recordAdminMutationAudit(applied.auditEvent, applied.auditSummary);
  } else if (pending.op === 'delegates.setAssistantPermissions') {
    const primaryDeny = primaryOwnerDelegatesWriteDenied(ctx);
    if (primaryDeny) {
      return { ok: false, error: primaryDeny.error, code: 'permission_denied' };
    }
    const payload = pending.payload as DelegateSetPermissionsPayload;
    if (!payload?.uid) {
      return {
        ok: false,
        error: 'Invalid pending permissions update.',
        code: 'validation_error',
      };
    }
    const applied = await ctx.applyDelegateSetAssistantPermissions(payload);
    if (!applied.ok) {
      return { ok: false, error: applied.error, code: 'apply_failed' };
    }
    await ctx.recordAdminMutationAudit(applied.auditEvent, applied.auditSummary);
  } else {
    return { ok: false, error: 'This action is not supported.', code: 'validation_error' };
  }

  await ctx.recordAudit(
    'owner_assistant_confirmed',
    `${pending.op}: ${pending.summary}`.slice(0, 240)
  );
  return { ok: true };
}