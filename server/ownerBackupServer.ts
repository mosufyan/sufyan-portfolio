import { refreshLivePortfolioContent } from './livePortfolioContent.ts';
/** HTTP routes for owner backup export and restore (primary owner only). */
import type { Express, Request, Response } from 'express';
import {
  generateAuditId,
  sanitizeAdminAuditPayload,
  type CompactAccessRule,
} from '../src/utils/ownerGovernance.ts';
import { APP_VERSION } from './appVersion.ts';
import {
  adminGetFirestoreDocument,
  adminListFirestoreDocuments,
  adminSetFirestoreDocument,
  adminWriteAdminAuditLog,
  isFirebaseAdminConfigured,
} from './firebaseAdmin.ts';
import { applyCmsUpsert } from './ownerAssistantCms.ts';
import { applyAccessRuleAdd, loadCompactAccessRulesFromFirestore } from './ownerAssistantRules.ts';
import { saveOwnerSettingsPatch } from './ownerAssistantSettings.ts';
import {
  applyPortfolioRestore,
  buildPortfolioBackup,
  describeBackup,
  parsePortfolioBackup,
  planPortfolioRestore,
  summarizeRestorePlan,
} from './ownerBackup.ts';

export const BACKUP_RESTORE_PATH = '/api/owner/backup/restore';

type Actor = { ok: true; uid: string; email: string; role: 'owner' | 'delegate' } | { ok: false; error: string };

export interface OwnerBackupRouteDeps {
  verifyActor: (req: Request, res: Response) => Promise<Actor>;
  rejectOrigin: (req: Request, res: Response) => boolean;
  enforceRateLimit: (
    res: Response,
    namespace: 'telemetry',
    key: string,
    options: { maxRequests: number; error: string }
  ) => Promise<boolean>;
  getRuntimePolicy: () => object;
  saveRuntimePolicy: (next: Record<string, unknown>) => Promise<boolean>;
  saveRuntimeAccessRules: (rules: CompactAccessRule[]) => Promise<boolean>;
}

const source = { getDocument: adminGetFirestoreDocument, listDocuments: adminListFirestoreDocuments };

export async function currentBackupDescription() {
  return describeBackup(await buildPortfolioBackup(source, APP_VERSION));
}

async function audit(uid: string, email: string, summary: string): Promise<void> {
  const payload = sanitizeAdminAuditPayload({
    auditId: generateAuditId(),
    eventType: 'cms_mutated',
    actorEmail: email,
    actorUid: uid,
    summary,
    userAgent: 'owner-backup',
    timezone: 'UTC',
    hostname: 'server',
  });
  if (payload) await adminWriteAdminAuditLog(payload as unknown as Record<string, unknown>).catch(() => undefined);
}

export function registerOwnerBackupRoutes(app: Express, deps: OwnerBackupRouteDeps): void {
  const primaryOwner = async (req: Request, res: Response) => {
    const actor = await deps.verifyActor(req, res);
    if (!actor.ok) {
      res.status(401).json({ error: actor.error });
      return null;
    }
    if (actor.role !== 'owner') {
      res.status(403).json({ error: 'Only the primary portfolio owner can back up or restore content.' });
      return null;
    }
    if (!isFirebaseAdminConfigured()) {
      res.status(503).json({ error: 'Firestore is not configured on this server.' });
      return null;
    }
    return actor;
  };

  app.get('/api/owner/backup', async (req: Request, res: Response) => {
    try {
      const actor = await primaryOwner(req, res);
      if (!actor) return;
      if (
        await deps.enforceRateLimit(res, 'telemetry', `owner-backup:${actor.uid}`, {
          maxRequests: 10,
          error: 'Too many backups. Try again in a few minutes.',
        })
      ) {
        return;
      }
      const backup = await buildPortfolioBackup(source, APP_VERSION);
      const stamp = backup.createdAtIso.slice(0, 10);
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Disposition', `attachment; filename="portfolio-backup-${stamp}.json"`);
      res.status(200).json(backup);
    } catch {
      res.status(500).json({ error: 'Unable to build the backup.' });
    }
  });

  app.post(BACKUP_RESTORE_PATH, async (req: Request, res: Response) => {
    try {
      if (!req.is('application/json')) {
        res.status(415).json({ error: 'Content-Type must be application/json.' });
        return;
      }
      if (deps.rejectOrigin(req, res)) return;
      const actor = await primaryOwner(req, res);
      if (!actor) return;
      if (
        await deps.enforceRateLimit(res, 'telemetry', `owner-restore:${actor.uid}`, {
          maxRequests: 10,
          error: 'Too many restore attempts. Try again in a few minutes.',
        })
      ) {
        return;
      }
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as { backup?: unknown; apply?: unknown };
      const parsed = parsePortfolioBackup(body.backup);
      if (!parsed.ok) {
        res.status(400).json({ error: parsed.error });
        return;
      }
      const current = await buildPortfolioBackup(source, APP_VERSION);
      const plan = planPortfolioRestore(parsed.backup, current);
      const summary = summarizeRestorePlan(plan);
      if (body.apply !== true) {
        res.status(200).json({ ok: true, applied: false, summary, backupCreatedAtIso: parsed.backup.createdAtIso });
        return;
      }
      const result = await applyPortfolioRestore(plan, {
        saveSettings: async (patch) => {
          const saved = await saveOwnerSettingsPatch(actor.uid, patch, deps.getRuntimePolicy(), deps.saveRuntimePolicy);
          return saved.ok ? { ok: true as const } : saved;
        },
        saveFestive: (settings) =>
          adminSetFirestoreDocument('portfolio_settings', 'festive', { ...settings, updatedByUid: actor.uid }),
        upsertCms: async (payload) => {
          const saved = await applyCmsUpsert(actor.uid, payload);
          return saved.ok ? { ok: true as const } : saved;
        },
        hideSeed: (collection, entityId) =>
          adminSetFirestoreDocument(
            'portfolio_seed_hides',
            `${collection}__${entityId}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128),
            { collection, entityId, authorUid: actor.uid }
          ),
        addRule: async (payload) => {
          const saved = await applyAccessRuleAdd(actor.uid, payload);
          return saved.ok ? { ok: true as const } : saved;
        },
        syncRules: async () => deps.saveRuntimeAccessRules(await loadCompactAccessRulesFromFirestore()),
      });
      void refreshLivePortfolioContent();
      await audit(
        actor.uid,
        actor.email,
        `Backup restore (${parsed.backup.createdAtIso.slice(0, 10) || 'undated'}): ${result.applied} applied, ${result.failed.length} failed`
      );
      res.status(200).json({ ok: true, applied: true, summary, result });
    } catch {
      res.status(500).json({ error: 'Unable to restore the backup.' });
    }
  });
}
