/**
 * Server wiring for the AI runtime: owner settings (Firestore, server-written only), shared
 * provider health and daily cap (Redis), alerts, and the owner-only HTTP handlers.
 */
import type { Request, Response } from 'express';
import {
  AI_FAILURE_LABELS,
  AI_PROVIDER_IDS,
  AI_PROVIDER_LABELS,
  AI_TASK_IDS,
  AI_TASK_LABELS,
  defaultAiProviderConfig,
  sanitizeAiProviderConfig,
  sanitizeModelId,
  type AiProviderConfig,
  type AiProvidersView,
  type AiSwitchRecord,
} from '../../src/utils/aiProviders.ts';
import {
  incrDistributedChatQuota,
  isDistributedStoreEnabled,
  redisGetJson,
  redisSetJson,
} from '../distributedStore.ts';
import {
  adminGetFirestoreDocument,
  adminSetFirestoreDocument,
  isFirebaseAdminConfigured,
} from '../firebaseAdmin.ts';
import { bumpMetric, structuredLog } from '../observability.ts';
import { ProviderHealth } from './health.ts';
import { LlmRuntime } from './runtime.ts';

const COLLECTION = 'owner_metrics';
const DOC_ID = 'ai_providers';
const CONFIG_REDIS_KEY = 'owner:ai-providers';
const HEALTH_REDIS_KEY = 'owner:ai-health';
const CONFIG_TTL_MS = 30_000;
const DAY_MS = 24 * 60 * 60_000;

export interface AiProviderServiceOptions {
  /** Grok model saved in Site Controls before per-assistant models existed. */
  getLegacyChatModel?: () => string;
  alertOwner?: (alert: { title: string; detail: string; dedupeKey: string }) => void;
  fetchImpl?: typeof fetch;
}

export class AiProviderService {
  readonly llm: LlmRuntime;
  private readonly options: AiProviderServiceOptions;
  private saved: AiProviderConfig | null = null;
  private loadedAtMs = 0;
  private loading: Promise<void> | null = null;
  private backupDay = 0;
  private backupUsed = 0;

  constructor(options: AiProviderServiceOptions = {}) {
    this.options = options;
    this.llm = new LlmRuntime({
      getConfig: () => this.getConfig(),
      getKeys: () => ({
        grok: process.env.GROK_API_KEY || '',
        claude: process.env.ANTHROPIC_API_KEY || '',
      }),
      health: new ProviderHealth(
        isDistributedStoreEnabled()
          ? {
              load: async () => (await redisGetJson(HEALTH_REDIS_KEY)).value,
              save: (value) => redisSetJson(HEALTH_REDIS_KEY, value, DAY_MS),
            }
          : undefined
      ),
      fetchImpl: options.fetchImpl,
      takeBackupSlot: (cap) => this.takeBackupSlot(cap),
      onSwitch: (record, paused) => this.handleSwitch(record, paused),
    });
  }

  async getConfig(): Promise<AiProviderConfig> {
    if (Date.now() - this.loadedAtMs > CONFIG_TTL_MS) {
      this.loading ??= this.load().finally(() => {
        this.loading = null;
      });
      await this.loading;
    }
    return this.saved ?? this.initialConfig();
  }

  /** Until the owner saves this panel, keep honouring the older single-model settings. */
  private initialConfig(): AiProviderConfig {
    const config = defaultAiProviderConfig();
    config.tasks.visitorChat.grokModel = sanitizeModelId(this.options.getLegacyChatModel?.());
    config.tasks.ownerAssistant.grokModel = sanitizeModelId(process.env.CHAT_LLM_MODEL);
    const envTimeoutSec = Number(process.env.CHAT_LLM_TIMEOUT_MS) / 1000;
    if (envTimeoutSec > 0) {
      config.tasks.visitorChat.timeoutSec = envTimeoutSec;
      config.tasks.ownerAssistant.timeoutSec = envTimeoutSec;
    }
    return sanitizeAiProviderConfig(config);
  }

  private async load(): Promise<void> {
    const raw = isFirebaseAdminConfigured()
      ? (await adminGetFirestoreDocument(COLLECTION, DOC_ID))?.config
      : (await redisGetJson<unknown>(CONFIG_REDIS_KEY)).value;
    // A failed read looks like "no document": keep the last known settings in that case.
    if (raw) this.saved = sanitizeAiProviderConfig(raw);
    this.loadedAtMs = Date.now();
  }

  /** `durable` is false when there is no database to write to (local development). */
  async saveConfig(config: AiProviderConfig): Promise<{ ok: boolean; durable: boolean }> {
    let durable = true;
    if (isFirebaseAdminConfigured()) {
      const ok = await adminSetFirestoreDocument(COLLECTION, DOC_ID, { config });
      if (!ok) return { ok: false, durable: false };
    } else {
      const result = await redisSetJson(CONFIG_REDIS_KEY, config);
      if (!result.ok) return { ok: false, durable: false };
      durable = result.backend === 'redis';
    }
    this.saved = config;
    this.loadedAtMs = Date.now();
    return { ok: true, durable };
  }

