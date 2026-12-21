import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Activity,
  ArrowRight,
  CircleCheck,
  Flag,
  Lightbulb,
  Minus,
  Play,
  Plus,
  Timer,
  TriangleAlert,
  Trophy,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { useCoarsePointer, useGameKeys } from '../../engine/input';
import { useArcadePalette } from '../../engine/palette';
import { useGameLoop } from '../../engine/useGameLoop';
import { ARCADE_DEMO_RESTART_MS, ARCADE_GAME_ROOT_CLASS, type ArcadeGameProps } from '../../types';
import Graph, { Cube, formatRps, heatOf, NODE_COLOR } from './Graph';
import {
  addBlock,
  addComponent,
  COMPONENTS,
  demoDesign,
  demoMove,
  demoStartLevel,
  designCost,
  FAIL_PENALTY,
  LEVELS,
  levelScore,
  removeBlock,
  removeComponent,
  simulate,
  START_DESIGN,
  type ComponentKind,
  type ComponentSpec,
  type DemoMove,
  type Design,
  type SimResult,
} from './logic';

type Phase = 'edit' | 'running' | 'result';

const RUN_MS = 2500;
const RUN_MS_REDUCED = 1200;
const AUTO_FINISH_MS = 2200;
const DEMO_THINK_MS = 550;
const DEMO_CUE_MS = 450;
const DEMO_NEXT_MS = 2200;
const CUE_RING = 'outline outline-2 outline-offset-2 outline-[var(--arcade-accent)]';

const SPOKEN: Record<ComponentKind, string> = {
  lb: 'load balancer',
  cache: 'cache',
  app: 'app server',
  db: 'database',
  replica: 'read replica',
  queue: 'queue',
  cdn: 'CDN',
};

const FOCUS_RING =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--arcade-accent)]';
const BTN_PRIMARY = `arcade-btn-primary !px-5 ${FOCUS_RING}`;
const BTN_SECONDARY = `arcade-btn-ghost text-sm ${FOCUS_RING}`;

const HEAT_TEXT = { good: 'text-[var(--arcade-good)]', warn: 'text-[var(--arcade-warn)]', bad: 'text-[var(--arcade-bad)]' };
const HEAT_BG = { good: 'bg-[var(--arcade-good)]', warn: 'bg-[var(--arcade-warn)]', bad: 'bg-[var(--arcade-bad)]' };

const fmt = (n: number) => n.toLocaleString('en-US');

function StatChip({
  icon: Icon,
  label,
  value,
  sub,
  tone,
  className = '',
}: {
  icon: LucideIcon;
  label: string;
  value: ReactNode;
  sub?: string;
  tone?: 'good' | 'warn' | 'bad';
  className?: string;
}) {
  return (
    <div
      className={`flex min-w-0 items-center gap-2 arcade-slab px-3 py-1.5 ${className}`}
    >
      <Icon className={`hidden h-4 w-4 shrink-0 sm:block ${tone ? HEAT_TEXT[tone] : 'text-[var(--arcade-accent)]'}`} aria-hidden="true" />
      <div className="min-w-0 leading-tight">
        <div className="truncate text-xs text-[var(--arcade-muted)]">{label}</div>
        <div className={`truncate text-sm font-bold ${tone ? HEAT_TEXT[tone] : 'text-[var(--arcade-ink)]'}`}>
          {value}
          {sub && <span className="ml-1 text-xs font-medium text-[var(--arcade-muted)]">{sub}</span>}
        </div>
      </div>
    </div>
  );
}

