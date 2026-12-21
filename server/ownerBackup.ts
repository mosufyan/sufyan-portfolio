/**
 * Owner content backup and restore: Site Controls, festive themes, CMS content, hidden seed items, and access rules.
 * Visitor data (inquiries, CV downloads, chats, audit logs) and delegates are never included.
 * Restore only creates or updates; it never deletes, and every item goes through the same
 * validation as an owner-console edit.
 */
import { sanitizePortfolioSettings, type PortfolioSettings } from '../src/utils/ownerGovernance.ts';
import { isValidPortfolioEntityId } from '../src/utils/portfolioContentValidation.ts';
import { DEFAULT_FESTIVE_SETTINGS, sanitizeFestiveSettings, type FestiveSettings } from '../src/utils/festiveCalendar.ts';
import {
  OWNER_ASSISTANT_CMS_COLLECTIONS,
  firestoreCollectionForCms,
  planCmsUpsert,
  type CmsUpsertPayload,
  type OwnerAssistantCmsCollection,
} from './ownerAssistantCms.ts';
import { planRulesAdd, type RulesAddPayload } from './ownerAssistantRules.ts';

export const BACKUP_FORMAT = 'mohammed-sufyan-portfolio-backup';
export const BACKUP_VERSION = 1;
/** Generous for this site's content; the restore route accepts up to 2 MB of JSON. */
export const BACKUP_MAX_ITEMS_PER_COLLECTION = 500;
export const BACKUP_MAX_RULES = 1000;

/** Firestore collections whose items can be soft-hidden as seeds (see ownerAssistantCms.ts). */
const SEED_HIDE_COLLECTIONS = new Set([
  'portfolio_certifications',
  'portfolio_awards',
  'portfolio_recommendations',
  'portfolio_disciplines',
]);

/** Server bookkeeping that a restore must not copy back. */
const DROPPED_FIELDS = new Set(['createdAt', 'updatedAt', 'authorUid', 'updatedByUid', 'createdByUid', 'deleted']);

export interface PortfolioBackup {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  createdAtIso: string;
  appVersion: string;
  settings: PortfolioSettings | null;
  /** Absent in backups made before v1.5.0. */
  festive?: FestiveSettings | null;
  cms: Record<OwnerAssistantCmsCollection, Array<Record<string, unknown>>>;
  seedHides: Array<{ collection: string; entityId: string }>;
  accessRules: Array<{ ruleId: string; ruleType: string; matchType: string; value: string; note: string }>;
}

export interface BackupSource {
  getDocument: (collection: string, id: string) => Promise<Record<string, unknown> | null>;
  listDocuments: (collection: string) => Promise<Array<{ id: string; data: Record<string, unknown> }>>;
}

/** Plain JSON: Firestore timestamps become ISO strings, bookkeeping fields are dropped. */
function toPlain(value: unknown, depth = 0): unknown {
  if (depth > 8 || value === null || value === undefined) return value ?? null;
  if (Array.isArray(value)) return value.map((v) => toPlain(v, depth + 1));
  if (typeof value === 'object') {
    const maybeTs = value as { toDate?: () => Date };
    if (typeof maybeTs.toDate === 'function') {
      try {
        return maybeTs.toDate().toISOString();
      } catch {
        return null;
      }
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (depth === 0 && DROPPED_FIELDS.has(k)) continue;
      out[k] = toPlain(v, depth + 1);
    }
    return out;
  }
  return value;
}

function emptyCms(): PortfolioBackup['cms'] {
  return Object.fromEntries(OWNER_ASSISTANT_CMS_COLLECTIONS.map((c) => [c, []])) as unknown as PortfolioBackup['cms'];
}

