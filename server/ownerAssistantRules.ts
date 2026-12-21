import {
  generateRuleId,
  validateAccessRuleDraft,
  type AccessRuleDraft,
  type AccessRuleMatchType,
  type AccessRuleRecord,
  type AccessRuleType,
  type CompactAccessRule,
} from '../src/utils/ownerGovernance.ts';
import {
  adminDeleteFirestoreDocument,
  adminFirestoreServerTimestamp,
  adminGetFirestoreDocument,
  adminListFirestoreDocuments,
  adminSetFirestoreDocument,
} from './firebaseAdmin.ts';

const ACCESS_RULES_COLLECTION = 'access_rules';

function mapDocToAccessRuleRecord(
  docId: string,
  data: Record<string, unknown>
): AccessRuleRecord | null {
  const draft: AccessRuleDraft = {
    ruleType: (data.ruleType === 'allow' ? 'allow' : 'block') as AccessRuleType,
    matchType: (data.matchType === 'email' || data.matchType === 'ip'
      ? data.matchType
      : 'domain') as AccessRuleMatchType,
    value: typeof data.value === 'string' ? data.value : '',
    note: typeof data.note === 'string' ? data.note : '',
  };
  const check = validateAccessRuleDraft(draft);
  if (!check.valid || !check.normalized) return null;
  const ruleId = typeof data.ruleId === 'string' ? data.ruleId : docId;
  const createdAtMs =
    typeof data.createdAtMs === 'number' && Number.isFinite(data.createdAtMs)
      ? Math.floor(data.createdAtMs)
      : Date.now();
  return {
    ruleId,
    ...check.normalized,
    note: check.normalized.note || '',
    createdByUid: typeof data.createdByUid === 'string' ? data.createdByUid : '',
    createdAtMs,
    createdAtIso: new Date(createdAtMs).toISOString(),
  };
}

export async function ownerAssistantListAccessRules(): Promise<AccessRuleRecord[]> {
  const docs = await adminListFirestoreDocuments(ACCESS_RULES_COLLECTION);
  const items: AccessRuleRecord[] = [];
  for (const row of docs) {
    const mapped = mapDocToAccessRuleRecord(row.id, row.data);
    if (mapped) items.push(mapped);
  }
  items.sort((a, b) => b.createdAtMs - a.createdAtMs);
  return items.slice(0, 200);
}

export async function loadCompactAccessRulesFromFirestore(): Promise<CompactAccessRule[]> {
  const listed = await ownerAssistantListAccessRules();
  return listed.map((r) => ({
    ruleType: r.ruleType,
    matchType: r.matchType,
    value: r.value,
    note: r.note,
  }));
}

export type RulesAddPayload = AccessRuleDraft & { ruleId: string };

export type RulesRemovePayload = { ruleId: string };

export function planRulesAdd(args: Record<string, unknown>): RulesAddPayload | null {
  const draft: AccessRuleDraft = {
    ruleType: args.ruleType === 'allow' ? 'allow' : args.ruleType === 'block' ? 'block' : 'block',
    matchType:
      args.matchType === 'email' || args.matchType === 'domain' || args.matchType === 'ip'
        ? args.matchType
        : 'domain',
    value: typeof args.value === 'string' ? args.value : '',
    note: typeof args.note === 'string' ? args.note : '',
  };
  const check = validateAccessRuleDraft(draft);
  if (!check.valid || !check.normalized) return null;
  const ruleId =
    typeof args.ruleId === 'string' && args.ruleId.trim()
      ? args.ruleId.trim()
      : generateRuleId();
  return { ruleId, ...check.normalized };
}

export async function applyAccessRuleAdd(
  actorUid: string,
  payload: RulesAddPayload
): Promise<
  | { ok: true; auditSummary: string }
  | { ok: false; error: string }
> {
  const planned = planRulesAdd(payload as unknown as Record<string, unknown>);
  if (!planned) {
    return { ok: false, error: 'Invalid access rule payload.' };
  }
  const exists = await adminGetFirestoreDocument(ACCESS_RULES_COLLECTION, planned.ruleId);
  if (exists) {
    return { ok: false, error: 'Access rule id already exists.' };
  }
  const saved = await adminSetFirestoreDocument(
    ACCESS_RULES_COLLECTION,
    planned.ruleId,
    {
      ruleId: planned.ruleId,
      ruleType: planned.ruleType,
      matchType: planned.matchType,
      value: planned.value,
      note: planned.note,
      createdByUid: actorUid,
      createdAt: adminFirestoreServerTimestamp(),
      createdAtMs: Date.now(),
    },
    { merge: false }
  );
  if (!saved) {
    return { ok: false, error: 'Unable to create access rule.' };
  }
  return {
    ok: true,
    auditSummary: `${planned.ruleType.toUpperCase()} ${planned.matchType}: ${planned.value}`,
  };
}

export async function applyAccessRuleRemove(
  payload: RulesRemovePayload
): Promise<
  | { ok: true; auditSummary: string }
  | { ok: false; error: string }
> {
  const ruleId = typeof payload.ruleId === 'string' ? payload.ruleId.trim() : '';
  if (!ruleId) {
    return { ok: false, error: 'ruleId is required.' };
  }
  const existing = await adminGetFirestoreDocument(ACCESS_RULES_COLLECTION, ruleId);
  if (!existing) {
    return { ok: false, error: 'Access rule not found.' };
  }
  const deleted = await adminDeleteFirestoreDocument(ACCESS_RULES_COLLECTION, ruleId);
  if (!deleted) {
    return { ok: false, error: 'Unable to delete access rule.' };
  }
  const ruleType = existing.ruleType === 'allow' ? 'allow' : 'block';
  const matchType =
    existing.matchType === 'email' || existing.matchType === 'ip'
      ? existing.matchType
      : 'domain';
  const value = typeof existing.value === 'string' ? existing.value : ruleId;
  return {
    ok: true,
    auditSummary: `Removed ${ruleType} ${matchType} (${value})`,
  };
}