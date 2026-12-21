/**
 * Starter + contextual follow-up chips for Owner Assistant.
 * Chips track workflow stage (e.g. unreplied → draft → post) using the ask + reply.
 */
import { answerPortfolioQuestion } from './chatKnowledge.ts';

const MAX_FOLLOW_UPS = 4;

const OWNER_STARTERS = [
  'Summarize open CRM follow-ups',
  'What is Mohammed’s current role at Cisco?',
  'List recent contact messages',
  'Show Site Controls for chat and voice',
  'Is owner assistant enabled for delegates?',
];

/** Next-step banks by console topic (fallback when no finer stage). */
const CONSOLE_FOLLOW_UPS: Record<string, string[]> = {
  messages: [
    'Draft an owner reply for the latest unreplied message',
    'Search unread contact messages',
    'Show overdue CRM follow-ups',
    'Summarize the lead funnel this week',
  ],
  settings: [
    'Show Site Controls for chat and voice',
    'Is owner assistant enabled for delegates?',
    'What voice locales are enabled?',
    'Summarize funnel settings',
  ],
  cms: [
    'List CMS collections',
    'Show the latest CMS draft',
    'What content can I soft-delete?',
    'Restore a hidden seed entry',
  ],
  downloads: [
    'Search recent CV downloads',
    'Show the latest download log entry',
    'Create a quick block rule from a download',
    'Summarize CV export funnel',
  ],
  chat: [
    'List open visitor chat sessions',
    'Show the latest chat transcript',
    'Hand off a session to live owner chat',
    'Close an idle chat session',
  ],
  delegates: [
    'List delegate admins',
    'What assistant permissions does a delegate have?',
    'How do I add a delegate admin?',
    'Show recent audit events for delegates',
  ],
  alerts: [
    'Show alert email routing config',
    'Which alert classes are enabled?',
    'Summarize recent Slack/email alerts',
    'Show Site Controls for notifications',
  ],
  audit: [
    'Search recent admin audit events',
    'Who changed Site Controls last?',
    'List delegate permission changes',
    'Show funnel summary',
  ],
  funnel: [
    'Summarize inquiries and CV exports',
    'Show overdue CRM follow-ups',
    'List recent contact messages',
    'Search recent CV downloads',
  ],
  rules: [
    'List access allow/block rules',
    'How do I add a block rule?',
    'Show recent audit events for rules',
    'Search recent CV downloads',
  ],
  general: [
    'Summarize open CRM follow-ups',
    'List recent contact messages',
    'What is Mohammed’s current role at Cisco?',
    'Show Site Controls for chat and voice',
  ],
};

/** Finer workflow stages → next action chips (asked after the assistant reply). */
const STAGE_FOLLOW_UPS: Record<string, string[]> = {
  messages_unreplied: [
    'Draft an owner reply for the latest unreplied message',
    'Show details for the newest inquiry',
    'Mark the latest message as shortlisted',
    'Show overdue CRM follow-ups',
  ],
  messages_draft: [
    'Post this reply',
    'Revise the draft to be shorter and warmer',
    'Draft a reply for the next unreplied message',
    'Show overdue CRM follow-ups',
  ],
  /** Confirm card is up — same family as unreplied → draft → post, for writes. */
  write_awaiting_confirm: [
    'What risk does this pending action carry?',
    'Cancel and leave things unchanged',
    'Show Site Controls for chat and voice',
    'Search recent admin audit events',
  ],
  messages_list: [
    'Draft an owner reply for the latest unreplied message',
    'Show unread contact messages only',
    'Show overdue CRM follow-ups',
    'Summarize the lead funnel this week',
  ],
  settings_read: [
    'Disable portfolio chat temporarily',
    'Is owner assistant enabled for delegates?',
    'What voice locales are enabled?',
    'Show alert email routing config',
  ],
  chat_list: [
    'Show the latest chat transcript',
    'Hand off a session to live owner chat',
    'Close an idle chat session',
    'List open visitor chat sessions',
  ],
  downloads_list: [
    'Show the latest download log entry',
    'Create a quick block rule from a download',
    'Summarize CV export funnel',
    'Search high-risk CV downloads',
  ],
  cms_list: [
    'Show the latest CMS draft',
    'What content can I soft-delete?',
    'Restore a hidden seed entry',
    'List CMS collections',
  ],
};