function PaletteCard({
  spec,
  design,
  budget,
  locked,
  coarse,
  onChange,
  demo = false,
  cue = null,
}: {
  spec: ComponentSpec;
  design: Design;
  budget: number;
  locked: boolean;
  coarse: boolean;
  onChange: (kind: ComponentKind, delta: 1 | -1) => void;
  demo?: boolean;
  /** The demo autopilot is about to press this card's add or remove button. */
  cue?: 'add' | 'remove' | null;
}) {
  const count = design[spec.kind];
  const fixed = spec.min === spec.max;
  const addWhy = addBlock(design, spec.kind, budget);
  const removeWhy = removeBlock(design, spec.kind);
  const lbNeeded = spec.kind === 'lb' && design.lb === 0 && design.app > 1;
  const short = budget - designCost(design);
  let reason: string | null = null;
  if (fixed) reason = 'Primary, always included';
  else if (addWhy === 'max') reason = `Max ${spec.max}`;
  else if (addWhy === 'budget') reason = `Need $${spec.cost - Math.max(0, short)} more`;
  const reasonId = `scale-reason-${spec.kind}`;
  const size = coarse ? '!min-h-11 min-w-11' : '!min-h-9 min-w-9';
  return (
    <li
      className={`flex flex-wrap items-center arcade-slab gap-2 p-3 wide-box:p-2.5 ${
        cue ? '!border-[var(--arcade-accent)]' : lbNeeded ? '!border-[var(--arcade-warn)]' : ''
      }`}
    >
      <div className="flex min-w-0 flex-1 basis-full items-center gap-2 wide-box:basis-0 wide-box:gap-1.5">
        <svg viewBox="-22 -24 44 48" className={`h-10 w-9 shrink-0 wide-box:h-8 wide-box:w-7 ${count ? '' : 'opacity-60'}`} aria-hidden="true">
          <Cube size={38} color={NODE_COLOR[spec.kind]} />
        </svg>
        <div className="min-w-0 flex-1 leading-tight">
          <div className="text-sm font-semibold break-words text-[var(--arcade-ink)] wide-box:text-[13px]" translate="no">
            {spec.label}
          </div>
          <div className="text-xs text-[var(--arcade-muted)]">
            <span className="font-bold text-[var(--arcade-accent)]">${spec.cost}</span>
            <span aria-hidden="true"> · </span>
            <span>
              {count}/{spec.max}
            </span>
          </div>
        </div>
      </div>
      {!fixed && (
        <div className="flex w-full gap-1.5 wide-box:w-auto wide-box:gap-1">
          <button
            type="button"
            className={`${BTN_SECONDARY} ${size} !px-0 ${cue === 'remove' ? CUE_RING : ''}`}
            aria-label={`Remove ${SPOKEN[spec.kind]}`}
            disabled={locked || removeWhy !== null}
            tabIndex={demo ? -1 : undefined}
            onClick={() => onChange(spec.kind, -1)}
          >
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            className={`${BTN_SECONDARY} ${size} flex-1 !px-2 wide-box:flex-none wide-box:!px-0 ${cue === 'add' ? CUE_RING : ''}`}
            aria-label={`Add ${SPOKEN[spec.kind]}, $${spec.cost}`}
            aria-describedby={reason ? reasonId : undefined}
            disabled={locked || addWhy !== null}
            tabIndex={demo ? -1 : undefined}
            onClick={() => onChange(spec.kind, 1)}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span className="wide-box:hidden">Add</span>
          </button>
        </div>
      )}
      {lbNeeded ? (
        <p className="flex w-full items-center gap-1 text-xs font-semibold text-[var(--arcade-warn)]">
          <TriangleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Needed for 2+ app servers
        </p>
      ) : (
        reason && (
          <p id={reasonId} className="w-full text-xs text-[var(--arcade-muted)]">
            {reason}
          </p>
        )
      )}
    </li>
  );
}

