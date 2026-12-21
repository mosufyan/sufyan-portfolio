import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Cloud,
  Database,
  DatabaseZap,
  Globe,
  Layers,
  ListOrdered,
  Network,
  Server,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react';
import { shade } from '../../engine/color';
import { useGameLoop } from '../../engine/useGameLoop';
import { buildLayout, edgePath, edgePoint, trafficDots, type GraphNode, type Orientation } from './layout';
import type { Design, Level, SimResult } from './logic';

export const NODE_ICON: Record<GraphNode['kind'], LucideIcon> = {
  users: Cloud,
  cdn: Globe,
  lb: Network,
  app: Server,
  cache: DatabaseZap,
  queue: ListOrdered,
  db: Database,
  replica: Layers,
};

/** One colour per kind of component, shared by the diagram and the palette. */
export const NODE_COLOR: Record<GraphNode['kind'], string> = {
  users: '#64748b',
  cdn: '#8b72f0',
  lb: '#22b8d6',
  app: '#2bc48a',
  cache: '#ef5350',
  queue: '#3b82f6',
  db: '#f5b01f',
  replica: '#f59e0b',
};

/** An isometric block, centred on 0,0. */
export function Cube({ size, color }: { size: number; color: string }) {
  const s = size / 2;
  const h = size * 0.28;
  const d = size * 0.5;
  const pts = (...p: [number, number][]) => p.map((q) => q.join()).join(' ');
  return (
    <>
      <ellipse cx={0} cy={d * 0.62 + h * 0.5} rx={s * 1.1} ry={h * 0.7} fill="#000000" opacity={0.28} />
      <polygon points={pts([-s, -d / 2], [0, -d / 2 + h], [0, d / 2 + h], [-s, d / 2])} fill={color} />
      <polygon points={pts([s, -d / 2], [0, -d / 2 + h], [0, d / 2 + h], [s, d / 2])} fill={shade(color, -0.42)} />
      <polygon points={pts([0, -d / 2 - h], [s, -d / 2], [0, -d / 2 + h], [-s, -d / 2])} fill={shade(color, 0.5)} />
    </>
  );
}

/** Upright boxes get the top-to-bottom diagram. */
const WIDE_RATIO = 1.2;

export function formatRps(rps: number): string {
  return rps >= 1000 ? `${Math.round(rps / 100) / 10}k` : String(Math.round(rps));
}

type Heat = 'good' | 'warn' | 'bad';
export function heatOf(u: number): Heat {
  return u > 1 ? 'bad' : u >= 0.7 ? 'warn' : 'good';
}

const HEAT_STROKE: Record<Heat, string> = {
  good: 'stroke-[var(--arcade-good)]',
  warn: 'stroke-[var(--arcade-warn)]',
  bad: 'stroke-[var(--arcade-bad)]',
};
const HEAT_FILL: Record<Heat, string> = {
  good: 'fill-[var(--arcade-good)]',
  warn: 'fill-[var(--arcade-warn)]',
  bad: 'fill-[var(--arcade-bad)]',
};
const HEAT_TINT: Record<Heat, string> = {
  good: 'fill-[color-mix(in_srgb,var(--arcade-good)_10%,var(--arcade-surface))]',
  warn: 'fill-[color-mix(in_srgb,var(--arcade-warn)_12%,var(--arcade-surface))]',
  bad: 'fill-[color-mix(in_srgb,var(--arcade-bad)_16%,var(--arcade-surface))]',
};

const IDLE_SUB: Record<GraphNode['kind'], string> = {
  users: '',
  cdn: '−60% reads',
  lb: 'spreads load',
  app: '5k req/s',
  cache: '−70% reads',
  queue: 'evens writes',
  db: '4k req/s',
  replica: '+5k reads',
};

interface GraphProps {
  design: Design;
  level: Level;
  /** Result being animated (running) or shown (result phase). */
  result: SimResult | null;
  running: boolean;
  showResult: boolean;
  paused: boolean;
  reducedMotion: boolean;
  glow: boolean;
}

function describe(d: Design, result: SimResult | null, showResult: boolean): string {
  const parts = ['Users'];
  if (d.cdn) parts.push('CDN');
  if (d.lb) parts.push('load balancer');
  parts.push(`${d.app} app server${d.app > 1 ? 's' : ''}${d.app > 1 && !d.lb ? ' (only one receives traffic)' : ''}`);
  if (d.cache) parts.push('cache');
  if (d.queue) parts.push('write queue');
  parts.push(`primary database${d.replica ? ` with ${d.replica} read replica${d.replica > 1 ? 's' : ''}` : ''}`);
  let text = `System diagram: ${parts.join(', then ')}.`;
  if (showResult && result) {
    text += result.overloaded.length
      ? ` Overloaded: ${result.tiers.filter((t) => t.overloaded).map((t) => t.label).join(', ')}.`
      : ' No tier overloaded.';
  }
  return text;
}

