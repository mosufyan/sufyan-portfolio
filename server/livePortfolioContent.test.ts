import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = vi.hoisted(() => ({
  configured: true,
  collections: {} as Record<string, Array<{ id: string; data: Record<string, unknown> }>>,
}));

vi.mock('./firebaseAdmin.ts', () => ({
  isFirebaseAdminConfigured: () => store.configured,
  adminListFirestoreDocuments: async (name: string) => store.collections[name] ?? [],
  adminGetFirestoreDocument: async () => null,
}));

const live = await import('./livePortfolioContent.ts');
const seed = await import('../src/data/portfolioData.ts');

const newAward = {
  id: 'award-cisco-new',
  data: {
    title: 'Play to Win Connected',
    organization: 'Cisco Systems Inc.',
    date: 'DEC 2026',
    category: 'Recognition',
    description: 'Delivery',
    deleted: false,
  },
};

describe('live portfolio content', () => {
  beforeEach(() => {
    store.configured = true;
    store.collections = {};
  });

  it('adds CMS items, hides removed seeds and updates the counts', async () => {
    const hiddenCert = seed.CERTIFICATIONS[0]!.id;
    store.collections = {
      portfolio_awards: [newAward, { id: 'award-draft', data: { ...newAward.data, deleted: true } }],
      portfolio_seed_hides: [{ id: 'h', data: { collection: 'portfolio_certifications', entityId: hiddenCert } }],
    };
    const listener = vi.fn();
    const off = live.onLivePortfolioContentChange(listener);

    expect(await live.refreshLivePortfolioContent()).toBe(true);
    expect(live.AWARDS).toHaveLength(seed.AWARDS.length + 1);
    expect(live.AWARDS.some((a) => a.id === 'award-draft')).toBe(false);
    expect(live.CERTIFICATIONS).toHaveLength(seed.CERTIFICATIONS.length - 1);
    expect(live.STATS[1]!.value).toBe(`${seed.CERTIFICATIONS.length - 1}x`);
    expect(live.STATS[2]!.value).toBe(`${seed.AWARDS.length + 1}+`);
    const cisco = live.AWARDS_BY_ORGANIZATION.find((g) => g.organization.includes('Cisco'))!;
    expect(cisco.awards.some((a) => a.id === 'award-cisco-new')).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);

    expect(await live.refreshLivePortfolioContent()).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);
    off();
  });

  it('keeps the seed data without Firebase Admin', async () => {
    store.configured = false;
    expect(await live.refreshLivePortfolioContent()).toBe(false);
  });
});
