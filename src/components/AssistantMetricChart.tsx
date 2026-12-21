/**
 * Colourful charts for assistant replies. Data comes from fenced ```chart``` JSON; no remote scripts.
 * Colours are the --chart-N variables in index.css, checked for colour-blind separation in both
 * themes. Every mark has its name and value printed beside it, so colour never carries meaning alone.
 */
import { parseAssistantChart, type AssistantChartItem, type AssistantChartSpec } from '../utils/assistantCharts';

const color = (index: number) => `var(--chart-${(index % 8) + 1})`;
const format = (value: number) => value.toLocaleString('en-US', { maximumFractionDigits: 1 });

/** "TCS · IT Analyst" as separate texts, because the site translates one text at a time. */
function Label({ text }: { text: string }) {
  return text.split(' · ').map((part, index) => (
    <span key={index}>
      {index > 0 && ' · '}
      <span>{part}</span>
    </span>
  ));
}

function Swatch({ index }: { index: number }) {
  return <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: color(index) }} />;
}

function Donut({ items }: { items: AssistantChartItem[] }) {
  const total = items.reduce((sum, item) => sum + item.value, 0);
  const share = (value: number) => (total ? Math.round((value / total) * 100) : 0);
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const visible = items.filter((item) => item.value > 0).length;
  let offset = 0;
  return (
    <div className="flex w-full min-w-0 flex-col items-center gap-3 sm:flex-row">
      <svg viewBox="0 0 100 100" className="h-28 w-28 shrink-0" aria-hidden>
        <circle cx="50" cy="50" r={radius} fill="none" stroke="var(--chart-track)" strokeWidth="15" />
        {items.map((item, index) => {
          const length = total ? (item.value / total) * circumference : 0;
          const start = offset;
          offset += length;
          if (!length) return null;
          return (
            <circle
              key={index}
              cx="50"
              cy="50"
              r={radius}
              fill="none"
              stroke={color(index)}
              strokeWidth="15"
              strokeDasharray={`${Math.max(1, length - (visible > 1 ? 2 : 0))} ${circumference}`}
              strokeDashoffset={-start}
              transform="rotate(-90 50 50)"
            >
              <title>{`${item.label}: ${format(item.value)} (${share(item.value)}%)`}</title>
            </circle>
          );
        })}
        <text x="50" y="49" textAnchor="middle" className="fill-[var(--chart-ink)] text-[17px] font-bold">
          {format(total)}
        </text>
        <text x="50" y="60" textAnchor="middle" className="fill-[var(--chart-ink-2)] text-[8px]">
          total
        </text>
      </svg>
      <ul className="w-full min-w-0 flex-1 space-y-1.5">
        {items.map((item, index) => (
          <li key={index} className="flex items-center gap-2">
            <Swatch index={index} />
            <span className="min-w-0 flex-1">{item.label}</span>
            <span className="shrink-0 font-semibold tabular-nums">{format(item.value)}</span>
            <span className="w-9 shrink-0 text-end tabular-nums text-[var(--chart-ink-2)]">{share(item.value)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Bar({ value, max, fill, title }: { value: number; max: number; fill: string; title: string }) {
  return (
    <div className="h-2.5 rounded-e bg-[var(--chart-track)]" title={title}>
      <div
        className="h-full rounded-e"
        style={{ width: `${value ? Math.max(1.5, (value / max) * 100) : 0}%`, background: fill }}
      />
    </div>
  );
}

function Bars({ spec }: { spec: AssistantChartSpec }) {
  const { items, series } = spec;
  const unit = spec.unit ? ` ${spec.unit}` : '';
  const max = spec.unit === '%' ? 100 : Math.max(...items.flatMap((item) => [item.value, item.second ?? 0]), 1);
  return (
    <div className="w-full min-w-0 space-y-2.5">
      {series && (
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[var(--chart-ink-2)]">
          {series.map((name, index) => (
            <span key={name} className="inline-flex items-center gap-1.5">
              <Swatch index={index} />
              {name}
            </span>
          ))}
        </div>
      )}
      {items.map((item, index) => (
        <div key={index} className="min-w-0 space-y-1">
          <div className="flex min-w-0 items-baseline justify-between gap-3">
            <span className="min-w-0">{item.label}</span>
            <span className="shrink-0 font-semibold tabular-nums">
              {item.display || `${format(item.value)}${spec.unit === '%' ? '%' : ''}`}
              {!item.display && unit && spec.unit !== '%' && <span>{unit}</span>}
              {item.second !== undefined && (
                <span className="font-normal text-[var(--chart-ink-2)]"> / {format(item.second)}</span>
              )}
            </span>
          </div>
          <div className="space-y-0.5">
            <Bar
              value={item.value}
              max={max}
              fill={color(series ? 0 : index)}
              title={`${item.label}${series ? `, ${series[0]}` : ''}: ${format(item.value)}${unit}`}
            />
            {item.second !== undefined && series && (
              <Bar
                value={item.second}
                max={max}
                fill={color(1)}
                title={`${item.label}, ${series[1]}: ${format(item.second)}${unit}`}
              />
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Counts over time: one colour, because the bars are the same thing on different days. */
function Columns({ items }: { items: AssistantChartItem[] }) {
  const max = Math.max(...items.map((item) => item.value), 1);
  return (
    <div className="w-full min-w-0">
      <div className="flex h-28 w-full items-end gap-0.5 border-b border-[var(--chart-axis)]">
        {items.map((item, index) => (
          <div
            key={index}
            className="flex h-full min-w-0 flex-1 flex-col items-center justify-end"
            title={`${item.label}: ${format(item.value)}`}
          >
            {item.value > 0 && <span className="text-[10px] tabular-nums">{format(item.value)}</span>}
            <div
              className="w-full max-w-6 rounded-t"
              style={{ height: `${(item.value / max) * 82}%`, background: color(0) }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-[var(--chart-ink-2)]">
        {items.length <= 7
          ? items.map((item, index) => (
              <span key={index} className="min-w-0 flex-1 px-0.5 text-center [overflow-wrap:anywhere]">
                {item.label}
              </span>
            ))
          : [items[0], items[items.length - 1]].map((item) => <span key={item.label}>{item.label}</span>)}
      </div>
    </div>
  );
}

function Stats({ items }: { items: AssistantChartItem[] }) {
  return (
    <div className="grid w-full grid-cols-2 gap-2 sm:grid-cols-3">
      {items.map((item, index) => (
        <div
          key={index}
          className="min-w-0 rounded-lg border-l-4 bg-[var(--chart-track)] px-2.5 py-2"
          style={{ borderColor: color(index) }}
        >
          <div className="text-xl font-bold leading-tight">{item.display || format(item.value)}</div>
          <div className="text-[var(--chart-ink-2)]">{item.label}</div>
        </div>
      ))}
    </div>
  );
}

function Timeline({ items }: { items: AssistantChartItem[] }) {
  const from = Math.floor(Math.min(...items.map((item) => item.start!)));
  const to = Math.ceil(Math.max(...items.map((item) => item.end!)));
  const span = Math.max(1, to - from);
  return (
    <div className="w-full min-w-0 space-y-2.5">
      {items.map((item, index) => (
        <div key={index} className="min-w-0 space-y-1">
          <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3">
            <span className="min-w-0 font-medium"><Label text={item.label} /></span>
            {item.display && <span className="text-[var(--chart-ink-2)]">{item.display}</span>}
          </div>
          <div dir="ltr" className="relative h-3 rounded bg-[var(--chart-track)]">
            <div
              className="absolute h-full rounded"
              title={`${item.label}${item.display ? `: ${item.display}` : ''}`}
              style={{
                left: `${((item.start! - from) / span) * 100}%`,
                width: `${Math.max(2, ((item.end! - item.start!) / span) * 100)}%`,
                background: color(index),
              }}
            />
          </div>
        </div>
      ))}
      <div dir="ltr" className="flex justify-between text-[10px] tabular-nums text-[var(--chart-ink-2)]">
        <span>{from}</span>
        <span>{to}</span>
      </div>
    </div>
  );
}

export default function AssistantMetricChart({ raw }: { raw: string }) {
  const spec = parseAssistantChart(raw);
  if (!spec) {
    return <p className="my-1 text-[11px] opacity-70">This chart could not be drawn.</p>;
  }
  return (
    <figure
      data-chart={spec.type}
      // Chart words follow the site's language, which can differ from the language of the answer.
      dir={(typeof document !== 'undefined' && document.documentElement.dir) || 'ltr'}
      className="assistant-chart my-2 w-full min-w-0 max-w-full rounded-xl border p-3 text-[11px] leading-snug sm:text-xs"
    >
      {spec.title && <figcaption className="mb-2.5 text-xs font-semibold sm:text-[13px]">{spec.title}</figcaption>}
      {spec.type === 'donut' ? (
        <Donut items={spec.items} />
      ) : spec.type === 'columns' ? (
        <Columns items={spec.items} />
      ) : spec.type === 'stats' ? (
        <Stats items={spec.items} />
      ) : spec.type === 'timeline' ? (
        <Timeline items={spec.items} />
      ) : (
        <Bars spec={spec} />
      )}
    </figure>
  );
}
