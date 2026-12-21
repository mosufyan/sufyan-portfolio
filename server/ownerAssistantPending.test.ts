import { describe, expect, it, vi } from 'vitest';
import {
  createPendingAction,
  consumePendingAction,
  cancelPendingAction,
  getPendingAction,
  DEFAULT_OWNER_ASSISTANT_PENDING_TTL_MS,
  __resetPendingActionsForTests,
} from './ownerAssistantPending.ts';

describe('ownerAssistantPending', () => {
  it('creates actor-bound action and consumes once', async () => {
    __resetPendingActionsForTests();
    const pending = await createPendingAction({
      actorUid: 'owner1',
      area: 'cms',
      op: 'cms.upsert',
      summary: 'Update Cisco highlights',
      before: { highlights: ['a'] },
      after: { highlights: ['a', 'b'] },
      risk: 'medium',
      payload: { collection: 'experience', id: 'x' },
      ttlMs: 60_000,
    });
    expect(pending.actionId).toMatch(/^oa_/);
    const got = await getPendingAction(pending.actionId);
    expect(got?.actorUid).toBe('owner1');
    const consumed = await consumePendingAction(pending.actionId, 'owner1');
    expect(consumed?.op).toBe('cms.upsert');
    expect(await consumePendingAction(pending.actionId, 'owner1')).toBeNull();
  });

  it('rejects other actor and supports cancel', async () => {
    __resetPendingActionsForTests();
    const pending = await createPendingAction({
      actorUid: 'owner1',
      area: 'rules',
      op: 'rules.add',
      summary: 'Block IP',
      before: null,
      after: { ip: '1.2.3.4' },
      risk: 'high',
      payload: { matchType: 'ip', value: '1.2.3.4' },
      ttlMs: 60_000,
    });
    expect(await consumePendingAction(pending.actionId, 'other')).toBeNull();
    expect(await cancelPendingAction(pending.actionId, 'owner1')).toBe(true);
    expect(await getPendingAction(pending.actionId)).toBeNull();
  });

  it('rejects cancel from wrong actor', async () => {
    __resetPendingActionsForTests();
    const pending = await createPendingAction({
      actorUid: 'owner1',
      area: 'cms',
      op: 'cms.upsert',
      summary: 'Draft change',
      before: null,
      after: {},
      risk: 'low',
      payload: {},
      ttlMs: 60_000,
    });
    expect(await cancelPendingAction(pending.actionId, 'intruder')).toBe(false);
    expect((await getPendingAction(pending.actionId, 'owner1'))?.actorUid).toBe('owner1');
    expect(await getPendingAction(pending.actionId, 'intruder')).toBeNull();
  });

  it('defaults ttl when omitted', async () => {
    __resetPendingActionsForTests();
    const now = Date.now();
    vi.spyOn(Date, 'now').mockReturnValue(now);
    const pending = await createPendingAction({
      actorUid: 'owner1',
      area: 'settings',
      op: 'settings.patch',
      summary: 'Patch',
      before: {},
      after: {},
      risk: 'low',
      payload: {},
    });
    expect(pending.expiresAtMs).toBe(now + DEFAULT_OWNER_ASSISTANT_PENDING_TTL_MS);
    vi.restoreAllMocks();
  });

  it('drops stale memory when redis is configured but key missing', async () => {
    const distributedStore = await import('./distributedStore.ts');
    vi.spyOn(distributedStore, 'isDistributedStoreEnabled').mockReturnValue(true);
    vi.spyOn(distributedStore, 'redisGetJson').mockResolvedValue({ value: null, backend: 'redis' });

    __resetPendingActionsForTests();
    const pending = await createPendingAction({
      actorUid: 'owner1',
      area: 'cms',
      op: 'cms.upsert',
      summary: 'Ghost',
      before: null,
      after: {},
      risk: 'low',
      payload: {},
      ttlMs: 60_000,
    });

    expect(await getPendingAction(pending.actionId, 'owner1')).toBeNull();
    vi.restoreAllMocks();
  });

  it('returns null on consume when redis key was already removed (lost race)', async () => {
    const distributedStore = await import('./distributedStore.ts');
    vi.spyOn(distributedStore, 'redisDel').mockResolvedValue(0);

    __resetPendingActionsForTests();
    const pending = await createPendingAction({
      actorUid: 'owner1',
      area: 'cms',
      op: 'cms.upsert',
      summary: 'Once',
      before: null,
      after: {},
      risk: 'low',
      payload: {},
      ttlMs: 60_000,
    });

    expect(await consumePendingAction(pending.actionId, 'owner1')).toBeNull();
    expect(await getPendingAction(pending.actionId)).toBeNull();
    vi.restoreAllMocks();
  });

  it('memory-only concurrent consumes only succeed once', async () => {
    const distributedStore = await import('./distributedStore.ts');
    vi.spyOn(distributedStore, 'redisDel').mockResolvedValue(null);

    __resetPendingActionsForTests();
    const pending = await createPendingAction({
      actorUid: 'owner1',
      area: 'settings',
      op: 'settings.patch',
      summary: 'Race',
      before: {},
      after: {},
      risk: 'low',
      payload: {},
      ttlMs: 60_000,
    });

    const [a, b] = await Promise.all([
      consumePendingAction(pending.actionId, 'owner1'),
      consumePendingAction(pending.actionId, 'owner1'),
    ]);
    const wins = [a, b].filter(Boolean);
    expect(wins).toHaveLength(1);
    expect(wins[0]?.actionId).toBe(pending.actionId);
    vi.restoreAllMocks();
  });

  it('expires after ttl', async () => {
    vi.useFakeTimers();
    __resetPendingActionsForTests();
    const pending = await createPendingAction({
      actorUid: 'owner1',
      area: 'settings',
      op: 'settings.patch',
      summary: 'Toggle',
      before: {},
      after: {},
      risk: 'low',
      payload: {},
      ttlMs: 1_000,
    });
    await vi.advanceTimersByTimeAsync(1_100);
    expect(await getPendingAction(pending.actionId)).toBeNull();
    vi.useRealTimers();
  });
});
