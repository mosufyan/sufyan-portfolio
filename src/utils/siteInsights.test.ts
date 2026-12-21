import { describe, expect, it } from 'vitest';
import {
  SKILL_FILTER_KEY_CAP,
  applyInsightsBeacon,
  emptyEngagement,
  emptyVitals,
  formatVitalValue,
  mergeEngagement,
  mergeVitals,
  normalizeSkillLabel,
  parseInsightsBeacon,
  sanitizeEngagement,
  sanitizeVitals,
  summarizeInsights,
  summarizeVital,
  vitalBucket,
} from './siteInsights';

describe('site insights beacon parsing', () => {
  it('keeps valid parts and drops the rest', () => {
    const beacon = parseInsightsBeacon({
      device: 'mobile',
      vitals: [
        { name: 'LCP', value: 1800 },
        { name: 'LCP', value: 9000 },
        { name: 'CLS', value: 99 },
        { name: 'FID', value: 10 },
        { name: 'INP', value: -1 },
      ],
      sections: [
        { id: 'skills', seconds: 12.4, viewed: true },
        { id: 'skills', seconds: 50 },
        { id: 'admin', seconds: 5 },
        { id: 'contact', seconds: 99999 },
        { id: 'education', seconds: 0, viewed: false },
      ],
      scroll: { from: 25, to: 75 },
      skills: ['Kubernetes', '<script>', 'Kubernetes', 'x'.repeat(41)],
    });
    expect(beacon).toEqual({
      device: 'mobile',
      vitals: [{ name: 'LCP', value: 1800 }],
      sections: [
        { id: 'skills', seconds: 12, viewed: true },
        { id: 'contact', seconds: 1800, viewed: false },
      ],
      scroll: { from: 25, to: 75 },
      skills: ['Kubernetes'],
      arcade: null,
    });
  });

  it('rejects empty, non-object, and backwards scroll beacons', () => {
    expect(parseInsightsBeacon(null)).toBeNull();
    expect(parseInsightsBeacon([])).toBeNull();
    expect(parseInsightsBeacon({ device: 'desktop' })).toBeNull();
    expect(parseInsightsBeacon({ scroll: { from: 75, to: 50 } })).toBeNull();
    expect(parseInsightsBeacon({ scroll: { from: 0, to: 33 } })).toBeNull();
  });

  it('only accepts display-safe skill labels', () => {
    expect(normalizeSkillLabel('  C++  ')).toBe('C++');
    expect(normalizeSkillLabel('Zero Trust (ZTNA)')).toBe('Zero Trust (ZTNA)');
    expect(normalizeSkillLabel('a<b')).toBe('');
    expect(normalizeSkillLabel(42)).toBe('');
  });
});

describe('site insights aggregation', () => {
  it('buckets vitals on the Google thresholds', () => {
    expect(vitalBucket('LCP', 2500)).toBe(3);
    expect(vitalBucket('LCP', 2501)).toBe(4);
    expect(vitalBucket('LCP', 50000)).toBe(8);
    expect(vitalBucket('CLS', 0)).toBe(0);
  });

  it('applies a beacon as counters', () => {
    const beacon = parseInsightsBeacon({
      device: 'desktop',
      vitals: [{ name: 'INP', value: 120 }],
      sections: [{ id: 'experience', seconds: 30, viewed: true }],
      scroll: { from: 0, to: 50 },
      skills: ['AWS'],
    })!;
    const once = applyInsightsBeacon(emptyVitals(), emptyEngagement(), beacon);
    const twice = applyInsightsBeacon(once.vitals, once.engagement, beacon);
    expect(twice.vitals.INP.desktop[vitalBucket('INP', 120)]).toBe(2);
    expect(twice.vitals.INP.mobile.every((n) => n === 0)).toBe(true);
    expect(twice.engagement.sections.experience).toEqual({ views: 2, seconds: 60 });
    expect(twice.engagement.scrollDepth).toEqual({ 25: 2, 50: 2, 75: 0, 100: 0 });
    expect(twice.engagement.skillFilters).toEqual({ AWS: 2 });
  });

  it('counts skills case-insensitively and caps distinct keys', () => {
    let engagement = emptyEngagement();
    for (let i = 0; i < SKILL_FILTER_KEY_CAP + 5; i++) {
      engagement = applyInsightsBeacon(emptyVitals(), engagement, { device: 'desktop', vitals: [], sections: [], scroll: null, skills: [`Skill ${i}`], arcade: null }).engagement;
    }
    engagement = applyInsightsBeacon(emptyVitals(), engagement, { device: 'desktop', vitals: [], sections: [], scroll: null, skills: ['skill 0'], arcade: null }).engagement;
    expect(Object.keys(engagement.skillFilters)).toHaveLength(SKILL_FILTER_KEY_CAP);
    expect(engagement.skillFilters['Skill 0']).toBe(2);
  });

  it('merges replicas with max and sanitizes stored state', () => {
    const a = emptyVitals();
    const b = emptyVitals();
    a.LCP.mobile[0] = 5;
    b.LCP.mobile[0] = 3;
    b.LCP.mobile[1] = 7;
    expect(mergeVitals(a, b).LCP.mobile.slice(0, 2)).toEqual([5, 7]);

    const ea = sanitizeEngagement({ sections: { skills: { views: 2, seconds: 9 } }, roleFitRuns: 4, skillFilters: { '<x>': 3, AWS: 1 } });
    const eb = sanitizeEngagement({ sections: { skills: { views: 1, seconds: 20 } }, roleFitRuns: 1 });
    expect(ea.skillFilters).toEqual({ AWS: 1 });
    const merged = mergeEngagement(ea, eb);
    expect(merged.sections.skills).toEqual({ views: 2, seconds: 20 });
    expect(merged.roleFitRuns).toBe(4);
    expect(sanitizeVitals({ LCP: { mobile: [-1, 'x', 2.9] } }).LCP.mobile.slice(0, 3)).toEqual([0, 0, 2]);
  });
});

