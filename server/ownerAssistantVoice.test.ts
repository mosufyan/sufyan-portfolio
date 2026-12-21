import { describe, expect, it, vi, beforeEach } from 'vitest';
import type { OwnerAssistantAskResult } from './ownerAssistantLlm.ts';

const mockRunOwnerAssistantAsk = vi.fn(
  async (): Promise<OwnerAssistantAskResult> => ({
    reply: 'Portfolio chat is enabled.',
    provider: 'grok',
  })
);

vi.mock('./ownerAssistantLlm.ts', () => ({
  runOwnerAssistantAsk: ((...args: unknown[]) =>
    mockRunOwnerAssistantAsk(...(args as Parameters<typeof mockRunOwnerAssistantAsk>))) as typeof mockRunOwnerAssistantAsk,
}));

vi.mock('./voiceStt.ts', () => ({
  isVoiceSttConfigured: vi.fn(() => true),
  resolveGrokApiKey: vi.fn(() => 'grok_api_key_ok'),
  transcribeAudioWithGrok: vi.fn(async () => ({
    ok: true,
    transcript: 'Turn off portfolio chat.',
    latencyMs: 5,
  })),
}));

const mockSynthesizeSpeechWithGrok = vi.fn(async (_text: string) => ({
  ok: true as const,
  audioBase64: Buffer.from('audio').toString('base64'),
  mimeType: 'audio/mpeg',
  latencyMs: 8,
}));

vi.mock('./voiceTts.ts', () => ({
  isVoiceTtsConfigured: vi.fn(() => true),
  synthesizeSpeechWithGrok: ((...args: unknown[]) =>
    mockSynthesizeSpeechWithGrok(...(args as [string]))) as typeof mockSynthesizeSpeechWithGrok,
}));

import { transcribeAudioWithGrok } from './voiceStt.ts';
import {
  buildOwnerAssistantVoiceInstructions,
  buildOwnerAssistantVoiceTools,
  executeOwnerAssistantRealtimeToolCall,
  mintOwnerAssistantRealtimeClientSecret,
  runOwnerAssistantTurn,
} from './ownerAssistantVoice.ts';
import { __resetPendingActionsForTests } from './ownerAssistantPending.ts';
import { primaryOwnerAssistantToolContext } from './ownerAssistantTestContext.ts';

