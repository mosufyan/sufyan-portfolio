import {
  sanitizeAssistantPermissions,
  type AssistantPermissions,
} from '../src/utils/ownerAssistantPermissions.ts';
import {
  generateAuditId,
  sanitizeAdminAuditPayload,
  validateAdminDelegateDraft,
  type AdminAuditLogRecord,
  type AdminAuditEventType,
  type AdminDelegateRecord,
} from '../src/utils/ownerGovernance.ts';
import {
  adminDeleteFirestoreDocument,
  adminFirestoreServerTimestamp,
  adminListFirestoreDocuments,
  adminSetFirestoreDocument,
  adminUpdateFirestoreDocument,
  adminWriteAdminAuditLog,
} from './firebaseAdmin.ts';

export function mapAdminDelegateDoc(
  id: string,
  data: Record<string, unknown>
): AdminDelegateRecord | null {
  const uid = typeof data.uid === 'string' ? data.uid : id;
  const email = typeof data.email === 'string' ? data.email : '';
  if (!uid || !email) return null;
  const createdAt = data.createdAt;
  const ms =
    createdAt &&
    typeof createdAt === 'object' &&
    'toMillis' in createdAt &&
    typeof (createdAt as { toMillis: () => number }).toMillis === 'function'
      ? (createdAt as { toMillis: () => number }).toMillis()
      : typeof data.createdAtMs === 'number' && Number.isFinite(data.createdAtMs)
        ? Math.floor(data.createdAtMs)
        : Date.now();
  const assistantPermissions = sanitizeAssistantPermissions(data.assistantPermissions);
  const hasPerms = Object.keys(assistantPermissions).length > 0;
  return {
    uid,
    email,
    role: 'admin',
    createdByUid: typeof data.createdByUid === 'string' ? data.createdByUid : '',
    createdAtMs: ms,
    createdAtIso: new Date(ms).toISOString(),
    ...(hasPerms ? { assistantPermissions } : {}),
  };
}

export async function ownerAssistantListDelegates(): Promise<AdminDelegateRecord[]> {
  const docs = await adminListFirestoreDocuments('admins');
  const items: AdminDelegateRecord[] = [];
  for (const row of docs) {
    const mapped = mapAdminDelegateDoc(row.id, row.data);
    if (mapped) items.push(mapped);
  }
  items.sort((a, b) => a.email.localeCompare(b.email));
  return items;
}

export function mapAdminAuditLogDoc(
  id: string,
  data: Record<string, unknown>
): AdminAuditLogRecord | null {
  const payload = sanitizeAdminAuditPayload({
    auditId: typeof data.auditId === 'string' ? data.auditId : id,
    eventType: (data.eventType as AdminAuditEventType) || 'owner_login',
    actorEmail: typeof data.actorEmail === 'string' ? data.actorEmail : '',
    actorUid: typeof data.actorUid === 'string' ? data.actorUid : '',
    summary: typeof data.summary === 'string' ? data.summary : '',
    userAgent: typeof data.userAgent === 'string' ? data.userAgent : '',
    timezone: typeof data.timezone === 'string' ? data.timezone : '',
    hostname: typeof data.hostname === 'string' ? data.hostname : '',
  });
  if (!payload) return null;
  const createdAt = data.createdAt;
  const ms =
    createdAt &&
    typeof createdAt === 'object' &&
    'toMillis' in createdAt &&
    typeof (createdAt as { toMillis: () => number }).toMillis === 'function'
      ? (createdAt as { toMillis: () => number }).toMillis()
      : Date.now();
  return {
    ...payload,
    createdAtMs: ms,
    createdAtIso: new Date(ms).toISOString(),
  };
}

export async function ownerAssistantListAuditLogs(): Promise<AdminAuditLogRecord[]> {
  const docs = await adminListFirestoreDocuments('admin_audit_logs');
  const items: AdminAuditLogRecord[] = [];
  for (const row of docs) {
    const mapped = mapAdminAuditLogDoc(row.id, row.data);
    if (mapped) items.push(mapped);
  }
  items.sort((a, b) => b.createdAtMs - a.createdAtMs);
  return items.slice(0, 500);
}

function matchesAuditSearch(parts: string[], term: string): boolean {
  if (!term) return true;
  const q = term.toLowerCase();
  return parts.some((part) => part.toLowerCase().includes(q));
}

export function searchAdminAuditLogs(
  items: AdminAuditLogRecord[],
  args: Record<string, unknown>
): AdminAuditLogRecord[] {
  const query = typeof args.query === 'string' ? args.query.trim() : '';
  const eventType =
    typeof args.eventType === 'string' && args.eventType.trim() ? args.eventType.trim() : '';
  const limit = Math.min(100, Math.max(1, Number(args.limit) || 25));
  let out = items;
  if (eventType && eventType !== 'any') {
    out = out.filter((row) => row.eventType === eventType);
  }
  if (query) {
    out = out.filter((row) =>
      matchesAuditSearch(
        [row.auditId, row.eventType, row.actorEmail, row.actorUid, row.summary],
        query
      )
    );
  }
  return out.slice(0, limit);
}