/** Write Confirm lifecycle — awaiting_confirm → applied → cancelled (mirrors draft→post). */
export type OwnerWriteFollowUpStage = 'awaiting_confirm' | 'applied' | 'cancelled';

const WRITE_AWAITING_BY_OP: Record<string, string[]> = {
  'messages.sendOwnerReply': [
    'What risk does sending this reply carry?',
    'Cancel and revise the draft instead',
    'Show overdue CRM follow-ups',
    'List recent contact messages',
  ],
  'settings.': [
    'What risk does this settings change carry?',
    'Cancel and leave settings unchanged',
    'Show Site Controls for chat and voice',
    'Summarize funnel settings',
  ],
  'messages.': [
    'What risk does this message action carry?',
    'Cancel and leave the inbox unchanged',
    'Show overdue CRM follow-ups',
    'List recent contact messages',
  ],
  'cms.': [
    'What risk does this CMS change carry?',
    'Cancel and leave content unchanged',
    'List CMS collections',
    'Show the latest CMS draft',
  ],
  'chat.': [
    'What risk does this chat action carry?',
    'Cancel and leave chat sessions unchanged',
    'List open visitor chat sessions',
    'Show the latest chat transcript',
  ],
  'downloads.': [
    'What risk does this download action carry?',
    'Cancel and leave download rules unchanged',
    'Search recent CV downloads',
    'Summarize CV export funnel',
  ],
  'rules.': [
    'What risk does this access-rule change carry?',
    'Cancel and leave rules unchanged',
    'List access allow/block rules',
    'Search recent CV downloads',
  ],
  'delegates.': [
    'What risk does this delegate change carry?',
    'Cancel and leave delegates unchanged',
    'List delegate admins',
    'Show recent audit events for delegates',
  ],
  'alerts.': [
    'What risk does this alert routing change carry?',
    'Cancel and leave alerts unchanged',
    'Show alert email routing config',
    'Show Site Controls for notifications',
  ],
};

const WRITE_APPLIED_BY_OP: Record<string, string[]> = {
  'messages.sendOwnerReply': [
    'Draft a reply for the next unreplied message',
    'Show overdue CRM follow-ups',
    'List recent contact messages',
    'Summarize the lead funnel this week',
  ],
  'settings.': [
    'Show Site Controls for chat and voice',
    'Is owner assistant enabled for delegates?',
    'What voice locales are enabled?',
    'Summarize funnel settings',
  ],
  'messages.': [
    'Draft an owner reply for the latest unreplied message',
    'Show overdue CRM follow-ups',
    'List recent contact messages',
    'Summarize the lead funnel this week',
  ],
  'cms.': [
    'List CMS collections',
    'Show the latest CMS draft',
    'What content can I soft-delete?',
    'Restore a hidden seed entry',
  ],
  'chat.': [
    'List open visitor chat sessions',
    'Show the latest chat transcript',
    'Hand off a session to live owner chat',
    'Close an idle chat session',
  ],
  'downloads.': [
    'Search recent CV downloads',
    'Show the latest download log entry',
    'Create a quick block rule from a download',
    'Summarize CV export funnel',
  ],
  'rules.': [
    'List access allow/block rules',
    'How do I add a block rule?',
    'Show recent audit events for rules',
    'Search recent CV downloads',
  ],
  'delegates.': [
    'List delegate admins',
    'What assistant permissions does a delegate have?',
    'Show recent audit events for delegates',
    'Is owner assistant enabled for delegates?',
  ],
  'alerts.': [
    'Show alert email routing config',
    'Which alert classes are enabled?',
    'Summarize recent Slack/email alerts',
    'Show Site Controls for notifications',
  ],
};

