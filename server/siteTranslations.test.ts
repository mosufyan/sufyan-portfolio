import type { Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { createSiteTranslationHandlers, parseTranslationReply, type SiteTranslationHandlerDeps } from './siteTranslations.ts';

function setup(over: Partial<SiteTranslationHandlerDeps> = {}) {
  const save = vi.fn(async () => true);
  const completeText = vi.fn(async () => ({
    ok: true as const,
    provider: 'claude' as const,
    model: 'm',
    message: { role: 'assistant' as const, content: '```json\n{"t":["नया","{1} बुरा"]}\n```' },
  }));
  const handlers = createSiteTranslationHandlers({
    llm: { completeText },
    verifyActor: async () => ({ ok: true, uid: 'u1', role: 'owner' }),
    rejectOrigin: () => false,
    rateLimited: async () => false,
    store: { ready: () => true, save },
    ...over,
  });
  const call = async (name: 'override' | 'translate', body: unknown, json = true) => {
    const out = { status: 0, body: {} as Record<string, unknown> };
    const res = {
      status: (code: number) => ((out.status = code), res),
      json: (value: Record<string, unknown>) => ((out.body = value), res),
    };
    await handlers[name]({ body, is: () => json } as unknown as Request, res as unknown as Response);
    return out;
  };
  return { call, save, completeText };
}

const edit = { locale: 'hi-IN', source: ' New  role ', translation: 'नई भूमिका' };

describe('site translation endpoints', () => {
  it('saves an owner correction under the normalised English text', async () => {
    const { call, save } = setup();
    expect((await call('override', edit)).status).toBe(200);
    const [locale, entries] = save.mock.calls[0] as unknown as [string, object];
    expect(locale).toBe('hi-IN');
    expect(Object.values(entries)).toEqual([{ s: 'New role', t: 'नई भूमिका' }]);
  });

  it.each(['override', 'translate'] as const)('%s is owner only', async (name) => {
    const body = name === 'override' ? edit : { locale: 'hi-IN', strings: ['Hello'] };
    const delegate = setup({ verifyActor: async () => ({ ok: true, uid: 'd', role: 'delegate' }) });
    expect((await delegate.call(name, body)).status).toBe(403);
    const anonymous = setup({ verifyActor: async () => ({ ok: false, error: 'no' }) });
    expect((await anonymous.call(name, body)).status).toBe(401);
    expect((await setup().call(name, body, false)).status).toBe(415);
    const foreign = setup({ rejectOrigin: () => true });
    await foreign.call(name, body);
    for (const s of [delegate, anonymous, foreign]) {
      expect(s.save).not.toHaveBeenCalled();
      expect(s.completeText).not.toHaveBeenCalled();
    }
  });

  it.each([
    { ...edit, locale: 'en-US' },
    { ...edit, locale: '../admins' },
    { ...edit, source: '' },
    { ...edit, translation: undefined },
    { ...edit, translation: '{0} extra slot' },
    { ...edit, translation: 'x'.repeat(6001) },
  ])('rejects bad input %#', async (body) => {
    const { call, save } = setup();
    expect((await call('override', body)).status).toBe(400);
    expect(save).not.toHaveBeenCalled();
  });

  it('translates a batch, saves the valid strings and drops invented placeholders', async () => {
    const { call, save } = setup();
    const out = await call('translate', { locale: 'hi-IN', strings: ['New', 'Bad', 'New'] });
    expect(out).toEqual({ status: 200, body: { translations: { New: 'नया' } } });
    expect(Object.values((save.mock.calls[0] as unknown as [string, object])[1])).toEqual([{ s: 'New', t: 'नया' }]);
  });

  it('caps the batch and reports provider failures', async () => {
    const big = setup();
    expect((await big.call('translate', { locale: 'hi-IN', strings: ['x'.repeat(3001)] })).status).toBe(413);
    expect(big.completeText).not.toHaveBeenCalled();
    const down = setup({ llm: { completeText: async () => ({ ok: false, kind: 'not_configured', error: 'none' }) } });
    const failed = await down.call('translate', { locale: 'hi-IN', strings: ['New'] });
    expect(failed.status).toBe(502);
    expect(failed.body.error).toContain('No AI provider');
    expect(down.save).not.toHaveBeenCalled();

    const broke = setup({ llm: { completeText: async () => ({ ok: false, kind: 'credits', error: 'raw provider text' }) } });
    const out = await broke.call('translate', { locale: 'hi-IN', strings: ['New'] });
    expect(out.status).toBe(502);
    expect(out.body.error).not.toContain('raw provider text');
  });

  it('rejects replies with the wrong shape', () => {
    expect(parseTranslationReply('sorry', ['a'])).toBeNull();
    expect(parseTranslationReply('{"t":["x","y"]}', ['a'])).toBeNull();
  });
});
