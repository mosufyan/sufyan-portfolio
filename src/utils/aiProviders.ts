/**
 * Owner-controlled AI provider settings (Grok ⇄ Claude failover). Shared by the Owner Console
 * panel and the server. API keys are never part of this: they live in env / Secret Manager.
 */

export const AI_PROVIDER_IDS = ['grok', 'claude'] as const;
export type AiProviderId = (typeof AI_PROVIDER_IDS)[number];

export const AI_TASK_IDS = ['visitorChat', 'ownerAssistant', 'siteTranslation'] as const;
export type AiTaskId = (typeof AI_TASK_IDS)[number];

export interface AiTaskConfig {
  /** Tried first; the other provider is the backup. */
  primary: AiProviderId;
  /** Empty = built-in default. */
  grokModel: string;
  /** Empty = built-in default. */
  claudeModel: string;
  /** Seconds to wait for each provider. 0 = built-in default. */
  timeoutSec: number;
}

export interface AiProviderConfig {
  /** Use the other provider automatically when the primary fails. */
  failover: boolean;
  /** Master switch for Claude (a key alone does not force its use). */
  claudeEnabled: boolean;
  /** Most visitor-chat answers the backup provider may write per day. */
  backupDailyCap: number;
  tasks: Record<AiTaskId, AiTaskConfig>;
}

export const AI_PROVIDER_LABELS: Record<AiProviderId, string> = {
  grok: 'Grok (xAI)',
  claude: 'Claude (Anthropic)',
};

export const AI_TASK_LABELS: Record<AiTaskId, string> = {
  visitorChat: 'Visitor chat',
  ownerAssistant: 'Owner Assistant',
  siteTranslation: 'Site translation',
};

export const AI_DEFAULT_MODELS: Record<AiTaskId, Record<AiProviderId, string>> = {
  visitorChat: { grok: 'grok-4.3', claude: 'claude-haiku-5-5' },
  ownerAssistant: { grok: 'grok-4.3', claude: 'claude-opus-5-5' },
  siteTranslation: { grok: 'grok-4.3', claude: 'claude-opus-5-5' },
};

export const AI_DEFAULT_TIMEOUT_SEC: Record<AiTaskId, number> = {
  visitorChat: 8,
  ownerAssistant: 30,
  siteTranslation: 60,
};

/** Suggestions only: the owner may type any model id. */
export const AI_MODEL_SUGGESTIONS: Record<AiProviderId, readonly string[]> = {
  grok: ['grok-4.3'],
  claude: ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'],
};

export const AI_CONFIG_LIMITS = {
  modelMaxLength: 64,
  timeoutSecMin: 3,
  timeoutSecMax: 60,
  backupDailyCapMin: 1,
  backupDailyCapMax: 5000,
} as const;

export function defaultAiProviderConfig(): AiProviderConfig {
  const task = (): AiTaskConfig => ({ primary: 'grok', grokModel: '', claudeModel: '', timeoutSec: 0 });
  return {
    failover: true,
    claudeEnabled: true,
    backupDailyCap: 300,
    tasks: { visitorChat: task(), ownerAssistant: task(), siteTranslation: task() },
  };
}

function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function sanitizeModelId(value: unknown): string {
  return typeof value === 'string'
    ? value.replace(/[^a-zA-Z0-9._:-]/g, '').slice(0, AI_CONFIG_LIMITS.modelMaxLength)
    : '';
}

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
  const n = Number(value);
  if (value === null || value === '' || !Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

/** Accepts anything (client body, stored doc) and returns a complete, in-range config. */
export function sanitizeAiProviderConfig(raw: unknown): AiProviderConfig {
  const defaults = defaultAiProviderConfig();
  const input = asObject(raw);
  const tasksIn = asObject(input.tasks);
  const tasks = {} as Record<AiTaskId, AiTaskConfig>;
  for (const id of AI_TASK_IDS) {
    const t = asObject(tasksIn[id]);
    tasks[id] = {
      primary: t.primary === 'claude' ? 'claude' : 'grok',
      grokModel: sanitizeModelId(t.grokModel),
      claudeModel: sanitizeModelId(t.claudeModel),
      timeoutSec:
        Number(t.timeoutSec) > 0
          ? clampInt(t.timeoutSec, 0, AI_CONFIG_LIMITS.timeoutSecMin, AI_CONFIG_LIMITS.timeoutSecMax)
          : 0,
    };
  }
  return {
    failover: typeof input.failover === 'boolean' ? input.failover : defaults.failover,
    claudeEnabled:
      typeof input.claudeEnabled === 'boolean' ? input.claudeEnabled : defaults.claudeEnabled,
    backupDailyCap: clampInt(
      input.backupDailyCap,
      defaults.backupDailyCap,
      AI_CONFIG_LIMITS.backupDailyCapMin,
      AI_CONFIG_LIMITS.backupDailyCapMax
    ),
    tasks,
  };
}

/** Why a provider call failed, in terms the failover logic and the owner both understand. */
export type AiFailureKind =
  | 'credits'
  | 'auth'
  | 'rate_limit'
  | 'timeout'
  | 'unavailable'
  | 'bad_model'
  | 'bad_request'
  | 'refusal'
  | 'empty';

export const AI_FAILURE_LABELS: Record<AiFailureKind, string> = {
  credits: 'Out of credits or over its spending limit',
  auth: 'API key rejected',
  rate_limit: 'Rate limited',
  timeout: 'Timed out',
  unavailable: 'Service unavailable',
  bad_model: 'Model not found for this account',
  bad_request: 'Request rejected',
  refusal: 'Declined to answer',
  empty: 'Returned no usable answer',
};

export interface AiProviderStatus {
  id: AiProviderId;
  keySet: boolean;
  /** `unknown` until the first call since the server started. */
  state: 'ok' | 'paused' | 'unknown' | 'no_key' | 'off';
  reason?: AiFailureKind;
  pausedUntilMs?: number;
  lastOkAtMs?: number;
  lastFailureAtMs?: number;
}

export interface AiSwitchRecord {
  from: AiProviderId;
  /** null = no provider could answer. */
  to: AiProviderId | null;
  reason: AiFailureKind;
  task: AiTaskId;
  atMs: number;
}

export interface AiProvidersView {
  config: AiProviderConfig;
  providers: AiProviderStatus[];
  lastSwitch: AiSwitchRecord | null;
  backupUsedToday: number;
}