const WRITE_CANCELLED_BY_OP: Record<string, string[]> = {
  'messages.sendOwnerReply': [
    'Revise the draft and propose send again',
    'Draft a reply for a different message',
    'Show overdue CRM follow-ups',
    'List recent contact messages',
  ],
  'settings.': [
    'Propose that settings change again',
    'Show Site Controls for chat and voice',
    'Is owner assistant enabled for delegates?',
    'Summarize funnel settings',
  ],
  'messages.': [
    'Propose that message action again',
    'Draft an owner reply for the latest unreplied message',
    'Show overdue CRM follow-ups',
    'List recent contact messages',
  ],
  'cms.': [
    'Propose that CMS change again',
    'List CMS collections',
    'Show the latest CMS draft',
    'What content can I soft-delete?',
  ],
  'chat.': [
    'Propose that chat action again',
    'List open visitor chat sessions',
    'Show the latest chat transcript',
    'Hand off a session to live owner chat',
  ],
  'downloads.': [
    'Propose that download action again',
    'Search recent CV downloads',
    'Show the latest download log entry',
    'Summarize CV export funnel',
  ],
  'rules.': [
    'Propose that access-rule change again',
    'List access allow/block rules',
    'How do I add a block rule?',
    'Search recent CV downloads',
  ],
  'delegates.': [
    'Propose that delegate change again',
    'List delegate admins',
    'What assistant permissions does a delegate have?',
    'Show recent audit events for delegates',
  ],
  'alerts.': [
    'Propose that alert routing change again',
    'Show alert email routing config',
    'Which alert classes are enabled?',
    'Show Site Controls for notifications',
  ],
};

const WRITE_AWAITING_DEFAULT = STAGE_FOLLOW_UPS.write_awaiting_confirm;
const WRITE_APPLIED_DEFAULT = [
  'Summarize open CRM follow-ups',
  'List recent contact messages',
  'Show Site Controls for chat and voice',
  'Search recent admin audit events',
];
const WRITE_CANCELLED_DEFAULT = [
  'Propose that change again',
  'Show Site Controls for chat and voice',
  'Summarize open CRM follow-ups',
  'List recent contact messages',
];

function writeBankForOp(
  banks: Record<string, string[]>,
  op: string,
  fallback: string[]
): string[] {
  const trimmed = (op || '').trim();
  if (!trimmed) return fallback;
  if (banks[trimmed]) return banks[trimmed];
  const prefixes = Object.keys(banks)
    .filter((key) => key.endsWith('.'))
    .sort((a, b) => b.length - a.length);
  for (const prefix of prefixes) {
    if (trimmed.startsWith(prefix)) return banks[prefix];
  }
  return fallback;
}

/**
 * Chips for the Confirm write lifecycle (awaiting → applied → cancelled).
 * Same idea as unreplied → draft → post, but for mutation Confirm cards.
 */
export function buildOwnerAssistantWriteFollowUps(options: {
  writeStage: OwnerWriteFollowUpStage;
  op?: string;
}): string[] {
  const op = options.op || '';
  if (options.writeStage === 'awaiting_confirm') {
    return writeBankForOp(WRITE_AWAITING_BY_OP, op, WRITE_AWAITING_DEFAULT).slice(0, MAX_FOLLOW_UPS);
  }
  if (options.writeStage === 'applied') {
    return writeBankForOp(WRITE_APPLIED_BY_OP, op, WRITE_APPLIED_DEFAULT).slice(0, MAX_FOLLOW_UPS);
  }
  return writeBankForOp(WRITE_CANCELLED_BY_OP, op, WRITE_CANCELLED_DEFAULT).slice(0, MAX_FOLLOW_UPS);
}

export type OwnerFollowUpOptions = {
  pendingOp?: string;
  /** Latest assistant reply text — used to detect draft/list stages. */
  assistantReply?: string;
  /** Explicit write Confirm stage (confirm/cancel handlers). */
  writeStage?: OwnerWriteFollowUpStage;
  /** Op for writeStage when pending is already consumed. */
  op?: string;
};

