import { useEffect, useMemo, useState } from 'react';
import { Gauge, Loader2, RefreshCw, ScrollText, Sparkles, Tags } from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import OwnerArcadeInsights from './OwnerArcadeInsights';
import type { SiteTelemetrySnapshot } from '../utils/ownerTracking';
import {
  VITAL_LABELS,
  VITAL_METRICS,
  formatVitalValue,
  type InsightsSummary,
  type VitalRating,
  type VitalSummary,
} from '../utils/siteInsights';

type DeviceFilter = VitalSummary['device'];

const DEVICE_OPTIONS: Array<{ id: DeviceFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'mobile', label: 'Phone & tablet' },
  { id: 'desktop', label: 'Desktop' },
];

const RATING_TEXT: Record<VitalRating, string> = {
  good: 'Good',
  'needs-improvement': 'Needs work',
  poor: 'Poor',
  none: 'No data',
};

function ratingClass(rating: VitalRating, isLight: boolean): string {
  if (rating === 'good') {
    return isLight ? 'bg-emerald-100 text-emerald-800 border-emerald-300' : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
  }
  if (rating === 'needs-improvement') {
    return isLight ? 'bg-amber-100 text-amber-800 border-amber-300' : 'bg-amber-500/15 text-amber-300 border-amber-500/30';
  }
  if (rating === 'poor') {
    return isLight ? 'bg-rose-100 text-rose-800 border-rose-300' : 'bg-rose-500/15 text-rose-300 border-rose-500/30';
  }
  return isLight ? 'bg-slate-100 text-slate-500 border-slate-200' : 'bg-slate-800/60 text-slate-400 border-slate-700';
}

function formatSeconds(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return s ? `${m}m ${s}s` : `${m}m`;
}

