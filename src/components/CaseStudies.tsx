import { useState } from 'react';
import { BookOpen, ChevronDown } from 'lucide-react';
import { visibleCaseStudies } from '../data/caseStudies';
import { useFirebase } from '../contexts/FirebaseContext';
import { useTheme } from '../theme/ThemeProvider';
import { useI18n } from '../i18n/I18nProvider';
import HeaderSpotlight from './HeaderSpotlight';
import { Reveal } from './MotionPrimitives';
import SectionScanLine from './SectionScanLine';
import CaseStudyDeepDive from './CaseStudyDeepDive';
import type { PortfolioReadingMode } from './UnifiedScrollHud';

interface CaseStudiesProps {
  readingMode?: PortfolioReadingMode;
  /** Gate before a write-up opens (email OTP); calls onUnlocked once access is granted. */
  requestAccess?: (onUnlocked: () => void) => void;
}

export default function CaseStudies({ readingMode = 'deep', requestAccess }: CaseStudiesProps) {
  const { t } = useI18n();
  const { isLight, accent } = useTheme();
  const { effectivePortfolioSettings } = useFirebase();
  const studies = visibleCaseStudies(effectivePortfolioSettings);
  const [openId, setOpenId] = useState<string | null>(null);
  const isAmber = accent === 'amber';
  const titleCls = isLight ? 'text-slate-900' : 'text-white';
  const mutedCls = isLight ? 'text-slate-600' : 'text-slate-400';
  const labelCls = isAmber
    ? isLight
      ? 'text-amber-800'
      : 'text-amber-300'
    : isLight
      ? 'text-sky-700'
      : 'text-cyan-300';
  const cardCls = isLight
    ? 'border-slate-200 bg-white'
    : 'border-slate-800/90 bg-[#0a0f1c]/90';

  if (studies.length === 0) return null;

  return (
    <section
      id="case-studies"
      className={`relative py-16 lg:py-24 border-b ${
        isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800/80 bg-[#06080d]'
      }`}
    >
      <SectionScanLine />
      <div className="page-shell">
        <Reveal className="mb-10">
          <HeaderSpotlight>
            <div>
              <div className={`inline-flex items-center gap-1.5 text-xs font-mono font-medium tracking-wider uppercase mb-2 ${labelCls}`}>
                <BookOpen className="w-3.5 h-3.5" />
                <span>{t('cases.eyebrow')}</span>
              </div>
              <h2 className={`fluid-title font-display font-bold tracking-tight ${titleCls}`}>
                {t('cases.title')}
              </h2>
              <p className={`mt-2 text-sm sm:text-base max-w-3xl ${mutedCls}`}>{t('cases.intro')}</p>
            </div>
          </HeaderSpotlight>
        </Reveal>

        <div className="grid min-w-0 gap-4 md:grid-cols-2">
          {studies.map((study) => {
            const open = openId === study.id;
            const panelId = `case-study-${study.id}`;
            return (
              <article
                key={study.id}
                className={`min-w-0 max-w-full overflow-hidden rounded-2xl border p-4 sm:p-5 ${cardCls} ${open ? 'md:col-span-2' : ''}`}
              >
                <p className={`text-[11px] font-mono uppercase tracking-wider ${labelCls}`}>
                  {study.employer} · {study.period}
                </p>
                <h3 className={`mt-2 text-lg font-display font-semibold ${titleCls}`}>{study.title}</h3>
                <p className={`mt-2 text-sm ${mutedCls}`}>{study.problem}</p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {study.stack.map((tag) => (
                    <span
                      key={tag}
                      className={`rounded-full border px-2 py-0.5 text-[11px] font-mono ${
                        isLight ? 'border-slate-200 text-slate-700' : 'border-slate-700 text-slate-300'
                      }`}
                    >
                      {tag}
                    </span>
                  ))}
                </div>
                <button
                  type="button"
                  className={`mt-4 inline-flex items-center gap-1.5 text-sm font-medium cursor-pointer ${labelCls}`}
                  aria-expanded={open}
                  aria-controls={panelId}
                  onClick={() => {
                    if (open) setOpenId(null);
                    else if (requestAccess) requestAccess(() => setOpenId(study.id));
                    else setOpenId(study.id);
                  }}
                >
                  {open ? t('cases.close') : t('cases.open')}
                  <ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} />
                </button>
                {open && (
                  <div id={panelId} className={`mt-4 border-t pt-4 ${isLight ? 'border-slate-200' : 'border-slate-800'}`}>
                    <CaseStudyDeepDive study={study} readingMode={readingMode} />
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
