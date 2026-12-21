/**
 * One entry point for every text model call. Tries the task's primary provider, then the other one.
 * Speech (STT / TTS / live voice) is not routed here: Claude has no speech API.
 */
import {
  AI_DEFAULT_MODELS,
  AI_DEFAULT_TIMEOUT_SEC,
  AI_PROVIDER_IDS,
  type AiFailureKind,
  type AiProviderConfig,
  type AiProviderId,
  type AiProviderStatus,
  type AiSwitchRecord,
  type AiTaskId,
} from '../../src/utils/aiProviders.ts';
import { callClaude } from './claudeProvider.ts';
import { callGrok } from './grokProvider.ts';
import { ProviderHealth } from './health.ts';
import { LlmError, type LlmReply, type LlmRequest } from './types.ts';

export interface LlmRuntimeOptions {
  getConfig: () => AiProviderConfig | Promise<AiProviderConfig>;
  getKeys: () => Record<AiProviderId, string>;
  health?: ProviderHealth;
  fetchImpl?: typeof fetch;
  /** Counts one backup visitor answer; resolves false once the daily cap is used up. */
  takeBackupSlot?: (cap: number) => Promise<boolean>;
  /** `paused` is true when the failing provider was just taken out of rotation. */
  onSwitch?: (record: AiSwitchRecord, paused: boolean) => void;
}

export type LlmStepResult =
  | { ok: true; provider: AiProviderId; model: string; message: LlmReply }
  | { ok: false; kind: AiFailureKind | 'not_configured'; error: string };

const hasKey = (key: string | undefined) => (key || '').trim().length >= 8;

export class LlmRuntime {
  readonly health: ProviderHealth;
  private readonly options: LlmRuntimeOptions;

  constructor(options: LlmRuntimeOptions) {
    this.options = options;
    this.health = options.health ?? new ProviderHealth();
  }

  /** True when at least one provider has a key. Cheap: no settings load. */
  isConfigured(): boolean {
    const keys = this.options.getKeys();
    return AI_PROVIDER_IDS.some((id) => hasKey(keys[id]));
  }

  /** One run = one user request. Later steps stay on the provider that last answered. */
  async startRun(task: AiTaskId): Promise<LlmRun> {
    const [config] = await Promise.all([this.options.getConfig(), this.health.refresh()]);
    const keys = this.options.getKeys();
    const primary = config.tasks[task].primary;
    const backup: AiProviderId = primary === 'grok' ? 'claude' : 'grok';
    const usable = (id: AiProviderId) => hasKey(keys[id]) && (id !== 'claude' || config.claudeEnabled);
    const chain = (config.failover ? [primary, backup] : [primary]).filter(usable);
    return new LlmRun(this, this.options, task, config, chain);
  }

  /** Single-shot text helper (chat answers, translation). */
  async completeText(
    task: AiTaskId,
    input: { system: string; user: string; maxTokens: number }
  ): Promise<LlmStepResult> {
    const run = await this.startRun(task);
    return run.step({
      messages: [
        { role: 'system', content: input.system },
        { role: 'user', content: input.user },
      ],
      maxTokens: input.maxTokens,
    });
  }

  async call(
    provider: AiProviderId,
    task: AiTaskId,
    config: AiProviderConfig,
    request: LlmRequest
  ): Promise<{ model: string; message: LlmReply }> {
    const t = config.tasks[task];
    const model =
      (provider === 'grok' ? t.grokModel : t.claudeModel) || AI_DEFAULT_MODELS[task][provider];
    const call = provider === 'grok' ? callGrok : callClaude;
    const message = await call(request, {
      apiKey: this.options.getKeys()[provider].trim(),
      model,
      timeoutMs: (t.timeoutSec || AI_DEFAULT_TIMEOUT_SEC[task]) * 1000,
      fetchImpl: this.options.fetchImpl,
    });
    return { model, message };
  }

  /** Owner "Test" button: calls one provider directly, even while it is paused. */
  async test(
    provider: AiProviderId,
    task: AiTaskId,
    config: AiProviderConfig
  ): Promise<{ ok: boolean; model?: string; kind?: AiFailureKind | 'not_configured'; latencyMs: number }> {
    const started = Date.now();
    if (!hasKey(this.options.getKeys()[provider])) {
      return { ok: false, kind: 'not_configured', latencyMs: 0 };
    }
    try {
      const { model } = await this.call(provider, task, config, {
        messages: [{ role: 'user', content: 'Reply with the single word OK.' }],
        maxTokens: 64,
      });
      this.health.recordSuccess(provider);
      return { ok: true, model, latencyMs: Date.now() - started };
    } catch (error) {
      const kind = error instanceof LlmError ? error.kind : 'unavailable';
      this.health.recordFailure(provider, kind);
      return { ok: false, kind, latencyMs: Date.now() - started };
    }
  }