export default function OwnerInsightsPanel({ isLight }: { isLight: boolean }) {
  const { user } = useFirebase();
  const [insights, setInsights] = useState<InsightsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [device, setDevice] = useState<DeviceFilter>('all');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      try {
        const headers: HeadersInit = {};
        if (user) headers.Authorization = `Bearer ${await user.getIdToken()}`;
        const res = await fetch('/api/owner/telemetry', { credentials: 'include', headers });
        const body = res.ok ? ((await res.json()) as SiteTelemetrySnapshot) : null;
        if (cancelled) return;
        setInsights(body?.insights ?? null);
        setFailed(!body);
      } catch {
        if (!cancelled) setFailed(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, reloadKey]);

  const card = isLight ? 'border-slate-200 bg-white' : 'border-slate-800 bg-[#090d16]';
  const titleCls = isLight ? 'text-slate-900' : 'text-white';
  const mutedCls = isLight ? 'text-slate-500' : 'text-slate-400';
  const track = isLight ? 'bg-slate-100' : 'bg-slate-800/70';
  const accentBar = isLight ? 'bg-sky-500' : 'bg-cyan-400';

  const vitals = useMemo(
    () => VITAL_METRICS.map((m) => insights?.vitals.find((v) => v.metric === m && v.device === device)),
    [insights, device]
  );
  const sections = insights?.sections ?? [];
  const maxAvg = Math.max(1, ...sections.map((s) => s.avgSeconds));
  const scroll = insights?.scrollDepth ?? [];
  const scrollBase = Math.max(1, ...scroll.map((s) => s.pageviews));
  const skills = insights?.topSkills ?? [];
  const sampleCount = vitals.find((v) => v?.metric === 'LCP')?.samples ?? 0;

  return (
    <div className="space-y-4">
      <div className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3 ${card}`}>
        <div className="min-w-0">
          <h3 className={`text-sm font-display font-bold flex items-center gap-1.5 ${titleCls}`}>
            <Gauge className="w-4 h-4 text-cyan-400" />
            Real-user performance
          </h3>
          <p className={`text-[11px] mt-0.5 ${mutedCls}`}>
            Core Web Vitals measured in visitors&apos; browsers (75th percentile, Google&apos;s ranking threshold).
            Your own devices are not counted.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {DEVICE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setDevice(opt.id)}
              aria-pressed={device === opt.id}
              className={`px-2.5 py-1 rounded-md border text-[11px] font-mono cursor-pointer ${
                device === opt.id
                  ? 'bg-[#38bdf8] border-[#38bdf8] text-slate-950 font-semibold'
                  : isLight
                    ? 'border-slate-300 text-slate-600'
                    : 'border-slate-700 text-slate-300'
              }`}
            >
              {opt.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setReloadKey((k) => k + 1)}
            className={`p-1.5 rounded-md border cursor-pointer ${isLight ? 'border-slate-300 text-slate-600' : 'border-slate-700 text-slate-300'}`}
            aria-label="Refresh performance and engagement"
            title="Refresh"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {failed && !loading && (
        <p className={`rounded-xl border p-3 text-xs ${card} ${mutedCls}`}>
          Could not load performance data. Check that site telemetry is on in Site Controls, then refresh.
        </p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-2.5">
        {VITAL_METRICS.map((metric, i) => {
          const v = vitals[i];
          const rating = v?.rating ?? 'none';
          return (
            <div key={metric} className={`rounded-xl border p-3 min-w-0 ${card}`}>
              <div className="flex items-center justify-between gap-2">
                <span className={`text-[11px] font-mono font-semibold ${titleCls}`} title={VITAL_LABELS[metric]}>
                  {metric}
                </span>
                <span className={`rounded-full border px-1.5 py-0.5 text-[10px] font-mono ${ratingClass(rating, isLight)}`}>
                  {RATING_TEXT[rating]}
                </span>
              </div>
              <div className={`mt-1 text-lg font-display font-bold tabular-nums ${titleCls}`}>
                {formatVitalValue(metric, v?.p75 ?? null, v?.p75Open)}
              </div>
              <div className={`text-[10px] ${mutedCls}`}>{VITAL_LABELS[metric]}</div>
              {v && v.samples > 0 && (
                <>
                  <div className={`mt-2 flex h-1.5 overflow-hidden rounded-full ${track}`} aria-hidden>
                    <div className="bg-emerald-500" style={{ width: `${v.goodPct}%` }} />
                    <div className="bg-amber-400" style={{ width: `${Math.max(0, 100 - v.goodPct - v.poorPct)}%` }} />
                    <div className="bg-rose-500" style={{ width: `${v.poorPct}%` }} />
                  </div>
                  <div className={`mt-1 text-[10px] font-mono ${mutedCls}`}>
                    {v.goodPct}% good · {v.poorPct}% poor · {v.samples} visits
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>
      {!loading && !failed && sampleCount === 0 && (
        <p className={`text-[11px] ${mutedCls}`}>
          No visits measured for this device yet. Numbers appear after visitors leave or switch tabs.
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
        <div className={`rounded-xl border p-4 min-w-0 ${card}`}>
          <h4 className={`text-xs font-display font-bold flex items-center gap-1.5 ${titleCls}`}>
            <ScrollText className="w-3.5 h-3.5 text-cyan-400" />
            What visitors read
          </h4>
          <p className={`text-[10px] mt-0.5 mb-3 ${mutedCls}`}>Average time per view while the section fills the screen.</p>
          <ul className="space-y-2">
            {sections.map((s) => (
              <li key={s.id} className="text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <span className={titleCls}>{s.label}</span>
                  <span className={`font-mono tabular-nums ${mutedCls}`}>
                    {formatSeconds(s.avgSeconds)} · {s.views} views
                  </span>
                </div>
                <div className={`mt-1 h-1.5 rounded-full ${track}`} aria-hidden>
                  <div className={`h-1.5 rounded-full ${accentBar}`} style={{ width: `${(s.avgSeconds / maxAvg) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-2.5 min-w-0">
          <div className={`rounded-xl border p-4 ${card}`}>
            <h4 className={`text-xs font-display font-bold ${titleCls}`}>Scroll depth</h4>
            <p className={`text-[10px] mt-0.5 mb-3 ${mutedCls}`}>Page views that scrolled at least this far.</p>
            <div className="grid grid-cols-4 gap-2">
              {scroll.map((s) => (
                <div key={s.milestone} className="text-center">
                  <div className={`mx-auto flex h-16 w-full max-w-[3rem] items-end rounded-md ${track}`}>
                    <div
                      className={`w-full rounded-md ${accentBar}`}
                      style={{ height: `${Math.max(4, (s.pageviews / scrollBase) * 100)}%` }}
                    />
                  </div>
                  <div className={`mt-1 text-[11px] font-mono ${titleCls}`}>{s.milestone}%</div>
                  <div className={`text-[10px] font-mono tabular-nums ${mutedCls}`}>{s.pageviews}</div>
                </div>
              ))}
            </div>
          </div>

          <div className={`rounded-xl border p-4 ${card}`}>
            <h4 className={`text-xs font-display font-bold flex items-center gap-1.5 ${titleCls}`}>
              <Tags className="w-3.5 h-3.5 text-cyan-400" />
              Skill filters used
            </h4>
            {skills.length ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {skills.map((s) => (
                  <span
                    key={s.skill}
                    className={`rounded-full border px-2 py-0.5 text-[11px] ${
                      isLight ? 'border-slate-300 text-slate-700' : 'border-slate-700 text-slate-200'
                    }`}
                  >
                    {s.skill} <span className={`font-mono ${mutedCls}`}>{s.count}</span>
                  </span>
                ))}
              </div>
            ) : (
              <p className={`mt-1 text-[11px] ${mutedCls}`}>No skill filters used yet.</p>
            )}
          </div>

          <div className={`rounded-xl border p-4 flex items-center justify-between gap-2 ${card}`}>
            <span className={`text-xs font-display font-bold flex items-center gap-1.5 ${titleCls}`}>
              <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
              Role-fit checks run
            </span>
            <span className={`text-lg font-display font-bold tabular-nums ${titleCls}`}>{insights?.roleFitRuns ?? 0}</span>
          </div>
        </div>
      </div>

      <OwnerArcadeInsights arcade={insights?.arcade ?? null} isLight={isLight} />
    </div>
  );
}