export type DelegateAddPayload = { uid: string; email: string };
export type DelegateRemovePayload = { uid: string };
export type DelegateSetPermissionsPayload = {
  uid: string;
  assistantPermissions: AssistantPermissions;
};

export function planDelegateAdd(args: Record<string, unknown>): DelegateAddPayload | null {
  const checked = validateAdminDelegateDraft({
    uid: typeof args.uid === 'string' ? args.uid : '',
    email: typeof args.email === 'string' ? args.email : '',
  });
  if (!checked.valid || !checked.normalized) return null;
  return checked.normalized;
}

export function planDelegateRemove(args: Record<string, unknown>): DelegateRemovePayload | null {
  const uid = typeof args.uid === 'string' ? args.uid.trim() : '';
  if (uid.length < 1) return null;
  return { uid };
}

export function planDelegateSetAssistantPermissions(
  args: Record<string, unknown>
): DelegateSetPermissionsPayload | null {
  const uid = typeof args.uid === 'string' ? args.uid.trim() : '';
  if (uid.length < 1) return null;
  const rawPerms =
    args.assistantPermissions && typeof args.assistantPermissions === 'object'
      ? args.assistantPermissions
      : args.permissions;
  const assistantPermissions = sanitizeAssistantPermissions(rawPerms);
  return { uid, assistantPermissions };
}

async function writeDelegateAudit(
  actorUid: string,
  actorEmail: string,
  eventType: Extract<
    AdminAuditEventType,
    'delegate_added' | 'delegate_removed' | 'delegate_assistant_permissions_updated'
  >,
  summary: string
): Promise<void> {
  const payload = sanitizeAdminAuditPayload({
    auditId: generateAuditId(),
    eventType,
    actorEmail,
    actorUid,
    summary: summary.slice(0, 240),
    userAgent: 'owner-assistant-api',
    timezone: 'UTC',
    hostname: 'server',
  });
  if (!payload) return;
  await adminWriteAdminAuditLog(payload as unknown as Record<string, unknown>);
}

export async function applyDelegateAdd(
  actorUid: string,
  actorEmail: string,
  payload: DelegateAddPayload
): Promise<
  | { ok: true; auditEvent: 'delegate_added'; auditSummary: string }
  | { ok: false; error: string }
> {
  const saved = await adminSetFirestoreDocument('admins', payload.uid, {
    uid: payload.uid,
    email: payload.email,
    role: 'admin',
    createdByUid: actorUid,
    createdAt: adminFirestoreServerTimestamp(),
  });
  if (!saved) {
    return { ok: false, error: 'Unable to add delegate admin.' };
  }
  const summary = `Added delegate admin ${payload.email}`;
  await writeDelegateAudit(actorUid, actorEmail, 'delegate_added', summary);
  return { ok: true, auditEvent: 'delegate_added', auditSummary: summary };
}

export async function applyDelegateRemove(
  actorUid: string,
  actorEmail: string,
  payload: DelegateRemovePayload,
  emailHint?: string
): Promise<
  | { ok: true; auditEvent: 'delegate_removed'; auditSummary: string }
  | { ok: false; error: string }
> {
  const removed = await adminDeleteFirestoreDocument('admins', payload.uid);
  if (!removed) {
    return { ok: false, error: 'Unable to remove delegate admin.' };
  }
  const summary = `Removed delegate admin ${emailHint || payload.uid}`;
  await writeDelegateAudit(actorUid, actorEmail, 'delegate_removed', summary);
  return { ok: true, auditEvent: 'delegate_removed', auditSummary: summary };
}

export async function applyDelegateSetAssistantPermissions(
  actorUid: string,
  actorEmail: string,
  payload: DelegateSetPermissionsPayload
): Promise<
  | { ok: true; auditEvent: 'delegate_assistant_permissions_updated'; auditSummary: string }
  | { ok: false; error: string }
> {
  const perms = sanitizeAssistantPermissions(payload.assistantPermissions);
  const hasAny = Object.keys(perms).length > 0;
  const updated = await adminUpdateFirestoreDocument('admins', payload.uid, {
    assistantPermissions: hasAny ? perms : {},
  });
  if (!updated) {
    return { ok: false, error: 'Unable to update delegate assistant permissions.' };
  }
  const summary = `Updated assistant permissions for delegate ${payload.uid}`;
  await writeDelegateAudit(
    actorUid,
    actorEmail,
    'delegate_assistant_permissions_updated',
    summary
  );
  return {
    ok: true,
    auditEvent: 'delegate_assistant_permissions_updated',
    auditSummary: summary,
  };
}