  async view(): Promise<AiProvidersView> {
    const [config, providers] = await Promise.all([this.getConfig(), this.llm.status()]);
    return {
      config,
      providers,
      lastSwitch: this.llm.health.lastSwitch,
      backupUsedToday: this.backupDay === Math.floor(Date.now() / DAY_MS) ? this.backupUsed : 0,
    };
  }

  private async takeBackupSlot(cap: number): Promise<boolean> {
    const { count, error } = await incrDistributedChatQuota('site', 'ai-backup', DAY_MS);
    if (error) return false;
    this.backupDay = Math.floor(Date.now() / DAY_MS);
    this.backupUsed = Math.min(count, cap);
    return count <= cap;
  }

  private handleSwitch(record: AiSwitchRecord, paused: boolean): void {
    bumpMetric('aiFailovers');
    structuredLog('warn', 'ai_provider_failover', { ...record, paused });
    if (!paused) return;
    const from = AI_PROVIDER_LABELS[record.from];
    this.options.alertOwner?.({
      title: record.to
        ? `${from} failed: now using ${AI_PROVIDER_LABELS[record.to]}`
        : `${from} failed and no backup answered`,
      detail: `${AI_FAILURE_LABELS[record.reason]} during ${AI_TASK_LABELS[record.task]}. ${
        record.to
          ? 'The backup is answering, and the paused provider is retried automatically.'
          : 'Visitors get the built-in portfolio answers until a provider works again.'
      } Details: Owner Console, Site Controls, AI providers.`,
      dedupeKey: `ai-provider:${record.from}:${record.reason}`,
    });
  }
}

type Actor = { ok: true; uid: string; role: 'owner' | 'delegate' } | { ok: false; error: string };

export interface AiProviderHandlerDeps {
  service: AiProviderService;
  verifyActor: (req: Request, res: Response) => Promise<Actor>;
  rejectOrigin: (req: Request, res: Response) => boolean;
  /** Resolves true when the request was already answered with 429. */
  rateLimited: (res: Response, key: string, maxRequests: number) => Promise<boolean>;
}

export function createAiProviderHandlers(deps: AiProviderHandlerDeps) {
  const { service } = deps;

  async function requireOwner(req: Request, res: Response): Promise<string | null> {
    const actor = await deps.verifyActor(req, res);
    if (!actor.ok) {
      res.status(401).json({ error: actor.error });
      return null;
    }
    if (actor.role !== 'owner') {
      res.status(403).json({ error: 'Restricted to verified portfolio owner.' });
      return null;
    }
    return actor.uid;
  }

  function rejectWrite(req: Request, res: Response): boolean {
    if (!req.is('application/json')) {
      res.status(415).json({ error: 'Content-Type must be application/json.' });
      return true;
    }
    return deps.rejectOrigin(req, res);
  }

  return {
    async get(req: Request, res: Response): Promise<void> {
      try {
        const uid = await requireOwner(req, res);
        if (!uid || (await deps.rateLimited(res, `ai-get:${uid}`, 120))) return;
        res.status(200).json(await service.view());
      } catch {
        res.status(500).json({ error: 'Unable to load AI provider settings.' });
      }
    },

    async save(req: Request, res: Response): Promise<void> {
      try {
        if (rejectWrite(req, res)) return;
        const uid = await requireOwner(req, res);
        if (!uid || (await deps.rateLimited(res, `ai-save:${uid}`, 30))) return;
        const config = sanitizeAiProviderConfig((req.body as { config?: unknown } | undefined)?.config);
        const result = await service.saveConfig(config);
        if (!result.ok) {
          res.status(503).json({ error: 'Unable to save AI provider settings. Please retry.' });
          return;
        }
        structuredLog('info', 'ai_provider_settings_saved', { uid, durable: result.durable });
        res.status(200).json({ ...(await service.view()), durable: result.durable });
      } catch {
        res.status(500).json({ error: 'Unable to save AI provider settings.' });
      }
    },

    /** Tests the settings on screen, so a model can be checked before it is saved. */
    async test(req: Request, res: Response): Promise<void> {
      try {
        if (rejectWrite(req, res)) return;
        const uid = await requireOwner(req, res);
        if (!uid || (await deps.rateLimited(res, `ai-test:${uid}`, 20))) return;
        const body = (req.body || {}) as { provider?: unknown; task?: unknown; config?: unknown };
        const provider = AI_PROVIDER_IDS.find((id) => id === body.provider);
        const task = AI_TASK_IDS.find((id) => id === body.task);
        if (!provider || !task) {
          res.status(400).json({ error: 'A valid provider and task are required.' });
          return;
        }
        const config = body.config ? sanitizeAiProviderConfig(body.config) : await service.getConfig();
        const result = await service.llm.test(provider, task, config);
        res.status(200).json({ result, providers: await service.llm.status() });
      } catch {
        res.status(500).json({ error: 'Unable to test the AI provider.' });
      }
    },
  };
}
