import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { Gauge, LayoutDashboard, Layers, LifeBuoy, ShieldCheck, Scale } from 'lucide-react';
import { CASE_STUDY_PATTERN_NOTE, type CaseStudy, type CaseStudyPoint } from '../data/caseStudies';
import { useTheme } from '../theme/ThemeProvider';
import { useI18n } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/translate';
import CaseStudyDiagrams from './CaseStudyDiagrams';
import SecurityMermaidChart from './SecurityMermaidChart';
import type { PortfolioReadingMode } from './UnifiedScrollHud';

const TABS = [
  { id: 'overview', label: 'cases.tab.overview', icon: LayoutDashboard },
  { id: 'architecture', label: 'cases.tab.architecture', icon: Layers },
  { id: 'scale', label: 'cases.tab.scale', icon: Gauge },
  { id: 'failure', label: 'cases.tab.failure', icon: LifeBuoy },
  { id: 'decisions', label: 'cases.tab.decisions', icon: Scale },
  { id: 'security', label: 'cases.tab.security', icon: ShieldCheck },
] as const satisfies ReadonlyArray<{ id: string; label: MessageKey; icon: unknown }>;

type TabId = (typeof TABS)[number]['id'];

export default function CaseStudyDeepDive({
  study,
  readingMode,
}: {
  study: CaseStudy;
  readingMode: PortfolioReadingMode;
}) {
  const { t } = useI18n();
  const { isLight, accent } = useTheme();
  const [tab, setTab] = useState<TabId>('overview');
  const baseId = useId();
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const isAmber = accent === 'amber';

  const titleCls = isLight ? 'text-slate-900' : 'text-white';
  const mutedCls = isLight ? 'text-slate-600' : 'text-slate-400';
  const headingCls = `mb-2 text-[10px] font-mono uppercase tracking-wider ${isLight ? 'text-slate-500' : 'text-slate-400'}`;
  const tileCls = isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-slate-900/50';
  const accentText = isAmber ? (isLight ? 'text-amber-800' : 'text-amber-300') : isLight ? 'text-sky-700' : 'text-cyan-300';
  const activeTab = isAmber
    ? isLight
      ? 'border-amber-600 bg-amber-50 text-amber-900'
      : 'border-amber-400 bg-amber-400/10 text-amber-200'
    : isLight
      ? 'border-sky-600 bg-sky-50 text-sky-900'
      : 'border-cyan-400 bg-cyan-400/10 text-cyan-200';
  const idleTab = isLight
    ? 'border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    : 'border-transparent text-slate-400 hover:bg-slate-800/60 hover:text-slate-100';

  const onTabKey = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const rtl = document.documentElement.dir === 'rtl';
    const step = { ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1 }[event.key];
    let next: number | null = step ? (index + step + TABS.length) % TABS.length : null;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = TABS.length - 1;
    if (next === null) return;
    event.preventDefault();
    setTab(TABS[next].id);
    tabRefs.current[next]?.focus();
  };

  const points = (items: CaseStudyPoint[]) => (
    <ul className="grid gap-2 sm:grid-cols-2">
      {items.map((item) => (
        <li key={item.title} className={`min-w-0 rounded-xl border px-3 py-2.5 ${tileCls}`}>
          <p className={`text-[13px] font-semibold ${titleCls}`}>{item.title}</p>
          <p className={`mt-0.5 text-[12.5px] leading-snug ${mutedCls}`}>{item.detail}</p>
        </li>
      ))}
    </ul>
  );

  const patternNote = <p className={`text-xs italic ${mutedCls}`}>{CASE_STUDY_PATTERN_NOTE}</p>;

  return (
    <div className="min-w-0 max-w-full" data-testid={`case-study-deep-${study.id}`}>
      <div
        role="tablist"
        aria-label={t('cases.sections')}
        className="-mx-1 flex gap-1 overflow-x-auto overscroll-x-contain px-1 pb-1 [scrollbar-width:thin]"
      >
        {TABS.map((item, index) => {
          const selected = tab === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              ref={(el) => {
                tabRefs.current[index] = el;
              }}
              type="button"
              role="tab"
              id={`${baseId}-tab-${item.id}`}
              aria-selected={selected}
              aria-controls={`${baseId}-panel`}
              tabIndex={selected ? 0 : -1}
              data-testid={`case-study-tab-${item.id}`}
              onClick={() => setTab(item.id)}
              onKeyDown={(event) => onTabKey(event, index)}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 ${
                isAmber ? 'focus-visible:ring-amber-400' : 'focus-visible:ring-cyan-400'
              } ${selected ? activeTab : idleTab}`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden />
              {t(item.label)}
            </button>
          );
        })}
      </div>

      <div
        role="tabpanel"
        id={`${baseId}-panel`}
        aria-labelledby={`${baseId}-tab-${tab}`}
        className="mt-4 min-w-0 space-y-4 text-sm"
      >
        {tab === 'overview' && (
          <>
            <CaseStudyDiagrams
              study={study}
              showSequence={readingMode === 'deep'}
              workflowLabel={t('cases.workflow')}
              diagramLabel={t('cases.diagram')}
              sequenceLabel={t('cases.sequence')}
            />
            <p className={mutedCls}>
              <span className={`font-semibold ${titleCls}`}>{t('cases.situation')}. </span>
              {study.situation}
            </p>
            {readingMode === 'deep' && (
              <div>
                <p className={headingCls}>{t('cases.challenges')}</p>
                {points(study.challenges)}
              </div>
            )}
            {readingMode === 'deep' && (
              <p className={mutedCls}>
                <span className={`font-semibold ${titleCls}`}>{t('cases.approach')}. </span>
                {study.approach}
              </p>
            )}
            <p className={mutedCls}>
              <span className={`font-semibold ${titleCls}`}>{t('cases.role')}. </span>
              {study.role}
            </p>
            <div>
              <p className={headingCls}>{t('cases.delivered')}</p>
              {points(study.delivered)}
            </div>
            <p className={mutedCls}>
              <span className={`font-semibold ${titleCls}`}>{t('cases.outcome')}. </span>
              {study.outcome}
            </p>
          </>
        )}

        {tab === 'architecture' && (
          <>
            <div>
              <p className={headingCls}>{t('cases.layers')}</p>
              <SecurityMermaidChart chart={study.architecture} minWidth={720} translateLabels />
            </div>
            {patternNote}
          </>
        )}

        {tab === 'scale' && (
          <>
            <div>
              <p className={headingCls}>{t('cases.scaling')}</p>
              {points(study.scale)}
            </div>
            <div>
              <p className={headingCls}>{t('cases.availability')}</p>
              {points(study.availability)}
            </div>
            {patternNote}
          </>
        )}

        {tab === 'failure' && (
          <>
            <div>
              <p className={headingCls}>{t('cases.failurePath')}</p>
              <SecurityMermaidChart chart={study.failure} minWidth={640} translateLabels />
            </div>
            {patternNote}
          </>
        )}

        {tab === 'decisions' && (
          <>
          <ul className="grid gap-2 lg:grid-cols-3">
            {study.decisions.map((decision) => (
              <li key={decision.choice} className={`min-w-0 rounded-xl border px-3 py-2.5 ${tileCls}`}>
                <p className={`text-[13px] font-semibold ${titleCls}`}>{decision.choice}</p>
                <p className={`mt-1.5 text-[12.5px] leading-snug ${mutedCls}`}>
                  <span className={`font-semibold ${accentText}`}>{t('cases.why')}: </span>
                  {decision.why}
                </p>
                <p className={`mt-1 text-[12.5px] leading-snug ${mutedCls}`}>
                  <span className={`font-semibold ${accentText}`}>{t('cases.tradeoff')}: </span>
                  {decision.tradeoff}
                </p>
              </li>
            ))}
          </ul>
          {patternNote}
          </>
        )}

        {tab === 'security' && (
          <>
            <div>
              <p className={headingCls}>{t('cases.security')}</p>
              {points(study.security)}
            </div>
            {patternNote}
            <div>
              <p className={headingCls}>{t('cases.impact')}</p>
              <ul className="space-y-1.5">
                {study.impact.map((line) => (
                  <li key={line} className={`flex gap-2 ${mutedCls}`}>
                    <span aria-hidden className={accentText}>
                      •
                    </span>
                    <span className="min-w-0">{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}

        <p className={`text-xs ${mutedCls}`}>{study.boundary}</p>
      </div>
    </div>
  );
}