function normalizePrompt(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9+#.\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function promptsOverlap(a: string, b: string): boolean {
  const na = normalizePrompt(a);
  const nb = normalizePrompt(b);
  if (!na || !nb) return false;
  if (na === nb || na.includes(nb) || nb.includes(na)) return true;
  const aWords = new Set(na.split(' ').filter((w) => w.length > 2));
  const bWords = nb.split(' ').filter((w) => w.length > 2);
  if (bWords.length === 0) return false;
  const shared = bWords.filter((w) => aWords.has(w)).length;
  return shared / bWords.length >= 0.7;
}

function pushUnique(picked: string[], candidate: string, question: string): void {
  if (picked.length >= MAX_FOLLOW_UPS) return;
  if (promptsOverlap(question, candidate)) return;
  if (picked.some((item) => promptsOverlap(item, candidate))) return;
  picked.push(candidate);
}

function detectConsoleTopic(messageLower: string): keyof typeof CONSOLE_FOLLOW_UPS | null {
  if (
    /\b(crm|inbox|triage|contact message|messages?|owner reply|lead|inquiry|inquiries)\b/.test(
      messageLower
    ) ||
    /\b(post|send|draft)\b.{0,40}\b(reply|message|email)\b/.test(messageLower) ||
    /\b(reply|message|email)\b.{0,40}\b(post|send|draft)\b/.test(messageLower) ||
    /\bunreplied|not replied|no reply|awaiting reply\b/.test(messageLower)
  ) {
    return 'messages';
  }
  if (/\b(site controls|settings|locale|feature flag|governance)\b/.test(messageLower)) {
    return 'settings';
  }
  if (/\b(cms|content|announcement|seed)\b/.test(messageLower)) return 'cms';
  if (/\b(downloads?|cv export|resume export)\b/.test(messageLower)) return 'downloads';
  if (/\b(chat session|transcript|handoff|visitor chat)\b/.test(messageLower)) return 'chat';
  if (/\b(delegate|assistant permission)\b/.test(messageLower)) return 'delegates';
  if (/\b(alert|slack|notification routing)\b/.test(messageLower)) return 'alerts';
  if (/\b(audit|who changed|activity log)\b/.test(messageLower)) return 'audit';
  if (/\b(funnel|inquir)\b/.test(messageLower)) return 'funnel';
  if (/\b(access rule|allowlist|blocklist|block rule)\b/.test(messageLower)) return 'rules';
  return null;
}

function replyLooksLikeOwnerDraft(reply: string): boolean {
  const r = reply.toLowerCase();
  if (!r) return false;
  if (/\bdraft ready\b|\bdrafted (a |an |the )?reply\b|\bhere is (a |the )?draft\b/.test(r)) {
    return true;
  }
  // Draft cards often include MSG-… plus subject/body labels.
  if (/\bmsg-[a-z0-9]+\b/i.test(reply) && /\bsubject\b/i.test(reply) && /\bbody\b/i.test(reply)) {
    return true;
  }
  return false;
}

function replyLooksLikeMessageList(reply: string): boolean {
  const r = reply.toLowerCase();
  if (!r) return false;
  if (/\bunreplied|not replied|no owner reply|awaiting reply|unread\b/.test(r)) return true;
  if (/\bmsg-[a-z0-9]+\b/i.test(reply) && /\b(from|sender|inquiry|subject)\b/i.test(reply)) {
    return true;
  }
  return false;
}

/**
 * Infer the next-step stage from ask + assistant reply + pending write op.
 * Example: unreplied list → draft chips; after draft → “Post this reply”.
 */
