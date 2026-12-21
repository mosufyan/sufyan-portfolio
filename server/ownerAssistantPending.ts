/**
 * TTL-bound pending write actions for the Owner Assistant confirm flow.
 * In-memory map with optional Upstash Redis JSON + TTL for multi-instance.
 */
import crypto from 'crypto';
import type { OwnerAssistantArea } from '../src/utils/ownerAssistantPermissions.ts';
import {
  isDistributedStoreEnabled,
  redisDel,
  redisGetJson,
  redisSetJson,
} from './distributedStore.ts';

export type PendingOwnerActionRisk = 'low' | 'medium' | 'high';

export interface PendingOwnerAction {
  actionId: string;
  actorUid: string;
  area: OwnerAssistantArea;
  op: string;
  summary: string;
  before: unknown;
  after: unknown;
  risk: PendingOwnerActionRisk;
  payload: unknown;
  createdAtMs: number;
  expiresAtMs: number;
}

export const DEFAULT_OWNER_ASSISTANT_PENDING_TTL_MS = 600_000;

export interface CreatePendingActionInput {
  actorUid: string;
  area: OwnerAssistantArea;
  op: string;
  summary: string;
  before: unknown;
  after: unknown;
  risk: PendingOwnerActionRisk;
  payload: unknown;
  ttlMs?: number;
}

const memoryPending = new Map<string, PendingOwnerAction>();

function redisKey(actionId: string): string {
  return `owner:assistant:pending:${actionId}`;
}

function newActionId(): string {
  return `oa_${crypto.randomBytes(16).toString('hex')}`;
}

function isExpired(action: PendingOwnerAction, now = Date.now()): boolean {
  return now >= action.expiresAtMs;
}

async function removePending(actionId: string): Promise<void> {
  memoryPending.delete(actionId);
  await redisDel(redisKey(actionId));
}

async function loadPending(actionId: string): Promise<PendingOwnerAction | null> {
  const now = Date.now();

  if (isDistributedStoreEnabled()) {
    const remote = await redisGetJson<PendingOwnerAction>(redisKey(actionId));
    const value = remote.value;
    if (!value?.actionId || value.actionId !== actionId) {
      memoryPending.delete(actionId);
      return null;
    }
    if (isExpired(value, now)) {
      await removePending(actionId);
      return null;
    }
    memoryPending.set(actionId, value);
    return { ...value };
  }

  const local = memoryPending.get(actionId);
  if (!local) {
    return null;
  }
  if (isExpired(local, now)) {
    await removePending(actionId);
    return null;
  }
  return { ...local };
}

async function savePending(action: PendingOwnerAction): Promise<void> {
  memoryPending.set(action.actionId, { ...action });
  const ttlMs = Math.max(1_000, action.expiresAtMs - Date.now());
  await redisSetJson(redisKey(action.actionId), action, ttlMs);
}

export async function createPendingAction(
  input: CreatePendingActionInput
): Promise<PendingOwnerAction> {
  const now = Date.now();
  const ttlMs = Math.max(
    1_000,
    input.ttlMs ?? DEFAULT_OWNER_ASSISTANT_PENDING_TTL_MS
  );
  const action: PendingOwnerAction = {
    actionId: newActionId(),
    actorUid: input.actorUid,
    area: input.area,
    op: input.op,
    summary: input.summary,
    before: input.before,
    after: input.after,
    risk: input.risk,
    payload: input.payload,
    createdAtMs: now,
    expiresAtMs: now + ttlMs,
  };
  await savePending(action);
  return { ...action };
}

export async function getPendingAction(
  actionId: string,
  actorUid?: string
): Promise<PendingOwnerAction | null> {
  if (!actionId.startsWith('oa_')) return null;
  const pending = await loadPending(actionId);
  if (!pending) return null;
  if (actorUid !== undefined && pending.actorUid !== actorUid) return null;
  return pending;
}

export async function consumePendingAction(
  actionId: string,
  actorUid: string
): Promise<PendingOwnerAction | null> {
  const pending = await loadPending(actionId);
  if (!pending) return null;
  if (pending.actorUid !== actorUid) return null;

  const deletedCount = await redisDel(redisKey(actionId));

  if (deletedCount !== null) {
    // Redis is source of truth when configured: DEL count is the single-use gate.
    memoryPending.delete(actionId);
    if (deletedCount === 0) return null;
    return pending;
  }

  // Memory-only: claim by synchronous delete after awaits so concurrent
  // consumes cannot both observe a held key (JS single-threaded).
  const held = memoryPending.get(actionId);
  if (!held || held.actorUid !== actorUid) return null;
  memoryPending.delete(actionId);
  return pending;
}

export async function cancelPendingAction(
  actionId: string,
  actorUid: string
): Promise<boolean> {
  const pending = await loadPending(actionId);
  if (!pending) return false;
  if (pending.actorUid !== actorUid) return false;
  await removePending(actionId);
  return true;
}

/** Test helper — wipe in-memory pending actions between cases. */
export function __resetPendingActionsForTests(): void {
  memoryPending.clear();
}
