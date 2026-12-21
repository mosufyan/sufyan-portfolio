import { createRoot } from 'react-dom/client';
import type { ReactNode } from 'react';
import AssistantRichText from './components/AssistantRichText';
import {
  getRichPreviewCase,
  RICH_PREVIEW_CASES,
  type AssistantKind,
  type AssistantModality,
  type RichPreviewCase,
} from './assistant-rich-preview-cases';
import { ThemeProvider } from './theme/ThemeProvider';
import './index.css';
import './theme/lightTheme.css';
import './theme/accentThemes.css';

function parseCaseId(): number {
  const raw = Number(new URLSearchParams(window.location.search).get('case') || '1');
  if (!Number.isFinite(raw) || raw < 1) return 1;
  return Math.min(RICH_PREVIEW_CASES.length, Math.floor(raw));
}

function parseOverrideModality(): AssistantModality | null {
  const raw = new URLSearchParams(window.location.search).get('modality');
  if (raw === 'text' || raw === 'ptt' || raw === 's2s') return raw;
  return null;
}

function modalityLabel(m: AssistantModality): string {
  if (m === 'ptt') return 'Push-to-talk';
  if (m === 's2s') return 'Speech-to-speech';
  return 'Text chat';
}

function PanelChrome({
  modality,
  assistant,
  children,
}: {
  modality: AssistantModality;
  assistant: AssistantKind;
  children: ReactNode;
}) {
  const title =
    assistant === 'owner' ? 'Owner Assistant' : 'Portfolio Assistant';
  const accent =
    assistant === 'owner'
      ? 'border-amber-500/30 from-amber-950/30'
      : 'border-cyan-500/30 from-cyan-950/30';

  return (
    <div
      data-preview-panel
      className={`flex min-h-[70vh] w-full max-w-full flex-col overflow-hidden rounded-2xl border bg-gradient-to-b ${accent} to-[#0b1220] shadow-2xl`}
    >
      <header className="flex items-center justify-between gap-2 border-b border-white/10 px-3 py-2.5 sm:px-4">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-white">{title}</p>
          <p className="truncate text-[10px] font-mono uppercase tracking-wider text-slate-400">
            {modalityLabel(modality)}
            {modality === 's2s' ? ' · live' : modality === 'ptt' ? ' · hold-to-talk' : ''}
          </p>
        </div>
        <span className="shrink-0 rounded-md border border-white/10 bg-black/30 px-2 py-1 text-[10px] font-mono text-slate-300">
          {modality.toUpperCase()}
        </span>
      </header>
      <div className="flex min-h-0 flex-1 flex-col p-2.5 sm:p-3">{children}</div>
    </div>
  );
}

function TextThread({ cse }: { cse: RichPreviewCase }) {
  const userRole = cse.assistant === 'owner' ? 'owner' : 'visitor';
  return (
    <div data-preview-stage="text" className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
      <div className={`flex ${userRole === 'visitor' ? 'justify-end' : 'justify-start'}`}>
        <div
          className={`max-w-[min(88%,22rem)] rounded-xl px-3 py-2 text-xs ${
            userRole === 'visitor'
              ? 'bg-cyan-500 text-slate-950'
              : 'ml-4 border border-cyan-500/25 bg-cyan-500/15 text-slate-100 sm:ml-6'
          }`}
        >
          {cse.user}
        </div>
      </div>
      <div className={`flex ${userRole === 'visitor' ? 'justify-start' : 'justify-start'}`}>
        <div
          className={`min-w-0 rounded-xl px-2.5 py-2 text-xs leading-relaxed sm:px-3 ${
            userRole === 'visitor'
              ? 'w-full max-w-[min(100%,22rem)] bg-[#121826] text-slate-200 sm:max-w-[min(100%,28rem)] md:max-w-[min(100%,36rem)]'
              : 'mr-2 w-full max-w-full bg-[#121826] text-slate-200 sm:mr-6'
          }`}
        >
          <AssistantRichText
            text={cse.reply}
            className="min-w-0 max-w-full break-words [overflow-wrap:anywhere]"
          />
        </div>
      </div>
    </div>
  );
}

function VoiceCaptions({ cse }: { cse: RichPreviewCase }) {
  const userRole = cse.assistant === 'owner' ? 'owner' : 'visitor';
  return (
    <div
      data-preview-stage={cse.modality}
      className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden"
    >
      <div className="rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-center">
        <p className="text-[11px] text-slate-300">
          {cse.modality === 'ptt'
            ? 'Hold the mic, ask a question, then release'
            : 'Live call connected — captions fill the frame'}
        </p>
        <div className="mx-auto mt-2 flex h-8 max-w-xs items-end justify-center gap-0.5">
          {Array.from({ length: 16 }).map((_, i) => (
            <span
              key={i}
              className="w-1 rounded-full bg-cyan-400/70"
              style={{ height: `${8 + ((i * 7) % 18)}px` }}
            />
          ))}
        </div>
      </div>
      <div className="w-full min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain px-0.5 sm:px-1">
        <div
          className={`w-full max-w-full rounded-xl px-3 py-2 text-xs leading-relaxed ${
            userRole === 'visitor'
              ? 'ml-2 border border-cyan-500/20 bg-cyan-500/15 text-slate-100 sm:ml-4'
              : 'ml-2 border border-cyan-500/20 bg-cyan-500/15 text-slate-100 sm:ml-4'
          }`}
        >
          <span className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
            {cse.user}
          </span>
        </div>
        <div
          className={`mr-2 w-full max-w-full rounded-xl px-3 py-2 text-xs leading-relaxed sm:mr-4 ${
            cse.assistant === 'owner'
              ? 'border border-amber-500/25 bg-amber-950/25 text-amber-50'
              : 'border border-slate-700/80 bg-[#121826] text-slate-200'
          }`}
        >
          <AssistantRichText
            text={cse.reply}
            compact
            className="min-w-0 max-w-full break-words [overflow-wrap:anywhere]"
          />
        </div>
      </div>
      <div className="flex justify-center pb-1 pt-1">
        <div className="flex h-12 w-12 items-center justify-center rounded-full border border-cyan-400/40 bg-cyan-500/20 text-[10px] font-mono text-cyan-100">
          MIC
        </div>
      </div>
    </div>
  );
}

function AssistantRichPreviewApp() {
  const cse = getRichPreviewCase(parseCaseId()) || RICH_PREVIEW_CASES[0];
  const modality = parseOverrideModality() || cse.modality;

  return (
    <div className="min-h-screen bg-[#06080d] text-slate-200">
      <div className="mx-auto w-full max-w-5xl space-y-3 px-2 py-3 sm:px-4 sm:py-5">
        <header className="space-y-1 px-1">
          <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
            Local preview · case {cse.id}/{RICH_PREVIEW_CASES.length}
          </p>
          <h1 className="text-base font-bold text-white sm:text-lg">{cse.title}</h1>
          <p className="text-[11px] text-slate-400">
            {cse.assistant === 'owner' ? 'Owner' : 'Visitor'} · {modalityLabel(modality)} · rich
            Markdown / Mermaid / charts / contact links
          </p>
        </header>
        <PanelChrome modality={modality} assistant={cse.assistant}>
          {modality === 'text' ? <TextThread cse={{ ...cse, modality }} /> : <VoiceCaptions cse={{ ...cse, modality }} />}
        </PanelChrome>
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <ThemeProvider>
    <AssistantRichPreviewApp />
  </ThemeProvider>
);
