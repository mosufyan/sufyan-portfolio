import { BookOpen } from 'lucide-react';
import { CASE_STUDIES, sanitizeCaseStudyIds } from '../data/caseStudies';

export interface CaseStudySettingsValue {
  enableCaseStudies: boolean;
  caseStudiesEnabled: string[];
}

interface OwnerCaseStudiesFieldProps {
  value: CaseStudySettingsValue;
  onChange: (next: CaseStudySettingsValue) => void;
  className?: string;
  titleClassName?: string;
  mutedClassName?: string;
  optionClassName?: string;
}

/** Owner control for the visitor case-study section: on/off, and which write-ups are shown. */
export default function OwnerCaseStudiesField({
  value,
  onChange,
  className = '',
  titleClassName = '',
  mutedClassName = '',
  optionClassName = '',
}: OwnerCaseStudiesFieldProps) {
  const enabled = new Set(sanitizeCaseStudyIds(value.caseStudiesEnabled));
  const selected = CASE_STUDIES.filter((study) => enabled.has(study.id));

  const setStudies = (ids: string[]) =>
    onChange({ ...value, caseStudiesEnabled: sanitizeCaseStudyIds(ids) });

  const toggle = (id: string) => {
    const next = new Set(enabled);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setStudies(CASE_STUDIES.filter((study) => next.has(study.id)).map((study) => study.id));
  };

  return (
    <fieldset className={className} data-testid="owner-case-studies-field">
      <legend className={`flex items-center gap-1.5 text-[10px] font-mono uppercase ${mutedClassName}`}>
        <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
        Case studies ({value.enableCaseStudies ? `${selected.length}/${CASE_STUDIES.length} shown` : 'off'})
      </legend>
      <p className={`mt-1 text-[11px] leading-relaxed ${mutedClassName}`}>
        Generic public write-ups with architecture, scale, and failure-handling diagrams. Tick the studies
        visitors should see. Turn the whole section on or off under Visitor Feature Switches.
      </p>
      <p className={`mt-1.5 text-[11px] font-medium ${titleClassName}`} data-testid="owner-case-studies-status">
        {value.enableCaseStudies
          ? selected.length
            ? 'Section on. Save to publish the selected write-ups.'
            : 'Section on, but none are ticked, so visitors see nothing.'
          : 'Section off. You can still choose which studies to show later.'}
      </p>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <span className={`text-[10px] font-mono uppercase ${mutedClassName}`}>Write-ups</span>
        <span className="flex gap-2 text-[11px]">
          <button
            type="button"
            className="underline underline-offset-2"
            onClick={() => setStudies(CASE_STUDIES.map((study) => study.id))}
          >
            Select all
          </button>
          <button type="button" className="underline underline-offset-2" onClick={() => setStudies([])}>
            Clear
          </button>
        </span>
      </div>
      <div className="mt-1.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
        {CASE_STUDIES.map((study) => (
          <label
            key={study.id}
            className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-xs cursor-pointer ${optionClassName}`}
          >
            <input
              type="checkbox"
              className="mt-0.5"
              checked={enabled.has(study.id)}
              onChange={() => toggle(study.id)}
              data-testid={`owner-case-study-${study.id}`}
            />
            <span className="min-w-0">
              <span className={`block font-medium ${titleClassName}`}>{study.title}</span>
              <span className={`block text-[10px] leading-snug ${mutedClassName}`}>
                {study.employer} · {study.period}
              </span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
