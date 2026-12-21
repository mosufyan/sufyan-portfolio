import { describe, expect, it, vi } from 'vitest';
import { defaultAiProviderConfig, type AiProviderConfig } from '../../src/utils/aiProviders';
import { toClaudeMessages } from './claudeProvider';
import { HARD_PAUSE_MS, ProviderHealth } from './health';
import { LlmRuntime, type LlmRuntimeOptions } from './runtime';
import type { LlmTool } from './types';

type Reply = { status?: number; body?: unknown; throws?: Error };

const grokOk = (text = 'from grok'): Reply => ({ body: { choices: [{ message: { content: text } }] } });
const claudeOk = (content: unknown[] = [{ type: 'text', text: 'from claude' }], stop = 'end_turn'): Reply => ({
  body: {
    id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-haiku-5-5',
    content, stop_reason: stop, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 },
  },
});
const grokNoCredits: Reply = { status: 402, body: { code: 'personal-team-blocked:spending-limit', error: 'x' } };
const claudeError = (status: number, type: string, details?: object): Reply => ({
  status,
  body: { type: 'error', error: { type, message: 'nope', ...(details ? { details } : {}) } },
});

function setup(
  replies: { grok?: Reply[]; claude?: Reply[] },
  opts: Partial<LlmRuntimeOptions> & { config?: (c: AiProviderConfig) => void; keys?: { grok: string; claude: string } } = {}
) {
  const calls: Array<{ to: 'grok' | 'claude'; body: any; headers: Headers }> = [];
  const queue = { grok: [...(replies.grok ?? [])], claude: [...(replies.claude ?? [])] };
  const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    const to = url.includes('anthropic') ? 'claude' : 'grok';
    calls.push({ to, body: JSON.parse(String(init?.body)), headers: new Headers(init?.headers) });
    const next = queue[to].length > 1 ? queue[to].shift()! : queue[to][0];
    if (!next) throw new Error(`unexpected call to ${to}`);
    if (next.throws) throw next.throws;
    return new Response(JSON.stringify(next.body ?? {}), {
      status: next.status ?? 200,
      headers: { 'content-type': 'application/json' },
    });
  }) as unknown as typeof fetch;
  const config = defaultAiProviderConfig();
  opts.config?.(config);
  const onSwitch = vi.fn();
  const llm = new LlmRuntime({
    getConfig: () => config,
    getKeys: () => opts.keys ?? { grok: 'grok-test-key', claude: 'claude-test-key' },
    fetchImpl,
    onSwitch,
    ...opts,
  });
  const ask = () => llm.completeText('visitorChat', { system: 's', user: 'u', maxTokens: 420 });
  return { llm, ask, calls, config, onSwitch };
}

