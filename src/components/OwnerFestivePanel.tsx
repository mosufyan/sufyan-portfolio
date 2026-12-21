import { useEffect, useMemo, useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { AlertTriangle, CalendarDays, CheckCircle2, ExternalLink, Loader2, PartyPopper, Save } from 'lucide-react';
import { db } from '../firebase';
import { useFirebase } from '../contexts/FirebaseContext';
import { useFestiveSettings } from '../hooks/useFestiveSettings';
import {
  FESTIVALS,
  FESTIVAL_IDS,
  FESTIVE_SUBTITLE_MAX,
  FESTIVE_TITLE_MAX,
  activeFestival,
  nextFestivalWindow,
  sanitizeFestiveSettings,
  withYear,
  type FestivalId,
  type FestivalMode,
  type FestivalSettings,
  type FestiveSettings,
} from '../utils/festiveCalendar';

const MODES: Array<{ id: FestivalMode; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'on', label: 'On' },
  { id: 'off', label: 'Off' },
];

const WHEN: Record<FestivalId, string> = {
  christmas: 'Dec 20 – 26',
  thanksgiving: '4th Thursday of November – Sunday',
  diwali: '2 days either side of Diwali',
  newyear: 'Dec 31 – Jan 2',
  eidfitr: '1 – 3 Shawwal',
  eidadha: '10 – 13 Dhu al-Hijjah',
  muharram: '1 – 2 Muharram (ends well before Ashura)',
  sankranti: 'Jan 13 – 16 (Bhogi to Kanuma / Mattu Pongal)',
};

const fmtDay = (d: Date) => d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