export async function buildPortfolioBackup(source: BackupSource, appVersion: string, now = new Date()): Promise<PortfolioBackup> {
  const [settingsDoc, festiveDoc, hides, rules, ...cmsLists] = await Promise.all([
    source.getDocument('portfolio_settings', 'global'),
    source.getDocument('portfolio_settings', 'festive'),
    source.listDocuments('portfolio_seed_hides'),
    source.listDocuments('access_rules'),
    ...OWNER_ASSISTANT_CMS_COLLECTIONS.map((c) => source.listDocuments(firestoreCollectionForCms(c))),
  ]);
  const cms = emptyCms();
  OWNER_ASSISTANT_CMS_COLLECTIONS.forEach((collection, i) => {
    cms[collection] = cmsLists[i]
      .filter((d) => d.data.deleted !== true)
      .slice(0, BACKUP_MAX_ITEMS_PER_COLLECTION)
      .map((d) => ({ ...(toPlain(d.data) as Record<string, unknown>), id: d.id }));
  });
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    createdAtIso: now.toISOString(),
    appVersion,
    settings: settingsDoc ? sanitizePortfolioSettings(settingsDoc as Partial<PortfolioSettings>) : null,
    festive: festiveDoc ? sanitizeFestiveSettings(festiveDoc) : null,
    cms,
    seedHides: hides
      .map((d) => ({ collection: String(d.data.collection || ''), entityId: String(d.data.entityId || '') }))
      .filter((h) => SEED_HIDE_COLLECTIONS.has(h.collection) && isValidPortfolioEntityId(h.entityId)),
    accessRules: rules
      .slice(0, BACKUP_MAX_RULES)
      .map((d) => ({
        ruleId: String(d.data.ruleId || d.id),
        ruleType: String(d.data.ruleType || ''),
        matchType: String(d.data.matchType || ''),
        value: String(d.data.value || ''),
        note: String(d.data.note || ''),
      })),
  };
}

export function parsePortfolioBackup(raw: unknown): { ok: true; backup: PortfolioBackup } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, error: 'Backup must be a JSON object.' };
  const src = raw as Record<string, unknown>;
  if (src.format !== BACKUP_FORMAT) return { ok: false, error: 'This file is not a portfolio backup.' };
  if (src.version !== BACKUP_VERSION) return { ok: false, error: `Unsupported backup version ${String(src.version)}.` };
  const cms = emptyCms();
  const rawCms = (src.cms && typeof src.cms === 'object' ? src.cms : {}) as Record<string, unknown>;
  for (const collection of OWNER_ASSISTANT_CMS_COLLECTIONS) {
    const items = rawCms[collection];
    if (items === undefined) continue;
    if (!Array.isArray(items)) return { ok: false, error: `cms.${collection} must be a list.` };
    if (items.length > BACKUP_MAX_ITEMS_PER_COLLECTION) return { ok: false, error: `cms.${collection} has too many items.` };
    cms[collection] = items.filter((i): i is Record<string, unknown> => Boolean(i) && typeof i === 'object' && !Array.isArray(i));
  }
  const hides = Array.isArray(src.seedHides) ? src.seedHides : [];
  const rules = Array.isArray(src.accessRules) ? src.accessRules : [];
  if (hides.length > BACKUP_MAX_ITEMS_PER_COLLECTION * 4 || rules.length > BACKUP_MAX_RULES) {
    return { ok: false, error: 'Backup has too many items.' };
  }
  return {
    ok: true,
    backup: {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      createdAtIso: typeof src.createdAtIso === 'string' ? src.createdAtIso.slice(0, 40) : '',
      appVersion: typeof src.appVersion === 'string' ? src.appVersion.slice(0, 20) : '',
      settings:
        src.settings && typeof src.settings === 'object' && !Array.isArray(src.settings)
          ? sanitizePortfolioSettings(src.settings as Partial<PortfolioSettings>)
          : null,
      festive:
        src.festive && typeof src.festive === 'object' && !Array.isArray(src.festive) ? sanitizeFestiveSettings(src.festive) : null,
      cms,
      seedHides: hides
        .map((h) => (h && typeof h === 'object' ? (h as Record<string, unknown>) : {}))
        .map((h) => ({ collection: String(h.collection || ''), entityId: String(h.entityId || '') })),
      accessRules: rules
        .map((r) => (r && typeof r === 'object' ? (r as Record<string, unknown>) : {}))
        .map((r) => ({
          ruleId: String(r.ruleId || ''),
          ruleType: String(r.ruleType || ''),
          matchType: String(r.matchType || ''),
          value: String(r.value || ''),
          note: String(r.note || ''),
        })),
    },
  };
}

type Action = 'create' | 'update' | 'unchanged';

export interface RestorePlan {
  settings: { changedKeys: string[]; patch: Partial<PortfolioSettings> } | null;
  festive: { changed: boolean; settings: FestiveSettings } | null;
  cms: Array<{ collection: OwnerAssistantCmsCollection; id: string; action: Action; payload: CmsUpsertPayload }>;
  seedHides: Array<{ collection: string; entityId: string; action: Exclude<Action, 'update'> }>;
  rules: Array<{ payload: RulesAddPayload; action: Exclude<Action, 'update'> }>;
  invalid: Array<{ where: string; error: string }>;
}

