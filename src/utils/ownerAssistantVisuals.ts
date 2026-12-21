/** Charts for the Owner Assistant's statistics tools, drawn from the numbers the tool returned. */
import { chartFence, type AssistantChartItem } from './assistantCharts';
import { getVoiceLocale, isVoiceLocaleId } from './voiceLocales';
import { VITAL_METRICS, formatVitalValue, type InsightsSummary } from './siteInsights';

export const STATS_TOPICS = [
  'overview',
  'site',
  'shares',
  'inquiries',
  'cv',
  'cv_risk',
  'chat',
  'performance',
  'engagement',
  'arcade',
] as const;
export type StatsTopic = (typeof STATS_TOPICS)[number];

type Row = Record<string, unknown>;
const row = (value: unknown): Row => (value && typeof value === 'object' ? (value as Row) : {});
const num = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : 0);
const title = (key: string) => {
  const words = key.replace(/[_-]+/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
};

const countItems = (counts: unknown): AssistantChartItem[] =>
  Object.entries(row(counts))
    .map(([key, value]) => ({ label: title(key), value: num(value) }))
    .filter((item) => item.value > 0)
    .sort((a, b) => b.value - a.value);

const byLanguage = (counts: unknown) =>
  Object.fromEntries(
    Object.entries(row(counts)).map(([id, value]) => [isVoiceLocaleId(id) ? getVoiceLocale(id).label : id, value])
  );

function donut(heading: string, counts: unknown): string[] {
  const items = countItems(counts);
  if (!items.length) return [];
  // The ninth colour would repeat the first, so small groups are combined.
  const rest = items.slice(7).reduce((sum, item) => sum + item.value, 0);
  const shown = items.length > 8 ? [...items.slice(0, 7), { label: 'Other', value: rest }] : items;
  return [chartFence({ type: 'donut', title: heading, items: shown })];
}

function perDay(heading: string, days: unknown): string[] {
  const items = (Array.isArray(days) ? days : []).map((day) => ({
    label: String(row(day).day || ''),
    value: num(row(day).count),
  }));
  return items.some((item) => item.value > 0) ? [chartFence({ type: 'columns', title: heading, items })] : [];
}

/** At most two charts: the panel is narrow and the reply also says the numbers. */
export function statsCharts(topic: StatsTopic, data: Row): string {
  const site = row(data.site);
  const inquiries = row(data.inquiries);
  const cv = row(data.cvDownloads);
  const chat = row(data.chat);
  const siteBars = () =>
    chartFence({
      type: 'bars',
      title: 'Site activity',
      series: ['Total', 'Unique browsers'],
      items: [
        { label: 'Page views', value: num(site.pageviews), second: num(site.pageviewUnique) },
        { label: 'Book a call clicks', value: num(site.bookingClicks), second: num(site.bookingUnique) },
        { label: 'Architecture views', value: num(site.architectureViews), second: num(site.architectureUnique) },
        { label: 'App installs', value: num(site.pwaInstalls), second: num(site.pwaUnique) },
        { label: 'Contact card downloads', value: num(site.vcfDownloads), second: num(site.vcfUnique) },
        { label: 'QR downloads', value: num(site.qrDownloads), second: num(site.qrUnique) },
        { label: 'Social card downloads', value: num(site.socialCardDownloads), second: num(site.socialCardUnique) },
        { label: 'Link shares', value: num(site.ogShares) },
      ],
    });

  const insights = (site.insights ?? null) as InsightsSummary | null;
  const charts: string[] = [];
  if (topic === 'performance') {
    if (!insights) return '';
    const all = VITAL_METRICS.map((m) => insights.vitals.find((v) => v.metric === m && v.device === 'all'));
    const measured = all.filter((v): v is NonNullable<typeof v> => Boolean(v && v.samples > 0));
    if (measured.length) {
      charts.push(
        chartFence({
          type: 'stats',
          title: 'Core Web Vitals (75th percentile)',
          items: measured.map((v) => ({
            label: `${v.metric} · ${v.rating === 'needs-improvement' ? 'needs work' : v.rating}`,
            value: v.p75 ?? 0,
            display: formatVitalValue(v.metric, v.p75, v.p75Open),
          })),
        }),
        chartFence({
          type: 'bars',
          title: 'Visits with a good score',
          unit: '%',
          items: measured.map((v) => ({ label: v.metric, value: v.goodPct })),
        })
      );
    }
  } else if (topic === 'arcade') {
    const arcade = insights?.arcade;
    if (!arcade) return '';
    charts.push(
      chartFence({
        type: 'stats',
        title: 'Arcade activity',
        items: [
          { label: 'Opens', value: arcade.opens },
          { label: 'Plays', value: arcade.plays },
          { label: 'Players', value: arcade.players },
        ],
      })
    );
    const played = arcade.games.filter((game) => game.plays > 0);
    if (played.length) {
      charts.push(
        chartFence({
          type: 'bars',
          title: 'Arcade plays by game',
          series: ['Plays', 'Finished'],
          items: played.map((game) => ({ label: game.label, value: game.plays, second: game.finishes })),
        })
      );
    }
  } else if (topic === 'engagement') {
    if (!insights) return '';
    const read = insights.sections.filter((s) => s.views > 0);
    if (read.length) {
      charts.push(
        chartFence({
          type: 'bars',
          title: 'Average seconds per section view',
          unit: 's',
          items: read.map((s) => ({ label: s.label, value: s.avgSeconds })),
        })
      );
    }
    if (insights.scrollDepth.some((d) => d.pageviews > 0)) {
      charts.push(
        chartFence({
          type: 'columns',
          title: 'Page views by scroll depth',
          items: insights.scrollDepth.map((d) => ({ label: `${d.milestone}%`, value: d.pageviews })),
        })
      );
    }
  } else if (topic === 'inquiries') {
    charts.push(...donut('Inquiries by status', inquiries.byStatus), ...perDay('Inquiries, last 14 days', inquiries.last14Days));
  } else if (topic === 'cv') {
    charts.push(...donut('CV downloads by country', cv.byCountry), ...perDay('CV downloads, last 14 days', cv.last14Days));
  } else if (topic === 'chat' && data.chat) {
    charts.push(
      chartFence({
        type: 'bars',
        title: 'Chat activity',
        items: [
          { label: 'Questions', value: num(chat.botQuestions) },
          { label: 'AI-written answers', value: num(chat.llmCalls) },
          { label: 'Push-to-talk turns', value: num(chat.voiceTurns) },
          { label: 'Live voice calls', value: num(chat.voiceRealtimeSessions) },
          { label: 'Live chat requests', value: num(chat.liveRequests) },
          { label: 'Open chats', value: num(chat.openSessions) },
        ],
      }),
      ...donut('Chat languages', byLanguage(chat.localeUsage))
    );
  } else if (topic === 'site' && data.site) {
    charts.push(siteBars());
  } else if (topic === 'shares') {
    charts.push(...donut('Link shares by track', site.ogByTrack));
  } else if (topic === 'cv_risk') {
    charts.push(...donut('CV downloads by risk', cv.byRisk));
  } else {
    charts.push(
      chartFence({
        type: 'stats',
        title: 'Overview',
        items: [
          ...(data.site ? [{ label: 'Page views', value: num(site.pageviews) }] : []),
          ...(data.site ? [{ label: 'Book a call clicks', value: num(site.bookingClicks) }] : []),
          { label: 'Inquiries', value: num(inquiries.total) },
          { label: 'New inquiries', value: num(inquiries.new) },
          { label: 'CV downloads', value: num(cv.total) },
          ...(data.chat ? [{ label: 'Chat questions', value: num(chat.botQuestions) }] : []),
        ],
      })
    );
    if (data.site) charts.push(siteBars());
  }
  return charts.slice(0, 2).join('\n\n');
}

export function auditChart(items: unknown): string {
  const counts: Record<string, number> = {};
  for (const item of Array.isArray(items) ? items : []) {
    const event = String(row(item).eventType || row(item).event || '');
    if (event) counts[event] = (counts[event] || 0) + 1;
  }
  return Object.keys(counts).length > 1 ? donut('Audit events', counts).join('') : '';
}

/** Daily counts ending today (UTC), including days with none. */
export function countLastDays(timesMs: number[], days = 14, nowMs = Date.now()): Array<{ day: string; count: number }> {
  const dayMs = 86_400_000;
  const today = Math.floor(nowMs / dayMs);
  const counts = new Array<number>(days).fill(0);
  for (const ms of timesMs) {
    const index = days - 1 - (today - Math.floor(ms / dayMs));
    if (index >= 0 && index < days) counts[index] += 1;
  }
  return counts.map((count, index) => ({
    day: new Date((today - days + 1 + index) * dayMs).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    }),
    count,
  }));
}

export function countBy(values: string[]): Record<string, number> {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value || 'Unknown', (counts.get(value || 'Unknown') || 0) + 1);
  return Object.fromEntries(counts);
}
