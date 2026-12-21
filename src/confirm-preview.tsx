import { createRoot } from 'react-dom/client';
import OwnerAssistantPanel, {
  type OwnerAssistantConfirmPreview,
} from './components/OwnerAssistantPanel';
import { settingsPatchRisk } from './utils/ownerAssistantActions';
import { ThemeProvider } from './theme/ThemeProvider';
import './index.css';
import './theme/lightTheme.css';
import './theme/accentThemes.css';

type Modality = OwnerAssistantConfirmPreview['modality'];

function parseModality(): Modality {
  const raw = new URLSearchParams(window.location.search).get('modality');
  if (raw === 'ptt' || raw === 's2s' || raw === 'text') return raw;
  return 'text';
}

const base = { actionId: 'preview', area: 'preview', summary: '', expiresAtMs: Date.now() + 600_000, actorUid: 'preview' };

function settingsSample(before: Record<string, unknown>, after: Record<string, unknown>) {
  return { ...base, op: 'settings.patch', before, after, risk: settingsPatchRisk(after) };
}

/** ?sample= picks another change to look at; the default is turning off Book a call. */
const SAMPLES: Record<string, Pick<OwnerAssistantConfirmPreview, 'ask' | 'action'>> = {
  otp: {
    ask: 'Disable the OTP for chat and CV.',
    action: settingsSample(
      { requireOtpForChat: true, requireOtpForCv: true },
      { requireOtpForChat: false, requireOtpForCv: false }
    ),
  },
  low: {
    ask: 'Turn on the Terminal.',
    action: settingsSample({ enableTerminal: false }, { enableTerminal: true }),
  },
  email: {
    ask: 'Reply to the latest message.',
    action: {
      ...base,
      op: 'messages.sendOwnerReply',
      before: { messageId: 'm1', triageStatus: 'new', ownerNote: '' },
      after: {
        to: 'alex@example.com',
        subject: 'Re: Platform role',
        body: 'Hello Alex,\n\nThank you for getting in touch. I would be glad to talk next week.',
        triageStatus: 'replied',
      },
      risk: 'high',
    },
  },
  delete: {
    ask: 'Delete the chat with Alex.',
    action: {
      ...base,
      op: 'chat.deleteSession',
      before: { visitorName: 'Alex Example', visitorEmail: 'alex@example.com', status: 'closed', messageCount: 6 },
      after: null,
      risk: 'high',
    },
  },
};

function ConfirmPreviewApp() {
  const params = new URLSearchParams(window.location.search);
  const isLight = params.get('theme') === 'light';
  const sample = SAMPLES[params.get('sample') || ''];
  const modality = parseModality();
  const label =
    modality === 'text' ? 'TEXT chat' : modality === 'ptt' ? 'Push-to-talk' : 'Live call (S2S)';

  return (
    <div className={`min-h-screen ${isLight ? 'bg-slate-50 text-slate-800' : 'bg-[#06080d] text-slate-200'}`}>
      <div className="mx-auto max-w-3xl px-3 py-4 sm:px-6 sm:py-6 space-y-3">
        <header className="space-y-1">
          <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
            Owner Console · Assistant · Confirm preview
          </p>
          <h1 className="font-display text-lg sm:text-xl font-bold">
            Write confirmation — {label}
          </h1>
          <p className="text-xs text-slate-400 max-w-2xl">
            Same pending Confirm card for every modality. Voice never auto-applies writes; Confirm
            / Cancel stay in this panel.
          </p>
        </header>
        <div className="rounded-2xl border border-slate-500/30 p-3 sm:p-5 shadow-sm">
          <OwnerAssistantPanel
            isLight={isLight}
            enabled
            voiceLiveEnabled
            confirmPreview={{
              modality,
              interactive: params.get('interactive') === '1',
              ...sample,
              liveConnected: modality === 's2s',
            }}
          />
        </div>
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <ThemeProvider>
    <ConfirmPreviewApp />
  </ThemeProvider>
);
