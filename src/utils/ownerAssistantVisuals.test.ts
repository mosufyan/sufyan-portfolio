import { describe, expect, it } from 'vitest';
import { parseAssistantChart } from './assistantCharts';
import { auditChart, countLastDays, statsCharts } from './ownerAssistantVisuals';
import { emptyEngagement, emptyVitals, summarizeInsights } from './siteInsights';

const charts = (markdown: string) =>
  [...markdown.matchAll(/```chart\s([\s\S]*?)```/g)].map((m) => parseAssistantChart(m[1])!);
const data = {
  site: { pageviews: 10, pageviewUnique: 4, ogByTrack: { ai: 2, security: 1 } },
  inquiries: { total: 3, new: 1, byStatus: { new: 1, replied: 2 }, last14Days: [{ day: 'Dec 1', count: 3 }] },
  cvDownloads: { total: 2, byRisk: { low: 1, high: 1 } },
  chat: { botQuestions: 5, localeUsage: { 'en-US': 5 } },
};

describe('owner charts', () => {
  it.each([
    ['overview', 'Overview'],
    ['site', 'Site activity'],
    ['shares', 'Link shares by track'],
    ['inquiries', 'Inquiries by status'],
    ['cv_risk', 'CV downloads by risk'],
    ['chat', 'Chat activity'],
  ] as const)('%s', (topic, title) => {
    expect(charts(statsCharts(topic, data))[0].title).toBe(title);
  });

  it('uses the real numbers, and leaves out charts with nothing in them', () => {
    expect(charts(statsCharts('site', data))[0].items[0]).toMatchObject({ value: 10, second: 4 });
    expect(statsCharts('cv', { cvDownloads: {} })).toBe('');
    expect(auditChart([{ eventType: 'a' }])).toBe('');
  });

  it('counts days up to today, including empty ones', () => {
    const now = Date.UTC(2026, 11, 18, 12);
    const days = countLastDays([now, now - 86_400_000, now - 40 * 86_400_000], 3, now);
    expect(days).toEqual([
      { day: 'Dec 16', count: 0 },
      { day: 'Dec 17', count: 1 },
      { day: 'Dec 18', count: 1 },
    ]);
  });

  it('charts performance and engagement from site insights', () => {
    const vitals = emptyVitals();
    vitals.LCP.mobile[1] = 4;
    const engagement = emptyEngagement();
    engagement.sections.skills = { views: 2, seconds: 40 };
    engagement.scrollDepth[25] = 3;
    const site = { insights: summarizeInsights(vitals, engagement) };
    const perf = charts(statsCharts('performance', { site }));
    expect(perf.map((c) => c.title)).toEqual(['Core Web Vitals (75th percentile)', 'Visits with a good score']);
    expect(perf[1].items).toEqual([expect.objectContaining({ label: 'LCP', value: 100 })]);
    const engage = charts(statsCharts('engagement', { site }));
    expect(engage[0].items).toEqual([expect.objectContaining({ label: 'Skills', value: 20 })]);
    expect(engage[1].title).toBe('Page views by scroll depth');
    expect(statsCharts('performance', { site: {} })).toBe('');
  });

  it('charts arcade plays and does not fall back to site activity', () => {
    const engagement = emptyEngagement();
    engagement.arcade.opens = 4;
    engagement.arcade.players = 2;
    engagement.arcade.games.techle = { plays: 3, finishes: 2, seconds: 120, players: 2, topScore: 40 };
    const site = { pageviews: 99, insights: summarizeInsights(emptyVitals(), engagement) };
    const arcade = charts(statsCharts('arcade', { site }));
    expect(arcade.map((chart) => chart.title)).toEqual(['Arcade activity', 'Arcade plays by game']);
    expect(arcade[0].items).toEqual([
      expect.objectContaining({ label: 'Opens', value: 4 }),
      expect.objectContaining({ label: 'Plays', value: 3 }),
      expect.objectContaining({ label: 'Players', value: 2 }),
    ]);
    expect(arcade[1].items[0]).toMatchObject({ label: 'Techle', value: 3, second: 2 });
    expect(statsCharts('arcade', { site: { pageviews: 99 } })).toBe('');
    expect(statsCharts('arcade', { site })).not.toContain('Site activity');
  });

  it('names chat languages instead of showing codes', () => {
    expect(statsCharts('chat', { chat: { botQuestions: 3, localeUsage: { 'ur-IN': 2, 'en-US': 1 } } })).toContain('"Urdu"');
  });

  it('survives anything a model writes', () => {
    for (const raw of ['', 'null', '{}', '{"items":[]}', '{"items":[null]}', '{"type":"timeline","items":[{"label":"x"}]}']) {
      expect(() => parseAssistantChart(raw)).not.toThrow();
    }
    expect(parseAssistantChart('{"type":"pie","items":[{"label":"a","value":"-3"}]}')).toMatchObject({ type: 'bars', items: [{ value: 0 }] });
  });
});