const stable = (value: unknown): string =>
  JSON.stringify(value, (_k, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)))
      : v
  );

function plannedPayload(collection: OwnerAssistantCmsCollection, item: Record<string, unknown>) {
  const id = typeof item.id === 'string' ? item.id : collection === 'experience' ? String(item.companyKey || '') : '';
  const planned = planCmsUpsert({ collection, id, draft: item });
  return { id, planned };
}

/** Compare a backup with the current content. Pure, so the preview and the apply agree. */
export function planPortfolioRestore(backup: PortfolioBackup, current: PortfolioBackup): RestorePlan {
  const plan: RestorePlan = { settings: null, festive: null, cms: [], seedHides: [], rules: [], invalid: [] };

  if (backup.settings) {
    const before = (current.settings ?? {}) as Record<string, unknown>;
    const after = backup.settings as unknown as Record<string, unknown>;
    const changedKeys = Object.keys(after).filter((k) => stable(after[k]) !== stable(before[k]));
    plan.settings = { changedKeys, patch: backup.settings };
  }

  if (backup.festive) {
    const changed = stable(backup.festive) !== stable(current.festive ?? DEFAULT_FESTIVE_SETTINGS);
    plan.festive = { changed, settings: backup.festive };
  }

  for (const collection of OWNER_ASSISTANT_CMS_COLLECTIONS) {
    const existing = new Map<string, string>();
    for (const item of current.cms[collection]) {
      const { id, planned } = plannedPayload(collection, item);
      if (id && planned.ok) existing.set(planned.plan.docId, stable(planned.plan.payload));
    }
    for (const item of backup.cms[collection]) {
      const { id, planned } = plannedPayload(collection, item);
      if (!id) {
        plan.invalid.push({ where: `${collection}`, error: 'Item has no id.' });
        continue;
      }
      if (!planned.ok) {
        plan.invalid.push({ where: `${collection}/${id}`, error: planned.error });
        continue;
      }
      if (planned.plan.docId !== id) {
        plan.invalid.push({ where: `${collection}/${id}`, error: 'Item id is not valid.' });
        continue;
      }
      const before = existing.get(id);
      const action: Action = before === undefined ? 'create' : before === stable(planned.plan.payload) ? 'unchanged' : 'update';
      plan.cms.push({ collection, id, action, payload: { collection, id, draft: item } });
    }
  }

  const currentHides = new Set(current.seedHides.map((h) => `${h.collection}/${h.entityId}`));
  for (const hide of backup.seedHides) {
    if (!SEED_HIDE_COLLECTIONS.has(hide.collection) || !isValidPortfolioEntityId(hide.entityId)) {
      plan.invalid.push({ where: `hidden/${hide.collection}/${hide.entityId}`.slice(0, 120), error: 'Not a hideable item.' });
      continue;
    }
    plan.seedHides.push({ ...hide, action: currentHides.has(`${hide.collection}/${hide.entityId}`) ? 'unchanged' : 'create' });
  }

  const currentRuleIds = new Set(current.accessRules.map((r) => r.ruleId));
  const currentRuleKeys = new Set(current.accessRules.map((r) => `${r.ruleType}|${r.matchType}|${r.value.toLowerCase()}`));
  for (const rule of backup.accessRules) {
    const payload = planRulesAdd(rule);
    if (!payload || !rule.ruleId) {
      plan.invalid.push({ where: `rule/${rule.ruleId || rule.value}`.slice(0, 120), error: 'Invalid access rule.' });
      continue;
    }
    const key = `${payload.ruleType}|${payload.matchType}|${payload.value.toLowerCase()}`;
    const action = currentRuleIds.has(payload.ruleId) || currentRuleKeys.has(key) ? 'unchanged' : 'create';
    plan.rules.push({ payload, action });
  }
  return plan;
}

export interface RestoreSummary {
  settingsChanged: string[];
  festiveChanged: boolean;
  cms: Record<string, Record<Action, number>>;
  seedHides: { create: number; unchanged: number };
  rules: { create: number; unchanged: number };
  invalid: Array<{ where: string; error: string }>;
  invalidCount: number;
  changes: number;
}