export function detectOwnerFollowUpStage(
  messageRaw: string,
  options?: OwnerFollowUpOptions
): string | null {
  const ask = messageRaw.trim().toLowerCase();
  const reply = (options?.assistantReply || '').trim();
  const pendingOp = options?.pendingOp || '';

  // Confirm card staged — write lifecycle (awaiting_confirm → applied → cancelled).
  if (pendingOp || options?.writeStage === 'awaiting_confirm') {
    return 'write_awaiting_confirm';
  }

  // After a composed draft is on screen, next action is post/revise — not another list.
  if (replyLooksLikeOwnerDraft(reply)) return 'messages_draft';

  if (
    /\bunreplied|not replied|no reply|awaiting reply|haven'?t replied|didn'?t reply\b/.test(ask) ||
    replyLooksLikeMessageList(reply)
  ) {
    return 'messages_unreplied';
  }

  if (
    /\b(list|show|search|summarize|open|latest|recent)\b/.test(ask) &&
    detectConsoleTopic(ask) === 'messages'
  ) {
    return 'messages_list';
  }

  if (pendingOp.startsWith('messages.')) return 'messages_list';

  if (
    detectConsoleTopic(ask) === 'settings' ||
    (/\bsite controls\b/.test(ask) && /\b(show|get|read|what)\b/.test(ask))
  ) {
    return 'settings_read';
  }

  if (detectConsoleTopic(ask) === 'chat' && /\b(list|open|show)\b/.test(ask)) return 'chat_list';
  if (detectConsoleTopic(ask) === 'downloads' && /\b(list|search|show|recent)\b/.test(ask)) {
    return 'downloads_list';
  }
  if (detectConsoleTopic(ask) === 'cms' && /\b(list|show)\b/.test(ask)) return 'cms_list';

  return null;
}

export function listOwnerAssistantSuggestions(): string[] {
  return [...OWNER_STARTERS];
}

/**
 * 3–4 chips inclined to the prior ask + assistant outcome:
 * workflow stage first, then topic banks, then portfolio fillers.
 */
export function buildOwnerAssistantFollowUps(
  messageRaw: string,
  options?: OwnerFollowUpOptions
): string[] {
  const message = messageRaw.trim().slice(0, 500);

  // Explicit write Confirm lifecycle (confirm / cancel responses).
  if (options?.writeStage) {
    const writeChips = buildOwnerAssistantWriteFollowUps({
      writeStage: options.writeStage,
      op: options.op || options.pendingOp,
    });
    if (!message) return writeChips;
    const picked: string[] = [];
    for (const item of writeChips) {
      pushUnique(picked, item, message);
    }
    for (const item of OWNER_STARTERS) {
      pushUnique(picked, item, message);
    }
    return picked.slice(0, MAX_FOLLOW_UPS);
  }

  if (!message) return listOwnerAssistantSuggestions().slice(0, MAX_FOLLOW_UPS);

  const picked: string[] = [];
  const lower = message.toLowerCase();
  const consoleTopic = detectConsoleTopic(lower);
  const stage = detectOwnerFollowUpStage(message, options);

  // Ask just staged a Confirm card — prefer op-specific awaiting chips.
  if (options?.pendingOp) {
    for (const item of buildOwnerAssistantWriteFollowUps({
      writeStage: 'awaiting_confirm',
      op: options.pendingOp,
    })) {
      pushUnique(picked, item, message);
    }
  } else if (stage && STAGE_FOLLOW_UPS[stage]) {
    for (const item of STAGE_FOLLOW_UPS[stage]) {
      pushUnique(picked, item, message);
    }
  }

  if (consoleTopic) {
    for (const item of CONSOLE_FOLLOW_UPS[consoleTopic]) {
      pushUnique(picked, item, message);
    }
  }

  // Portfolio RAG follow-ups when not in a console workflow, or to fill remaining slots.
  if (!consoleTopic && !stage) {
    try {
      const portfolio = answerPortfolioQuestion(message);
      for (const item of portfolio.followUps) {
        pushUnique(picked, item, message);
      }
    } catch {
      /* ignore */
    }
  } else if (picked.length < MAX_FOLLOW_UPS && !consoleTopic) {
    try {
      const portfolio = answerPortfolioQuestion(message);
      for (const item of portfolio.followUps) {
        pushUnique(picked, item, message);
      }
    } catch {
      /* ignore */
    }
  }

  if (!consoleTopic && !stage) {
    for (const item of CONSOLE_FOLLOW_UPS.general) {
      pushUnique(picked, item, message);
    }
  }

  for (const item of OWNER_STARTERS) {
    pushUnique(picked, item, message);
  }

  return picked.slice(0, MAX_FOLLOW_UPS);
}
