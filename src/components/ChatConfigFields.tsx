import { Bot, Headphones, MessageSquare, Mic, Sparkles } from 'lucide-react';
import {
  DEFAULT_PORTFOLIO_SETTINGS,
  PORTFOLIO_SETTINGS_CONSTRAINTS,
  type PortfolioSettings,
} from '../utils/ownerGovernance';
import {
  VOICE_LOCALE_IDS,
  getVoiceLocale,
  type VoiceLocaleId,
} from '../utils/voiceLocales';

type Props = {
  draft: PortfolioSettings;
  setDraft: (updater: (prev: PortfolioSettings) => PortfolioSettings) => void;
  isLight: boolean;
  title?: string;
  description?: string;
};

export default function ChatConfigFields({
  draft,
  setDraft,
  isLight,
  title = 'Chatbot & LLM limits',
  description = 'Owner-controlled chat settings: feature toggles, per-visitor caps (default 10 questions), AI replies, voice agent, and live-agent handoff.',
}: Props) {
  const rowCard = isLight
    ? 'border-slate-200 bg-slate-50/70'
    : 'border-slate-800/80 bg-[#070b14]';
  const titleCls = isLight ? 'text-slate-900' : 'text-white';
  const mutedCls = isLight ? 'text-slate-500' : 'text-slate-400';
  const inputCls = isLight
    ? 'border-slate-300 bg-white text-slate-900 placeholder-slate-400 focus:border-sky-500'
    : 'border-slate-700 bg-[#070b14] text-slate-100 placeholder-slate-500 focus:border-cyan-500';

  const toggles: Array<{
    key:
      | 'enablePortfolioChat'
      | 'enableLiveChat'
      | 'enableChatLlm'
      | 'enableVoiceAgent'
      | 'enableVoiceRealtime'
      | 'chatShowSuggestions'
      | 'chatOfferLiveAgent'
      | 'enableOwnerAssistant'
      | 'enableOwnerAssistantForDelegates';
    icon: typeof Bot;
    title: string;
    desc: string;
  }> = [
    {
      key: 'enablePortfolioChat',
      icon: MessageSquare,
      title: 'Enable portfolio chatbot',
      desc: 'Shows the visitor chat widget for grounded Q&A.',
    },
    {
      key: 'enableLiveChat',
      icon: Headphones,
      title: 'Enable live chat sessions',
      desc: 'Allows visitor registration and live sessions with the owner console. OTP is controlled separately by “Require OTP for portfolio chat”.',
    },
    {
      key: 'enableChatLlm',
      icon: Sparkles,
      title: 'Enable AI-written answers',
      desc: 'Grok or Claude rewords the grounded answer. Choose providers and models under AI providers below.',
    },
    {
      key: 'enableVoiceAgent',
      icon: Mic,
      title: 'Enable push-to-talk voice',
      desc: 'Grok STT → portfolio answer → Grok TTS (browser speech fallback if TTS fails). Requires GROK_API_KEY.',
    },
    {
      key: 'enableVoiceRealtime',
      icon: Headphones,
      title: 'Enable live speech-to-speech',
      desc: 'Grok Voice 3.0 realtime conversation (~$0.08/min). Higher cost; keep off unless you want live voice.',
    },
    {
      key: 'chatShowSuggestions',
      icon: Bot,
      title: 'Show suggestion chips',
      desc: 'Displays starter questions in the chat widget.',
    },
    {
      key: 'chatOfferLiveAgent',
      icon: Headphones,
      title: 'Offer live-agent handoff',
      desc: 'Suggests live chat when bot confidence is low.',
    },
    {
      key: 'enableOwnerAssistant',
      icon: Sparkles,
      title: 'Enable owner assistant',
      desc: 'Shows the Owner Assistant section and enables /api/owner/assistant for the primary owner.',
    },
    {
      key: 'enableOwnerAssistantForDelegates',
      icon: Sparkles,
      title: 'Owner assistant for delegates',
      desc: 'Allows trusted delegates to use the assistant when per-delegate permissions are configured.',
    },
  ];

  return (
    <div className={`rounded-xl border p-3.5 space-y-3 ${rowCard}`}>
      <div>
        <div className={`text-xs font-semibold flex items-center gap-1.5 ${titleCls}`}>
          <Bot className="w-4 h-4 text-cyan-400" />
          {title}
        </div>
        <p className={`text-[11px] mt-0.5 ${mutedCls}`}>{description}</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {toggles.map((item) => {
          const Icon = item.icon;
          return (
            <label
              key={item.key}
              className={`rounded-lg border p-2.5 flex items-start justify-between gap-2 cursor-pointer ${
                isLight ? 'border-slate-200 bg-white' : 'border-slate-800 bg-[#090d16]'
              }`}
            >
              <div className="flex items-start gap-2 min-w-0">
                <Icon className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className={`text-[11px] font-semibold ${titleCls}`}>{item.title}</div>
                  <div className={`text-[10px] leading-snug mt-0.5 ${mutedCls}`}>{item.desc}</div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={Boolean(draft[item.key])}
                onChange={(e) => setDraft((prev) => ({ ...prev, [item.key]: e.target.checked }))}
                className="mt-0.5 h-4 w-4 rounded border-slate-600 text-cyan-500 focus:ring-cyan-500 shrink-0 cursor-pointer"
              />
            </label>
          );
        })}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div>
          <label className={`block text-[10px] font-mono uppercase mb-1 ${mutedCls}`}>
            Max questions / visitor (default {DEFAULT_PORTFOLIO_SETTINGS.chatMaxQuestionsPerVisitor})
          </label>
          <input
            type="number"
            min={PORTFOLIO_SETTINGS_CONSTRAINTS.chatMaxQuestionsPerVisitorMin}
            max={PORTFOLIO_SETTINGS_CONSTRAINTS.chatMaxQuestionsPerVisitorMax}
            value={draft.chatMaxQuestionsPerVisitor}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                chatMaxQuestionsPerVisitor: Number(e.target.value),
              }))
            }
            className={`w-full rounded-lg border px-3 py-2 text-xs focus:outline-none ${inputCls}`}
          />
        </div>
        <div>
          <label className={`block text-[10px] font-mono uppercase mb-1 ${mutedCls}`}>
            Max AI-written answers / visitor
          </label>
          <input
            type="number"
            min={PORTFOLIO_SETTINGS_CONSTRAINTS.chatMaxLlmPerVisitorMin}
            max={PORTFOLIO_SETTINGS_CONSTRAINTS.chatMaxLlmPerVisitorMax}
            value={draft.chatMaxLlmPerVisitor}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                chatMaxLlmPerVisitor: Number(e.target.value),
              }))
            }
            className={`w-full rounded-lg border px-3 py-2 text-xs focus:outline-none ${inputCls}`}
          />
        </div>
        <div>
          <label className={`block text-[10px] font-mono uppercase mb-1 ${mutedCls}`}>
            Max live sessions / visitor
          </label>
          <input
            type="number"
            min={PORTFOLIO_SETTINGS_CONSTRAINTS.chatMaxLiveSessionsPerVisitorMin}
            max={PORTFOLIO_SETTINGS_CONSTRAINTS.chatMaxLiveSessionsPerVisitorMax}
            value={draft.chatMaxLiveSessionsPerVisitor}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                chatMaxLiveSessionsPerVisitor: Number(e.target.value),
              }))
            }
            className={`w-full rounded-lg border px-3 py-2 text-xs focus:outline-none ${inputCls}`}
          />
        </div>
        <div>
          <label className={`block text-[10px] font-mono uppercase mb-1 ${mutedCls}`}>
            Max push-to-talk turns / visitor (default{' '}
            {DEFAULT_PORTFOLIO_SETTINGS.chatMaxVoiceTurnsPerVisitor})
          </label>
          <input
            type="number"
            min={PORTFOLIO_SETTINGS_CONSTRAINTS.chatMaxVoiceTurnsPerVisitorMin}
            max={PORTFOLIO_SETTINGS_CONSTRAINTS.chatMaxVoiceTurnsPerVisitorMax}
            value={draft.chatMaxVoiceTurnsPerVisitor}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                chatMaxVoiceTurnsPerVisitor: Number(e.target.value),
              }))
            }
            className={`w-full rounded-lg border px-3 py-2 text-xs focus:outline-none ${inputCls}`}
          />
        </div>
        <div>
          <label className={`block text-[10px] font-mono uppercase mb-1 ${mutedCls}`}>
            Max live S2S sessions / visitor (default{' '}
            {DEFAULT_PORTFOLIO_SETTINGS.chatMaxVoiceRealtimeSessionsPerVisitor})
          </label>
          <input
            type="number"
            min={PORTFOLIO_SETTINGS_CONSTRAINTS.chatMaxVoiceRealtimeSessionsPerVisitorMin}
            max={PORTFOLIO_SETTINGS_CONSTRAINTS.chatMaxVoiceRealtimeSessionsPerVisitorMax}
            value={draft.chatMaxVoiceRealtimeSessionsPerVisitor ?? 2}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                chatMaxVoiceRealtimeSessionsPerVisitor: Number(e.target.value),
              }))
            }
            className={`w-full rounded-lg border px-3 py-2 text-xs focus:outline-none ${inputCls}`}
          />
        </div>
        <div>
          <label className={`block text-[10px] font-mono uppercase mb-1 ${mutedCls}`}>
            Max live S2S minutes / visitor (default{' '}
            {DEFAULT_PORTFOLIO_SETTINGS.chatMaxVoiceRealtimeMinutesPerVisitor})
          </label>
          <input
            type="number"
            min={PORTFOLIO_SETTINGS_CONSTRAINTS.chatMaxVoiceRealtimeMinutesPerVisitorMin}
            max={PORTFOLIO_SETTINGS_CONSTRAINTS.chatMaxVoiceRealtimeMinutesPerVisitorMax}
            value={draft.chatMaxVoiceRealtimeMinutesPerVisitor ?? 5}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                chatMaxVoiceRealtimeMinutesPerVisitor: Number(e.target.value),
              }))
            }
            className={`w-full rounded-lg border px-3 py-2 text-xs focus:outline-none ${inputCls}`}
          />
        </div>
        <div>
          <label className={`block text-[10px] font-mono uppercase mb-1 ${mutedCls}`}>
            Rate window (hours)
          </label>
          <input
            type="number"
            min={PORTFOLIO_SETTINGS_CONSTRAINTS.chatRateWindowHoursMin}
            max={PORTFOLIO_SETTINGS_CONSTRAINTS.chatRateWindowHoursMax}
            value={draft.chatRateWindowHours}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                chatRateWindowHours: Number(e.target.value),
              }))
            }
            className={`w-full rounded-lg border px-3 py-2 text-xs focus:outline-none ${inputCls}`}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div>
          <label className={`block text-[10px] font-mono uppercase mb-1 ${mutedCls}`}>
            Push-to-talk STT model
          </label>
          <input
            type="text"
            maxLength={PORTFOLIO_SETTINGS_CONSTRAINTS.voiceModelIdMaxLength}
            value={draft.voiceSttModel || ''}
            onChange={(e) => setDraft((prev) => ({ ...prev, voiceSttModel: e.target.value }))}
            placeholder="empty → grok-voice-transcribe-2.0"
            className={`w-full rounded-lg border px-3 py-2 text-xs focus:outline-none ${inputCls}`}
          />
        </div>
        <div>
          <label className={`block text-[10px] font-mono uppercase mb-1 ${mutedCls}`}>
            TTS voice id
          </label>
          <input
            type="text"
            maxLength={PORTFOLIO_SETTINGS_CONSTRAINTS.voiceModelIdMaxLength}
            value={draft.voiceTtsVoiceId || ''}
            onChange={(e) => setDraft((prev) => ({ ...prev, voiceTtsVoiceId: e.target.value }))}
            placeholder="empty → eve"
            className={`w-full rounded-lg border px-3 py-2 text-xs focus:outline-none ${inputCls}`}
          />
        </div>
        <div className="sm:col-span-2">
          <label className={`block text-[10px] font-mono uppercase mb-1 ${mutedCls}`}>
            Live speech-to-speech model
          </label>
          <input
            type="text"
            maxLength={PORTFOLIO_SETTINGS_CONSTRAINTS.voiceModelIdMaxLength}
            value={draft.voiceRealtimeModel || ''}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, voiceRealtimeModel: e.target.value }))
            }
            placeholder="empty → grok-voice-3.0"
            className={`w-full rounded-lg border px-3 py-2 text-xs focus:outline-none ${inputCls}`}
          />
        </div>
        <div className="sm:col-span-2 space-y-2">
          <div className={`text-[10px] font-mono uppercase ${mutedCls}`}>
            Languages offered to visitors
          </div>
          <p className={`text-[11px] leading-relaxed ${mutedCls}`}>
            Visitors pick one language for chat and voice replies. Site text languages are set in Site Controls.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {VOICE_LOCALE_IDS.map((id) => {
              const locale = getVoiceLocale(id);
              const checked = draft.chatVoiceLocalesEnabled.includes(id);
              return (
                <label
                  key={id}
                  className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-xs cursor-pointer ${rowCard}`}
                >
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={checked}
                    onChange={() => {
                      setDraft((prev) => {
                        const enabled = new Set(prev.chatVoiceLocalesEnabled);
                        if (enabled.has(id)) enabled.delete(id);
                        else enabled.add(id);
                        const nextEnabled = VOICE_LOCALE_IDS.filter((item) => enabled.has(item));
                        const safeEnabled =
                          nextEnabled.length > 0 ? nextEnabled : (['en-US'] as VoiceLocaleId[]);
                        const nextDefault = safeEnabled.includes(
                          prev.chatVoiceLocaleDefault as VoiceLocaleId
                        )
                          ? prev.chatVoiceLocaleDefault
                          : safeEnabled[0];
                        return {
                          ...prev,
                          chatVoiceLocalesEnabled: safeEnabled,
                          chatVoiceLocaleDefault: nextDefault,
                        };
                      });
                    }}
                  />
                  <span>
                    <span className={`block font-medium ${titleCls}`}>
                      {locale.nativeLabel}
                      {locale.nativeLabel !== locale.label ? (
                        <span className={`font-normal ${mutedCls}`}> · {locale.label}</span>
                      ) : null}
                    </span>
                    <span className={`block text-[10px] font-mono ${mutedCls}`}>{id}</span>
                  </span>
                </label>
              );
            })}
          </div>
          <div>
            <label className={`block text-[10px] font-mono uppercase mb-1 ${mutedCls}`}>
              Default visitor language
            </label>
            <select
              value={draft.chatVoiceLocaleDefault}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, chatVoiceLocaleDefault: e.target.value }))
              }
              className={`w-full rounded-lg border px-3 py-2 text-xs focus:outline-none ${inputCls}`}
            >
              {draft.chatVoiceLocalesEnabled.map((id) => {
                const locale = getVoiceLocale(id);
                return (
                  <option key={id} value={id}>
                    {locale.nativeLabel}
                    {locale.nativeLabel !== locale.label ? ` · ${locale.label}` : ''}
                  </option>
                );
              })}
            </select>
          </div>
        </div>
      </div>
    </div>
  );
}