  async status(): Promise<AiProviderStatus[]> {
    const [config] = await Promise.all([this.options.getConfig(), this.health.refresh(true)]);
    const keys = this.options.getKeys();
    return AI_PROVIDER_IDS.map((id) => {
      const h = this.health.get(id);
      const keySet = hasKey(keys[id]);
      const paused = this.health.isPaused(id);
      const state: AiProviderStatus['state'] = !keySet
        ? 'no_key'
        : id === 'claude' && !config.claudeEnabled
          ? 'off'
          : paused
            ? 'paused'
            : h.lastOkAtMs && h.lastOkAtMs >= (h.lastFailureAtMs ?? 0)
              ? 'ok'
              : 'unknown';
      return {
        id,
        keySet,
        state,
        reason: h.reason,
        pausedUntilMs: paused ? h.pausedUntilMs : undefined,
        lastOkAtMs: h.lastOkAtMs,
        lastFailureAtMs: h.lastFailureAtMs,
      };
    });
  }
}

export class LlmRun {
  private position = 0;
  private slotTaken = false;
  private readonly runtime: LlmRuntime;
  private readonly options: LlmRuntimeOptions;
  private readonly task: AiTaskId;
  private readonly config: AiProviderConfig;
  private readonly chain: AiProviderId[];

  constructor(
    runtime: LlmRuntime,
    options: LlmRuntimeOptions,
    task: AiTaskId,
    config: AiProviderConfig,
    chain: AiProviderId[]
  ) {
    this.runtime = runtime;
    this.options = options;
    this.task = task;
    this.config = config;
    this.chain = chain;
  }

  async step(request: LlmRequest): Promise<LlmStepResult> {
    const { health } = this.runtime;
    type Failure = { from: AiProviderId; kind: AiFailureKind; paused: boolean; error: string };
    let failed = null as Failure | null;
    let skipped = null as { kind: AiFailureKind; error: string } | null;

    while (this.position < this.chain.length) {
      const provider = this.chain[this.position];
      if (health.isPaused(provider)) {
        skipped ??= { kind: health.get(provider).reason ?? 'unavailable', error: `${provider} is paused` };
        this.position++;
        continue;
      }
      if (!(await this.mayUse(provider))) {
        skipped ??= { kind: 'rate_limit', error: 'Daily backup answer cap reached' };
        this.position++;
        continue;
      }
      try {
        const { model, message } = await this.runtime.call(provider, this.task, this.config, request);
        health.recordSuccess(provider);
        if (failed) this.reportSwitch(failed, provider);
        return { ok: true, provider, model, message };
      } catch (error) {
        const kind = error instanceof LlmError ? error.kind : 'unavailable';
        const paused = health.recordFailure(provider, kind);
        // Keep the first failure as the cause, but remember if any provider was paused.
        failed = failed
          ? { ...failed, paused: failed.paused || paused }
          : { from: provider, kind, paused, error: error instanceof Error ? error.message : kind };
        this.position++;
      }
    }

    if (failed) {
      this.reportSwitch(failed, null);
      return { ok: false, kind: failed.kind, error: failed.error };
    }
    if (skipped) return { ok: false, ...skipped };
    return { ok: false, kind: 'not_configured', error: 'No AI provider is configured' };
  }

  /** Visitor chat is public, so backup answers are capped per day to bound the cost. */
  private async mayUse(provider: AiProviderId): Promise<boolean> {
    if (this.task !== 'visitorChat' || provider === this.config.tasks[this.task].primary) return true;
    if (this.slotTaken || !this.options.takeBackupSlot) return true;
    this.slotTaken = await this.options.takeBackupSlot(this.config.backupDailyCap);
    return this.slotTaken;
  }

  private reportSwitch(
    failed: { from: AiProviderId; kind: AiFailureKind; paused: boolean },
    to: AiProviderId | null
  ): void {
    const record: AiSwitchRecord = {
      from: failed.from,
      to,
      reason: failed.kind,
      task: this.task,
      atMs: Date.now(),
    };
    this.runtime.health.recordSwitch(record);
    this.options.onSwitch?.(record, failed.paused);
  }
}
