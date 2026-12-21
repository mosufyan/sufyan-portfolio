import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Globe,
  Headphones,
  Loader2,
  Maximize2,
  MessageSquare,
  Mic,
  Minimize2,
  Sparkles,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import { ensureMicrophoneAccess, getMicrophoneEnableHelp } from '../utils/chatComposer';
import { toUserFacingError } from '../utils/userFacingError';
import { playAudioBase64, speakWithBrowserTts } from '../utils/browserTts';
import { createVoiceTransport } from '../utils/voiceTransport';
import { GrokRealtimeVoiceSession } from '../utils/grokRealtimeVoice';
import {
  DEFAULT_VOICE_LOCALE_ID,
  listPublicVoiceLocales,
  resolveVoiceLocaleId,
  sanitizeEnabledVoiceLocales,
  sanitizeVoiceLocaleDefault,
  type VoiceLocaleId,
} from '../utils/voiceLocales';
import AssistantRichText from './AssistantRichText';
import {
  extractDisplayMarkdownFromToolPayload,
  looksLikeBrokenDiagramDump,
  spokenIntroForVisualReply,
  stripAssistantVisualFences,
  voiceCaptionWithVisuals,
  withoutAssistantVisuals,
} from '../utils/assistantVisualMarkdown';
import ChatMessageComposer from './ChatMessageComposer';
import OwnerActionCard from './OwnerActionCard';
import { describeOwnerAction } from '../utils/ownerAssistantActions';
import VoiceWaveform from './VoiceWaveform';

const OWNER_ASSISTANT_LOCALE_STORAGE_KEY = 'portfolio.ownerAssistant.voiceLocale';

/** Initial chips before the first ask (mirrors server listOwnerAssistantSuggestions). */
const OWNER_ASSISTANT_STARTERS = [
  'Summarize open CRM follow-ups',
  'What is Mohammed’s current role at Cisco?',
  'List recent contact messages',
  'Show Site Controls for chat and voice',
  'Is owner assistant enabled for delegates?',
];

