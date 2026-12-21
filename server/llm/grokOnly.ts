import { defaultAiProviderConfig } from '../../src/utils/aiProviders.ts';
import { LlmRuntime } from './runtime.ts';

/** Standalone runtime with one Grok key and no failover, for callers that pass a key directly. */
export function grokOnlyRuntime(input: {
  apiKey?: string;
  model?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}): LlmRuntime {
  const config = defaultAiProviderConfig();
  config.failover = false;
  for (const task of Object.values(config.tasks)) {
    task.grokModel = input.model || '';
    task.timeoutSec = input.timeoutMs ? Math.min(60, Math.max(3, input.timeoutMs / 1000)) : 0;
  }
  return new LlmRuntime({
    getConfig: () => config,
    getKeys: () => ({ grok: input.apiKey || '', claude: '' }),
    fetchImpl: input.fetchImpl,
  });
}
