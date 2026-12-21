import Anthropic from '@anthropic-ai/sdk';
import type { AiFailureKind } from '../../src/utils/aiProviders.ts';
import { LlmError, type LlmCallOptions, type LlmMessage, type LlmReply, type LlmRequest, type LlmTool } from './types.ts';

/** Claude tool names allow only letters, digits, _ and -; ours use dots ("settings.get"). */
const toClaudeName = (name: string) => name.replace(/[^a-zA-Z0-9_-]/g, '__');
/** Tool-call ids written by Grok have to fit the same character set. */
const toClaudeId = (id: string) => id.replace(/[^a-zA-Z0-9_-]/g, '_') || 'call';

export function toClaudeTools(tools: LlmTool[]): Anthropic.Tool[] {
  return tools.map((t) => ({
    name: toClaudeName(t.function.name),
    description: t.function.description,
    input_schema: t.function.parameters as Anthropic.Tool.InputSchema,
  }));
}

function parseArgs(raw: string): Record<string, unknown> {
  try {
    const value = JSON.parse(raw || '{}') as unknown;
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

/** Neutral transcript → Claude `system` + `messages`. Works mid-task on turns Grok wrote. */
export function toClaudeMessages(messages: LlmMessage[]): {
  system: string;
  messages: Anthropic.MessageParam[];
} {
  const system: string[] = [];
  const out: Anthropic.MessageParam[] = [];
  for (const m of messages) {
    if (m.role === 'system') {
      system.push(m.content);
    } else if (m.role === 'user') {
      out.push({ role: 'user', content: m.content });
    } else if (m.role === 'tool') {
      const block: Anthropic.ToolResultBlockParam = {
        type: 'tool_result',
        tool_use_id: toClaudeId(m.tool_call_id),
        content: m.content,
      };
      // All results of one assistant turn belong in a single user message.
      const last = out.at(-1);
      if (last?.role === 'user' && Array.isArray(last.content)) last.content.push(block);
      else out.push({ role: 'user', content: [block] });
    } else if (m.claudeContent) {
      out.push({ role: 'assistant', content: m.claudeContent });
    } else {
      const blocks: Anthropic.ContentBlockParam[] = [];
      if (m.content?.trim()) blocks.push({ type: 'text', text: m.content });
      for (const call of m.tool_calls || []) {
        blocks.push({
          type: 'tool_use',
          id: toClaudeId(call.id),
          name: toClaudeName(call.function.name),
          input: parseArgs(call.function.arguments),
        });
      }
      if (blocks.length) out.push({ role: 'assistant', content: blocks });
    }
  }
  // Clipped history can open with an assistant turn; Claude needs a user turn first.
  if (out[0]?.role === 'assistant') {
    out.unshift({ role: 'user', content: 'Continue our earlier conversation.' });
  }
  return { system: system.join('\n\n'), messages: out };
}

function errorCode(error: InstanceType<typeof Anthropic.APIError>): string {
  const body = error.error as { error?: { details?: { error_code?: unknown } } } | undefined;
  const code = body?.error?.details?.error_code;
  return typeof code === 'string' ? code : '';
}

export function classifyClaudeFailure(error: unknown): AiFailureKind {
  if (error instanceof Anthropic.APIConnectionTimeoutError) return 'timeout';
  if (error instanceof Anthropic.APIConnectionError) return 'unavailable';
  if (!(error instanceof Anthropic.APIError)) return 'unavailable';
  const status = error.status ?? 0;
  if (status === 402 || error.type === 'billing_error') return 'credits';
  // A monthly spend cap also arrives as 429, but waiting a minute will not clear it.
  if (status === 429) {
    return errorCode(error) === 'enforced_spend_limit_reached' ? 'credits' : 'rate_limit';
  }
  if (status === 401 || status === 403) return 'auth';
  if (status === 404) return 'bad_model';
  if (status === 408 || status === 504) return 'timeout';
  if (status >= 500) return 'unavailable';
  // Low balance has also been reported as a plain 400 with no code to branch on.
  if (status === 400 && /credit balance/i.test(error.message)) return 'credits';
  return 'bad_request';
}

/** `effort` is rejected by the 4.5-and-earlier models an owner could still type in. */
const supportsEffort = (model: string) =>
  !/claude-(3|haiku-4|sonnet-4-5|sonnet-4-0|opus-4-[01])/.test(model);

export async function callClaude(request: LlmRequest, options: LlmCallOptions): Promise<LlmReply> {
  const client = new Anthropic({
    apiKey: options.apiKey,
    timeout: options.timeoutMs,
    // The failover layer moves on to the other provider instead of retrying here.
    maxRetries: 0,
    ...(options.fetchImpl ? { fetch: options.fetchImpl } : {}),
  });
  const tools = request.tools || [];
  const nameMap = new Map(tools.map((t) => [toClaudeName(t.function.name), t.function.name]));
  const { system, messages } = toClaudeMessages(request.messages);

  let response: Anthropic.Message;
  try {
    response = await client.messages.create({
      model: options.model,
      max_tokens: Math.max(4000, request.maxTokens * 4),
      ...(system ? { system } : {}),
      messages,
      ...(tools.length
        ? { tools: toClaudeTools(tools), cache_control: { type: 'ephemeral' as const } }
        : {}),
      ...(supportsEffort(options.model)
        ? { output_config: { effort: tools.length ? ('medium' as const) : ('low' as const) } }
        : {}),
    });
  } catch (error) {
    const status = error instanceof Anthropic.APIError && error.status ? ` ${error.status}` : '';
    const detail = error instanceof Error ? error.message : 'failed';
    throw new LlmError('claude', classifyClaudeFailure(error), `Claude API${status}: ${detail.slice(0, 180)}`);
  }

  if (response.stop_reason === 'refusal') {
    throw new LlmError('claude', 'refusal', 'Claude declined to answer');
  }
  const text = response.content
    .flatMap((b) => (b.type === 'text' ? [b.text] : []))
    .join('\n')
    .trim();
  const toolUses = response.content.filter((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use');
  // A cut-off reply can hold half-written tool arguments: never run those.
  if (response.stop_reason === 'max_tokens' && toolUses.length) {
    throw new LlmError('claude', 'empty', 'Claude reply was cut off during a tool call');
  }
  if (!text && !toolUses.length) throw new LlmError('claude', 'empty', 'Claude returned empty content');
  return {
    role: 'assistant',
    content: text || null,
    tool_calls: toolUses.length
      ? toolUses.map((b) => ({
          id: b.id,
          type: 'function' as const,
          function: { name: nameMap.get(b.name) ?? b.name, arguments: JSON.stringify(b.input ?? {}) },
        }))
      : undefined,
    claudeContent: response.content,
  };
}