describe('AI provider failover', () => {
  it('uses Grok alone while it works', async () => {
    const { ask, calls, onSwitch } = setup({ grok: [grokOk()] });
    expect(await ask()).toMatchObject({ ok: true, provider: 'grok', model: 'grok-4.3' });
    expect(calls.map((c) => c.to)).toEqual(['grok']);
    expect(onSwitch).not.toHaveBeenCalled();
  });

  it('switches to Claude when Grok is out of credits, then skips Grok', async () => {
    const { ask, calls, onSwitch, llm } = setup({ grok: [grokNoCredits], claude: [claudeOk()] });
    expect(await ask()).toMatchObject({ ok: true, provider: 'claude', model: 'claude-haiku-5-5' });
    expect(onSwitch).toHaveBeenCalledWith(
      expect.objectContaining({ from: 'grok', to: 'claude', reason: 'credits', task: 'visitorChat' }),
      true
    );
    await ask();
    expect(calls.map((c) => c.to)).toEqual(['grok', 'claude', 'claude']);
    expect(onSwitch).toHaveBeenCalledTimes(1);
    expect((await llm.status())[0]).toMatchObject({ id: 'grok', state: 'paused', reason: 'credits' });
  });

  it.each([
    ['an empty balance', claudeError(402, 'billing_error')],
    ['a spend cap', claudeError(429, 'rate_limit_error', { error_code: 'enforced_spend_limit_reached' })],
  ])('works the other way round: Claude with %s falls back to Grok', async (_name, reply) => {
    const { ask, llm } = setup(
      { grok: [grokOk()], claude: [reply] },
      { config: (c) => void (c.tasks.visitorChat.primary = 'claude') }
    );
    expect(await ask()).toMatchObject({ ok: true, provider: 'grok' });
    expect((await llm.status())[1]).toMatchObject({ id: 'claude', state: 'paused', reason: 'credits' });
  });

  it('retries a provider after its pause ends', async () => {
    let now = 1_000_000;
    const health = new ProviderHealth(undefined, () => now);
    const { ask } = setup({ grok: [grokNoCredits, grokOk()], claude: [claudeOk()] }, { health });
    expect(await ask()).toMatchObject({ provider: 'claude' });
    now += HARD_PAUSE_MS + 1;
    expect(await ask()).toMatchObject({ provider: 'grok' });
    expect(health.isPaused('grok')).toBe(false);
  });

  it('pauses for rate limits and outages only after repeated failures', async () => {
    const { ask, llm } = setup({ grok: [{ status: 503, body: {} }], claude: [claudeOk()] });
    await ask();
    await ask();
    expect(llm.health.isPaused('grok')).toBe(false);
    await ask();
    expect(llm.health.isPaused('grok')).toBe(true);
  });

  it('never pauses a provider for a mistyped model', async () => {
    const { ask, llm } = setup({ grok: [{ status: 404, body: {} }], claude: [claudeOk()] });
    for (let i = 0; i < 4; i++) expect(await ask()).toMatchObject({ provider: 'claude' });
    expect(llm.health.isPaused('grok')).toBe(false);
  });

  it('reports the cause when both fail', async () => {
    const { ask, onSwitch } = setup({ grok: [grokNoCredits], claude: [claudeError(401, 'authentication_error')] });
    expect(await ask()).toMatchObject({ ok: false, kind: 'credits' });
    expect(onSwitch).toHaveBeenCalledWith(expect.objectContaining({ to: null }), true);
  });

  it.each([
    ['failover is off', (c: AiProviderConfig) => void (c.failover = false)],
    ['Claude is switched off', (c: AiProviderConfig) => void (c.claudeEnabled = false)],
  ])('stays on Grok when %s', async (_name, config) => {
    const { ask, calls } = setup({ grok: [grokNoCredits] }, { config });
    expect(await ask()).toMatchObject({ ok: false, kind: 'credits' });
    expect(calls.map((c) => c.to)).toEqual(['grok']);
  });

  it('runs on Claude alone when only its key is set', async () => {
    const { ask, llm, onSwitch } = setup({ claude: [claudeOk()] }, { keys: { grok: '', claude: 'claude-test-key' } });
    expect(llm.isConfigured()).toBe(true);
    expect(await ask()).toMatchObject({ provider: 'claude' });
    expect(onSwitch).not.toHaveBeenCalled();
  });

  it('stops backup answers at the daily cap, for visitor chat only', async () => {
    const takeBackupSlot = vi.fn(async () => false);
    const { ask, llm, calls } = setup({ grok: [grokNoCredits], claude: [claudeOk()] }, { takeBackupSlot });
    expect((await ask()).ok).toBe(false);
    expect(calls.map((c) => c.to)).toEqual(['grok']);
    const run = await llm.startRun('ownerAssistant');
    expect(await run.step({ messages: [{ role: 'user', content: 'hi' }], maxTokens: 100 })).toMatchObject({
      provider: 'claude',
    });
  });

  it('uses the owner-chosen models and never sends Claude a temperature', async () => {
    const { ask, calls } = setup(
      { grok: [grokNoCredits], claude: [claudeOk()] },
      {
        config: (c) => {
          c.tasks.visitorChat.grokModel = 'grok-custom';
          c.tasks.visitorChat.claudeModel = 'claude-sonnet-5-5';
        },
      }
    );
    await ask();
    expect(calls[0].body.model).toBe('grok-custom');
    expect(calls[1].body.model).toBe('claude-sonnet-5-5');
    expect(calls[1].body).not.toHaveProperty('temperature');
    expect(calls[1].headers.get('authorization')).toBe('Bearer claude-test-key');
    expect(calls[0].headers.get('authorization')).toBe('Bearer grok-test-key');
  });
});

