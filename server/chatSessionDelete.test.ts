import { afterEach, describe, expect, it, vi } from 'vitest';

/** A shared Redis that every server copy reads and writes. */
const redis = new Map<string, unknown>();
vi.mock('./distributedStore.ts', () => ({
  isDistributedStoreEnabled: () => true,
  redisGetJson: async (key: string) => ({ value: structuredClone(redis.get(key)) ?? null }),
  redisSetJson: async (key: string, value: unknown) => void redis.set(key, structuredClone(value)),
  redisDel: async (key: string) => void redis.delete(key),
}));
vi.mock('./firebaseAdmin.ts', () => ({
  isFirebaseAdminConfigured: () => false,
  adminLoadChatCacheSnapshot: async () => null,
  adminSaveChatCacheSnapshot: async () => false,
}));
vi.mock('fs', () => ({
  default: { existsSync: () => false, readFileSync: () => '', writeFileSync: () => undefined },
}));

async function startServerCopy() {
  vi.resetModules();
  return import('./chatSessions.ts');
}

const visitor = {
  visitorName: 'Sam Visitor',
  visitorEmail: 'sam@visitor.example',
  ipAddress: '203.0.113.9',
  userAgent: 'vitest',
};

afterEach(() => redis.clear());

describe('deleting a chat session', () => {
  it('removes it everywhere, and no other server copy brings it back', async () => {
    const a = await startServerCopy();
    const removed = a.createChatSession({ ...visitor, openingMessage: 'Please delete me' });
    const kept = a.createChatSession({ ...visitor, visitorName: 'Keep Me', visitorEmail: 'keep@visitor.example' });
    await a.flushChatCacheDurable();

    const b = await startServerCopy();
    await b.ensureChatCacheHydrated();
    expect(b.listChatSessions()).toHaveLength(2);

    expect(await a.deleteChatSession(removed.sessionId)).toBe(true);
    await a.flushChatCacheDurable();
    expect(JSON.stringify([...redis])).not.toContain('sam@visitor.example');

    // Copy B still had the chat in memory when it saves next.
    await b.flushChatCacheDurable();
    expect(b.getChatSession(removed.sessionId)).toBeNull();
    expect(JSON.stringify([...redis])).not.toContain('sam@visitor.example');

    const c = await startServerCopy();
    await c.ensureChatCacheHydrated();
    expect(c.listChatSessions().map((s) => s.sessionId)).toEqual([kept.sessionId]);
    expect(await c.getChatSessionAsync(removed.sessionId)).toBeNull();
  });

  it('reports an unknown chat as not found', async () => {
    const a = await startServerCopy();
    expect(await a.deleteChatSession('CHAT-NOPE')).toBe(false);
  });
});