function TierBars({ result }: { result: SimResult }) {
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 wide-box:grid-cols-4 xl:grid-cols-6">
      {result.tiers.map((t) => {
        const heat = heatOf(t.utilisation);
        const pct = Math.round(t.utilisation * 100);
        return (
          <li
            key={t.id}
            className={`arcade-slab p-2.5 ${
              t.overloaded
                ? '!border-[var(--arcade-bad)]'
                : ''
            }`}
          >
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <span className="truncate font-semibold text-[var(--arcade-ink)]">{t.label}</span>
              <span className={`font-bold ${HEAT_TEXT[heat]}`}>{pct}%</span>
            </div>
            <div
              className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[var(--arcade-grid)]"
              role="meter"
              aria-label={`${t.label} utilisation`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.min(pct, 100)}
              aria-valuetext={`${pct}%${t.overloaded ? ', overloaded' : ''}`}
            >
              <div className={`h-full rounded-full ${HEAT_BG[heat]}`} style={{ width: `${Math.min(100, pct)}%` }} />
            </div>
            <div className="mt-1 flex items-center gap-1 text-xs text-[var(--arcade-muted)]">
              {t.overloaded ? (
                <span className="flex items-center gap-1 font-bold text-[var(--arcade-bad)]">
                  <TriangleAlert className="h-3.5 w-3.5" aria-hidden="true" />
                  overloaded
                </span>
              ) : (
                <span translate="no">
                  {formatRps(t.load)}/{formatRps(t.capacity)}
                </span>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export default function ScaleIt({ paused, reducedMotion, onFinish, onRequestPause, demo = false }: ArcadeGameProps) {
  const palette = useArcadePalette();
  const coarse = useCoarsePointer();
  const [levelIdx, setLevelIdx] = useState(() => (demo ? demoStartLevel() : 0));
  const [cue, setCue] = useState<DemoMove | null>(null);
  const [design, setDesign] = useState<Design>(START_DESIGN);
  const [phase, setPhase] = useState<Phase>('edit');
  const [result, setResult] = useState<SimResult | null>(null);
  const [failedRuns, setFailedRuns] = useState(0);
  const [total, setTotal] = useState(0);
  const [levelPoints, setLevelPoints] = useState(0);
  const [over, setOver] = useState(false);
  const finished = useRef(false);
  const runElapsed = useRef(0);
  const runDone = useRef(false);
  const progressRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const level = LEVELS[levelIdx];
  const isLast = levelIdx === LEVELS.length - 1;
  const cost = designCost(design);
  const overBudget = cost > level.budget;
  const passed = phase === 'result' && Boolean(result?.passed);
  const locked = paused || over || phase === 'running' || passed;
  const runMs = reducedMotion ? RUN_MS_REDUCED : RUN_MS;
  const target = useMemo(() => (demo ? demoDesign(level) : null), [demo, level]);

  const finish = useCallback(
    (score: number) => {
      if (demo) {
        setOver(true);
        return;
      }
      if (finished.current) return;
      finished.current = true;
      setOver(true);
      onFinish(score);
    },
    [onFinish, demo]
  );

  const changeDesign = (kind: ComponentKind, delta: 1 | -1) => {
    if (locked) return;
    setDesign((d) => (delta > 0 ? addComponent(d, kind, level.budget) : removeComponent(d, kind)));
    if (phase === 'result') setPhase('edit');
  };

  const run = () => {
    if (locked || overBudget) return;
    setResult(simulate(design, level));
    runElapsed.current = 0;
    runDone.current = false;
    setPhase('running');
  };

  const completeRun = () => {
    if (runDone.current || !result) return;
    runDone.current = true;
    setPhase('result');
    if (result.passed) {
      const points = levelScore(result, level, failedRuns);
      setLevelPoints(points);
      setTotal((t) => t + points);
    } else {
      setFailedRuns((f) => f + 1);
    }
  };

  const nextLevel = () => {
    if (!passed || paused || over) return;
    if (isLast) {
      finish(total);
      return;
    }
    setLevelIdx((i) => i + 1);
    setPhase('edit');
    setResult(null);
    setFailedRuns(0);
  };

  useGameLoop(phase === 'running' && !paused, {
    update: (dt) => {
      runElapsed.current += dt;
      if (runElapsed.current >= runMs) completeRun();
    },
    render: () => {
      if (progressRef.current) {
        progressRef.current.style.width = `${Math.min(100, (runElapsed.current / runMs) * 100)}%`;
      }
    },
  });

  useEffect(() => {
    if (!passed || !isLast || paused || over) return;
    const id = window.setTimeout(() => finish(total), AUTO_FINISH_MS);
    return () => window.clearTimeout(id);
  }, [passed, isLast, paused, over, total, finish]);

  useEffect(() => {
    if (!demo || !target || paused || phase === 'running' || (passed && isLast && !over)) return;
    let act: () => void;
    let delay: number;
    if (over || (phase === 'result' && !passed)) {
      delay = ARCADE_DEMO_RESTART_MS;
      act = () => {
        setLevelIdx(demoStartLevel());
        setDesign(START_DESIGN);
        setPhase('edit');
        setResult(null);
        setFailedRuns(0);
        setTotal(0);
        setLevelPoints(0);
        setOver(false);
        setCue(null);
      };
    } else if (passed) {
      delay = DEMO_NEXT_MS;
      act = nextLevel;
    } else if (cue) {
      delay = DEMO_CUE_MS;
      act = () => {
        setCue(null);
        if (cue.type === 'run') run();
        else changeDesign(cue.kind, cue.type === 'add' ? 1 : -1);
      };
    } else {
      delay = DEMO_THINK_MS;
      act = () => setCue(demoMove(design, target));
    }
    const id = window.setTimeout(act, delay);
    return () => window.clearTimeout(id);
    // run / nextLevel / changeDesign are rebuilt every render from the state listed here.
  }, [demo, target, paused, phase, passed, isLast, over, cue, design, levelIdx]);

  useGameKeys(!paused && !over && !demo, (key) => {
    if (key === 'p' || key === 'P') onRequestPause();
  });

  const showResult = phase === 'result' && result !== null;

  // On a phone the verdict sits under the diagram: bring it into view.
  useEffect(() => {
    if (showResult && !demo) panelRef.current?.scrollIntoView?.({ block: 'nearest', behavior: reducedMotion ? 'auto' : 'smooth' });
  }, [showResult, demo, reducedMotion]);

  const lastP99 = result && phase !== 'running' ? result.p99 : null;
  const p99Tone = lastP99 === null ? undefined : lastP99 <= level.targetP99 ? 'good' : 'bad';
  const penalty = failedRuns * FAIL_PENALTY;

  let announcement = `Level ${level.id}: ${level.name}. ${formatRps(level.rps)} requests per second.`;
  if (phase === 'running') announcement = 'Simulating traffic.';
  else if (showResult && result.passed) announcement = `Level passed. ${fmt(levelPoints)} points.`;
  else if (showResult) announcement = `Outage! ${result.hint}`;

  const runLabel = phase === 'running' ? 'Simulating…' : 'Run simulation';
  const tab = demo ? -1 : undefined;
  const runButton = (extra: string) => (
    <button
      type="button"
      className={`${BTN_PRIMARY} ${extra} ${cue?.type === 'run' ? CUE_RING : ''}`}
      onClick={demo ? undefined : run}
      disabled={locked || overBudget}
      tabIndex={tab}
      aria-label={overBudget ? 'Run simulation (over budget)' : 'Run simulation'}
      data-testid="scale-run"
    >
      <Play className="h-4 w-4" aria-hidden="true" />
      {runLabel}
    </button>
  );
  const nextButton = (extra: string) => (
    <button
      type="button"
      className={`${BTN_PRIMARY} ${extra}`}
      onClick={demo ? undefined : nextLevel}
      tabIndex={tab}
      data-testid="scale-next"
    >
      {isLast ? 'Finish run' : 'Next level'}
      <ArrowRight className="h-4 w-4" aria-hidden="true" />
    </button>
  );
  const endButton = (extra: string) => (
    <button
      type="button"
      className={`${BTN_SECONDARY} ${extra}`}
      onClick={demo ? undefined : () => finish(total)}
      disabled={over}
      tabIndex={tab}
      aria-label={`End run with ${fmt(total)} points`}
      data-testid="scale-end"
    >
      <Flag className="h-4 w-4" aria-hidden="true" />
      End run
    </button>
  );

  return (
    <div
      className={`${ARCADE_GAME_ROOT_CLASS} arcade-box h-full min-h-0 w-full text-[var(--arcade-ink)]`}
      data-arcade-game="scale-it"
      data-state={over ? 'over' : 'playing'}
      data-score={total}
      data-level={level.id}
      data-phase={phase}
      data-demo={demo ? 'true' : undefined}
    >
      {!demo && (
        <p className="sr-only" aria-live="polite">
          {announcement}
        </p>
      )}
      <div className="flex h-full w-full flex-col overflow-y-auto wide-box:overflow-hidden" tabIndex={demo ? undefined : 0} role="region" aria-label="Game board">

      <header className="grid shrink-0 grid-cols-3 gap-1.5 pb-3 sm:flex sm:flex-wrap sm:items-center sm:gap-2">
        <StatChip
          icon={Flag}
          label={`Level ${level.id}/${LEVELS.length}`}
          value={level.name}
          className="col-span-2 sm:min-w-[11rem] short-box:wide-box:hidden"
        />
        <StatChip icon={Activity} label="Traffic" value={`${formatRps(level.rps)} req/s`} />
        <StatChip
          icon={Wallet}
          label="Budget"
          value={`$${cost}/$${level.budget}`}
          tone={overBudget ? 'bad' : undefined}
        />
        <StatChip
          icon={Timer}
          label={`p99 (≤${level.targetP99}ms)`}
          value={lastP99 === null ? '—' : `${lastP99}ms`}
          tone={p99Tone}
        />
        <StatChip icon={Trophy} label="Score" value={fmt(total)} className="short-box:wide-box:hidden" />
        <div className="ml-auto hidden items-center gap-2 wide-box:flex">
          {endButton('min-h-10')}
          {!passed && runButton('min-h-10')}
        </div>
      </header>

      <div className="flex flex-1 flex-col gap-3 wide-box:min-h-0 wide-box:flex-row">
        <aside
          tabIndex={demo ? undefined : 0}
          className="order-2 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--arcade-accent)] wide-box:order-1 wide-box:w-64 wide-box:shrink-0 wide-box:overflow-y-auto wide-box:pr-1"
          aria-label="Component palette"
        >
          <h3 className="mb-2 text-sm font-bold text-[var(--arcade-muted)]">Components</h3>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 wide-box:grid-cols-1">
            {COMPONENTS.map((spec) => (
              <PaletteCard
                key={spec.kind}
                spec={spec}
                design={design}
                budget={level.budget}
                locked={locked}
                coarse={coarse}
                onChange={demo ? () => {} : changeDesign}
                demo={demo}
                cue={cue && cue.type !== 'run' && cue.kind === spec.kind ? cue.type : null}
              />
            ))}
          </ul>
        </aside>

        <section tabIndex={demo ? undefined : 0} aria-label="Level" className="rounded-[1.25rem] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--arcade-accent)] order-1 flex min-w-0 flex-1 flex-col gap-3 wide-box:order-2 wide-box:min-h-0 short-box:wide-box:overflow-y-auto">
          <div className="arcade-slab overflow-hidden !bg-[var(--world-top)] p-1 sm:min-h-[15rem] sm:flex-1 wide-box:min-h-0 short-box:wide-box:h-[58cqh] short-box:wide-box:flex-none">
            <Graph
              design={design}
              level={level}
              result={result}
              running={phase === 'running'}
              showResult={showResult}
              paused={paused}
              reducedMotion={reducedMotion}
              glow={palette.glow}
            />
          </div>

          <div
            className="arcade-slab shrink-0 scroll-mb-20 p-4 wide-box:max-h-[46%] wide-box:overflow-y-auto short-box:wide-box:max-h-none"
            ref={panelRef}
            data-testid="scale-panel"
          >
            {phase === 'running' && (
              <div>
                <p className="text-sm font-semibold">
                  Simulating <span translate="no">{formatRps(level.rps)} req/s</span>…
                </p>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--arcade-grid)]">
                  <div ref={progressRef} className="h-full w-0 rounded-full bg-[var(--arcade-accent)]" />
                </div>
              </div>
            )}

            {phase === 'edit' && (
              <div className="flex flex-col gap-1.5 text-sm">
                <p className="font-bold text-[var(--arcade-ink)]">
                  Level {level.id}: <span>{level.name}</span>
                </p>
                <p className="text-[var(--arcade-muted)]">{level.blurb}</p>
                <p className="text-xs text-[var(--arcade-muted)]">
                  <span translate="no">{formatRps(level.rps)} req/s</span> ·{' '}
                  <span>{`${Math.round(level.readShare * 100)}% reads / ${Math.round((1 - level.readShare) * 100)}% writes`}</span> ·{' '}
                  <span translate="no">
                    p99 ≤ {level.targetP99}ms · ${level.budget}
                  </span>
                </p>
                <p className="text-xs text-[var(--arcade-muted)]">
                  {failedRuns > 0
                    ? `Failed runs: ${failedRuns} (−${penalty} from this level's score). Adjust and run again.`
                    : 'Add components from the palette, then run the simulation.'}
                </p>
              </div>
            )}

            {showResult && result.passed && (
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--arcade-good)] px-3 py-1 text-sm font-bold text-[var(--arcade-on-status)]">
                    <CircleCheck className="h-4 w-4" aria-hidden="true" />
                    Level passed
                  </span>
                  <span className="text-sm font-bold">+{fmt(levelPoints)}</span>
                  <span className="text-xs text-[var(--arcade-muted)]">
                    {`1000 + 5×$${Math.max(0, level.budget - result.cost)} unspent + ${Math.max(0, level.targetP99 - result.p99)}ms headroom`}
                    {penalty ? <span>{` − ${penalty} for retries`}</span> : null}
                  </span>
                  <span className="ml-auto hidden wide-box:inline-flex">{nextButton('min-h-10')}</span>
                </div>
                <TierBars result={result} />
                <p className="text-xs text-[var(--arcade-muted)]">{`p99 ${result.p99}ms · errors 0% · cost $${result.cost}`}</p>
              </div>
            )}

            {showResult && !result.passed && (
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--arcade-bad)] px-3 py-1 text-sm font-bold text-[var(--arcade-on-status)]">
                    <TriangleAlert className="h-4 w-4" aria-hidden="true" />
                    Outage!
                  </span>
                  <span className="text-sm">
                    {result.tiers
                      .filter((t) => t.overloaded)
                      .map((t) => `${t.label}: ${Math.round(t.utilisation * 100)}%`)
                      .join(' · ') || `p99 ${result.p99}ms > ${level.targetP99}ms`}
                  </span>
                </div>
                <p className="flex items-start gap-1.5 text-sm text-[var(--arcade-ink)]">
                  <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-[var(--arcade-warn)]" aria-hidden="true" />
                  {result.hint}
                </p>
                <TierBars result={result} />
                <p className="text-xs text-[var(--arcade-muted)]">
                  <span>{`p99 ${result.p99}ms · errors ${Math.round(result.errorRate * 1000) / 10}%`}</span> · Edit the design and run again (−{FAIL_PENALTY} per failed run).
                </p>
              </div>
            )}
          </div>
        </section>
      </div>

      <div className="sticky bottom-0 z-10 -mb-px mt-3 flex shrink-0 gap-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] wide-box:hidden">
        {endButton('min-h-12')}
        {passed ? nextButton('min-h-12 flex-1') : runButton('min-h-12 flex-1')}
      </div>
      </div>
    </div>
  );
}