function readStoredOwnerAssistantLocale(): string | null {
  try {
    return sessionStorage.getItem(OWNER_ASSISTANT_LOCALE_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredOwnerAssistantLocale(id: string): void {
  try {
    sessionStorage.setItem(OWNER_ASSISTANT_LOCALE_STORAGE_KEY, id);
  } catch {
    /* ignore quota / private mode */
  }
}

type AssistantModality = 'text' | 'ptt' | 's2s';

/** Earlier turns, newest kept, for follow-ups such as “send it” or “make it shorter”. */
function recentTurns(messages: AssistantMessage[], maxChars = 12_000) {
  const turns: Array<{ role: 'user' | 'assistant'; content: string }> = [];
  let chars = 0;
  for (const m of messages.slice(-12).reverse()) {
    const content = withoutAssistantVisuals(m.text).slice(0, 4000);
    if (!content) continue;
    if (chars + content.length > maxChars) break;
    chars += content.length;
    turns.unshift({ role: m.role === 'owner' ? 'user' : 'assistant', content });
  }
  return turns;
}

/** A reply written by a draft tool, so a live call shows it instead of only speaking it. */
function draftMarkdown(toolName: string, output: string): string | null {
  if (toolName !== 'messages.draftOwnerReply' && toolName !== 'chat.draftReply') return null;
  try {
    const draft = JSON.parse(output) as { to?: string; subject?: string; body?: string };
    if (!draft.body) return null;
    return [
      `**Draft${draft.to ? ` to ${draft.to}` : ''}** (not sent)`,
      ...(draft.subject ? [`**Subject:** ${draft.subject}`] : []),
      draft.body,
    ].join('\n\n');
  } catch {
    return null;
  }
}

/** What happened after Confirm or Cancel. */
type ActionOutcome = 'done' | 'cancelled' | 'failed';

type AssistantMessage = {
  id: string;
  role: 'owner' | 'assistant';
  text: string;
  outcome?: ActionOutcome;
  createdAtMs: number;
};

type LiveCaption = {
  id: string;
  role: 'owner' | 'assistant';
  text: string;
  outcome?: ActionOutcome;
};

export type OwnerAssistantPendingAction = {
  actionId: string;
  area: string;
  op: string;
  summary: string;
  before: unknown;
  after: unknown;
  risk: 'low' | 'medium' | 'high';
  expiresAtMs: number;
  actorUid: string;
};

function newMessageId(): string {
  return `oam_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

/** Green for done, grey for cancelled, red for failed. */
function outcomeClass(outcome: ActionOutcome, isLight: boolean): string {
  if (outcome === 'done') {
    return isLight
      ? 'border border-emerald-400 bg-emerald-50 text-emerald-950'
      : 'border border-emerald-500/50 bg-emerald-950 text-emerald-100';
  }
  if (outcome === 'failed') {
    return isLight
      ? 'border border-rose-400 bg-rose-50 text-rose-950'
      : 'border border-rose-500/50 bg-rose-950 text-rose-100';
  }
  return isLight
    ? 'border border-slate-300 bg-slate-100 text-slate-800'
    : 'border border-slate-600 bg-slate-800 text-slate-100';
}

const OUTCOME_ICON = { done: CheckCircle2, cancelled: XCircle, failed: AlertTriangle } as const;

function OutcomeText({ outcome, text }: { outcome: ActionOutcome; text: string }) {
  const Icon = OUTCOME_ICON[outcome];
  return (
    <div role="status" className="flex items-start gap-2 font-semibold break-words [overflow-wrap:anywhere]">
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <span className="min-w-0">{text}</span>
    </div>
  );
}

/** Seeds the real Confirm card + modality chrome for docs/screenshots (no network). */
export type OwnerAssistantConfirmPreview = {
  modality: AssistantModality;
  /** Live call: show connected waiting-on-Confirm state (default true for s2s). */
  liveConnected?: boolean;
  /** Another change to show instead of the default one. */
  action?: OwnerAssistantPendingAction;
  ask?: string;
  /** Start with an empty conversation and send questions to the (local test) server. */
  interactive?: boolean;
};

type Props = {
  isLight: boolean;
  enabled: boolean;
  /** Site Controls: enable voice agent + live S2S for owner assistant. */
  voiceLiveEnabled?: boolean;
  /** Docs/screenshots only: render pending Confirm for a modality without calling APIs. */
  confirmPreview?: OwnerAssistantConfirmPreview | null;
};

type AuthUser = { getIdToken: () => Promise<string> } | null;

type LocaleSettings = {
  chatVoiceLocalesEnabled: string[];
  chatVoiceLocaleDefault: string;
};

const PREVIEW_PENDING_ACTION: OwnerAssistantPendingAction = {
  actionId: 'preview_pending_booking',
  area: 'settings',
  op: 'settings.patch',
  summary: 'Turn off Book a call',
  before: { enableBooking: true },
  after: { enableBooking: false },
  risk: 'medium',
  expiresAtMs: Date.now() + 15 * 60 * 1000,
  actorUid: 'preview-owner',
};

const PREVIEW_LOCALE_SETTINGS: LocaleSettings = {
  chatVoiceLocalesEnabled: [
    'en-US',
    'en-GB',
    'hi-IN',
    'te-IN',
    'kn-IN',
    'ta-IN',
    'ur-IN',
    'ar-SA',
  ],
  chatVoiceLocaleDefault: 'en-US',
};

const PREVIEW_ASK = 'Disable the Book a call feature.';
const PREVIEW_REPLY = 'It is ready. Please check the card below and press Confirm.';

function previewMessages(modality: AssistantModality, ask = PREVIEW_ASK): AssistantMessage[] {
  const now = Date.now();
  if (modality === 'text') {
    return [
      {
        id: 'preview_m0',
        role: 'assistant',
        text: 'Ask about Site Controls, CMS content, messages, or console operations. Write actions always require Confirm in this panel.',
        createdAtMs: now - 60_000,
      },
      {
        id: 'preview_m1',
        role: 'owner',
        text: ask,
        createdAtMs: now - 20_000,
      },
      {
        id: 'preview_m2',
        role: 'assistant',
        text: PREVIEW_REPLY,
        createdAtMs: now - 5_000,
      },
    ];
  }
  return [
    {
      id: 'preview_m0',
      role: 'assistant',
      text: 'Ask about Site Controls, CMS content, messages, or console operations. Write actions always require Confirm in this panel.',
      createdAtMs: now - 60_000,
    },
  ];
}

function previewCaptions(modality: AssistantModality, ask = PREVIEW_ASK): LiveCaption[] {
  if (modality === 'text') return [];
  return [
    { id: 'preview_c1', role: 'owner', text: ask },
    {
      id: 'preview_c2',
      role: 'assistant',
      text: PREVIEW_REPLY,
    },
  ];
}

export default function OwnerAssistantPanel(props: Props) {
  if (props.confirmPreview) {
    return (
      <OwnerAssistantPanelView
        {...props}
        user={null}
        localeSettings={PREVIEW_LOCALE_SETTINGS}
      />
    );
  }
  return <OwnerAssistantPanelAuthed {...props} />;
}

function OwnerAssistantPanelAuthed(props: Props) {
  const { user, portfolioSettings } = useFirebase();
  return (
    <OwnerAssistantPanelView
      {...props}
      user={user}
      localeSettings={{
        chatVoiceLocalesEnabled: portfolioSettings.chatVoiceLocalesEnabled,
        chatVoiceLocaleDefault: portfolioSettings.chatVoiceLocaleDefault,
      }}
    />
  );
}

function OwnerAssistantPanelView({
  isLight,
  enabled,
  voiceLiveEnabled = false,
  confirmPreview = null,
  user,
  localeSettings,
}: Props & { user: AuthUser; localeSettings: LocaleSettings }) {
  const [messages, setMessages] = useState<AssistantMessage[]>(() => {
    if (confirmPreview?.interactive) return previewMessages('s2s');
    if (confirmPreview) return previewMessages(confirmPreview.modality, confirmPreview.ask);
    return [
      {
        id: newMessageId(),
        role: 'assistant',
        text: 'Ask about the published portfolio or Owner Console (Site Controls, CMS, messages). Write actions always require Confirm in this panel.',
        createdAtMs: Date.now(),
      },
    ];
  });
  const [composer, setComposer] = useState('');
  const [suggestionChips, setSuggestionChips] = useState<string[]>(() => [
    ...OWNER_ASSISTANT_STARTERS,
  ]);
  const [modality, setModality] = useState<AssistantModality>(
    () => confirmPreview?.modality ?? 'text'
  );
  const [pendingAction, setPendingAction] = useState<OwnerAssistantPendingAction | null>(() =>
    confirmPreview && !confirmPreview.interactive ? (confirmPreview.action ?? PREVIEW_PENDING_ACTION) : null
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [pttSpeaking, setPttSpeaking] = useState(false);
  const [liveVoiceActive, setLiveVoiceActive] = useState(() =>
    Boolean(
      confirmPreview?.modality === 's2s' && (confirmPreview.liveConnected ?? true)
    )
  );
  const [liveVoiceStatus, setLiveVoiceStatus] = useState(() =>
    confirmPreview?.modality === 's2s'
      ? 'Connected · waiting for Confirm on pending write'
      : ''
  );
  const [liveCaptions, setLiveCaptions] = useState<LiveCaption[]>(() =>
    previewCaptions(confirmPreview?.modality ?? 'text', confirmPreview?.ask)
  );
  const [voiceLevel, setVoiceLevel] = useState(() =>
    confirmPreview?.modality === 's2s' ? 0.42 : confirmPreview?.modality === 'ptt' ? 0.18 : 0
  );
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [selectedLocale, setSelectedLocale] = useState<VoiceLocaleId>(DEFAULT_VOICE_LOCALE_ID);

  const enabledLocaleIds = useMemo(
    () => sanitizeEnabledVoiceLocales(localeSettings.chatVoiceLocalesEnabled),
    [localeSettings.chatVoiceLocalesEnabled]
  );
  const voiceLocaleDefault = useMemo(
    () =>
      sanitizeVoiceLocaleDefault(localeSettings.chatVoiceLocaleDefault, enabledLocaleIds),
    [localeSettings.chatVoiceLocaleDefault, enabledLocaleIds]
  );
  const voiceLocales = useMemo(
    () => listPublicVoiceLocales(enabledLocaleIds),
    [enabledLocaleIds]
  );

  useEffect(() => {
    const next = resolveVoiceLocaleId(
      readStoredOwnerAssistantLocale(),
      enabledLocaleIds,
      voiceLocaleDefault
    );
    setSelectedLocale(next);
    writeStoredOwnerAssistantLocale(next);
  }, [enabledLocaleIds, voiceLocaleDefault]);

  const voiceTransportRef = useRef(
    createVoiceTransport('http-turn', '/api/owner/assistant/voice/turn')
  );
  const pttTurnGenRef = useRef(0);
  /** When true, MediaRecorder.onstop must not submit (modality tear-down / interrupt discard). */
  const discardRecordingRef = useRef(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaChunksRef = useRef<Blob[]>([]);
  const playbackAudioRef = useRef<HTMLAudioElement | null>(null);
  const liveVoiceRef = useRef<GrokRealtimeVoiceSession | null>(null);
  const voiceCaptionsRef = useRef<HTMLDivElement | null>(null);
  const pttMeterRafRef = useRef<number | null>(null);
  const pttMeterCtxRef = useRef<AudioContext | null>(null);
  const voiceLevelDecayRef = useRef<number | null>(null);
  const pendingActionRef = useRef(pendingAction);
  pendingActionRef.current = pendingAction;

  const card = isLight ? 'border-slate-200 bg-white' : 'border-slate-800 bg-[#090d16]';
  const muted = isLight ? 'text-slate-500' : 'text-slate-400';
  const title = isLight ? 'text-slate-900' : 'text-white';
  /** Match visitor ChatWidget voice chrome (cyan/sky pack). */
  const voiceAccent = isLight
    ? {
        selected: 'border-sky-500/50 bg-sky-500/15 text-sky-900',
        idle: 'border-slate-300 text-slate-600 hover:text-sky-900 hover:border-sky-400/40',
        ownerBubble: 'bg-sky-500 text-slate-950',
        botBubble: 'bg-sky-50 text-slate-800',
        primaryBtn: 'border-sky-400 bg-sky-500 text-slate-950',
        primaryIdle: 'border-sky-300 bg-sky-500 text-slate-950',
        statusHover: 'hover:text-sky-700',
      }
    : {
        selected: 'border-cyan-500/50 bg-cyan-500/15 text-cyan-200',
        idle: 'border-slate-700 text-slate-400 hover:text-slate-200',
        ownerBubble: 'bg-cyan-500 text-slate-950',
        botBubble: 'bg-[#121826] text-slate-200',
        primaryBtn: 'border-cyan-400/50 bg-cyan-500 text-slate-950',
        primaryIdle: 'border-cyan-400/50 bg-cyan-500 text-slate-950',
        statusHover: 'hover:text-cyan-300',
      };
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expanded]);
  const voiceStageMode = modality === 'ptt' || modality === 's2s';
  const pttStage = modality === 'ptt';
  const liveStage = modality === 's2s';
  const waveformActive =
    (liveStage && liveVoiceActive) ||
    (pttStage && (recording || pttSpeaking || (busy && !recording)));
  const pttCanInterrupt = pttStage && (pttSpeaking || (busy && !recording));
  /** Once talking starts, controls shrink to one slim row top and bottom so captions get the height. */
  const callCompact = voiceStageMode && (liveCaptions.length > 0 || recording || (liveStage && liveVoiceActive));
  const voiceStatusText = liveStage
    ? liveVoiceStatus ||
      (liveVoiceActive
        ? 'Live call — speak naturally; interrupt anytime'
        : 'Start a live speech-to-speech call with owner tools')
    : recording
      ? 'Listening… release to send'
      : pttSpeaking
        ? 'Speaking… hold mic to interrupt and ask another question'
        : busy
          ? 'Thinking… hold mic to cancel and ask something else'
          : 'Hold the mic, ask a question, then release';
  const VOICE_WRITE_NOTE = 'Pending writes still require Confirm — voice never applies changes.';
  const callButtonSize = callCompact ? 'h-10 w-10' : 'h-14 w-14 sm:h-16 sm:w-16';
  const callIconSize = callCompact ? 'w-5 h-5' : 'w-6 h-6 sm:w-7 sm:h-7';

  const authHeaders = useCallback(async (): Promise<HeadersInit> => {
    if (!user) return {};
    const token = await user.getIdToken();
    return { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  }, [user]);

  const voiceAuthHeaders = useCallback(async (): Promise<HeadersInit> => {
    if (!user) return {};
    const token = await user.getIdToken();
    return { Authorization: `Bearer ${token}` };
  }, [user]);

  const threadScrollRef = useRef<HTMLDivElement | null>(null);

  const appendMessages = useCallback((...next: Omit<AssistantMessage, 'id' | 'createdAtMs'>[]) => {
    const stamped = next.map((m) => ({
      ...m,
      id: newMessageId(),
      createdAtMs: Date.now(),
    }));
    setMessages((prev) => [...prev, ...stamped]);
  }, []);

  const appendLiveCaption = useCallback((role: LiveCaption['role'], text: string, outcome?: ActionOutcome) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    // Live S2S often dumps unfenced classDef/flowchart into the audio transcript —
    // skip those so they do not replace proper diagram captions from tools.
    if (role === 'assistant' && looksLikeBrokenDiagramDump(trimmed)) return;
    setLiveCaptions((prev) =>
      [...prev, { id: newMessageId(), role, text: trimmed, outcome }].slice(-12)
    );
  }, []);

  /**
   * Scroll only the captions pane — never scrollIntoView (that jumps the page/panel). When the
   * latest question and its answer don't fit, show the question at the top so the answer is read
   * from its start instead of from the bottom of a chart.
   */
  const pinVoiceCaptionsToLatest = useCallback(() => {
    const pin = () => {
      const el = voiceCaptionsRef.current;
      if (!el) return;
      const owners = el.querySelectorAll<HTMLElement>('[data-caption-role="owner"]');
      const question = owners[owners.length - 1];
      if (question && question.nextElementSibling) {
        const top = question.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop;
        if (el.scrollHeight - top > el.clientHeight) {
          el.scrollTop = Math.max(0, top - 8);
          return;
        }
      }
      el.scrollTop = el.scrollHeight;
    };
    // Double rAF: wait for React commit + layout of the newest caption bubble.
    requestAnimationFrame(() => {
      requestAnimationFrame(pin);
    });
  }, []);

  useEffect(() => {
    // Text-thread auto-scroll only — skip while PTT/S2S captions own the stage.
    if (voiceStageMode) return;
    const el = threadScrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages, pendingAction, busy, error, voiceStageMode]);

  useEffect(() => {
    if (!voiceStageMode) return;
    pinVoiceCaptionsToLatest();
  }, [liveCaptions, callCompact, expanded, voiceStageMode, pinVoiceCaptionsToLatest]);

  const stopPttLevelMeter = useCallback(() => {
    if (pttMeterRafRef.current != null) {
      cancelAnimationFrame(pttMeterRafRef.current);
      pttMeterRafRef.current = null;
    }
    if (pttMeterCtxRef.current) {
      void pttMeterCtxRef.current.close().catch(() => undefined);
      pttMeterCtxRef.current = null;
    }
    setVoiceLevel(0);
  }, []);

  const startPttLevelMeter = useCallback(
    (stream: MediaStream) => {
      stopPttLevelMeter();
      try {
        const ctx = new AudioContext();
        pttMeterCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        const data = new Uint8Array(analyser.fftSize);
        const tick = () => {
          analyser.getByteTimeDomainData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) {
            const v = (data[i]! - 128) / 128;
            sum += v * v;
          }
          setVoiceLevel(Math.min(1, Math.sqrt(sum / data.length) * 2.4));
          pttMeterRafRef.current = requestAnimationFrame(tick);
        };
        pttMeterRafRef.current = requestAnimationFrame(tick);
      } catch {
        /* meter is optional */
      }
    },
    [stopPttLevelMeter]
  );

  const pulseVoiceLevelWhile = useCallback(async (done: Promise<void>) => {
    if (voiceLevelDecayRef.current != null) {
      cancelAnimationFrame(voiceLevelDecayRef.current);
      voiceLevelDecayRef.current = null;
    }
    let running = true;
    const start = performance.now();
    const tick = (now: number) => {
      if (!running) return;
      const t = (now - start) / 1000;
      setVoiceLevel(0.35 + 0.45 * Math.abs(Math.sin(t * 6.2)));
      voiceLevelDecayRef.current = requestAnimationFrame(tick);
    };
    voiceLevelDecayRef.current = requestAnimationFrame(tick);
    try {
      await done;
    } finally {
      running = false;
      if (voiceLevelDecayRef.current != null) {
        cancelAnimationFrame(voiceLevelDecayRef.current);
        voiceLevelDecayRef.current = null;
      }
      setVoiceLevel(0);
    }
  }, []);

  const releaseMediaStream = useCallback(() => {
    stopPttLevelMeter();
    mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    mediaStreamRef.current = null;
    mediaRecorderRef.current = null;
  }, [stopPttLevelMeter]);

  const stopVoicePlayback = useCallback(() => {
    const audio = playbackAudioRef.current;
    playbackAudioRef.current = null;
    if (audio) {
      audio.pause();
      audio.src = '';
    }
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const playVoiceReply = useCallback(
    async (answerText: string, audioBase64?: string, audioMimeType?: string, turnGen?: number) => {
      const gen = turnGen ?? pttTurnGenRef.current;
      if (pttTurnGenRef.current !== gen) return;
      if (voiceMuted) return;
      stopVoicePlayback();
      setPttSpeaking(true);
      const playback = (async () => {
        if (audioBase64) {
          const { audio, play } = playAudioBase64(audioBase64, audioMimeType || 'audio/mpeg');
          playbackAudioRef.current = audio;
          if (pttTurnGenRef.current !== gen) return;
          if (await play()) return;
        }
        if (pttTurnGenRef.current !== gen) return;
        await speakWithBrowserTts(answerText);
      })();
      try {
        await pulseVoiceLevelWhile(playback);
      } finally {
        if (pttTurnGenRef.current === gen) setPttSpeaking(false);
      }
    },
    [pulseVoiceLevelWhile, stopVoicePlayback, voiceMuted]
  );

  const submitOwnerVoiceBlob = async (blob: Blob) => {
    const gen = ++pttTurnGenRef.current;
    setBusy(true);
    setPttSpeaking(false);
    setError(null);
    try {
      const result = await voiceTransportRef.current.submitUtterance({
        audio: blob,
        locale: selectedLocale,
        history: recentTurns(messages),
        authHeaders: voiceAuthHeaders,
      });
      if (pttTurnGenRef.current !== gen) return;
      if (!result.ok) throw new Error(result.error || 'Unable to process voice turn.');
      if (result.transcript?.trim()) {
        const t = result.transcript.trim();
        appendMessages({ role: 'owner', text: t });
        appendLiveCaption('owner', t);
      }
      const replyText = (result.reply || result.answer || '').trim();
      if (replyText) {
        // PTT: show brief intro + diagrams — do not narrate the chart.
        const caption = voiceCaptionWithVisuals(replyText);
        appendMessages({ role: 'assistant', text: caption });
        appendLiveCaption('assistant', caption);
      }
      const pending = result.pendingAction as OwnerAssistantPendingAction | undefined;
      if (pending?.actionId) {
        setPendingAction(pending);
      }
      const nextChips =
        Array.isArray(result.followUps) && result.followUps.length
          ? result.followUps
          : Array.isArray(result.suggestions)
            ? result.suggestions
            : [];
      if (nextChips.length) setSuggestionChips(nextChips.slice(0, 4));
      if (pttTurnGenRef.current !== gen) return;
      const spoken =
        spokenIntroForVisualReply(replyText) ||
        stripAssistantVisualFences(pending?.summary || '');
      if (spoken || result.audioBase64) {
        await playVoiceReply(
          spoken || 'Here is the diagram for you to analyze.',
          result.audioBase64,
          result.audioMimeType,
          gen
        );
      }
    } catch (err) {
      if (pttTurnGenRef.current === gen) {
        setError(toUserFacingError(err, 'Owner assistant voice unavailable.'));
      }
    } finally {
      if (pttTurnGenRef.current === gen) {
        setBusy(false);
        setPttSpeaking(false);
      }
    }
  };

  const interruptPttReply = useCallback(() => {
    pttTurnGenRef.current += 1;
    stopVoicePlayback();
    if (voiceLevelDecayRef.current != null) {
      cancelAnimationFrame(voiceLevelDecayRef.current);
      voiceLevelDecayRef.current = null;
    }
    setPttSpeaking(false);
    setBusy(false);
    setVoiceLevel(0);
  }, [stopVoicePlayback]);

  const startVoiceRecording = async () => {
    if (recording || !enabled || modality !== 'ptt' || pendingAction) return;
    // Match visitor ChatWidget: allow barge-in while thinking/speaking (busy must not block).
    if (busy || pttSpeaking) {
      interruptPttReply();
    }
    discardRecordingRef.current = false;
    setError(null);
    stopVoicePlayback();
    try {
      const access = await ensureMicrophoneAccess();
      if (!access.ok) {
        const help = getMicrophoneEnableHelp();
        setError(`${help.title}: ${help.steps[0]}`);
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      mediaChunksRef.current = [];
      const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';
      const recorder = mime
        ? new MediaRecorder(stream, { mimeType: mime })
        : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) mediaChunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        const chunks = mediaChunksRef.current.slice();
        const discarded = discardRecordingRef.current;
        discardRecordingRef.current = false;
        releaseMediaStream();
        setRecording(false);
        if (discarded) return;
        const audioBlob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        if (audioBlob.size < 256) {
          setError('Recording was too short. Hold the mic and speak your request.');
          return;
        }
        void submitOwnerVoiceBlob(audioBlob);
      };
      recorder.start();
      startPttLevelMeter(stream);
      setRecording(true);
    } catch (err) {
      releaseMediaStream();
      setRecording(false);
      setError(toUserFacingError(err, 'Microphone unavailable.'));
    }
  };

  const stopVoiceRecording = () => {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state === 'inactive') {
      releaseMediaStream();
      setRecording(false);
      return;
    }
    try {
      recorder.stop();
    } catch {
      releaseMediaStream();
      setRecording(false);
    }
  };

  const stopLiveVoice = useCallback(async () => {
    const session = liveVoiceRef.current;
    liveVoiceRef.current = null;
    setLiveVoiceActive(false);
    setLiveVoiceStatus('');
    setVoiceLevel(0);
    if (session) {
      try {
        await session.stop();
      } catch {
        /* ignore */
      }
    }
  }, []);

  const callOwnerRealtimeTool = useCallback(
    async (name: string, args: Record<string, unknown>) => {
      const headers = await authHeaders();
      const res = await fetch('/api/owner/assistant/voice/realtime-tool', {
        credentials: 'include',
        method: 'POST',
        headers,
        body: JSON.stringify({ name, arguments: args }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        output?: string;
        pendingAction?: OwnerAssistantPendingAction;
      };
      if (!res.ok) {
        return JSON.stringify({ error: data.error || 'Tool call failed.' });
      }
      if (data.pendingAction?.actionId) {
        setPendingAction(data.pendingAction);
      }
      const output = data.output || '{}';
      // Inject funnel/chart markdown into captions — do not rely on the live model
      // to re-speak ```mermaid``` / ```chart``` fences into the transcript.
      const visual = extractDisplayMarkdownFromToolPayload(output);
      if (visual) {
        const caption = voiceCaptionWithVisuals(visual);
        appendMessages({ role: 'assistant', text: caption });
        appendLiveCaption('assistant', caption);
      }
      const draft = draftMarkdown(name, output);
      if (draft) {
        appendMessages({ role: 'assistant', text: draft });
        appendLiveCaption('assistant', draft);
      }
      return output;
    },
    [appendLiveCaption, appendMessages, authHeaders]
  );

  const startLiveVoice = async () => {
    if (confirmPreview) return;
    if (!voiceLiveEnabled || !enabled || busy || liveVoiceActive || pendingActionRef.current) return;
    setError(null);
    setBusy(true);
    setLiveVoiceStatus('Starting live voice…');
    try {
      const access = await ensureMicrophoneAccess();
      if (!access.ok) {
        const help = getMicrophoneEnableHelp();
        setError(`${help.title}: ${help.steps[0]}`);
        setLiveVoiceStatus('');
        return;
      }
      const headers = await authHeaders();
      const res = await fetch('/api/owner/assistant/voice/realtime-session', {
        credentials: 'include',
        method: 'POST',
        headers,
        body: JSON.stringify({ locale: selectedLocale }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        token?: string;
        wsUrl?: string;
        voice?: string;
        instructions?: string;
        tools?: unknown[];
      };
      if (!res.ok || !data.token || !data.wsUrl) {
        throw new Error(data.error || 'Unable to start live voice.');
      }
      // A new call starts blank: carry over what was said, such as a draft waiting to be sent.
      const earlier = recentTurns(messages.slice(1), 4000)
        .map((t) => `${t.role === 'user' ? 'Owner' : 'You'}: ${t.content}`)
        .join('\n');
      const session = new GrokRealtimeVoiceSession(
        {
          token: data.token,
          wsUrl: data.wsUrl,
          voice: data.voice,
          instructions: earlier
            ? `${data.instructions || ''}\n\nEarlier in this conversation (context, not new requests):\n${earlier}`
            : data.instructions,
          tools: data.tools,
        },
        {
          onStatus: (status) => setLiveVoiceStatus(status),
          onAudioLevel: (level) => setVoiceLevel(level),
          onTranscript: (role, text) => {
            const bubbleRole = role === 'visitor' ? 'owner' : 'assistant';
            appendMessages({ role: bubbleRole, text });
            appendLiveCaption(bubbleRole, text);
          },
          onError: (message) => setError(message),
          onOwnerAssistantTool: callOwnerRealtimeTool,
        }
      );
      liveVoiceRef.current = session;
      setLiveCaptions([]);
      setVoiceLevel(0);
      await session.start();
      setLiveVoiceActive(true);
    } catch (err) {
      await stopLiveVoice();
      setError(toUserFacingError(err, 'Live voice unavailable.'));
    } finally {
      setBusy(false);
    }
  };

  useEffect(
    () => () => {
      releaseMediaStream();
      stopVoicePlayback();
      void stopLiveVoice();
    },
    [releaseMediaStream, stopVoicePlayback, stopLiveVoice]
  );

  useEffect(() => {
    // Switching modality must tear down the other voice surfaces — TEXT especially
    // should not leave a live S2S session or PTT playback running in the background.
    if (modality === 'text') {
      setLiveCaptions([]);
      setVoiceLevel(0);
    }
    if (modality !== 's2s') {
      void stopLiveVoice();
    }
    if (modality !== 'ptt') {
      pttTurnGenRef.current += 1;
      stopVoicePlayback();
      setPttSpeaking(false);
      setBusy(false);
      const recorder = mediaRecorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        discardRecordingRef.current = true;
        try {
          recorder.stop();
        } catch {
          discardRecordingRef.current = false;
          releaseMediaStream();
          setRecording(false);
        }
      } else {
        releaseMediaStream();
        setRecording(false);
      }
    }
  }, [modality, releaseMediaStream, stopLiveVoice, stopVoicePlayback]);

  const sendAskWithText = async (textRaw: string) => {
    if (confirmPreview && !confirmPreview.interactive) return;
    const text = textRaw.trim();
    if (!text || busy || !enabled || modality !== 'text' || pendingAction) return;
    // Capture prior turns before appending — React state is still the previous thread.
    const history = recentTurns(messages);
    setBusy(true);
    setError(null);
    appendMessages({ role: 'owner', text });
    setComposer('');
    try {
      const headers = await authHeaders();
      const res = await fetch('/api/owner/assistant/ask', {
        credentials: 'include',
        method: 'POST',
        headers,
        body: JSON.stringify({ message: text, locale: selectedLocale, history }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        reply?: string;
        pendingAction?: OwnerAssistantPendingAction;
        followUps?: string[];
        suggestions?: string[];
      };
      if (!res.ok) throw new Error(data.error || 'Assistant request failed.');
      if (data.reply?.trim()) {
        appendMessages({ role: 'assistant', text: data.reply.trim() });
      }
      if (data.pendingAction?.actionId) {
        setPendingAction(data.pendingAction);
      }
      const nextChips =
        Array.isArray(data.followUps) && data.followUps.length
          ? data.followUps
          : Array.isArray(data.suggestions)
            ? data.suggestions
            : [];
      if (nextChips.length) setSuggestionChips(nextChips.slice(0, 4));
    } catch (err) {
      setError(toUserFacingError(err, 'Assistant request failed.'));
    } finally {
      setBusy(false);
    }
  };

  const sendAsk = async (e: FormEvent) => {
    e.preventDefault();
    await sendAskWithText(composer);
  };

  const askFromChip = (prompt: string) => {
    void sendAskWithText(prompt);
  };

  /** Show the result in every view, and say it out loud in the voice views. */
  const reportOutcome = (outcome: ActionOutcome, text: string) => {
    appendMessages({ role: 'assistant', text, outcome });
    if (!voiceStageMode) return;
    appendLiveCaption('assistant', text, outcome);
    if (confirmPreview) return;
    if (liveStage) liveVoiceRef.current?.announce(text);
    else void playVoiceReply(text);
  };

  const resolvePending = async (mode: 'confirm' | 'cancel') => {
    if (!pendingAction || busy) return;
    const view = describeOwnerAction(pendingAction);
    if (confirmPreview) {
      setPendingAction(null);
      reportOutcome(mode === 'confirm' ? 'done' : 'cancelled', mode === 'confirm' ? view.done : view.cancelled);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const headers = await authHeaders();
      const path =
        mode === 'confirm' ? '/api/owner/assistant/confirm' : '/api/owner/assistant/cancel';
      const res = await fetch(path, {
        credentials: 'include',
        method: 'POST',
        headers,
        body: JSON.stringify({ actionId: pendingAction.actionId }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        ok?: boolean;
        op?: string;
        reply?: string;
        followUps?: string[];
      };
      if (!res.ok) {
        // Confirm claims the pending action before apply. Any post-auth failure means
        // the card is spent — clear it so Cancel/composer are not stuck until refresh.
        if (mode === 'confirm' && res.status !== 401) {
          setPendingAction(null);
        } else if (mode === 'cancel' && (res.status === 404 || res.status === 409)) {
          setPendingAction(null);
        }
        throw new Error(data.error || 'Unable to resolve pending action.');
      }
      setPendingAction(null);
      if (Array.isArray(data.followUps) && data.followUps.length) {
        setSuggestionChips(data.followUps);
      }
      reportOutcome(
        mode === 'confirm' ? 'done' : 'cancelled',
        data.reply || (mode === 'confirm' ? view.done : view.cancelled)
      );
    } catch (err) {
      const problem = toUserFacingError(err, 'Please try again.');
      reportOutcome('failed', mode === 'confirm' ? `That change did not go through. ${problem}` : `I could not cancel that. ${problem}`);
    } finally {
      setBusy(false);
    }
  };

  const modalityChips = useMemo(() => {
    const chips: Array<{
      id: AssistantModality;
      label: string;
      disabled: boolean;
      icon: typeof MessageSquare;
    }> = [
      { id: 'text', label: 'Text', disabled: false, icon: MessageSquare },
      { id: 'ptt', label: 'Push-to-talk', disabled: false, icon: Mic },
      {
        id: 's2s',
        label: 'Live call',
        disabled: !voiceLiveEnabled,
        icon: Headphones,
      },
    ];
    return chips.map(({ id, label, disabled, icon: Icon }) => {
      const active = modality === id;
      return (
        <button
          key={id}
          type="button"
          title={
            disabled
              ? 'Enable voice agent and live speech-to-speech in Site Controls'
              : undefined
          }
          disabled={disabled || busy || liveVoiceActive || recording}
          onClick={() => {
            if (disabled) return;
            setLiveCaptions([]);
            setVoiceLevel(0);
            setModality(id);
          }}
          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 min-h-9 text-[10px] font-mono uppercase tracking-wider disabled:opacity-50 ${
            disabled
              ? isLight
                ? 'border-slate-200 text-slate-400 cursor-not-allowed'
                : 'border-slate-800 text-slate-500 cursor-not-allowed'
              : active
                ? `${voiceAccent.selected} cursor-pointer`
                : `${voiceAccent.idle} cursor-pointer`
          }`}
          aria-pressed={active}
        >
          <Icon className="w-3 h-3" />
          {label}
        </button>
      );
    });
  }, [
    busy,
    isLight,
    liveVoiceActive,
    modality,
    recording,
    voiceAccent.idle,
    voiceAccent.selected,
    voiceLiveEnabled,
  ]);

  if (!enabled) {
    return (
      <div className={`rounded-xl border p-4 space-y-2 ${card}`}>
        <h3 className={`font-display font-bold text-sm flex items-center gap-1.5 ${title}`}>
          <Sparkles className="w-4 h-4 text-cyan-400" />
          Owner Assistant
        </h3>
        <p className={`text-xs ${muted}`}>
          Turn on &ldquo;Enable owner assistant&rdquo; in Site Controls to use the console assistant.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className={`rounded-xl border p-4 ${card}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className={`font-display font-bold text-sm flex items-center gap-1.5 ${title}`}>
              <Sparkles className="w-4 h-4 text-cyan-400" />
              Owner Assistant
            </h3>
            <p className={`text-[11px] font-mono mt-0.5 max-w-2xl ${muted}`}>
              {liveStage
                ? liveVoiceActive
                  ? 'Live call — speak naturally; interrupt anytime. Writes still need Confirm.'
                  : 'Live speech-to-speech call with owner tools. Writes still need Confirm.'
                : pttStage
                  ? recording
                    ? 'Push-to-talk · listening'
                    : pttSpeaking
                      ? 'Push-to-talk · speaking — interrupt anytime'
                      : busy
                        ? 'Push-to-talk · thinking — hold mic to interrupt'
                        : 'Push-to-talk · hold mic to ask. Writes still need Confirm.'
                  : 'Tool-calling agent for console operations. Mutations create a pending action — review and Confirm here (voice never auto-confirms writes).'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 justify-end">
            {voiceLocales.length > 1 && (
              <label
                className={`inline-flex items-center gap-1 rounded-lg border px-1.5 py-1 text-[11px] ${
                  isLight ? 'border-slate-300 text-slate-700' : 'border-slate-700 text-slate-300'
                }`}
                title="Reply language"
              >
                <Globe
                  className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}
                  aria-hidden
                />
                <select
                  value={selectedLocale}
                  disabled={busy || liveVoiceActive || recording || Boolean(pendingAction)}
                  onChange={(e) => {
                    const next = resolveVoiceLocaleId(
                      e.target.value,
                      enabledLocaleIds,
                      voiceLocaleDefault
                    );
                    setSelectedLocale(next);
                    writeStoredOwnerAssistantLocale(next);
                    if (liveVoiceActive) void stopLiveVoice();
                  }}
                  className={`max-w-[7.5rem] bg-transparent text-[11px] focus:outline-none disabled:opacity-50 cursor-pointer ${
                    isLight ? 'text-slate-800' : 'text-slate-200'
                  }`}
                  aria-label="Choose reply language"
                >
                  {voiceLocales.map((locale) => (
                    <option
                      key={locale.id}
                      value={locale.id}
                      className={isLight ? 'bg-white text-slate-900' : 'bg-[#0b1220] text-slate-100'}
                    >
                      {locale.nativeLabel}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="flex flex-wrap gap-1" role="group" aria-label="Assistant modality">
              {modalityChips}
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className={`rounded-lg border px-3 py-2 text-xs ${
            isLight
              ? 'border-rose-300 bg-rose-50 text-rose-900'
              : 'border-rose-500/40 bg-rose-950/30 text-rose-200'
          }`}
        >
          {error}
        </div>
      )}

      {expanded && (
        <button
          type="button"
          aria-label="Close expanded assistant"
          onClick={() => setExpanded(false)}
          className="fixed inset-0 z-[69] bg-black/60 backdrop-blur-sm cursor-default"
        />
      )}
      <div
        className={`rounded-xl border flex flex-col ${card} ${
          expanded
            ? 'fixed inset-2 sm:inset-4 lg:inset-x-10 lg:inset-y-6 z-[70] shadow-2xl'
            : 'relative min-h-[26rem] max-h-[min(82dvh,52rem)]'
        }`}
        role={expanded ? 'dialog' : undefined}
        aria-modal={expanded || undefined}
        aria-label={expanded ? 'Owner assistant (expanded)' : undefined}
      >
        <div
          className={`flex shrink-0 items-center justify-between gap-2 border-b px-3 py-1.5 ${
            isLight ? 'border-slate-200' : 'border-slate-800'
          }`}
        >
          <span className={`shrink-0 text-[10px] font-mono uppercase tracking-wider ${muted}`}>
            {liveStage ? 'Live call' : pttStage ? 'Push to talk' : 'Conversation'}
          </span>
          {callCompact && (
            <div className="flex min-w-0 flex-1 items-center justify-center gap-2" title={VOICE_WRITE_NOTE}>
              <VoiceWaveform level={voiceLevel} active={waveformActive} isLight={isLight} compact barCount={10} />
              <p className={`min-w-0 truncate text-[11px] font-mono ${muted}`} aria-live="polite">
                {voiceStatusText}
              </p>
            </div>
          )}
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-[11px] cursor-pointer ${voiceAccent.idle}`}
            aria-label={expanded ? 'Collapse assistant' : 'Expand assistant'}
            aria-pressed={expanded}
            title={expanded ? 'Collapse (Esc)' : 'Expand to see captions and charts larger'}
          >
            {expanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span className={callCompact ? 'hidden sm:inline' : undefined}>{expanded ? 'Collapse' : 'Expand'}</span>
          </button>
        </div>
        <div
          ref={threadScrollRef}
          className={`flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 ${
            voiceStageMode ? 'flex flex-col' : 'space-y-2'
          }`}
        >
          {voiceStageMode ? (
            <div
              className={`flex flex-1 flex-col justify-between w-full ${
                callCompact ? 'gap-2 min-h-0' : 'gap-3 sm:gap-4 py-1 min-h-[14rem]'
              }`}
            >
              {!callCompact && (
                <div className="w-full space-y-2 shrink-0">
                  <p className={`text-center text-[11px] font-mono px-1 ${muted}`}>{voiceStatusText}</p>
                  <VoiceWaveform level={voiceLevel} active={waveformActive} isLight={isLight} />
                  <p className={`text-center text-[10px] font-mono ${muted}`}>{VOICE_WRITE_NOTE}</p>
                </div>
              )}

              <div
                ref={voiceCaptionsRef}
                className="w-full flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-2 px-0.5 sm:px-1"
              >
                {liveCaptions.length === 0 ? (
                  <p className={`text-center text-[11px] pt-4 sm:pt-6 ${muted}`}>
                    Captions appear here while you talk.
                  </p>
                ) : (
                  liveCaptions.map((c) => (
                    <div
                      key={c.id}
                      data-caption-role={c.outcome ? 'outcome' : c.role}
                      className={`rounded-xl px-3 py-2 leading-relaxed ${expanded ? 'text-sm' : 'text-xs'} ${
                        c.outcome
                          ? outcomeClass(c.outcome, isLight)
                          : c.role === 'owner'
                          ? `ml-2 sm:ml-4 ${voiceAccent.ownerBubble}`
                          : `mr-2 sm:mr-4 ${voiceAccent.botBubble}`
                      }`}
                    >
                      {c.outcome ? (
                        <OutcomeText outcome={c.outcome} text={c.text} />
                      ) : c.role === 'owner' ? (
                        <span className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                          {c.text}
                        </span>
                      ) : (
                        <AssistantRichText
                          text={c.text}
                          compact={!expanded}
                          className="min-w-0 max-w-full break-words [overflow-wrap:anywhere]"
                        />
                      )}
                    </div>
                  ))
                )}
              </div>

              <div
                className={`shrink-0 flex items-center ${
                  callCompact
                    ? `flex-row justify-center gap-3 border-t pt-2 ${isLight ? 'border-slate-200' : 'border-slate-800'}`
                    : 'flex-col gap-2 pb-1'
                }`}
              >
                {pttStage ? (
                  <>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setVoiceMuted((prev) => {
                            const next = !prev;
                            if (next) stopVoicePlayback();
                            return next;
                          });
                        }}
                        className={`p-2.5 sm:p-2 rounded-full border cursor-pointer ${voiceAccent.idle}`}
                        aria-label={voiceMuted ? 'Unmute voice replies' : 'Mute voice replies'}
                        title={voiceMuted ? 'Unmute replies' : 'Mute replies'}
                      >
                        {voiceMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                      </button>
                      <button
                        type="button"
                        disabled={!enabled || Boolean(pendingAction)}
                        onPointerDown={(e) => {
                          e.preventDefault();
                          void startVoiceRecording();
                        }}
                        onPointerUp={() => stopVoiceRecording()}
                        onPointerLeave={() => {
                          if (recording) stopVoiceRecording();
                        }}
                        onPointerCancel={() => stopVoiceRecording()}
                        className={`flex ${callButtonSize} items-center justify-center rounded-full border transition-colors cursor-pointer disabled:opacity-50 touch-none ${
                          recording
                            ? 'border-rose-400 bg-rose-500 text-white shadow-lg shadow-rose-900/40'
                            : pttSpeaking
                              ? isLight
                                ? 'border-sky-500 bg-sky-400 text-slate-950 ring-2 ring-sky-300/60'
                                : 'border-cyan-300 bg-cyan-400 text-slate-950 ring-2 ring-cyan-400/40'
                              : voiceAccent.primaryIdle
                        }`}
                        aria-label={
                          recording
                            ? 'Release to send voice question'
                            : pttCanInterrupt
                              ? 'Hold to interrupt and ask another question'
                              : 'Hold to talk'
                        }
                      >
                        {busy && !recording && !pttSpeaking ? (
                          <Loader2 className={`${callIconSize} animate-spin`} />
                        ) : (
                          <Mic className={callIconSize} />
                        )}
                      </button>
                      {pttCanInterrupt && !recording && (
                        <button
                          type="button"
                          onClick={() => interruptPttReply()}
                          className="p-2.5 sm:p-2 rounded-full border border-rose-400/50 bg-rose-500/15 text-rose-300 cursor-pointer"
                          aria-label="Stop assistant and interrupt"
                          title="Interrupt"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                    {pttCanInterrupt && !recording && !callCompact && (
                      <p className={`text-[10px] font-mono text-center ${muted}`}>
                        Hold mic to cut in · or tap ✕ to stop
                      </p>
                    )}
                    <button
                      type="button"
                      disabled={recording}
                      onClick={() => {
                        if (recording) {
                          discardRecordingRef.current = true;
                          stopVoiceRecording();
                        }
                        interruptPttReply();
                        setModality('text');
                      }}
                      className={`text-[10px] font-mono uppercase tracking-wider cursor-pointer disabled:opacity-50 ${muted} ${voiceAccent.statusHover}`}
                    >
                      {callCompact ? 'Text chat' : 'Back to text chat'}
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={
                        (!voiceLiveEnabled && !liveVoiceActive) ||
                        Boolean(pendingAction) ||
                        (busy && !liveVoiceActive)
                      }
                      onClick={() => {
                        if (liveVoiceActive) void stopLiveVoice();
                        else void startLiveVoice();
                      }}
                      className={`flex ${callButtonSize} items-center justify-center rounded-full border transition-colors cursor-pointer disabled:opacity-50 ${
                        liveVoiceActive
                          ? 'border-rose-400 bg-rose-500 text-white shadow-lg shadow-rose-900/40'
                          : voiceAccent.primaryBtn
                      }`}
                      aria-label={
                        liveVoiceActive
                          ? 'End live speech-to-speech call'
                          : 'Start live call'
                      }
                    >
                      {busy && !liveVoiceActive ? (
                        <Loader2 className={`${callIconSize} animate-spin`} />
                      ) : liveVoiceActive ? (
                        <X className={callIconSize} />
                      ) : (
                        <Headphones className={callIconSize} />
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={busy || liveVoiceActive}
                      onClick={() => {
                        void stopLiveVoice();
                        setModality('text');
                      }}
                      className={`text-[10px] font-mono uppercase tracking-wider cursor-pointer disabled:opacity-50 ${muted} ${voiceAccent.statusHover}`}
                    >
                      {callCompact ? 'Text chat' : 'Back to text chat'}
                    </button>
                  </>
                )}
              </div>
            </div>
          ) : (
            <>
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`min-w-0 max-w-full rounded-lg px-2.5 py-1.5 text-xs break-words [overflow-wrap:anywhere] ${
                    m.outcome
                      ? outcomeClass(m.outcome, isLight)
                      : m.role === 'owner'
                        ? 'bg-cyan-500/15 border border-cyan-500/25 ml-4 sm:ml-6'
                        : isLight
                          ? 'bg-slate-100 mr-2 sm:mr-6'
                          : 'bg-[#121826] mr-2 sm:mr-6'
                  }`}
                >
                  {!m.outcome && (
                    <div className={`text-[10px] font-mono mb-0.5 ${muted}`}>
                      {m.role} · {new Date(m.createdAtMs).toLocaleTimeString()}
                    </div>
                  )}
                  {m.outcome ? (
                    <OutcomeText outcome={m.outcome} text={m.text} />
                  ) : m.role === 'owner' ? (
                    <div className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                      {m.text}
                    </div>
                  ) : (
                    <AssistantRichText
                      text={m.text}
                      className="min-w-0 max-w-full break-words [overflow-wrap:anywhere]"
                    />
                  )}
                </div>
              ))}
              {busy && (
                <div className={`text-[11px] flex items-center gap-2 ${muted}`}>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Assistant thinking…
                </div>
              )}
            </>
          )}

          {pendingAction && (
            <OwnerActionCard
              action={pendingAction}
              isLight={isLight}
              busy={busy}
              onConfirm={() => void resolvePending('confirm')}
              onCancel={() => void resolvePending('cancel')}
            />
          )}
        </div>

        {!voiceStageMode && (
          <div className={`shrink-0 border-t ${isLight ? 'border-slate-200' : 'border-slate-800'}`}>
            {suggestionChips.length > 0 && !pendingAction && (
              <div className="px-2.5 pt-2 pb-1">
                <div className="flex gap-1.5 overflow-x-auto overscroll-x-contain pb-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {suggestionChips.slice(0, 5).map((s) => (
                    <button
                      key={s}
                      type="button"
                      disabled={busy || !enabled || modality !== 'text'}
                      onClick={() => askFromChip(s)}
                      className={`max-w-[16rem] shrink-0 truncate text-[10px] font-mono px-2 py-1 rounded-lg border cursor-pointer disabled:opacity-50 ${
                        isLight
                          ? 'border-slate-300 bg-white text-slate-700 hover:border-sky-400 hover:text-sky-800'
                          : 'border-slate-700 bg-[#0b1220] text-slate-300 hover:border-cyan-500/50 hover:text-cyan-100'
                      }`}
                      title={s}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="p-2.5 pt-1.5">
              <ChatMessageComposer
                value={composer}
                onChange={setComposer}
                onSubmit={sendAsk}
                busy={busy}
                disabled={!enabled || modality !== 'text' || Boolean(pendingAction)}
                isLight={isLight}
                placeholder="Ask about portfolio or console…"
                submitAriaLabel="Send to assistant"
                showSubmitLabel
                speechLang={selectedLocale}
                minSubmitLength={1}
                maxLength={4000}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}