describe('ownerAssistantVoice', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRunOwnerAssistantAsk.mockResolvedValue({
      reply: 'Portfolio chat is enabled.',
      provider: 'grok',
    });
  });

  it('feeds STT transcript into owner ask and returns reply without mutating', async () => {
    const result = await runOwnerAssistantTurn({
      audio: Buffer.from('fake'),
      mimeType: 'audio/webm',
      enableCloudTts: false,
      apiKey: 'test-key',
      toolContext: primaryOwnerAssistantToolContext(),
    });

    expect(result.ok).toBe(true);
    expect(transcribeAudioWithGrok).toHaveBeenCalled();
    expect(mockRunOwnerAssistantAsk).toHaveBeenCalledWith(
      'Turn off portfolio chat.',
      expect.objectContaining({ apiKey: 'test-key' })
    );
    expect(result.transcript).toMatch(/portfolio chat/i);
    expect(result.reply).toMatch(/enabled/i);
    expect(result.pendingAction).toBeUndefined();
  });

  it('passes locale STT language and reply instruction for non-English locales', async () => {
    await runOwnerAssistantTurn({
      audio: Buffer.from('fake'),
      mimeType: 'audio/webm',
      enableCloudTts: false,
      apiKey: 'test-key',
      localeId: 'hi-IN',
      toolContext: primaryOwnerAssistantToolContext(),
    });

    expect(transcribeAudioWithGrok).toHaveBeenCalledWith(
      expect.any(Buffer),
      expect.objectContaining({ language: 'hi' })
    );
    expect(mockRunOwnerAssistantAsk).toHaveBeenCalledWith(
      'Turn off portfolio chat.',
      expect.objectContaining({
        replyLocaleInstruction: expect.stringMatching(/Hindi/i),
      })
    );
  });

  it('includes locale reply instruction in realtime voice instructions', () => {
    expect(buildOwnerAssistantVoiceInstructions('te-IN')).toMatch(/Telugu/i);
  });

  it('speaks a short diagram intro instead of narrating chart fences', async () => {
    const { spokenTextForOwnerAssistantTurn } = await import('./ownerAssistantVoice.ts');
    const reply = [
      'Inquiries rose sharply this week.',
      '```chart',
      '{"type":"bars","items":[{"label":"Inquiries","value":12}]}',
      '```',
    ].join('\n');
    const spoken = spokenTextForOwnerAssistantTurn(reply);
    expect(spoken).toMatch(/diagram for you to analyze/i);
    expect(spoken).not.toMatch(/Inquiries rose/i);
    expect(spoken).not.toMatch(/```/);
  });

  it('may return pendingAction for writes; TTS speaks reply and pending summary only', async () => {
    mockRunOwnerAssistantAsk.mockResolvedValueOnce({
      reply: 'I drafted a settings change. Confirm in the panel.',
      provider: 'grok',
      pendingAction: {
        actionId: 'oa_test',
        area: 'settings',
        op: 'settings.patch',
        summary: 'Disable portfolio chat',
        before: { enablePortfolioChat: true },
        after: { enablePortfolioChat: false },
        risk: 'medium' as const,
        expiresAtMs: Date.now() + 60_000,
        actorUid: 'owner-uid',
      },
    });

    const result = await runOwnerAssistantTurn({
      audio: Buffer.from('fake'),
      mimeType: 'audio/webm',
      enableCloudTts: true,
      apiKey: 'test-key',
      toolContext: primaryOwnerAssistantToolContext(),
    });

    expect(result.ok).toBe(true);
    expect(result.pendingAction?.actionId).toBe('oa_test');
    expect(mockSynthesizeSpeechWithGrok).toHaveBeenCalledOnce();
    const spoken = mockSynthesizeSpeechWithGrok.mock.calls[0]?.[0];
    expect(spoken).toMatch(/Disable portfolio chat/i);
    expect(spoken).toMatch(/Confirm in the Owner Assistant panel/i);
    expect(result.audioBase64).toBeTruthy();
  });
});

describe('ownerAssistant live S2S', () => {
  beforeEach(() => {
    __resetPendingActionsForTests();
  });

  it('builds owner realtime instructions without portfolio_answer or spoken confirm', () => {
    const instructions = buildOwnerAssistantVoiceInstructions();
    expect(instructions).toMatch(/Owner Console/i);
    expect(instructions).toMatch(/portfolio\.facts/i);
    expect(instructions).not.toMatch(/architecture\.overview/i);
    expect(instructions).toMatch(/visitor-facing portfolio_answer/i);
    expect(instructions).toMatch(/Confirm button|taps Confirm/i);
    expect(instructions).toMatch(/never treat spoken words.*confirm/i);
    expect(instructions).toMatch(/do not perform a verbal confirmation ritual/i);
  });

  it('builds owner assistant tool definitions for realtime (not visitor portfolio)', () => {
    const tools = buildOwnerAssistantVoiceTools();
    expect(tools.length).toBeGreaterThan(2);
    expect(tools.map((t) => t.name)).toContain('settings.get');
    expect(tools.map((t) => t.name)).toContain('profile.get');
    expect(tools.map((t) => t.name)).toContain('portfolio.facts');
    expect(tools.map((t) => t.name)).not.toContain('architecture.overview');
    expect(tools.map((t) => t.name)).not.toContain('portfolio_answer');
  });

  it('mints realtime session with owner instructions and tools', async () => {
    const fetchImpl = vi.fn(async () =>
      new Response(JSON.stringify({ value: 'owner-rt-token', expires_at: 1_700_000_001 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    const result = await mintOwnerAssistantRealtimeClientSecret({
      apiKey: 'grok_api_key_ok',
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(result.ok).toBe(true);
    expect(result.instructions).toMatch(/Owner Console/i);
    expect(result.instructions).toMatch(/portfolio\.facts/i);
    expect(result.instructions).toMatch(/visitor-facing portfolio_answer/i);
    expect(result.tools?.[0]).toMatchObject({ name: 'settings.get' });
  });

  it('write tool via realtime proxy creates pendingAction without applying', async () => {
    const ctx = primaryOwnerAssistantToolContext();
    const { pendingAction, output } = await executeOwnerAssistantRealtimeToolCall(
      'settings.patch',
      { patch: { enablePortfolioChat: false } },
      ctx
    );
    expect(pendingAction?.actionId).toMatch(/^oa_/);
    expect(pendingAction?.op).toBe('settings.patch');
    expect(ctx.applySettingsPatch).not.toHaveBeenCalled();
    expect(output).toMatch(/pendingAction/i);
    expect(output).toMatch(/not via voice/i);
  });
});