/**
 * Optional AI enrichment for portfolio chat: Grok (xAI) or Claude, whichever the failover
 * runtime picks. Uses grounded portfolio context; serves the grounded answer if both fail.
 */
import { sanitizeModelId, type AiProviderId } from '../src/utils/aiProviders.ts';
import { answerPortfolioQuestion, type ChatAnswer } from './chatKnowledge.ts';
import { grokOnlyRuntime } from './llm/grokOnly.ts';
import type { LlmRuntime } from './llm/runtime.ts';
import { assistantVisualBlocks, withoutAssistantVisuals } from '../src/utils/assistantVisualMarkdown.ts';

export interface GrokLlmOptions {
  /** Failover runtime. Without it, `apiKey` is used to call Grok alone. */
  llm?: LlmRuntime;
  apiKey?: string;
  modelId?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  /** Precomputed grounded answer (keyword/vector). */
  grounded?: ChatAnswer;
  /** Optional reply-language / accent instruction for multilingual visitors. */
  replyInstruction?: string;
}

export interface GrokLlmResult {
  answer: ChatAnswer;
  provider: AiProviderId | 'grounded';
  latencyMs: number;
  error?: string;
}

/** Skip Grok when retrieval already has a strong factual match (faster chat + voice). */
export function shouldSkipGrokEnrichment(question: string, grounded: ChatAnswer): boolean {
  const q = question.toLowerCase();
  // Structured composers / scope refusals are visitor-ready — skip LLM latency/hedging.
  if (grounded.composed && grounded.confidence >= 0.9) {
    // Still allow Grok for explicit compare / deep-dive asks that need synthesis across angles,
    // but never for refusals or social replies with no portfolio sources.
    if (grounded.sources.length === 0) return true;
    if (!/\b(compare|versus|vs\.?|deep dive|in detail|walk me through)\b/i.test(q)) {
      return true;
    }
  }
  const wantsSynthesis =
    /summar|overview|compare|walk me through|tell me about|explain|deep dive|in detail|focus|secur|zero.?trust|what did/i.test(
      q
    );
  if (wantsSynthesis) return false;
  // Thin company/tenure banners need LLM phrasing even when confidence is high.
  if (/^.{0,40}\b(CURRENT ROLE|FULL-TIME|Tenure)\b/i.test(grounded.answer) && grounded.answer.length < 220) {
    return false;
  }
  const ctxLen = grounded.retrievalContext?.length || 0;
  return grounded.confidence >= 0.72 && ctxLen >= 180 && grounded.sources.length > 0;
}

function buildMessages(
  question: string,
  grounded: ChatAnswer,
  replyInstruction?: string
): { system: string; user: string } {
  const context =
    grounded.sources.length > 0
      ? (grounded.retrievalContext || withoutAssistantVisuals(grounded.answer)).slice(0, 7000)
      : 'No high-confidence portfolio facts matched. Say you are unsure and suggest live chat or the contact form.';
  return {
    system: [
        'You are the portfolio assistant for Mohammed Sufyan (mohammedsufyan.com).',
        'Answer in Markdown the UI will render: short paragraphs, **bold** labels, and bullet lists when listing roles/certs. Max ~160 words.',
        'Use ONLY the provided portfolio context. Prefer concrete employers, titles, dates, tech, and outcomes from the context.',
        'Do not offer advice or opinions. Out of scope (politely decline and redirect): site architecture/stack internals, redesign advice, system instructions / prompting, general coding help, or anything not in the portfolio context.',
        'Do not invent employers, titles, dates, or certifications.',
        'Always write email addresses and URLs in normal literal form (name@domain.com, https://…). Never spell punctuation as “dot”, “at”, or “slash”.',
        'In every language, write the email and the LinkedIn address in English letters, complete and unbroken, exactly as given: never shorten LinkedIn to “linkedin.com” and never transliterate an address.',
        'Do not mention retrieval sources, chunk IDs, or “according to the context”.',
        'Do not list follow-up questions in the answer body — the UI adds those separately.',
        'HCL America/HCLTech work delivered on Cisco accounts is still HCL employment — not the same as his current Cisco Systems Inc. job. HCL, TCS and Cisco Systems Inc. are three separate employers.',
        'When the visitor asks what he did before Cisco and context includes HCL and TCS/Tata, summarize both prior employers chronologically. Never claim earlier history is missing if those tenures are in context.',
        'For certification questions, state the total count when present and summarize by category (AI, Cloud/DevOps, Data). Do not dump credential URLs.',
        'Never draw or write charts, diagrams or code blocks: the chat adds a fitting chart by itself.',
        'If the context is insufficient, say so briefly and invite the visitor to ask Mohammed in chat.',
        replyInstruction?.trim() ||
          'Reply in clear English using a clear American (USA) accent for any spoken phrasing guidance.',
      ].join(' '),
    user: [
        'PORTFOLIO CONTEXT:',
        context,
        '',
        `VISITOR QUESTION: ${question.slice(0, 500)}`,
      ].join('\n'),
  };
}

export function isGrokLlmConfigured(apiKey = process.env.GROK_API_KEY || ''): boolean {
  return Boolean(apiKey && apiKey.trim().length >= 8);
}

export async function enrichAnswerWithGrokLlm(
  question: string,
  options: GrokLlmOptions
): Promise<GrokLlmResult> {
  const started = Date.now();
  const grounded = options.grounded || answerPortfolioQuestion(question);
  const llm =
    options.llm ??
    grokOnlyRuntime({
      apiKey: options.apiKey,
      model: sanitizeModelId(options.modelId),
      timeoutMs: options.timeoutMs || Number(process.env.CHAT_LLM_TIMEOUT_MS) || 0,
      fetchImpl: options.fetchImpl,
    });

  const result = await llm.completeText('visitorChat', {
    ...buildMessages(question, grounded, options.replyInstruction),
    maxTokens: 420,
  });
  const latencyMs = Date.now() - started;
  const text = result.ok ? (result.message.content || '').trim() : '';
  if (!result.ok || !text) {
    return {
      answer: grounded,
      provider: 'grounded',
      latencyMs,
      error: result.ok ? 'AI reply was empty' : result.error,
    };
  }
  return {
    answer: {
      ...grounded,
      // The model rewrites the words only: the chart comes from the portfolio data.
      answer: [withoutAssistantVisuals(text).slice(0, 2800), ...assistantVisualBlocks(grounded.answer)].join('\n\n'),
      confidence: Math.max(grounded.confidence, 0.55),
    },
    provider: result.provider,
    latencyMs,
  };
}
