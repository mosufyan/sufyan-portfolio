import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Request, Response } from 'express';
import { defaultAiProviderConfig, sanitizeAiProviderConfig } from '../../src/utils/aiProviders';
import { AiProviderService, createAiProviderHandlers } from './service';

function fakeRes() {
  const out = { statusCode: 0, body: undefined as any };
  const res = {
    status(code: number) { out.statusCode = code; return res; },
    json(body: unknown) { out.body = body; return res; },
  } as unknown as Response;
  return { res, out };
}
const req = (body: unknown = {}, json = true) => ({ body, is: () => json }) as unknown as Request;

function setup(role: 'owner' | 'delegate' | null = 'owner') {
  const alertOwner = vi.fn();
  const fetchImpl = vi.fn(async (input: RequestInfo | URL) =>
    String(input instanceof Request ? input.url : input).includes('anthropic')
      ? new Response(JSON.stringify({ content: [{ type: 'text', text: 'OK' }], stop_reason: 'end_turn' }), {
          headers: { 'content-type': 'application/json' },
        })
      : new Response('{"code":"personal-team-blocked:spending-limit"}', { status: 402 })
  ) as unknown as typeof fetch;
  const service = new AiProviderService({ alertOwner, fetchImpl, getLegacyChatModel: () => 'grok-legacy' });
  const handlers = createAiProviderHandlers({
    service,
    verifyActor: async () => (role ? { ok: true, uid: 'u1', role } : { ok: false, error: 'no session' }),
    rejectOrigin: () => false,
    rateLimited: async () => false,
  });
  return { service, handlers, alertOwner };
}

beforeEach(() => {
  for (const name of ['FIREBASE_SERVICE_ACCOUNT_JSON', 'UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN', 'CHAT_LLM_MODEL', 'CHAT_LLM_TIMEOUT_MS']) {
    vi.stubEnv(name, '');
  }
  vi.stubEnv('GROK_API_KEY', 'grok-test-key');
  vi.stubEnv('ANTHROPIC_API_KEY', 'claude-test-key');
});
afterEach(() => vi.unstubAllEnvs());

describe('AI provider owner endpoints', () => {
  it.each([[null, 401], ['delegate', 403]] as const)('refuses %s', async (role, status) => {
    const { handlers } = setup(role);
    for (const handler of [handlers.get, handlers.save, handlers.test]) {
      const { res, out } = fakeRes();
      await handler(req(), res);
      expect(out.statusCode).toBe(status);
    }
  });

  it('saves settings, cleans bad values and never returns a key', async () => {
    const { handlers, service } = setup();
    const config = defaultAiProviderConfig();
    config.tasks.ownerAssistant.claudeModel = 'claude-sonnet-5-5 <script>';
    config.backupDailyCap = 999_999;
    const { res, out } = fakeRes();
    await handlers.save(req({ config }), res);
    expect(out.statusCode).toBe(200);
    expect(out.body.config.tasks.ownerAssistant.claudeModel).toBe('claude-sonnet-5-5script');
    expect(out.body.config.backupDailyCap).toBe(5000);
    expect(JSON.stringify(out.body)).not.toContain('test-key');
    expect((await service.getConfig()).backupDailyCap).toBe(5000);
  });

  it('starts from the Grok model saved before this panel existed', async () => {
    expect((await setup().service.getConfig()).tasks.visitorChat.grokModel).toBe('grok-legacy');
  });

  it('tests one provider without failing over', async () => {
    const { handlers } = setup();
    const { res, out } = fakeRes();
    await handlers.test(req({ provider: 'grok', task: 'visitorChat' }), res);
    expect(out.body.result).toMatchObject({ ok: false, kind: 'credits' });
    expect(out.body.providers[0]).toMatchObject({ id: 'grok', state: 'paused' });
    const bad = fakeRes();
    await handlers.test(req({ provider: 'openai', task: 'visitorChat' }), bad.res);
    expect(bad.out.statusCode).toBe(400);
  });

  it('alerts the owner once when a provider is paused', async () => {
    const { service, alertOwner } = setup();
    const ask = () => service.llm.completeText('visitorChat', { system: 's', user: 'u', maxTokens: 50 });
    expect(await ask()).toMatchObject({ ok: true, provider: 'claude' });
    await ask();
    expect(alertOwner).toHaveBeenCalledTimes(1);
    expect(alertOwner.mock.calls[0][0].title).toContain('now using Claude');
  });
});

describe('sanitizeAiProviderConfig', () => {
  it('returns a full config for junk input', () => {
    for (const junk of [null, 'x', [], { tasks: { visitorChat: 5 }, backupDailyCap: '' }]) {
      expect(sanitizeAiProviderConfig(junk)).toEqual(defaultAiProviderConfig());
    }
  });
});
