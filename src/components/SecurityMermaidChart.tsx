import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTheme } from '../theme/ThemeProvider';
import { useI18n } from '../i18n/I18nProvider';
import { mapDiagramLabels } from '../i18n/diagramLabels';
import { releaseDiagramStyles } from '../utils/diagramStyles';

interface SecurityMermaidChartProps {
  chart: string;
  className?: string;
  onNodeClick?: (nodeId: string) => void;
  /** Narrow screens scroll sideways instead of shrinking labels below this width (px). */
  minWidth?: number;
  /** Draw labels in the visitor's language. Off when labels are read back by onNodeClick. */
  translateLabels?: boolean;
}

/** Shared flowchart classes, so diagrams follow the light / dark theme instead of hard-coding dark fills. */
const FLOW_CLASSES_DARK = `
  classDef visitor fill:#312e81,stroke:#818cf8,stroke-width:2px,color:#eef2ff
  classDef client fill:#134e4a,stroke:#2dd4bf,stroke-width:2px,color:#f0fdfa
  classDef edge fill:#4c1d95,stroke:#a78bfa,stroke-width:2px,color:#f5f3ff
  classDef app fill:#701a75,stroke:#e879f9,stroke-width:2px,color:#fdf4ff
  classDef data fill:#064e3b,stroke:#34d399,stroke-width:2px,color:#ecfdf5
  classDef ai fill:#78350f,stroke:#fbbf24,stroke-width:2px,color:#fffbeb
  classDef obs fill:#881337,stroke:#fb7185,stroke-width:2px,color:#fff1f2
  classDef gate fill:#9f1239,stroke:#fda4af,stroke-width:2px,color:#fff1f2`;
const FLOW_CLASSES_LIGHT = `
  classDef visitor fill:#e0e7ff,stroke:#4f46e5,stroke-width:2px,color:#1e1b4b
  classDef client fill:#ccfbf1,stroke:#0d9488,stroke-width:2px,color:#134e4a
  classDef edge fill:#ede9fe,stroke:#7c3aed,stroke-width:2px,color:#2e1065
  classDef app fill:#fae8ff,stroke:#c026d3,stroke-width:2px,color:#4a044e
  classDef data fill:#d1fae5,stroke:#059669,stroke-width:2px,color:#022c22
  classDef ai fill:#fef3c7,stroke:#d97706,stroke-width:2px,color:#451a03
  classDef obs fill:#ffe4e6,stroke:#e11d48,stroke-width:2px,color:#4c0519
  classDef gate fill:#fecdd3,stroke:#be123c,stroke-width:2px,color:#4c0519`;

function withThemeClasses(chart: string, isLight: boolean): string {
  if (!/^\s*(flowchart|graph)\b/.test(chart) || /\bclassDef\b/.test(chart)) return chart;
  return `${chart}${isLight ? FLOW_CLASSES_LIGHT : FLOW_CLASSES_DARK}`;
}

const ACTOR_PALETTE_DARK = ['#083344', '#2e1065', '#052e16', '#451a03', '#1e3a8a', '#3b0764'];
const ACTOR_PALETTE_LIGHT = ['#e0f2fe', '#ede9fe', '#d1fae5', '#fef3c7', '#dbeafe', '#f3e8ff'];
const ACTOR_BORDER_DARK = ['#22d3ee', '#c084fc', '#34d399', '#fbbf24', '#60a5fa', '#e879f9'];
const ACTOR_BORDER_LIGHT = ['#0284c7', '#7c3aed', '#059669', '#d97706', '#2563eb', '#a21caf'];

/**
 * Mermaid keeps one global config and diagram store, so overlapping initialize/render calls
 * (several charts on a page, or a resize mid-render) can merge nodes from two diagrams.
 */
let renderQueue: Promise<unknown> = Promise.resolve();
function queued<T>(job: () => Promise<T>): Promise<T> {
  const next = renderQueue.then(job, job);
  renderQueue = next.catch(() => undefined);
  return next;
}

/** Keep Mermaid SVG fluid inside chat panes / modals across viewport widths. */
function fitSvgToContainer(root: HTMLElement) {
  const svg = root.querySelector('svg');
  if (!svg) return;
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  svg.removeAttribute('height');
  svg.style.width = '100%';
  svg.style.maxWidth = '100%';
  svg.style.height = 'auto';
  svg.style.display = 'block';
  // Mermaid sizes each node from the label as it measured it, so label spacing must not change
  // after render (extra padding / line-height pushes text below and outside the box).
  root.querySelectorAll('foreignObject').forEach((fo) => {
    (fo as SVGForeignObjectElement).style.overflow = 'visible';
  });
}

