import { describe, expect, it, vi, beforeEach } from 'vitest';
import { planCmsUpsert } from './ownerAssistantCms.ts';
import * as firebaseAdmin from './firebaseAdmin.ts';

describe('ownerAssistantCms planCmsUpsert', () => {
  beforeEach(() => {
    vi.spyOn(firebaseAdmin, 'adminFirestoreDocExists').mockResolvedValue(false);
  });

  it('validates certification drafts', () => {
    const ok = planCmsUpsert({
      collection: 'credentials',
      draft: {
        title: 'AWS Solutions Architect',
        issuer: 'Amazon',
        issueDate: 'JAN 2026',
        category: 'cloud',
        skills: ['AWS'],
      },
    });
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(ok.plan.docId).toMatch(/^cert-/);
  });

  it('rejects short certification title', () => {
    const out = planCmsUpsert({
      collection: 'credentials',
      draft: { title: 'ab', issuer: 'Amazon', issueDate: 'JAN 2026' },
    });
    expect(out.ok).toBe(false);
  });
});