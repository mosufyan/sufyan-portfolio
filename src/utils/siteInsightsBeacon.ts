/**
 * Collects real-user Web Vitals and section engagement for one page view and sends what is new
 * whenever the tab is hidden (the last moment the browser reliably delivers a request).
 * Anonymous: no identifiers, only metric values, section ids, scroll milestones, skill labels and
 * arcade activity (games opened, started and finished, play seconds, first plays in this browser
 * and the best score of the visit; never a visitor id).
 */
import {
  ENGAGEMENT_SECTIONS,
  SCROLL_MILESTONES,
  type EngagementSection,
  type VitalMetric,
} from './siteInsights';
import type { ArcadeGameId } from '../arcade/catalog';
import type { ArcadeEvent } from '../arcade/types';

const TICK_MS = 1000;
/** No scroll, key, or pointer input for this long means the visitor stepped away. */
const IDLE_MS = 60_000;
/** Seconds as the main section before it counts as read. */
const VIEW_AFTER_SECONDS = 2;

export interface SiteInsightsHandle {
  noteSkills: (skills: string[]) => void;
  noteArcade: (event: ArcadeEvent) => void;
  stop: () => void;
}

function detectDevice(): 'mobile' | 'desktop' {
  const coarse = window.matchMedia?.('(pointer: coarse)').matches;
  return coarse || window.innerWidth < 1024 ? 'mobile' : 'desktop';
}

/** The section that fills most of the viewport, if any fills at least a third of it. */
function dominantSection(): EngagementSection | null {
  const vh = window.innerHeight || 1;
  let best: EngagementSection | null = null;
  let bestPx = vh / 3;
  for (const id of ENGAGEMENT_SECTIONS) {
    const el = document.getElementById(id);
    if (!el) continue;
    const r = el.getBoundingClientRect();
    const px = Math.min(r.bottom, vh) - Math.max(r.top, 0);
    if (px > bestPx) {
      best = id;
      bestPx = px;
    }
  }
  return best;
}

function scrollMilestone(): number {
  const doc = document.documentElement;
  const total = Math.max(doc.scrollHeight, 1);
  const seen = Math.min(1, (window.scrollY + window.innerHeight) / total);
  let reached = 0;
  for (const m of SCROLL_MILESTONES) if (seen * 100 >= m - 1) reached = m;
  return reached;
}

export function startSiteInsights(): SiteInsightsHandle {
  const device = detectDevice();
  const vitals = new Map<VitalMetric, number>();
  // web-vitals reports INP and CLS again after later changes; one sample per page view is kept.
  const sentVitals = new Set<VitalMetric>();
  const unsentSeconds = new Map<EngagementSection, number>();
  const dominantSeconds = new Map<EngagementSection, number>();
  const viewed = new Set<EngagementSection>();
  const unsentViewed = new Set<EngagementSection>();
  let skills: string[] = [];
  let lastSkillsKey = '';
  let maxDepth = 0;
  let sentDepth = 0;
  let lastInput = Date.now();
  let arcadeOpens = 0;
  let arcadeNewPlayers = 0;
  const arcadeGames = new Map<
    ArcadeGameId,
    { plays: number; finishes: number; seconds: number; newPlayers: number; best: number }
  >();
  let stopped = false;

  const onInput = () => {
    lastInput = Date.now();
    maxDepth = Math.max(maxDepth, scrollMilestone());
  };

  const tick = () => {
    if (document.visibilityState !== 'visible' || Date.now() - lastInput > IDLE_MS) return;
    maxDepth = Math.max(maxDepth, scrollMilestone());
    const id = dominantSection();
    if (!id) return;
    unsentSeconds.set(id, (unsentSeconds.get(id) || 0) + TICK_MS / 1000);
    const total = (dominantSeconds.get(id) || 0) + TICK_MS / 1000;
    dominantSeconds.set(id, total);
    if (total >= VIEW_AFTER_SECONDS && !viewed.has(id)) {
      viewed.add(id);
      unsentViewed.add(id);
    }
  };

  const flush = () => {
    maxDepth = Math.max(maxDepth, scrollMilestone());
    const sections = ENGAGEMENT_SECTIONS.filter((id) => unsentSeconds.get(id) || unsentViewed.has(id)).map((id) => ({
      id,
      seconds: Math.round(unsentSeconds.get(id) || 0),
      viewed: unsentViewed.has(id),
    }));
    const body = {
      device,
      vitals: [...vitals].map(([name, value]) => ({ name, value })),
      sections,
      scroll: maxDepth > sentDepth ? { from: sentDepth, to: maxDepth } : undefined,
      skills,
      arcade:
        arcadeOpens || arcadeGames.size
          ? {
              opens: arcadeOpens,
              newPlayers: arcadeNewPlayers,
              games: [...arcadeGames].map(([id, stats]) => ({ id, ...stats })),
            }
          : undefined,
    };
    if (!body.vitals.length && !sections.length && !body.scroll && !skills.length && !body.arcade) return;
    for (const name of vitals.keys()) sentVitals.add(name);
    vitals.clear();
    unsentSeconds.clear();
    unsentViewed.clear();
    sentDepth = Math.max(sentDepth, maxDepth);
    skills = [];
    arcadeOpens = 0;
    arcadeNewPlayers = 0;
    arcadeGames.clear();
    void fetch('/api/telemetry/insights', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      keepalive: true,
    }).catch(() => undefined);
  };

  const onVisibility = () => {
    if (document.visibilityState === 'hidden') flush();
  };

  const interval = window.setInterval(tick, TICK_MS);
  window.addEventListener('scroll', onInput, { passive: true });
  window.addEventListener('pointerdown', onInput, { passive: true });
  window.addEventListener('keydown', onInput);
  window.addEventListener('touchstart', onInput, { passive: true });
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pagehide', flush);

  void import('web-vitals')
    .then(({ onCLS, onFCP, onINP, onLCP, onTTFB }) => {
      if (stopped) return;
      const record = (metric: { name: string; value: number }) => {
        const name = metric.name as VitalMetric;
        if (!sentVitals.has(name)) vitals.set(name, metric.value);
      };
      onCLS(record);
      onFCP(record);
      onINP(record);
      onLCP(record);
      onTTFB(record);
    })
    .catch(() => undefined);

  return {
    noteSkills(next) {
      const key = [...next].sort().join('|');
      if (!next.length || key === lastSkillsKey) return;
      lastSkillsKey = key;
      skills = next.slice(0, 6);
    },
    noteArcade(event) {
      if (event.type === 'open') {
        arcadeOpens += 1;
        return;
      }
      const stats = arcadeGames.get(event.game) ?? { plays: 0, finishes: 0, seconds: 0, newPlayers: 0, best: 0 };
      if (event.type === 'start') {
        stats.plays += 1;
        if (event.firstPlay) stats.newPlayers = 1;
        if (event.firstArcadePlay) arcadeNewPlayers = 1;
      } else {
        stats.finishes += 1;
        stats.seconds += Math.max(0, Math.round(event.seconds));
        stats.best = Math.max(stats.best, Math.floor(event.score) || 0);
      }
      arcadeGames.set(event.game, stats);
    },
    stop() {
      if (stopped) return;
      stopped = true;
      flush();
      window.clearInterval(interval);
      window.removeEventListener('scroll', onInput);
      window.removeEventListener('pointerdown', onInput);
      window.removeEventListener('keydown', onInput);
      window.removeEventListener('touchstart', onInput);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', flush);
    },
  };
}
