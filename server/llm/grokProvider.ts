import type { AiFailureKind } from '../../src/utils/aiProviders.ts';
import { LlmError, type LlmCallOptions, type LlmReply, type LlmRequest } from './types.ts';

const DEFAULT_BASE = 'https://api.x.ai/v1';

/**
 * xAI reports an empty balance as 402 or 403, or as 429 for a spending cap, and a bad key as 400.
 * Its error `code` is not a documented stable list, so the body text is checked as well.
 */
export function classifyGrokFailure(status: number, body: string): AiFailureKind {
  const outOfCredits = /spending[- ]?limit|out of credits|run out of credits|credit balance|insufficient (credits|quota|balance)/i;
  if (status === 402) return 'credits';
  if ((status === 403 || status === 429) && outOfCredits.test(body)) return 'credits';
  if (status === 401 || status === 403) return 'auth';
  if (status === 400 && /incorrect api key|invalid api key/i.test(body)) return 'auth';
  if (status === 404) return 'bad_model';
  if (status === 408) return 'timeout';
  if (status === 429) return 'rate_limit';
  if (status >= 500) return 'unavailable';
  return 'bad_request';
}

export async function callGrok(request: LlmRequest, options: LlmCallOptions): Promise<LlmReply> {
  const fetchImpl = options.fetchImpl || fetch;
  const base = (process.env.GROK_API_BASE_URL || DEFAULT_BASE).replace(/\/$/, '');
  const controller = new AbortController();
  // Covers the body read too, not only the response headers.
  const timer = setTimeout(() => controller.abort(), options.timeoutMs);
  try {
    const res = await fetchImpl(`${base}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${options.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: options.model,
        messages: request.messages.map((m) => {
          if (m.role !== 'assistant') return m;
          const { claudeContent: _claudeOnly, ...rest } = m;
          return rest;
        }),
        ...(request.tools?.length ? { tools: request.tools, tool_choice: 'auto' } : {}),
        temperature: 0.2,
        max_tokens: request.maxTokens,
        stream: false,
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new LlmError(
        'grok',
        classifyGrokFailure(res.status, body),
        `Grok API ${res.status}: ${body.slice(0, 180)}`
      );
    }
    const json = (await res.json()) as { choices?: Array<{ message?: LlmReply }> };
    const message = json.choices?.[0]?.message;
    const content = (message?.content || '').trim();
    const toolCalls = message?.tool_calls?.length ? message.tool_calls : undefined;
    if (!content && !toolCalls) throw new LlmError('grok', 'empty', 'Grok returned empty content');
    return { role: 'assistant', content: content || null, tool_calls: toolCalls };
  } catch (error) {
    if (error instanceof LlmError) throw error;
    if (controller.signal.aborted) throw new LlmError('grok', 'timeout', 'Grok timed out');
    throw new LlmError('grok', 'unavailable', error instanceof Error ? error.message : 'Grok failed');
  } finally {
    clearTimeout(timer);
  }
}