export default function Graph({ design, level, result, running, showResult, paused, reducedMotion, glow }: GraphProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [orientation, setOrientation] = useState<Orientation>('wide');
  const [clock, setClock] = useState(0);
  const clockRef = useRef(0);
  const patternId = `scale-grid-${useId().replace(/:/g, '')}`;

  useEffect(() => {
    const el = boxRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    // Judged by the game's own box: this one takes its height from the diagram, so it would never turn back.
    const game = el.closest<HTMLElement>('.arcade-box') ?? el;
    const ro = new ResizeObserver(() =>
      setOrientation(el.clientWidth >= 600 || game.clientWidth / Math.max(1, game.clientHeight) > WIDE_RATIO ? 'wide' : 'tall')
    );
    ro.observe(el);
    ro.observe(game);
    return () => ro.disconnect();
  }, []);

  const layout = useMemo(() => buildLayout(design, orientation), [design, orientation]);
  const dotCount = running ? Math.min(56, 16 + Math.round(level.rps / 1500)) : 14;
  const dots = useMemo(
    () => trafficDots(design, level, orientation, dotCount, running || showResult ? result : null),
    [design, level, orientation, dotCount, running, showResult, result]
  );

  // Sideways, zoom in on the rows in use (the flow is centred), so a small design is not drawn tiny.
  const top =
    orientation === 'wide' ? Math.max(0, Math.min(...layout.nodes.map((n) => Math.min(n.y - n.h / 2, layout.height - n.y - n.h / 2))) - 24) : 0;

  const animate = !reducedMotion;
  useGameLoop(animate && !paused, {
    update: (dt) => {
      clockRef.current += (dt / 1000) * (running ? 1.7 : 1);
    },
    render: () => setClock(clockRef.current),
  });

  const tierOf = (n: GraphNode) => (n.tier && result ? result.tiers.find((t) => t.id === n.tier) : undefined);
  const barsVisible = showResult || (running && reducedMotion);
  const font = { label: 13, sub: 11 };

  return (
    <div ref={boxRef} className="relative h-full w-full" translate="no">
      <svg
        viewBox={`0 ${top} ${layout.width} ${layout.height - 2 * top}`}
        preserveAspectRatio="xMidYMid meet"
        className="block h-auto w-full wide-box:h-full"
        role="img"
        aria-label={describe(design, result, showResult)}
      >
        <defs>
          <pattern id={patternId} width="56" height="32" patternUnits="userSpaceOnUse">
            <path d="M0 16 28 0 56 16 28 32Z" className="fill-none stroke-[var(--arcade-grid)]" strokeWidth="1" strokeOpacity="0.55" />
          </pattern>
        </defs>
        <rect x={-2000} y={-2000} width={layout.width + 4000} height={layout.height + 4000} fill={`url(#${patternId})`} />

        {layout.edges.map((e) => {
          const quiet = e.idle || e.replication;
          const d = edgePath(e, orientation);
          return (
            <g key={e.id} fill="none" strokeLinecap="round">
              {!quiet && <path d={d} className="stroke-[var(--arcade-accent)]" strokeOpacity={0.18} strokeWidth={14} />}
              <path
                d={d}
                className={quiet ? 'stroke-[var(--arcade-muted)]' : 'stroke-[var(--arcade-accent)]'}
                strokeOpacity={e.idle ? 0.45 : e.replication ? 0.7 : 0.75}
                strokeWidth={quiet ? 2 : 4}
                strokeDasharray={quiet || reducedMotion ? '6 7' : undefined}
              />
            </g>
          );
        })}

        {animate &&
          dots.map((dot, i) => {
            const hops = dot.route.length;
            if (hops === 0) return null;
            const p = (dot.offset + clock / (hops * 0.62)) % 1;
            const seg = Math.min(hops - 1, Math.floor(p * hops));
            const pt = edgePoint(dot.route[seg], p * hops - seg, orientation);
            const fade = dot.fate === 'served' ? 1 : p > 0.82 ? Math.max(0, (1 - p) / 0.18) : 1;
            const color =
              dot.fate === 'dropped' && seg === hops - 1
                ? 'fill-[var(--arcade-bad)]'
                : dot.write
                  ? 'fill-[var(--arcade-warn)]'
                  : 'fill-[var(--arcade-accent)]';
            return dot.write ? (
              <rect key={i} x={pt.x - 5} y={pt.y - 5} width={10} height={10} rx={2} className={`${color} stroke-white`} strokeWidth={1.5} opacity={fade} />
            ) : (
              <circle key={i} cx={pt.x} cy={pt.y} r={5} className={`${color} stroke-white`} strokeWidth={1.5} opacity={fade} />
            );
          })}

        {layout.nodes.map((n) => {
          const Icon = NODE_ICON[n.kind];
          const color = NODE_COLOR[n.kind];
          const t = tierOf(n);
          const heat = barsVisible && t && !n.ghost && !n.idle ? heatOf(t.utilisation) : null;
          const overloaded = showResult && heat === 'bad';
          const x = n.x - n.w / 2;
          const y = n.y - n.h / 2;
          const rx = n.kind === 'users' ? n.h / 2 : 14;
          let sub = n.kind === 'users' ? `${formatRps(level.rps)} req/s` : IDLE_SUB[n.kind];
          if (n.ghost) sub = 'empty slot';
          else if (n.idle) sub = 'idle: no LB';
          else if (heat && t) sub = `${Math.round(t.utilisation * 100)}% load`;
          const stroke = n.ghost
            ? 'stroke-[var(--arcade-border)]'
            : n.idle
              ? 'stroke-[var(--arcade-warn)]'
              : heat
                ? HEAT_STROKE[heat]
                : 'stroke-[var(--arcade-border)]';
          const fill = n.ghost ? 'fill-[var(--arcade-bg)]' : heat ? HEAT_TINT[heat] : 'fill-[var(--arcade-surface)]';
          const glowColor = overloaded ? 'var(--arcade-bad)' : null;
          return (
            <g key={n.id} transform={`translate(${x} ${y})`}>
              <rect
                width={n.w}
                height={n.h}
                rx={rx}
                className={`${fill} ${stroke}`}
                strokeWidth={overloaded ? 2.5 : n.ghost ? 1.5 : 2}
                strokeDasharray={n.ghost || n.idle ? '5 4' : undefined}
                style={glow && glowColor ? { filter: `drop-shadow(0 0 8px ${glowColor})` } : undefined}
              />
              {n.kind === 'users' ? (
                <Icon x={12} y={n.h / 2 - 12} width={24} height={24} className="text-[var(--arcade-accent)]" aria-hidden="true" />
              ) : (
                <g transform={`translate(23 ${n.h / 2 - 5})`} opacity={n.ghost ? 0.45 : 1}>
                  <Cube size={34} color={color} />
                </g>
              )}
              <text
                x={n.kind === 'users' ? 42 : 45}
                y={n.h / 2 - 2}
                fontSize={font.label}
                fontWeight={700}
                className={n.ghost ? 'fill-[var(--arcade-muted)]' : 'fill-[var(--arcade-ink)]'}
              >
                {n.ghost ? `+ ${n.label}` : n.label}
              </text>
              <text
                x={n.kind === 'users' ? 42 : 45}
                y={n.h / 2 + font.sub + 1}
                fontSize={font.sub}
                className={
                  overloaded ? 'fill-[var(--arcade-bad)]' : n.idle ? 'fill-[var(--arcade-warn)]' : 'fill-[var(--arcade-muted)]'
                }
              >
                {sub}
              </text>
              {heat && t && (
                <g>
                  <rect x={46} y={n.h - 7} width={n.w - 58} height={3.5} rx={1.5} className="fill-[var(--arcade-grid)]" />
                  <rect
                    x={46}
                    y={n.h - 7}
                    width={(n.w - 58) * Math.min(1, t.utilisation)}
                    height={3.5}
                    rx={1.5}
                    className={HEAT_FILL[heat]}
                  />
                </g>
              )}
              {overloaded && (
                <g
                  transform={`translate(${n.w / 2 - 50} -11)`}
                  className={reducedMotion ? undefined : 'animate-pulse'}
                >
                  <rect width={100} height={20} rx={10} className="fill-[var(--arcade-bad)]" />
                  <TriangleAlert x={8} y={3} width={14} height={14} className="text-[var(--arcade-on-status)]" aria-hidden="true" />
                  <text x={26} y={14.5} fontSize={11} fontWeight={700} className="fill-[var(--arcade-on-status)]">
                    overloaded
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