export default function SecurityMermaidChart({
  chart,
  className = '',
  onNodeClick,
  minWidth,
  translateLabels = false,
}: SecurityMermaidChartProps) {
  const { isLight } = useTheme();
  const { translateSource } = useI18n();
  const source = useMemo(
    () => (translateLabels ? mapDiagramLabels(chart, translateSource) : chart),
    [chart, translateLabels, translateSource],
  );
  const reactId = useId().replace(/:/g, '');
  const containerRef = useRef<HTMLDivElement>(null);
  /** The diagram on screen; its styles stay until the next one replaces it. */
  const shownIdRef = useRef('');
  const [error, setError] = useState<string | null>(null);
  /** Bumps when the host width changes so Mermaid reflows for mobile/tablet/desktop. */
  const [layoutWidth, setLayoutWidth] = useState(0);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let frame = 0;
    const ro = new ResizeObserver((entries) => {
      const width = Math.round(entries[0]?.contentRect.width || 0);
      if (width <= 0) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        setLayoutWidth((prev) => (Math.abs(prev - width) < 8 ? prev : width));
      });
    });
    ro.observe(el);
    setLayoutWidth(Math.round(el.getBoundingClientRect().width) || 0);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
    };
  }, []);

  useEffect(() => () => releaseDiagramStyles(shownIdRef.current), []);

  useEffect(() => {
    let cancelled = false;
    const listeners: Array<{ el: Element; type: string; fn: EventListener }> = [];

    const addClick = (el: Element, fn: EventListener) => {
      el.addEventListener('click', fn);
      listeners.push({ el, type: 'click', fn });
      (el as HTMLElement).style.cursor = 'pointer';
    };

    const colorizeSequence = (root: HTMLElement) => {
      const fills = isLight ? ACTOR_PALETTE_LIGHT : ACTOR_PALETTE_DARK;
      const borders = isLight ? ACTOR_BORDER_LIGHT : ACTOR_BORDER_DARK;
      const actorRects = root.querySelectorAll('rect.actor, .actor > rect, g[class*="actor"] rect');
      actorRects.forEach((rect, idx) => {
        const i = idx % fills.length;
        rect.setAttribute('fill', fills[i]);
        rect.setAttribute('stroke', borders[i]);
        rect.setAttribute('stroke-width', '2');
        rect.setAttribute('rx', '8');
      });
      root.querySelectorAll('.messageLine0, .messageLine1').forEach((line, idx) => {
        const color = borders[idx % borders.length];
        line.setAttribute('stroke', color);
        line.setAttribute('stroke-width', '2');
      });
      root.querySelectorAll('circle').forEach((c, idx) => {
        c.setAttribute('fill', borders[idx % borders.length]);
      });
      root.querySelectorAll('.loopLine, .note').forEach((el) => {
        el.setAttribute('stroke', isLight ? '#d97706' : '#fbbf24');
      });
    };

    const render = async () => {
      setError(null);
      const id = `sec-mermaid-${reactId}-${Date.now().toString(36)}`;
      try {
        const [{ default: mermaid }, { default: DOMPurify }] = await Promise.all([import('mermaid'), import('dompurify')]);
        if (document.fonts?.ready) await document.fonts.ready;
        if (cancelled) return;
        const { svg, bindFunctions } = await queued(() => {
          mermaid.initialize({
            startOnLoad: false,
            securityLevel: 'strict',
            theme: 'base',
            fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
            flowchart: {
              curve: 'basis',
              htmlLabels: true,
              padding: 18,
              nodeSpacing: 36,
              rankSpacing: 44,
              wrappingWidth: 200,
              useMaxWidth: true,
            },
            sequence: {
              actorMargin: 48,
              messageMargin: 36,
              mirrorActors: false,
              useMaxWidth: true,
              rightAngles: false,
            },
            themeVariables: isLight
              ? {
                  fontSize: '15px',
                  primaryColor: '#e0f2fe',
                  primaryTextColor: '#0f172a',
                  primaryBorderColor: '#0284c7',
                  secondaryColor: '#ede9fe',
                  tertiaryColor: '#d1fae5',
                  lineColor: '#64748b',
                  textColor: '#0f172a',
                  mainBkg: '#f8fafc',
                  nodeBorder: '#0284c7',
                  clusterBkg: '#f1f5f9',
                  titleColor: '#0f172a',
                  actorBkg: '#e0f2fe',
                  actorBorder: '#0284c7',
                  actorTextColor: '#0f172a',
                  actorLineColor: '#94a3b8',
                  signalColor: '#7c3aed',
                  signalTextColor: '#0f172a',
                  labelBoxBkgColor: '#fef3c7',
                  labelBoxBorderColor: '#d97706',
                  labelTextColor: '#0f172a',
                  loopTextColor: '#b45309',
                  noteBkgColor: '#ecfccb',
                  noteTextColor: '#14532d',
                  noteBorderColor: '#65a30d',
                  activationBkgColor: '#ddd6fe',
                  activationBorderColor: '#7c3aed',
                  sequenceNumberColor: '#ffffff',
                }
              : {
                  fontSize: '15px',
                  primaryColor: '#083344',
                  primaryTextColor: '#e2e8f0',
                  primaryBorderColor: '#22d3ee',
                  secondaryColor: '#2e1065',
                  tertiaryColor: '#052e16',
                  lineColor: '#94a3b8',
                  textColor: '#e2e8f0',
                  mainBkg: '#0a101c',
                  nodeBorder: '#22d3ee',
                  clusterBkg: '#111827',
                  titleColor: '#f8fafc',
                  actorBkg: '#083344',
                  actorBorder: '#22d3ee',
                  actorTextColor: '#e2e8f0',
                  actorLineColor: '#475569',
                  signalColor: '#c084fc',
                  signalTextColor: '#e2e8f0',
                  labelBoxBkgColor: '#451a03',
                  labelBoxBorderColor: '#fbbf24',
                  labelTextColor: '#fef3c7',
                  loopTextColor: '#fbbf24',
                  noteBkgColor: '#052e16',
                  noteTextColor: '#bbf7d0',
                  noteBorderColor: '#34d399',
                  activationBkgColor: '#3b0764',
                  activationBorderColor: '#e879f9',
                  sequenceNumberColor: '#0f172a',
                },
          });
          return mermaid.render(id, withThemeClasses(source, isLight));
        });
        if (cancelled || !containerRef.current) {
          releaseDiagramStyles(id);
          return;
        }
        // The same settings Mermaid's strict mode uses: DOMPurify's plain SVG profile would strip the
        // foreignObject labels and leave empty colored boxes.
        containerRef.current.innerHTML = DOMPurify.sanitize(svg, {
          ADD_TAGS: ['foreignobject'],
          ADD_ATTR: ['dominant-baseline'],
          HTML_INTEGRATION_POINTS: { foreignobject: true },
        });
        releaseDiagramStyles(shownIdRef.current);
        shownIdRef.current = id;
        fitSvgToContainer(containerRef.current);
        const svgEl = containerRef.current.querySelector('svg');
        if (svgEl && minWidth) {
          svgEl.style.minWidth = `${minWidth}px`;
          svgEl.style.maxWidth = 'none';
        }
        if (bindFunctions) bindFunctions(containerRef.current);
        colorizeSequence(containerRef.current);

        if (onNodeClick) {
          containerRef.current.querySelectorAll('.node').forEach((node) => {
            addClick(node, () => {
              const el = node as HTMLElement;
              const nodeId =
                el.id?.replace(/^flowchart-/, '').replace(/-\d+$/, '') ||
                el.getAttribute('data-id') ||
                'node';
              onNodeClick(nodeId);
            });
          });

          // Sequence diagram actors / labels
          containerRef.current.querySelectorAll('.actor, text.actor, .actor-man').forEach((node) => {
            addClick(node, () => {
              const label = (node.textContent || '').trim().toLowerCase();
              onNodeClick(label || 'actor');
            });
          });

          containerRef.current.querySelectorAll('.messageText').forEach((node) => {
            addClick(node, () => {
              const label = (node.textContent || '').trim().toLowerCase();
              onNodeClick(label || 'message');
            });
          });
        }
      } catch (err) {
        if (shownIdRef.current !== id) releaseDiagramStyles(id);
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Diagram failed to render');
        }
      }
    };
    void render();
    return () => {
      cancelled = true;
      listeners.forEach(({ el, type, fn }) => el.removeEventListener(type, fn));
    };
  }, [source, isLight, onNodeClick, reactId, layoutWidth, minWidth]);

  if (error) {
    return (
      <p className={`text-[11px] ${isLight ? 'text-rose-700' : 'text-rose-300'}`}>
        Diagram unavailable: {error}
      </p>
    );
  }

  return (
    <div
      ref={containerRef}
      // Labels are drawn already translated (translateLabels) or read back on click: never rewritten in place.
      translate="no"
      dir="ltr"
      className={`w-full min-w-0 max-w-full overflow-x-auto overscroll-x-contain [&_svg]:block [&_svg]:h-auto [&_svg]:w-full ${className}`}
      aria-label="Interactive architecture diagram"
    />
  );
}
