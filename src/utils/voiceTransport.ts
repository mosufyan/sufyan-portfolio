/**
 * Voice agent transport abstraction.
 * v1: HTTP push-to-talk (`HttpTurnTransport`).
 * v2 (future): StreamingTransport over WebSocket/WebRTC without rewriting ChatWidget.
 */

export interface VoiceTurnRequest {
  audio: Blob;
  sessionId?: string;
  receipt?: string;
  visitorId?: string;
  locale?: string;
  /** Owner console: earlier turns of the conversation. */
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  /** Owner console / authenticated PTT (e.g. Firebase Bearer). */
  authHeaders?: () => Promise<HeadersInit>;
}

export interface VoiceTurnResponse {
  ok: boolean;
  status?: number;
  transcript?: string;
  answer?: string;
  sources?: string[];
  followUps?: string[];
  suggestions?: string[];
  provider?: 'grok' | 'grounded' | string;
  ttsProvider?: 'grok' | 'elevenlabs' | 'none' | string;
  audioBase64?: string;
  audioMimeType?: string;
  ownerOnline?: boolean;
  error?: string;
  code?: string;
  remaining?: { questions?: number; llm?: number; voice?: number };
  reply?: string;
  pendingAction?: unknown;
}

export interface VoiceTransport {
  readonly kind: 'http-turn' | 'streaming';
  submitUtterance(request: VoiceTurnRequest): Promise<VoiceTurnResponse>;
}

function headersForReceipt(receipt?: string): HeadersInit {
  return receipt ? { 'X-Chat-Receipt': receipt } : {};
}

/** v1 push-to-talk transport — POST multipart to /api/chat/voice/turn */
export class HttpTurnTransport implements VoiceTransport {
  readonly kind = 'http-turn' as const;

  constructor(
    private readonly endpoint = '/api/chat/voice/turn',
    private readonly defaultAuthHeaders?: () => Promise<HeadersInit>
  ) {}

  async submitUtterance(request: VoiceTurnRequest): Promise<VoiceTurnResponse> {
    const form = new FormData();
    const ext = request.audio.type.includes('ogg')
      ? 'ogg'
      : request.audio.type.includes('wav')
        ? 'wav'
        : 'webm';
    form.append('audio', request.audio, `utterance.${ext}`);
    if (request.sessionId) form.append('sessionId', request.sessionId);
    if (request.receipt) form.append('receipt', request.receipt);
    if (request.visitorId) form.append('visitorId', request.visitorId);
    if (request.locale) form.append('locale', request.locale);
    if (request.history?.length) form.append('history', JSON.stringify(request.history));

    const authHeaders = request.authHeaders
      ? await request.authHeaders()
      : this.defaultAuthHeaders
        ? await this.defaultAuthHeaders()
        : {};
    const res = await fetch(this.endpoint, {
      method: 'POST',
      credentials: 'include',
      headers: { ...headersForReceipt(request.receipt), ...authHeaders },
      body: form,
    });
    const data = (await res.json().catch(() => ({}))) as VoiceTurnResponse;
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        error: data.error || `Voice turn failed (${res.status}).`,
        code: data.code,
        transcript: data.transcript,
      };
    }
    const answer = data.answer ?? data.reply;
    return { ...data, ok: true, status: res.status, answer };
  }
}

/** Factory kept narrow so a future StreamingTransport can plug in here. */
export function createVoiceTransport(
  kind: 'http-turn' = 'http-turn',
  endpoint?: string,
  defaultAuthHeaders?: () => Promise<HeadersInit>
): VoiceTransport {
  if (kind === 'http-turn') return new HttpTurnTransport(endpoint, defaultAuthHeaders);
  return new HttpTurnTransport(endpoint, defaultAuthHeaders);
}
