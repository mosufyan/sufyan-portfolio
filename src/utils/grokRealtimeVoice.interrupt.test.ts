import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { GrokRealtimeVoiceSession } from './grokRealtimeVoice';

/**
 * Barge-in regression: late assistant transcript / tool follow-up must not
 * continue after input_audio_buffer.speech_started (Owner Assistant + visitor S2S).
 */

class FakeWebSocket {
  static OPEN = 1;
  readyState = FakeWebSocket.OPEN;
  sent: string[] = [];
  listeners = new Map<string, Set<(ev: { data?: string }) => void>>();

  addEventListener(type: string, fn: (ev: { data?: string }) => void) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)!.add(fn);
  }

  send(data: string) {
    this.sent.push(data);
  }

  close() {
    this.readyState = 3;
  }

  emit(type: string, data?: string) {
    for (const fn of this.listeners.get(type) || []) fn({ data });
  }

  async emitMessage(data: string) {
    const fns = [...(this.listeners.get('message') || [])];
    await Promise.all(fns.map((fn) => Promise.resolve(fn({ data }))));
    // Allow nested async handleMessage work to settle.
    await Promise.resolve();
    await Promise.resolve();
  }
}

describe('GrokRealtimeVoiceSession barge-in', () => {
  const originalWebSocket = globalThis.WebSocket;
  const originalMedia = globalThis.navigator?.mediaDevices;
  let fakeWs: FakeWebSocket;

  beforeEach(() => {
    fakeWs = new FakeWebSocket();
    const WsCtor = vi.fn(function WebSocket() {
      return fakeWs;
    }) as unknown as typeof WebSocket;
    (WsCtor as unknown as { OPEN: number }).OPEN = FakeWebSocket.OPEN;
    vi.stubGlobal('WebSocket', WsCtor);
    vi.stubGlobal('AudioContext', vi.fn(function AudioContext() {
      return {
        sampleRate: 24000,
        currentTime: 0,
        createMediaStreamSource: () => ({ connect: vi.fn() }),
        createScriptProcessor: () => ({
          connect: vi.fn(),
          disconnect: vi.fn(),
          onaudioprocess: null as unknown,
        }),
        createGain: () => ({ gain: { value: 0 }, connect: vi.fn() }),
        createBuffer: () => ({ copyToChannel: vi.fn(), duration: 0.1 }),
        createBufferSource: () => ({
          connect: vi.fn(),
          start: vi.fn(),
          stop: vi.fn(),
          buffer: null,
          onended: null,
        }),
        destination: {},
        close: vi.fn(async () => undefined),
      };
    }));
    Object.defineProperty(globalThis.navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn(async () => ({
          getTracks: () => [{ stop: vi.fn() }],
        })),
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    if (originalWebSocket) vi.stubGlobal('WebSocket', originalWebSocket);
    if (originalMedia) {
      Object.defineProperty(globalThis.navigator, 'mediaDevices', {
        configurable: true,
        value: originalMedia,
      });
    }
  });

  it('cancels + truncates on speech_started and drops late assistant transcript', async () => {
    const transcripts: Array<{ role: string; text: string }> = [];
    const session = new GrokRealtimeVoiceSession(
      { token: 't', wsUrl: 'wss://example.test' },
      {
        onTranscript: (role, text) => transcripts.push({ role, text }),
      }
    );

    await session.start();
    fakeWs.emit('open');
    fakeWs.sent = [];

    const handle = (payload: object) =>
      (session as unknown as { handleMessage: (raw: string) => Promise<void> }).handleMessage(
        JSON.stringify(payload)
      );

    // Simulate assistant turn with an output item id.
    await handle({ type: 'response.created', response: { id: 'resp_1' } });
    await handle({
      type: 'response.output_item.added',
      item: { id: 'item_1', type: 'message', role: 'assistant' },
    });

    // Barge-in
    await handle({ type: 'input_audio_buffer.speech_started' });

    const types = fakeWs.sent.map((s) => JSON.parse(s).type);
    expect(types).toContain('response.cancel');
    expect(types).toContain('conversation.item.truncate');
    const truncate = fakeWs.sent
      .map((s) => JSON.parse(s))
      .find((m) => m.type === 'conversation.item.truncate');
    expect(truncate.item_id).toBe('item_1');

    // Late transcript from cancelled response must not surface in the UI.
    await handle({
      type: 'response.output_audio_transcript.done',
      response_id: 'resp_1',
      transcript: 'notes, edit CRM fields, draft replies…',
    });
    // Also drop events missing response_id while suppressed.
    await handle({
      type: 'response.output_audio_transcript.done',
      transcript: 'and take over queued chats…',
    });

    expect(transcripts.filter((t) => t.role === 'assistant')).toEqual([]);

    await session.stop();
  });

  it('does not response.create for owner tools completed after barge-in', async () => {
    let resolveTool: (value: string) => void = () => undefined;
    const toolPromise = new Promise<string>((resolve) => {
      resolveTool = resolve;
    });

    const session = new GrokRealtimeVoiceSession(
      { token: 't', wsUrl: 'wss://example.test' },
      {
        onOwnerAssistantTool: async () => toolPromise,
      }
    );

    await session.start();
    fakeWs.emit('open');
    fakeWs.sent = [];

    const toolDone = session['handleMessage'](
      JSON.stringify({
        type: 'response.function_call_arguments.done',
        response_id: 'resp_tool',
        name: 'settings.get',
        call_id: 'call_1',
        arguments: '{}',
      })
    );

    // Interrupt while the tool is still in flight (Owner Assistant path).
    fakeWs.emit('message', JSON.stringify({ type: 'input_audio_buffer.speech_started' }));
    resolveTool('{"ok":true}');
    await toolDone;

    const followUps = fakeWs.sent.map((s) => JSON.parse(s).type);
    expect(followUps).not.toContain('response.create');

    await session.stop();
  });
});
