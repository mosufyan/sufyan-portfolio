import { AlertTriangle, ArrowRight, ShieldAlert, ShieldCheck } from 'lucide-react';
import {
  describeOwnerAction,
  type OwnerActionRisk,
  type OwnerActionRow,
} from '../utils/ownerAssistantActions';

type Props = {
  action: { op: string; summary: string; before: unknown; after: unknown; risk: OwnerActionRisk };
  isLight: boolean;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

const RISK = {
  high: {
    icon: ShieldAlert,
    label: 'High risk',
    light: {
      card: 'border-rose-400 bg-rose-50',
      head: 'bg-rose-600 text-white',
      confirm: 'border-rose-700 bg-rose-600 text-white hover:bg-rose-700',
    },
    dark: {
      card: 'border-rose-500/70 bg-[#1a0a10]',
      head: 'bg-rose-700 text-white',
      confirm: 'border-rose-400 bg-rose-700 text-white hover:bg-rose-600',
    },
  },
  medium: {
    icon: AlertTriangle,
    label: 'Medium risk',
    light: {
      card: 'border-amber-400 bg-amber-50',
      head: 'bg-amber-400 text-slate-950',
      confirm: 'border-amber-500 bg-amber-400 text-slate-950 hover:bg-amber-300',
    },
    dark: {
      card: 'border-amber-500/70 bg-[#171006]',
      head: 'bg-amber-400 text-slate-950',
      confirm: 'border-amber-300 bg-amber-400 text-slate-950 hover:bg-amber-300',
    },
  },
  low: {
    icon: ShieldCheck,
    label: 'Low risk',
    light: {
      card: 'border-emerald-400 bg-emerald-50',
      head: 'bg-emerald-700 text-white',
      confirm: 'border-emerald-800 bg-emerald-700 text-white hover:bg-emerald-800',
    },
    dark: {
      card: 'border-emerald-500/60 bg-[#06150f]',
      head: 'bg-emerald-700 text-white',
      confirm: 'border-emerald-400 bg-emerald-700 text-white hover:bg-emerald-600',
    },
  },
} as const;

function Value({ text, tone, isLight }: { text: string; tone: 'old' | 'on' | 'off' | 'new'; isLight: boolean }) {
  const tones = {
    old: isLight ? 'bg-slate-200 text-slate-700' : 'bg-slate-800 text-slate-300',
    on: isLight ? 'bg-emerald-700 text-white' : 'bg-emerald-300 text-slate-950',
    off: isLight ? 'bg-rose-700 text-white' : 'bg-rose-300 text-slate-950',
    new: isLight ? 'bg-sky-100 text-sky-950' : 'bg-sky-950 text-sky-100',
  };
  return (
    <span
      className={`inline-block max-w-full rounded-md px-2 py-0.5 text-xs font-semibold whitespace-pre-wrap break-words [overflow-wrap:anywhere] ${tones[tone]}`}
    >
      {text}
    </span>
  );
}

function Row({ row, isLight }: { row: OwnerActionRow; isLight: boolean }) {
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg px-2.5 py-2 ${
        isLight ? 'bg-white' : 'bg-white/5'
      }`}
    >
      <dt className={`text-xs ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>{row.label}</dt>
      <dd className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
        {row.before !== null && <Value text={row.before} tone="old" isLight={isLight} />}
        {row.before !== null && row.after !== null && (
          <>
            <ArrowRight className={`h-3.5 w-3.5 shrink-0 ${isLight ? 'text-slate-500' : 'text-slate-400'}`} aria-hidden />
            <span className="sr-only">changes to</span>
          </>
        )}
        {row.after !== null && <Value text={row.after} tone={row.state ?? 'new'} isLight={isLight} />}
      </dd>
    </div>
  );
}

/** What the assistant is about to change, in plain words, coloured by risk. */
export default function OwnerActionCard({ action, isLight, busy, onConfirm, onCancel }: Props) {
  const view = describeOwnerAction(action);
  const risk = RISK[action.risk];
  const tone = isLight ? risk.light : risk.dark;
  const Icon = risk.icon;

  return (
    <section
      aria-label={`${risk.label}: ${view.title}`}
      data-risk={action.risk}
      className={`sticky bottom-0 z-[1] shrink-0 overflow-hidden rounded-xl border-2 shadow-lg ${tone.card}`}
    >
      <div className={`flex items-center justify-between gap-2 px-3 py-1.5 ${tone.head}`}>
        <span className="inline-flex items-center gap-1.5 text-xs font-bold">
          <Icon className="h-4 w-4 shrink-0" aria-hidden />
          {risk.label}
        </span>
        <span className="text-[11px] font-medium">Waiting for you</span>
      </div>
      <div className="space-y-2.5 p-3">
        <div className="space-y-1">
          <h4
            className={`font-display text-base font-bold leading-snug break-words [overflow-wrap:anywhere] ${
              isLight ? 'text-slate-900' : 'text-white'
            }`}
          >
            {view.title}
          </h4>
          {view.impact && (
            <p className={`text-xs leading-relaxed ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>{view.impact}</p>
          )}
        </div>
        {view.rows.length > 0 && (
          <dl tabIndex={0} aria-label="What will change" className="max-h-44 space-y-1.5 overflow-y-auto">
            {view.rows.map((row) => (
              <Row key={row.label} row={row} isLight={isLight} />
            ))}
          </dl>
        )}
        <div className="flex gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`min-h-11 flex-1 cursor-pointer rounded-lg border px-3 text-sm font-bold disabled:opacity-50 ${tone.confirm}`}
          >
            Confirm
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className={`min-h-11 flex-1 cursor-pointer rounded-lg border px-3 text-sm font-semibold disabled:opacity-50 ${
              isLight
                ? 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                : 'border-slate-600 bg-slate-900 text-slate-100 hover:bg-slate-800'
            }`}
          >
            Cancel
          </button>
        </div>
      </div>
    </section>
  );
}
