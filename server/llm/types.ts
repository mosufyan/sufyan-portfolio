import type Anthropic from '@anthropic-ai/sdk';
import type { AiFailureKind, AiProviderId } from '../../src/utils/aiProviders.ts';

export interface LlmToolCall {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
}

/** Provider-neutral transcript (OpenAI shape, which Grok takes as is). */
export type LlmMessage =
  | { role: 'system'; content: string }
  | { role: 'user'; content: string }
  | {
      role: 'assistant';
      content: string | null;
      tool_calls?: LlmToolCall[];
      /**
       * Claude's own content blocks for this turn. Replayed unchanged to Claude, because its
       * thinking blocks must come back as they were sent; never sent to Grok.
       */
      claudeContent?: Anthropic.ContentBlock[];
    }
  | { role: 'tool'; tool_call_id: string; content: string };

export interface LlmTool {
  type: 'function';
  function: { name: string; description?: string; parameters: Record<string, unknown> };
}

export interface LlmRequest {
  messages: LlmMessage[];
  tools?: LlmTool[];
  /** Visible-answer budget. Claude gets extra room because its thinking counts too. */
  maxTokens: number;
}

export interface LlmCallOptions {
  apiKey: string;
  model: string;
  timeoutMs: number;
  fetchImpl?: typeof fetch;
}

export type LlmReply = Extract<LlmMessage, { role: 'assistant' }>;

export class LlmError extends Error {
  readonly provider: AiProviderId;
  readonly kind: AiFailureKind;
  constructor(provider: AiProviderId, kind: AiFailureKind, message: string) {
    super(message);
    this.name = 'LlmError';
    this.provider = provider;
    this.kind = kind;
  }
}