export function summarizeRestorePlan(plan: RestorePlan): RestoreSummary {
  const cms: RestoreSummary['cms'] = {};
  for (const c of OWNER_ASSISTANT_CMS_COLLECTIONS) cms[c] = { create: 0, update: 0, unchanged: 0 };
  for (const item of plan.cms) cms[item.collection][item.action] += 1;
  const seedHides = {
    create: plan.seedHides.filter((h) => h.action === 'create').length,
    unchanged: plan.seedHides.filter((h) => h.action === 'unchanged').length,
  };
  const rules = {
    create: plan.rules.filter((r) => r.action === 'create').length,
    unchanged: plan.rules.filter((r) => r.action === 'unchanged').length,
  };
  const settingsChanged = plan.settings?.changedKeys ?? [];
  const cmsChanges = plan.cms.filter((i) => i.action !== 'unchanged').length;
  const festiveChanged = Boolean(plan.festive?.changed);
  return {
    settingsChanged,
    festiveChanged,
    cms,
    seedHides,
    rules,
    invalid: plan.invalid.slice(0, 20),
    invalidCount: plan.invalid.length,
    changes: (settingsChanged.length ? 1 : 0) + (festiveChanged ? 1 : 0) + cmsChanges + seedHides.create + rules.create,
  };
}

export interface RestoreDeps {
  saveSettings: (patch: Record<string, unknown>) => Promise<{ ok: true } | { ok: false; error: string }>;
  saveFestive: (settings: FestiveSettings) => Promise<boolean>;
  upsertCms: (payload: CmsUpsertPayload) => Promise<{ ok: true } | { ok: false; error: string }>;
  hideSeed: (collection: string, entityId: string) => Promise<boolean>;
  addRule: (payload: RulesAddPayload) => Promise<{ ok: true } | { ok: false; error: string }>;
  syncRules: () => Promise<boolean>;
}

export async function applyPortfolioRestore(
  plan: RestorePlan,
  deps: RestoreDeps
): Promise<{ applied: number; failed: Array<{ where: string; error: string }> }> {
  let applied = 0;
  const failed: Array<{ where: string; error: string }> = [];
  if (plan.settings && plan.settings.changedKeys.length) {
    const saved = await deps.saveSettings(plan.settings.patch as Record<string, unknown>);
    if (saved.ok) applied += 1;
    else failed.push({ where: 'settings', error: saved.error });
  }
  if (plan.festive?.changed) {
    if (await deps.saveFestive(plan.festive.settings)) applied += 1;
    else failed.push({ where: 'festive', error: 'Unable to save festive themes.' });
  }
  for (const item of plan.cms) {
    if (item.action === 'unchanged') continue;
    const saved = await deps.upsertCms(item.payload);
    if (saved.ok) applied += 1;
    else failed.push({ where: `${item.collection}/${item.id}`, error: saved.error });
  }
  // After CMS upserts, which clear the hide marker of any item they save.
  for (const hide of plan.seedHides) {
    if (hide.action === 'unchanged') continue;
    if (await deps.hideSeed(hide.collection, hide.entityId)) applied += 1;
    else failed.push({ where: `hidden/${hide.collection}/${hide.entityId}`, error: 'Unable to hide item.' });
  }
  let rulesAdded = 0;
  for (const rule of plan.rules) {
    if (rule.action === 'unchanged') continue;
    const saved = await deps.addRule(rule.payload);
    if (saved.ok) {
      applied += 1;
      rulesAdded += 1;
    } else failed.push({ where: `rule/${rule.payload.ruleId}`, error: saved.error });
  }
  if (rulesAdded && !(await deps.syncRules())) {
    failed.push({ where: 'rules', error: 'Rules were saved but the server policy could not be refreshed. Open Allow / Block Rules and save.' });
  }
  return { applied, failed };
}

/** Counts for the owner assistant: what a backup made now would contain. */
export function describeBackup(backup: PortfolioBackup) {
  return {
    createdAtIso: backup.createdAtIso,
    appVersion: backup.appVersion,
    settingsSaved: Boolean(backup.settings),
    festiveSaved: Boolean(backup.festive),
    cms: Object.fromEntries(OWNER_ASSISTANT_CMS_COLLECTIONS.map((c) => [c, backup.cms[c].length])),
    hiddenSeedItems: backup.seedHides.length,
    accessRules: backup.accessRules.length,
    excluded: 'Inquiries, CV downloads, chats, audit logs, delegates, and site translations are not included.',
  };
}
