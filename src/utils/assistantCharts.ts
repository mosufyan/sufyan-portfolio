/** The ```chart``` JSON both assistants use. Colours are chosen by the chart itself, per theme. */
export type AssistantChartType = 'bars' | 'donut' | 'columns' | 'stats' | 'timeline';

export type AssistantChartItem = {
  label: string;
  value: number;
  /** bars: a second measure in the same unit, such as unique visitors. */
  second?: number;
  /** stats: text shown instead of the number, such as "12+". timeline: dates beside the label. */
  display?: string;
  /** timeline: decimal years, such as 2019.7. */
  start?: number;
  end?: number;
};

export type AssistantChartSpec = {
  type: AssistantChartType;
  title?: string;
  unit?: string;
  /** Names for value and second, when bars show two measures. */
  series?: [string, string];
  items: AssistantChartItem[];
};

const TYPES: AssistantChartType[] = ['bars', 'donut', 'columns', 'stats', 'timeline'];
const MAX_ITEMS: Record<AssistantChartType, number> = { bars: 12, donut: 8, columns: 31, stats: 8, timeline: 10 };

const amount = (raw: unknown) => {
  const n = Number(raw);
  return Number.isFinite(n) ? Math.max(0, n) : 0;
};
const text = (raw: unknown, max: number) => (typeof raw === 'string' ? raw.trim().slice(0, max) : '');

/** Null when the JSON is not a drawable chart. The input may be written by a model. */
export function parseAssistantChart(raw: string): AssistantChartSpec | null {
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || !Array.isArray(parsed.items) || parsed.items.length === 0) return null;
  const type = TYPES.find((t) => t === parsed.type) ?? 'bars';
  const series =
    Array.isArray(parsed.series) && parsed.series.length === 2
      ? ([text(parsed.series[0], 24), text(parsed.series[1], 24)] as [string, string])
      : undefined;
  const items = (parsed.items as Array<Record<string, unknown> | null>)
    .slice(0, MAX_ITEMS[type])
    .map((row, index): AssistantChartItem => ({
      label: String(row?.label || `Item ${index + 1}`).slice(0, 90),
      value: amount(row?.value),
      ...(series && row?.second !== undefined ? { second: amount(row.second) } : {}),
      ...(text(row?.display, 40) ? { display: text(row?.display, 40) } : {}),
      ...(type === 'timeline' ? { start: amount(row?.start), end: amount(row?.end) } : {}),
    }))
    .filter((item) => type !== 'timeline' || (item.start! > 0 && item.end! >= item.start!));
  if (!items.length) return null;
  return {
    type,
    items,
    ...(text(parsed.title, 80) ? { title: text(parsed.title, 80) } : {}),
    ...(text(parsed.unit, 16) ? { unit: text(parsed.unit, 16) } : {}),
    ...(series ? { series } : {}),
  };
}

export function chartFence(spec: AssistantChartSpec): string {
  return ['```chart', JSON.stringify(spec), '```'].join('\n');
}
