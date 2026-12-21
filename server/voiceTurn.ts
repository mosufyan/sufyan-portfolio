/**
 * Push-to-talk voice turn orchestration:
 * STT (Grok) → portfolio RAG/Grok answer → optional TTS (Grok).
 */
import type { ChatAnswer } from './chatKnowledge.ts';
import { enrichAnswerWithGrokLlm, shouldSkipGrokEnrichment } from './grokLlm.ts';
import type { AiProviderId } from '../src/utils/aiProviders.ts';
import type { LlmRuntime } from './llm/runtime.ts';
import { answerPortfolioQuestionSmart } from './portfolioVector.ts';
import {
  isVoiceSttConfigured,
  resolveGrokApiKey,
  transcribeAudioWithGrok,
  type VoiceSttOptions,
} from './voiceStt.ts';
import {
  isVoiceTtsConfigured,
  synthesizeSpeechWithGrok,
  type VoiceTtsOptions,
} from './voiceTts.ts';
import {
  hasAssistantVisualFences,
  stripAssistantVisualFences,
} from '../src/utils/assistantVisualMarkdown.ts';

/**
 * Prefer shorter spoken replies — but never collapse whitespace inside
 * ```chart``` / ```mermaid``` fences (captions UI needs those intact).
 */
function makeVoiceFriendlyAnswer(answer: ChatAnswer): ChatAnswer {
  if (hasAssistantVisualFences(answer.answer)) {
    return answer;
  }
  const text = answer.answer.replace(/\s+/g, ' ').trim();
  if (text.length <= 420) return answer;
  const sentences = text.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [text];
  let out = '';
  for (const sentence of sentences) {
    const next = `${out}${sentence}`.trim();
    if (out && next.length > 420) break;
    out = next;
    if (out.length >= 320) break;
  }
  if (!out) out = `${text.slice(0, 419).trimEnd()}…`;
  return { ...answer, answer: out };
}

/** TTS-only text: strip visual fences then shorten. */
export function spokenTextForVisitorVoiceAnswer(answerText: string): string {
  const normalized = stripAssistantVisualFences(answerText).replace(/\s+/g, ' ').trim();
  if (normalized.length <= 420) return normalized;
  const sentences = normalized.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [normalized];
  let out = '';
  for (const sentence of sentences) {
    const next = `${out}${sentence}`.trim();
    if (out && next.length > 420) break;
    out = next;
    if (out.length >= 320) break;
  }
  if (!out) out = `${normalized.slice(0, 419).trimEnd()}…`;
  return out;
}

export interface VoiceTurnAnswerOptions {
  question: string;
  enableLlm: boolean;
  /** Failover runtime for the written answer (speech itself is Grok only). */
  llm?: LlmRuntime;
  grokApiKey: string;
  chatLlmModel?: string;
  offerLiveAgent: boolean;
  /** Force LLM rewrite for non-English locales when Grok is configured. */
  preferLlm?: boolean;
  replyInstruction?: string;
}

export interface VoiceTurnAnswerResult {
  answer: ChatAnswer;
  provider: AiProviderId | 'grounded';
  llmUsed: boolean;
}

export interface VoiceTurnFullOptions {
  audio: Buffer;
  mimeType: string;
  filename?: string;
  enableLlm: boolean;
  llm?: LlmRuntime;
  grokApiKey: string;
  chatLlmModel?: string;
  offerLiveAgent: boolean;
  enableCloudTts: boolean;
  preferLlm?: boolean;
  replyInstruction?: string;
  stt?: VoiceSttOptions;
  tts?: VoiceTtsOptions;
}

export interface VoiceTurnFullResult {
  ok: boolean;
  transcript?: string;
  answer?: ChatAnswer;
  provider?: AiProviderId | 'grounded';
  llmUsed?: boolean;
  audioBase64?: string;
  audioMimeType?: string;
  ttsProvider?: 'grok' | 'none';
  error?: string;
  sttLatencyMs?: number;
  ttsLatencyMs?: number;
}

