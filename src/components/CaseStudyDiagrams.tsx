import { motion, useReducedMotion } from 'motion/react';
import type { CaseStudy, CaseStudyStage, CaseStudyTone } from '../data/caseStudies';
import { useTheme } from '../theme/ThemeProvider';
import SecurityMermaidChart from './SecurityMermaidChart';

const TONES: Record<
  CaseStudyTone,
  { dark: string; light: string; title: string; titleLight: string; line: string }
> = {
  indigo: {
    dark: 'border-indigo-400/40 bg-indigo-950/50',
    light: 'border-indigo-200 bg-indigo-50',
    title: 'text-indigo-200',
    titleLight: 'text-indigo-800',
    line: '#818cf8',
  },
  teal: {
    dark: 'border-teal-400/40 bg-teal-950/50',
    light: 'border-teal-200 bg-teal-50',
    title: 'text-teal-200',
    titleLight: 'text-teal-800',
    line: '#2dd4bf',
  },
  violet: {
    dark: 'border-violet-400/40 bg-violet-950/50',
    light: 'border-violet-200 bg-violet-50',
    title: 'text-violet-200',
    titleLight: 'text-violet-800',
    line: '#a78bfa',
  },
  amber: {
    dark: 'border-amber-400/40 bg-amber-950/40',
    light: 'border-amber-200 bg-amber-50',
    title: 'text-amber-200',
    titleLight: 'text-amber-800',
    line: '#fbbf24',
  },
  emerald: {
    dark: 'border-emerald-400/40 bg-emerald-950/50',
    light: 'border-emerald-200 bg-emerald-50',
    title: 'text-emerald-200',
    titleLight: 'text-emerald-800',
    line: '#34d399',
  },
  rose: {
    dark: 'border-rose-400/40 bg-rose-950/50',
    light: 'border-rose-200 bg-rose-50',
    title: 'text-rose-200',
    titleLight: 'text-rose-800',
    line: '#fb7185',
  },
};

function StageCard({ stage, isLight }: { stage: CaseStudyStage; isLight: boolean }) {
  const tone = TONES[stage.tone];
  return (
    <div className={`min-w-0 rounded-xl border px-2.5 py-2 ${isLight ? tone.light : tone.dark}`}>
      <div className="flex items-start gap-2">
        <span className="text-lg leading-none" aria-hidden>
          {stage.emoji}
        </span>
        <span className="min-w-0">
          <span className={`block text-[12px] font-semibold leading-tight ${isLight ? tone.titleLight : tone.title}`}>
            {stage.label}
          </span>
          <span className={`mt-0.5 block text-[10.5px] leading-snug ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
            {stage.hint}
          </span>
        </span>
      </div>
    </div>
  );
}

/** Colorful workflow, flowchart, and sequence for one published case study. */
export default function CaseStudyDiagrams({
  study,
  showSequence,
  workflowLabel,
  diagramLabel,
  sequenceLabel,
}: {
  study: CaseStudy;
  showSequence: boolean;
  workflowLabel: string;
  diagramLabel: string;
  sequenceLabel: string;
}) {
  const { isLight } = useTheme();
  const reduce = useReducedMotion();
  const muted = isLight ? 'text-slate-500' : 'text-slate-400';

  return (
    <div className="min-w-0 max-w-full space-y-4">
      <div>
        <p className={`mb-2 text-[10px] font-mono uppercase tracking-wider ${muted}`}>{workflowLabel}</p>
        <ol className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {study.stages.map((stage, index) => (
            <li key={stage.label} className="relative">
              <StageCard stage={stage} isLight={isLight} />
              {index < study.stages.length - 1 && (
                <span
                  aria-hidden
                  className={`pointer-events-none absolute -right-1 top-1/2 hidden -translate-y-1/2 text-xs xl:block ${muted}`}
                >
                  →
                </span>
              )}
            </li>
          ))}
        </ol>
        {!reduce && (
          <motion.div
            className="mt-2 h-0.5 rounded-full"
            style={{
              background: `linear-gradient(90deg, ${TONES[study.stages[0].tone].line}, ${TONES[study.stages[study.stages.length - 1].tone].line})`,
            }}
            initial={{ scaleX: 0.2, opacity: 0.4 }}
            animate={{ scaleX: 1, opacity: 1 }}
            transition={{ duration: 0.6 }}
          />
        )}
      </div>

      <div>
        <p className={`mb-2 text-[10px] font-mono uppercase tracking-wider ${muted}`}>{diagramLabel}</p>
        <SecurityMermaidChart chart={study.flowchart} minWidth={560} translateLabels />
      </div>

      {showSequence && (
        <div>
          <p className={`mb-2 text-[10px] font-mono uppercase tracking-wider ${muted}`}>{sequenceLabel}</p>
          <SecurityMermaidChart chart={study.sequence} minWidth={640} translateLabels />
        </div>
      )}
    </div>
  );
}
