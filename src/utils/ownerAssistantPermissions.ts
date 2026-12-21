export const OWNER_ASSISTANT_AREAS = [
  'cms',
  'settings',
  'rules',
  'messages',
  'downloads',
  'chat',
  'funnel',
  'alerts',
  'audit',
  'delegates',
  'profile',
] as const;
export type OwnerAssistantArea = (typeof OWNER_ASSISTANT_AREAS)[number];

export const OWNER_ASSISTANT_AREA_LABELS: Record<OwnerAssistantArea, string> = {
  cms: 'Portfolio CMS',
  settings: 'Site controls',
  rules: 'Access rules',
  messages: 'Inquiries',
  downloads: 'CV downloads',
  chat: 'Live chat',
  funnel: 'Funnel',
  alerts: 'Alerts',
  audit: 'Audit log',
  delegates: 'Delegates',
  profile: 'Profile',
};
export type AssistantAreaPermission = { read: boolean; write: boolean };
export type AssistantPermissions = Partial<
  Record<OwnerAssistantArea, AssistantAreaPermission>
>;

export function sanitizeAssistantPermissions(
  input: unknown
): AssistantPermissions {
  const out: AssistantPermissions = {};
  if (!input || typeof input !== 'object') return out;
  const raw = input as Record<string, unknown>;
  for (const area of OWNER_ASSISTANT_AREAS) {
    const row = raw[area];
    if (!row || typeof row !== 'object') continue;
    const write = Boolean((row as { write?: unknown }).write);
    const read = Boolean((row as { read?: unknown }).read) || write;
    if (read || write) out[area] = { read, write };
  }
  return out;
}

export type AssistantAccessActor =
  | { kind: 'primary'; featureEnabled: boolean }
  | {
      kind: 'delegate';
      featureEnabled: boolean;
      delegatesEnabled: boolean;
      permissions: AssistantPermissions;
    };

export function canAssistantAccess(
  actor: AssistantAccessActor,
  area: OwnerAssistantArea,
  access: 'read' | 'write'
): boolean {
  if (!actor.featureEnabled) return false;
  if (actor.kind === 'primary') return true;
  if (!actor.delegatesEnabled) return false;
  if (area === 'delegates' && access === 'write') return false;
  const perm = actor.permissions[area];
  if (!perm) return false;
  if (access === 'write') return perm.write === true;
  return perm.read === true || perm.write === true;
}