describe('switching in the middle of an Owner Assistant task', () => {
  const tools: LlmTool[] = [
    { type: 'function', function: { name: 'settings.get', parameters: { type: 'object', properties: {} } } },
  ];

  it('hands Claude the tool results Grok already has', async () => {
    const { llm, calls } = setup({
      grok: [
        {
          body: {
            choices: [{ message: { content: null, tool_calls: [
              { id: 'call:1', type: 'function', function: { name: 'settings.get', arguments: '{"a":1}' } },
              { id: 'call:2', type: 'function', function: { name: 'settings.get', arguments: '' } },
            ] } }],
          },
        },
        grokNoCredits,
      ],
      claude: [claudeOk([
        { type: 'thinking', thinking: '', signature: 'sig' },
        { type: 'tool_use', id: 'toolu_1', name: 'settings__get', input: { b: 2 } },
      ], 'tool_use')],
    });
    const run = await llm.startRun('ownerAssistant');
    const messages: any[] = [{ role: 'system', content: 'sys' }, { role: 'user', content: 'go' }];
    const first = await run.step({ messages, tools, maxTokens: 1400 });
    if (!first.ok) throw new Error('expected a reply');
    messages.push(first.message, { role: 'tool', tool_call_id: 'call:1', content: 'r1' }, { role: 'tool', tool_call_id: 'call:2', content: 'r2' });

    const second = await run.step({ messages, tools, maxTokens: 1400 });
    if (!second.ok) throw new Error('expected a reply');
    expect(second.provider).toBe('claude');
    // Our own dotted name comes back, so the existing tool runner can execute it.
    expect(second.message.tool_calls?.[0].function).toEqual({ name: 'settings.get', arguments: '{"b":2}' });

    const sent = calls.at(-1)!.body;
    expect(sent.tools[0].name).toBe('settings__get');
    expect(sent.messages[1].content.map((b: any) => [b.type, b.id, b.name])).toEqual([
      ['tool_use', 'call_1', 'settings__get'],
      ['tool_use', 'call_2', 'settings__get'],
    ]);
    expect(sent.messages[2]).toMatchObject({
      role: 'user',
      content: [{ tool_use_id: 'call_1', content: 'r1' }, { tool_use_id: 'call_2', content: 'r2' }],
    });

    // Later steps stay on Claude and replay its own turn untouched, thinking included.
    messages.push(second.message, { role: 'tool', tool_call_id: 'toolu_1', content: 'r3' });
    await run.step({ messages, tools, maxTokens: 1400 });
    expect(calls.map((c) => c.to)).toEqual(['grok', 'grok', 'claude', 'claude']);
    expect(calls.at(-1)!.body.messages[3].content[0]).toEqual({ type: 'thinking', thinking: '', signature: 'sig' });
  });

  it('does not run tool calls from a cut-off Claude reply', async () => {
    const { llm } = setup(
      { claude: [claudeOk([{ type: 'tool_use', id: 't', name: 'settings__get', input: {} }], 'max_tokens')] },
      { config: (c) => { c.tasks.ownerAssistant.primary = 'claude'; c.failover = false; } }
    );
    const run = await llm.startRun('ownerAssistant');
    expect(await run.step({ messages: [{ role: 'user', content: 'x' }], tools, maxTokens: 10 })).toMatchObject({
      ok: false, kind: 'empty',
    });
  });

  it('starts the Claude transcript with a user turn', () => {
    const { messages } = toClaudeMessages([{ role: 'assistant', content: 'earlier' }, { role: 'user', content: 'q' }]);
    expect(messages.map((m) => m.role)).toEqual(['user', 'assistant', 'user']);
  });
});

describe('shared provider health', () => {
  it('lets another server instance see a pause', async () => {
    let saved: unknown = null;
    const store = { load: async () => saved, save: async (v: unknown) => void (saved = v) };
    const a = new ProviderHealth(store);
    const b = new ProviderHealth(store);
    a.recordFailure('grok', 'credits');
    await b.refresh();
    expect(b.isPaused('grok')).toBe(true);
    expect(b.isPaused('claude')).toBe(false);
  });
});