export async function answerVoiceQuestion(
  options: VoiceTurnAnswerOptions
): Promise<VoiceTurnAnswerResult> {
  const question = options.question.trim();
  let answer = await answerPortfolioQuestionSmart(
    question,
    options.enableLlm ? options.llm : undefined
  );
  let provider: AiProviderId | 'grounded' = 'grounded';
  let llmUsed = false;

  // Same skip rules as text chat — avoid slow/hedging Grok when grounding is already strong.
  // Non-English locales prefer LLM rewrite so replies match the visitor language.
  const shouldEnrich =
    options.enableLlm &&
    (options.llm ? options.llm.isConfigured() : Boolean(options.grokApiKey.trim())) &&
    (options.preferLlm || !shouldSkipGrokEnrichment(question, answer));
  if (shouldEnrich) {
    const enriched = await enrichAnswerWithGrokLlm(question, {
      llm: options.llm,
      apiKey: options.grokApiKey,
      modelId: options.chatLlmModel,
      grounded: answer,
      replyInstruction: options.replyInstruction,
    });
    answer = {
      ...enriched.answer,
      followUps: enriched.answer.followUps?.length
        ? enriched.answer.followUps
        : answer.followUps,
      retrieval: answer.retrieval,
      retrievalContext: answer.retrievalContext,
    };
    provider = enriched.provider;
    llmUsed = enriched.provider !== 'grounded';
  }

  if (!options.offerLiveAgent) {
    answer = { ...answer, offerLiveAgent: false };
  }

  answer = makeVoiceFriendlyAnswer(answer);
  return { answer, provider, llmUsed };
}

export async function runVoiceTurn(
  options: VoiceTurnFullOptions
): Promise<VoiceTurnFullResult> {
  if (!isVoiceSttConfigured(options.stt?.apiKey ?? resolveGrokApiKey())) {
    return { ok: false, error: 'Voice agent speech recognition is not configured.' };
  }

  const stt = await transcribeAudioWithGrok(options.audio, {
    ...options.stt,
    mimeType: options.mimeType,
    filename: options.filename,
  });
  if (!stt.ok || !stt.transcript) {
    return {
      ok: false,
      error: stt.error || 'Unable to transcribe audio.',
      sttLatencyMs: stt.latencyMs,
    };
  }

  const transcript = stt.transcript.trim();
  if (transcript.length < 3) {
    return {
      ok: false,
      transcript,
      error: 'Please speak a longer question (at least a few words).',
      sttLatencyMs: stt.latencyMs,
    };
  }

  const answered = await answerVoiceQuestion({
    question: transcript,
    enableLlm: options.enableLlm,
    llm: options.llm,
    grokApiKey: options.grokApiKey,
    chatLlmModel: options.chatLlmModel,
    offerLiveAgent: options.offerLiveAgent,
    preferLlm: options.preferLlm,
    replyInstruction: options.replyInstruction,
  });

  let audioBase64: string | undefined;
  let audioMimeType: string | undefined;
  let ttsProvider: 'grok' | 'none' = 'none';
  let ttsLatencyMs: number | undefined;

  if (
    options.enableCloudTts &&
    isVoiceTtsConfigured(options.tts?.apiKey ?? resolveGrokApiKey())
  ) {
    // If a non-English locale preferred translation but the answer stayed grounded
    // English (LLM off / quota / failure), speak with English TTS to avoid garble.
    const ttsOptions =
      options.preferLlm && !answered.llmUsed
        ? { ...options.tts, language: 'en' }
        : options.tts;
    const tts = await synthesizeSpeechWithGrok(
      spokenTextForVisitorVoiceAnswer(answered.answer.answer),
      ttsOptions
    );
    ttsLatencyMs = tts.latencyMs;
    if (tts.ok && tts.audioBase64) {
      audioBase64 = tts.audioBase64;
      audioMimeType = tts.mimeType || 'audio/mpeg';
      ttsProvider = 'grok';
    }
  }

  return {
    ok: true,
    transcript,
    answer: answered.answer,
    provider: answered.provider,
    llmUsed: answered.llmUsed,
    audioBase64,
    audioMimeType,
    ttsProvider,
    sttLatencyMs: stt.latencyMs,
    ttsLatencyMs,
  };
}
