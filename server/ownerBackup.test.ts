import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_PORTFOLIO_SETTINGS } from '../src/utils/ownerGovernance.ts';
import {
  BACKUP_FORMAT,
  BACKUP_VERSION,
  applyPortfolioRestore,
  buildPortfolioBackup,
  describeBackup,
  parsePortfolioBackup,
  planPortfolioRestore,
  summarizeRestorePlan,
  type BackupSource,
} from './ownerBackup.ts';

const cert = {
  id: 'cert-aws-sa',
  title: 'AWS Solutions Architect',
  issuer: 'Amazon',
  issueDate: 'JAN 2026',
  category: 'cloud',
  skills: ['AWS'],
};

function source(docs: Record<string, Array<{ id: string; data: Record<string, unknown> }>>, settings: Record<string, unknown> | null): BackupSource {
  return {
    getDocument: async () => settings,
    listDocuments: async (collection) => docs[collection] ?? [],
  };
}

describe('owner backup', () => {
  it('builds a backup without deleted items or bookkeeping fields', async () => {
    const backup = await buildPortfolioBackup(
      source(
        {
          portfolio_certifications: [
            { id: 'cert-aws-sa', data: { ...cert, updatedAt: { toDate: () => new Date(0) }, authorUid: 'u1' } },
            { id: 'cert-old', data: { ...cert, deleted: true } },
          ],
          portfolio_seed_hides: [
            { id: 'h1', data: { collection: 'portfolio_awards', entityId: 'award-1' } },
            { id: 'h2', data: { collection: 'inquiries', entityId: 'x' } },
          ],
          access_rules: [{ id: 'r1', data: { ruleType: 'block', matchType: 'domain', value: 'spam.test', note: '' } }],
        },
        { ...DEFAULT_PORTFOLIO_SETTINGS, enableRoleFit: false }
      ),
      '1.4.0',
      new Date('2026-12-18T00:00:00Z')
    );
    expect(backup).toMatchObject({ format: BACKUP_FORMAT, version: BACKUP_VERSION, appVersion: '1.4.0' });
    expect(backup.cms.credentials).toEqual([cert]);
    expect(backup.seedHides).toEqual([{ collection: 'portfolio_awards', entityId: 'award-1' }]);
    expect(backup.accessRules[0]).toMatchObject({ ruleId: 'r1', value: 'spam.test' });
    expect(backup.settings?.enableRoleFit).toBe(false);
    expect(describeBackup(backup)).toMatchObject({ settingsSaved: true, accessRules: 1, hiddenSeedItems: 1 });
  });

  it('rejects files that are not backups', () => {
    expect(parsePortfolioBackup('x')).toMatchObject({ ok: false });
    expect(parsePortfolioBackup({ format: 'other' })).toMatchObject({ ok: false });
    expect(parsePortfolioBackup({ format: BACKUP_FORMAT, version: 99 })).toMatchObject({ ok: false });
    expect(parsePortfolioBackup({ format: BACKUP_FORMAT, version: BACKUP_VERSION, cms: { credentials: 'x' } })).toMatchObject({ ok: false });
  });

  it('plans create / update / unchanged and collects invalid items', async () => {
    const empty = await buildPortfolioBackup(source({}, { ...DEFAULT_PORTFOLIO_SETTINGS }), '1.4.0');
    const current = { ...empty, cms: { ...empty.cms, credentials: [cert] } };
    const parsed = parsePortfolioBackup({
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      settings: { ...DEFAULT_PORTFOLIO_SETTINGS, enableRoleFit: false },
      cms: {
        credentials: [
          cert,
          { ...cert, id: 'cert-gcp', title: 'Google Cloud Architect', issuer: 'Google' },
          { ...cert, id: 'cert-bad', title: 'ab' },
          { ...cert, id: '../escape' },
        ],
      },
      seedHides: [
        { collection: 'portfolio_awards', entityId: 'award-1' },
        { collection: 'users', entityId: 'x' },
      ],
      accessRules: [
        { ruleId: 'r1', ruleType: 'block', matchType: 'domain', value: 'spam.test', note: '' },
        { ruleId: 'r2', ruleType: 'block', matchType: 'ip', value: 'not-an-ip', note: '' },
      ],
    });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const plan = planPortfolioRestore(parsed.backup, current);
    const summary = summarizeRestorePlan(plan);
    expect(summary.settingsChanged).toEqual(['enableRoleFit']);
    expect(summary.cms.credentials).toEqual({ create: 1, update: 0, unchanged: 1 });
    expect(summary.seedHides).toEqual({ create: 1, unchanged: 0 });
    expect(summary.rules).toEqual({ create: 1, unchanged: 0 });
    expect(summary.invalidCount).toBe(4);
    expect(summary.changes).toBe(4);

    const deps = {
      saveSettings: vi.fn(async () => ({ ok: true as const })),
      saveFestive: vi.fn(async () => true),
      upsertCms: vi.fn(async () => ({ ok: true as const })),
      hideSeed: vi.fn(async () => true),
      addRule: vi.fn(async () => ({ ok: false as const, error: 'nope' })),
      syncRules: vi.fn(async () => true),
    };
    const result = await applyPortfolioRestore(plan, deps);
    expect(result.applied).toBe(3);
    expect(result.failed).toEqual([{ where: 'rule/r1', error: 'nope' }]);
    expect(deps.upsertCms).toHaveBeenCalledTimes(1);
    expect(deps.syncRules).not.toHaveBeenCalled();
    expect(deps.saveFestive).not.toHaveBeenCalled();
  });

  it('backs up festive themes and restores them only when they differ', async () => {
    const festive = { enabled: false, festivals: { christmas: { mode: 'off', banner: false, title: 'Season’s greetings', subtitle: '' } } };
    const backup = await buildPortfolioBackup(
      { getDocument: async (_c, id) => (id === 'festive' ? festive : null), listDocuments: async () => [] },
      '1.5.0'
    );
    expect(backup.festive?.enabled).toBe(false);
    expect(backup.festive?.festivals.christmas).toEqual({ mode: 'off', banner: false, title: 'Season’s greetings', subtitle: '' });
    expect(backup.festive?.festivals.eidfitr.mode).toBe('auto');

    const empty = await buildPortfolioBackup(source({}, null), '1.5.0');
    const parsed = parsePortfolioBackup(JSON.parse(JSON.stringify(backup)));
    if (!parsed.ok) throw new Error(parsed.error);
    const plan = planPortfolioRestore(parsed.backup, empty);
    expect(summarizeRestorePlan(plan)).toMatchObject({ festiveChanged: true, changes: 1 });
    expect(summarizeRestorePlan(planPortfolioRestore(parsed.backup, backup)).festiveChanged).toBe(false);

    const saveFestive = vi.fn(async () => true);
    const result = await applyPortfolioRestore(plan, {
      saveSettings: vi.fn(async () => ({ ok: true as const })),
      saveFestive,
      upsertCms: vi.fn(async () => ({ ok: true as const })),
      hideSeed: vi.fn(async () => true),
      addRule: vi.fn(async () => ({ ok: true as const })),
      syncRules: vi.fn(async () => true),
    });
    expect(result.applied).toBe(1);
    expect(saveFestive).toHaveBeenCalledWith(expect.objectContaining({ enabled: false }));

    const legacy = parsePortfolioBackup({ format: BACKUP_FORMAT, version: BACKUP_VERSION });
    if (!legacy.ok) throw new Error(legacy.error);
    expect(planPortfolioRestore(legacy.backup, backup).festive).toBeNull();
  });
});