describe('site insights summaries', () => {
  it('reports p75, rating, and good/poor shares', () => {
    const buckets = new Array(9).fill(0);
    buckets[1] = 6;
    buckets[3] = 2;
    buckets[8] = 2;
    const s = summarizeVital('LCP', buckets, 'all');
    expect(s).toMatchObject({ samples: 10, p75: 2500, p75Open: false, rating: 'good', goodPct: 80, poorPct: 20 });
    expect(summarizeVital('LCP', new Array(9).fill(0), 'all').rating).toBe('none');
    const open = new Array(9).fill(0);
    open[8] = 1;
    expect(summarizeVital('LCP', open, 'mobile')).toMatchObject({ p75: 10000, p75Open: true, rating: 'poor' });
  });

  it('combines devices and averages section time', () => {
    const vitals = emptyVitals();
    vitals.TTFB.mobile[0] = 1;
    vitals.TTFB.desktop[0] = 3;
    const engagement = emptyEngagement();
    engagement.sections.skills = { views: 4, seconds: 50 };
    engagement.skillFilters = { AWS: 1, Python: 3 };
    const summary = summarizeInsights(vitals, engagement);
    expect(summary.vitals.find((v) => v.metric === 'TTFB' && v.device === 'all')?.samples).toBe(4);
    expect(summary.sections.find((s) => s.id === 'skills')?.avgSeconds).toBe(13);
    expect(summary.topSkills[0]).toEqual({ skill: 'Python', count: 3 });
  });

  it('formats values for display', () => {
    expect(formatVitalValue('LCP', 2500)).toBe('≤ 2.5 s');
    expect(formatVitalValue('INP', 200)).toBe('≤ 200 ms');
    expect(formatVitalValue('CLS', 1, true)).toBe('> 1.00');
    expect(formatVitalValue('FCP', null)).toBe('—');
  });

  it('counts arcade opens, runs, players and top scores, capped and limited to known games', () => {
    const beacon = parseInsightsBeacon({
      arcade: {
        opens: 99,
        newPlayers: 5,
        games: [
          { id: 'techle', plays: 2, finishes: 5, seconds: 120, newPlayers: 3, best: 99999 },
          { id: 'techle', plays: 9 },
          { id: 'doom', plays: 3 },
          { id: 'packet-runner', plays: 1, finishes: 1, seconds: 99999, newPlayers: 1, best: 4200 },
          { id: 'code-typer', seconds: 30, newPlayers: 1, best: 80 },
        ],
      },
    });
    expect(beacon?.arcade).toEqual({
      opens: 10,
      newPlayers: 1,
      games: [
        { id: 'techle', plays: 2, finishes: 2, seconds: 120, newPlayers: 1, best: 600 },
        { id: 'packet-runner', plays: 1, finishes: 1, seconds: 3600, newPlayers: 1, best: 4200 },
        // No run started or finished: no player and no score.
        { id: 'code-typer', plays: 0, finishes: 0, seconds: 30, newPlayers: 0, best: 0 },
      ],
    });
    const { engagement } = applyInsightsBeacon(emptyVitals(), emptyEngagement(), beacon!);
    const again = applyInsightsBeacon(emptyVitals(), engagement, beacon!).engagement;
    expect(again.arcade.opens).toBe(20);
    expect(again.arcade.players).toBe(2);
    expect(again.arcade.games.techle).toEqual({ plays: 4, finishes: 4, seconds: 240, players: 2, topScore: 600 });
    const summary = summarizeInsights(emptyVitals(), sanitizeEngagement(JSON.parse(JSON.stringify(again))));
    expect(summary.arcade).toMatchObject({ plays: 6, players: 2 });
    expect(summary.arcade.games[0]).toMatchObject({ id: 'techle', label: 'Techle', avgSeconds: 60, players: 2, topScore: 600 });
    expect(summary.arcade.games[1]).toMatchObject({ id: 'packet-runner', topScore: 4200 });
    expect(mergeEngagement(again, emptyEngagement()).arcade.games['packet-runner']).toMatchObject({ plays: 2, topScore: 4200 });
    // Stored state is re-capped on read.
    const tampered = JSON.parse(JSON.stringify(again));
    tampered.arcade.games.techle.topScore = 1e9;
    expect(sanitizeEngagement(tampered).arcade.games.techle.topScore).toBe(600);
    expect(parseInsightsBeacon({ arcade: { opens: 0, games: [] } })).toBeNull();
  });
});