export default function OwnerFestivePanel({ isLight }: { isLight: boolean }) {
  const { user, recordAdminAudit } = useFirebase();
  const { settings, loaded } = useFestiveSettings();
  const [draft, setDraft] = useState<FestiveSettings>(settings);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const now = useMemo(() => new Date(), []);

  useEffect(() => {
    if (!dirty) setDraft(settings);
  }, [settings, dirty]);

  const windows = useMemo(
    () => Object.fromEntries(FESTIVAL_IDS.map((id) => [id, nextFestivalWindow(id, now)])) as Record<FestivalId, ReturnType<typeof nextFestivalWindow>>,
    [now]
  );
  const showingNow = activeFestival(draft, now);
  const upcoming = FESTIVAL_IDS.filter((id) => draft.festivals[id].mode !== 'off' && windows[id])
    .sort((a, b) => windows[a]!.start.getTime() - windows[b]!.start.getTime())
    .find((id) => windows[id]!.start.getTime() > now.getTime());

  const card = isLight ? 'border-slate-200 bg-white' : 'border-slate-800 bg-[#090d16]';
  const titleCls = isLight ? 'text-slate-900' : 'text-white';
  const mutedCls = isLight ? 'text-slate-500' : 'text-slate-400';
  const inputCls = isLight
    ? 'border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:border-sky-500'
    : 'border-slate-700 bg-[#05070b] text-slate-100 placeholder:text-slate-500 focus:border-cyan-500';
  const primaryBtn = isLight
    ? 'bg-sky-600 text-white hover:bg-sky-700 border-sky-600'
    : 'bg-cyan-500 text-slate-950 hover:bg-cyan-400 border-cyan-400';
  const ghostBtn = isLight
    ? 'border-slate-300 text-slate-700 hover:border-sky-400'
    : 'border-slate-700 text-slate-200 hover:border-cyan-500/50';

  const update = (next: FestiveSettings) => {
    setDraft(next);
    setDirty(true);
    setSaved(false);
  };

  const setFestival = (id: FestivalId, patch: Partial<FestivalSettings>) => {
    const festivals = { ...draft.festivals, [id]: { ...draft.festivals[id], ...patch } };
    // Only one festival can be forced on at a time.
    if (patch.mode === 'on') {
      for (const other of FESTIVAL_IDS) {
        if (other !== id && festivals[other].mode === 'on') festivals[other] = { ...festivals[other], mode: 'auto' };
      }
    }
    update({ ...draft, festivals });
  };

  const save = async () => {
    if (!user) return;
    setSaving(true);
    setError('');
    const clean = sanitizeFestiveSettings(draft);
    try {
      await setDoc(doc(db, 'portfolio_settings', 'festive'), {
        ...clean,
        updatedByUid: user.uid,
        updatedAt: serverTimestamp(),
      });
      const forced = FESTIVAL_IDS.filter((id) => clean.festivals[id].mode === 'on');
      const off = FESTIVAL_IDS.filter((id) => clean.festivals[id].mode === 'off');
      void recordAdminAudit(
        'settings_updated',
        `Festive themes saved (enabled=${clean.enabled}, on=${forced.join('+') || 'none'}, off=${off.join('+') || 'none'})`
      ).catch(() => {});
      setDirty(false);
      setSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save festive themes.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className={`rounded-xl border p-4 ${card}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className={`text-sm font-display font-bold flex items-center gap-1.5 ${titleCls}`}>
              <PartyPopper className="w-4 h-4 text-cyan-400" />
              Festive themes
            </h3>
            <p className={`text-[11px] mt-1 max-w-2xl ${mutedCls}`}>
              An animated full-page scene and a greeting banner for each festival. <strong>Auto</strong> follows the
              festival dates (Islamic dates use the Umm al-Qura calendar), <strong>On</strong> shows it now, and{' '}
              <strong>Off</strong> never shows it. Visitors can dismiss the banner or turn effects off; reduced-motion
              visitors see a still scene.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 cursor-pointer select-none">
            <span className={`text-xs font-semibold ${titleCls}`}>{draft.enabled ? 'Enabled' : 'Disabled'}</span>
            <input
              type="checkbox"
              role="switch"
              checked={draft.enabled}
              onChange={(e) => update({ ...draft, enabled: e.target.checked })}
              className="peer sr-only"
              aria-label="Enable festive themes"
            />
            <span
              aria-hidden="true"
              className={`relative h-5 w-9 rounded-full transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-cyan-400 ${
                draft.enabled ? 'bg-emerald-500' : isLight ? 'bg-slate-300' : 'bg-slate-700'
              }`}
            >
              <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${draft.enabled ? 'left-[18px]' : 'left-0.5'}`} />
            </span>
          </label>
        </div>

        <div className={`mt-3 grid gap-2 sm:grid-cols-2 text-[11px] ${titleCls}`}>
          <div className={`rounded-lg border px-3 py-2 ${isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-[#05070b]'}`}>
            <span className={mutedCls}>Showing now: </span>
            <strong>{showingNow ? `${FESTIVALS[showingNow].emoji} ${FESTIVALS[showingNow].name}` : 'Nothing'}</strong>
            {!draft.enabled && <span className={mutedCls}> (themes disabled)</span>}
          </div>
          <div className={`rounded-lg border px-3 py-2 ${isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-[#05070b]'}`}>
            <span className={mutedCls}>Next: </span>
            <strong>{upcoming ? `${FESTIVALS[upcoming].emoji} ${FESTIVALS[upcoming].name}` : '—'}</strong>
            {upcoming && <span className={mutedCls}> from {fmtDay(windows[upcoming]!.start)}</span>}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
        {FESTIVAL_IDS.map((id) => {
          const info = FESTIVALS[id];
          const f = draft.festivals[id];
          const win = windows[id];
          const live = showingNow === id;
          return (
            <div key={id} className={`rounded-xl border p-4 flex flex-col gap-3 min-w-0 ${card} ${live ? (isLight ? 'ring-2 ring-emerald-400/60' : 'ring-2 ring-emerald-500/40') : ''}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className={`text-sm font-display font-bold flex items-center gap-2 ${titleCls}`}>
                  <span
                    aria-hidden="true"
                    className="grid h-7 w-7 place-items-center rounded-full text-sm"
                    style={{ background: `linear-gradient(120deg, ${info.colors[0]}, ${info.colors[2]})` }}
                  >
                    {info.emoji}
                  </span>
                  {info.name}
                  {live && (
                    <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-mono uppercase text-emerald-500">Live</span>
                  )}
                </h4>
                <div role="radiogroup" aria-label={`${info.name} mode`} className={`inline-flex rounded-lg border p-0.5 ${isLight ? 'border-slate-200' : 'border-slate-700'}`}>
                  {MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      role="radio"
                      aria-checked={f.mode === m.id}
                      onClick={() => setFestival(id, { mode: m.id })}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-md cursor-pointer transition-colors ${
                        f.mode === m.id
                          ? isLight
                            ? 'bg-sky-600 text-white'
                            : 'bg-cyan-500 text-slate-950'
                          : mutedCls
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <p className={`text-[11px] flex items-start gap-1.5 ${mutedCls}`}>
                <CalendarDays className="w-3.5 h-3.5 shrink-0 mt-px" />
                <span>
                  {WHEN[id]}
                  {win && (
                    <>
                      {' · next '}
                      <span className={titleCls}>
                        {fmtDay(win.start)}
                        {win.end.getTime() !== win.start.getTime() ? ` – ${fmtDay(win.end)}` : ''}
                      </span>
                    </>
                  )}
                </span>
              </p>

              <label className={`flex items-center gap-2 text-xs cursor-pointer ${titleCls}`}>
                <input
                  type="checkbox"
                  checked={f.banner}
                  onChange={(e) => setFestival(id, { banner: e.target.checked })}
                  className="h-3.5 w-3.5 accent-cyan-500"
                />
                Show greeting banner
              </label>

              <div className="grid gap-2">
                <label className="grid gap-1">
                  <span className={`text-[10px] font-mono uppercase ${mutedCls}`}>Banner title</span>
                  <input
                    value={f.title}
                    maxLength={FESTIVE_TITLE_MAX}
                    placeholder={withYear(info.title, now)}
                    onChange={(e) => setFestival(id, { title: e.target.value })}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs outline-none ${inputCls}`}
                  />
                </label>
                <label className="grid gap-1">
                  <span className={`text-[10px] font-mono uppercase ${mutedCls}`}>Banner subtitle</span>
                  <input
                    value={f.subtitle}
                    maxLength={FESTIVE_SUBTITLE_MAX}
                    placeholder={info.subtitle}
                    onChange={(e) => setFestival(id, { subtitle: e.target.value })}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs outline-none ${inputCls}`}
                  />
                </label>
                <p className={`text-[10px] ${mutedCls}`}>
                  Leave blank for the default greeting, shown in the visitor’s language. Your own text is shown exactly
                  as written{id === 'newyear' ? '; {year} becomes the new year' : ''}.
                </p>
              </div>

              <a
                href={`/?festive=${id}`}
                target="_blank"
                rel="noopener noreferrer"
                className={`self-start inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${ghostBtn}`}
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Preview
              </a>
            </div>
          );
        })}
      </div>

      <p className={`text-[11px] ${mutedCls}`}>
        Preview shows the saved banner text; save first to preview your edits.
      </p>

      {error && (
        <div
          role="alert"
          className={`rounded-xl border px-3 py-2 text-xs flex items-start gap-2 ${
            isLight ? 'border-rose-300 bg-rose-50 text-rose-900' : 'border-rose-500/40 bg-rose-950/30 text-rose-200'
          }`}
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      <div
        className={`sticky bottom-3 z-10 flex flex-wrap items-center gap-2 rounded-xl border p-2 shadow-lg backdrop-blur ${
          isLight ? 'border-slate-200 bg-white/90' : 'border-white/10 bg-[#0b1018]/90'
        }`}
      >
        <button
          type="button"
          onClick={() => void save()}
          disabled={saving || !dirty || !loaded}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-4 py-2 text-xs font-semibold cursor-pointer shadow-lg disabled:opacity-50 ${primaryBtn}`}
        >
          {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
          Save festive themes
        </button>
        {dirty && (
          <button
            type="button"
            onClick={() => {
              setDraft(settings);
              setDirty(false);
            }}
            className={`inline-flex items-center rounded-lg border px-3 py-2 text-xs cursor-pointer ${ghostBtn} ${isLight ? 'bg-white' : 'bg-[#090d16]'}`}
          >
            Discard changes
          </button>
        )}
        {saved && !dirty && (
          <span role="status" className="inline-flex items-center gap-1 text-xs text-emerald-500">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Saved — visitors see it right away
          </span>
        )}
      </div>
    </div>
  );
}
