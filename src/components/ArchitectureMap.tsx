import { motion, useReducedMotion } from 'motion/react';
import { useTheme } from '../theme/ThemeProvider';

/**
 * Full-stack map drawn with HTML instead of Mermaid: readable at phone width, theme-aware, and
 * every node is a button. Colors avoid cyan / sky / blue, which the amber accent remaps site-wide.
 */

type Tone = 'indigo' | 'teal' | 'violet' | 'fuchsia' | 'emerald' | 'amber' | 'rose' | 'lime';

interface MapNode {
  /** Passed to `onNodeClick`; matches integration `diagramNodes` or a security layer keyword. */
  id: string;
  emoji: string;
  label: string;
  hint: string;
  gate?: boolean;
  isNew?: boolean;
}

interface MapTier {
  id: string;
  emoji: string;
  title: string;
  caption: string;
  tone: Tone;
  nodes: MapNode[];
}

const TONES: Record<Tone, { dark: string; light: string; chipDark: string; chipLight: string; title: string; titleLight: string; line: string }> = {
  indigo: {
    dark: 'from-indigo-500/20 via-indigo-500/5 to-transparent border-indigo-400/40',
    light: 'from-indigo-100 via-indigo-50 to-white border-indigo-300',
    chipDark: 'border-indigo-400/40 bg-indigo-950/60 hover:border-indigo-300 hover:bg-indigo-900/60',
    chipLight: 'border-indigo-200 bg-white hover:border-indigo-400 hover:bg-indigo-50',
    title: 'text-indigo-200',
    titleLight: 'text-indigo-800',
    line: '#818cf8',
  },
  teal: {
    dark: 'from-teal-500/20 via-teal-500/5 to-transparent border-teal-400/40',
    light: 'from-teal-100 via-teal-50 to-white border-teal-300',
    chipDark: 'border-teal-400/40 bg-teal-950/60 hover:border-teal-300 hover:bg-teal-900/60',
    chipLight: 'border-teal-200 bg-white hover:border-teal-400 hover:bg-teal-50',
    title: 'text-teal-200',
    titleLight: 'text-teal-800',
    line: '#2dd4bf',
  },
  violet: {
    dark: 'from-violet-500/20 via-violet-500/5 to-transparent border-violet-400/40',
    light: 'from-violet-100 via-violet-50 to-white border-violet-300',
    chipDark: 'border-violet-400/40 bg-violet-950/60 hover:border-violet-300 hover:bg-violet-900/60',
    chipLight: 'border-violet-200 bg-white hover:border-violet-400 hover:bg-violet-50',
    title: 'text-violet-200',
    titleLight: 'text-violet-800',
    line: '#a78bfa',
  },
  fuchsia: {
    dark: 'from-fuchsia-500/20 via-fuchsia-500/5 to-transparent border-fuchsia-400/40',
    light: 'from-fuchsia-100 via-fuchsia-50 to-white border-fuchsia-300',
    chipDark: 'border-fuchsia-400/40 bg-fuchsia-950/60 hover:border-fuchsia-300 hover:bg-fuchsia-900/60',
    chipLight: 'border-fuchsia-200 bg-white hover:border-fuchsia-400 hover:bg-fuchsia-50',
    title: 'text-fuchsia-200',
    titleLight: 'text-fuchsia-800',
    line: '#e879f9',
  },
  emerald: {
    dark: 'from-emerald-500/20 via-emerald-500/5 to-transparent border-emerald-400/40',
    light: 'from-emerald-100 via-emerald-50 to-white border-emerald-300',
    chipDark: 'border-emerald-400/40 bg-emerald-950/60 hover:border-emerald-300 hover:bg-emerald-900/60',
    chipLight: 'border-emerald-200 bg-white hover:border-emerald-400 hover:bg-emerald-50',
    title: 'text-emerald-200',
    titleLight: 'text-emerald-800',
    line: '#34d399',
  },
  amber: {
    dark: 'from-amber-500/20 via-amber-500/5 to-transparent border-amber-400/40',
    light: 'from-amber-100 via-amber-50 to-white border-amber-300',
    chipDark: 'border-amber-400/40 bg-amber-950/60 hover:border-amber-300 hover:bg-amber-900/60',
    chipLight: 'border-amber-200 bg-white hover:border-amber-400 hover:bg-amber-50',
    title: 'text-amber-200',
    titleLight: 'text-amber-800',
    line: '#fbbf24',
  },
  rose: {
    dark: 'from-rose-500/20 via-rose-500/5 to-transparent border-rose-400/40',
    light: 'from-rose-100 via-rose-50 to-white border-rose-300',
    chipDark: 'border-rose-400/40 bg-rose-950/60 hover:border-rose-300 hover:bg-rose-900/60',
    chipLight: 'border-rose-200 bg-white hover:border-rose-400 hover:bg-rose-50',
    title: 'text-rose-200',
    titleLight: 'text-rose-800',
    line: '#fb7185',
  },
  lime: {
    dark: 'from-lime-500/15 via-lime-500/5 to-transparent border-lime-400/35',
    light: 'from-lime-100 via-lime-50 to-white border-lime-300',
    chipDark: 'border-lime-400/35 bg-lime-950/50 hover:border-lime-300 hover:bg-lime-900/50',
    chipLight: 'border-lime-200 bg-white hover:border-lime-400 hover:bg-lime-50',
    title: 'text-lime-200',
    titleLight: 'text-lime-800',
    line: '#a3e635',
  },
};

const TIERS: MapTier[] = [
  {
    id: 'people',
    emoji: '👥',
    title: 'Who connects',
    caption: 'Recruiters, search engines and the owner',
    tone: 'indigo',
    nodes: [
      { id: 'visitor', emoji: '🧑‍💼', label: 'Visitors & recruiters', hint: 'Phone, tablet or desktop · 8 languages' },
      { id: 'Crawlers', emoji: '🔎', label: 'Search & link previews', hint: 'Googlebot, Bing, LinkedIn, Slack… get a pre-rendered page', isNew: true },
      { id: 'owner', emoji: '👑', label: 'Owner & delegates', hint: 'Google Sign-In · role-based access' },
    ],
  },
  {
    id: 'browser',
    emoji: '🖥️',
    title: 'Browser app',
    caption: 'React 19 · Vite PWA · dark/light × cyan/amber',
    tone: 'teal',
    nodes: [
      { id: 'UI', emoji: '✨', label: 'Portfolio SPA', hint: 'Experience, skills, credentials, CV Studio, ⌘K' },
      { id: 'chat', emoji: '💬', label: 'Chat · PTT · Live voice', hint: 'Grounded answers, captions, live owner handoff' },
      { id: 'rolefit', emoji: '🎯', label: 'Role-fit matcher', hint: 'Paste a job description → evidence per requirement', isNew: true },
      { id: 'arcade', emoji: '🕹️', label: 'Engineering Arcade', hint: '16 tech mini-games, each lazy-loaded · owner picks which · scores stay in the browser', isNew: true },
      { id: 'Vitals', emoji: '📈', label: 'Web Vitals beacon', hint: 'LCP · INP · CLS · section time · scroll depth', isNew: true },
      { id: 'owner-console', emoji: '🛠️', label: 'Owner Console', hint: 'CMS, CRM, funnel, insights, backup & restore' },
      { id: 'assistant', emoji: '🤖', label: 'Owner Assistant', hint: 'Text, push-to-talk and live voice with charts' },
      { id: 'confirm', emoji: '✅', label: 'Confirm card', hint: 'Every write waits for a tap — voice never applies changes', gate: true },
    ],
  },
  {
    id: 'edge',
    emoji: '🛡️',
    title: 'Edge',
    caption: 'Bots stopped before they reach the origin',
    tone: 'violet',
    nodes: [
      { id: 'CF', emoji: '☁️', label: 'Cloudflare', hint: 'TLS · Bot Fight · Block AI Bots' },
      { id: 'Turnstile', emoji: '🧩', label: 'Turnstile', hint: 'Human check before OTP, CV, chat, role fit' },
      { id: 'edge-guards', emoji: '🚧', label: 'Origin & UA guards', hint: 'Origin allow-list, Sec-Fetch-Site, agent UA denylist' },
    ],
  },
  {
    id: 'api',
    emoji: '⚙️',
    title: 'Cloud Run · Express API',
    caption: 'One hardened origin, feature APIs behind owner switches',
    tone: 'fuchsia',
    nodes: [
      { id: 'API', emoji: '🔐', label: 'Security middleware', hint: 'CSP · HSTS · fail-closed rate limits · incident mode' },
      { id: 'otp', emoji: '✉️', label: 'OTP & receipts', hint: 'HMAC codes, MX check, header-only receipts' },
      { id: 'chat-api', emoji: '🧠', label: 'Chat · RAG · voice', hint: 'Hybrid retrieval, STT, TTS, Live sessions' },
      { id: 'rolefit-api', emoji: '🎯', label: 'Role-fit API', hint: 'Grounded report, AI optional and validated', isNew: true },
      { id: 'insights', emoji: '📊', label: 'Telemetry & insights', hint: 'Funnel, Web Vitals, engagement counters', isNew: true },
      { id: 'Crawlers', emoji: '🗺️', label: 'SEO snapshot', hint: 'JSON-LD, hreflang, crawler HTML', isNew: true },
      { id: 'owner-api', emoji: '🗝️', label: 'Owner APIs', hint: 'CMS, assistant tools, backup & restore', isNew: true },
    ],
  },
];

const PLANES: MapTier[] = [
  {
    id: 'data',
    emoji: '🗄️',
    title: 'Data',
    caption: 'Deny-by-default',
    tone: 'emerald',
    nodes: [
      { id: 'FS', emoji: '🔥', label: 'Firestore', hint: 'CMS, leads, settings, audit · strict rules' },
      { id: 'Redis', emoji: '⚡', label: 'Upstash Redis', hint: 'Quotas, OTP, pending actions, telemetry' },
      { id: 'Vec', emoji: '🧭', label: 'Upstash Vector', hint: 'Portfolio knowledge for RAG' },
      { id: 'Auth', emoji: '🔑', label: 'Firebase Auth', hint: 'Owner Google Sign-In' },
      { id: 'AppCheck', emoji: '🪪', label: 'App Check', hint: 'Attested Firestore clients' },
    ],
  },
  {
    id: 'ai',
    emoji: '🤖',
    title: 'AI & messaging',
    caption: 'Captions, never raw audio',
    tone: 'amber',
    nodes: [
      { id: 'Grok', emoji: '🚀', label: 'Grok · Claude', hint: 'Answers, tools, Live voice · automatic failover' },
      { id: 'Whisper', emoji: '🎙️', label: 'Groq Whisper', hint: 'Speech to text' },
      { id: 'EL', emoji: '🔊', label: 'ElevenLabs', hint: 'Natural voice replies' },
      { id: 'Mail', emoji: '📮', label: 'Resend / SMTP', hint: 'OTP codes and owner replies' },
    ],
  },
  {
    id: 'obs',
    emoji: '🔭',
    title: 'Observability',
    caption: 'Every request traced',
    tone: 'rose',
    nodes: [
      { id: 'Metrics', emoji: '📉', label: 'Prometheus', hint: '/api/metrics counters, token-gated' },
      { id: 'Sentry', emoji: '🐞', label: 'Sentry', hint: 'Client and server errors' },
      { id: 'Slack', emoji: '🚨', label: 'Slack alerts', hint: 'Urgent and warning webhooks' },
      { id: 'Uptime', emoji: '⏱️', label: 'UptimeRobot', hint: 'Probes /api/uptime' },
    ],
  },
];

const DELIVERY: MapNode[] = [
  { id: 'GHA', emoji: '🧪', label: 'GitHub Actions', hint: 'Typecheck, unit, rules emulator, E2E, scanners on every PR' },
  { id: 'GHA', emoji: '📦', label: 'Artifact Registry', hint: 'Image tagged with the commit · OIDC, no deploy keys' },
  { id: 'API', emoji: '🚀', label: 'Cloud Run', hint: 'Rules + indexes, deploy, smoke test, release from main' },
];

const LINKS = ['HTTPS', 'Bot-filtered', 'Verified requests'];

function Connector({ label, color, isLight }: { label: string; color: string; isLight: boolean }) {
  const reduce = useReducedMotion();
  return (
    <div className="relative flex h-9 items-center justify-center" aria-hidden>
      <div className="absolute inset-y-0 w-[2px] rounded-full" style={{ background: `linear-gradient(${color}, ${color}33)` }} />
      {!reduce && (
        <motion.span
          className="absolute h-2 w-2 rounded-full"
          style={{ background: color, boxShadow: `0 0 10px ${color}` }}
          initial={{ top: 0, opacity: 0 }}
          animate={{ top: ['0%', '100%'], opacity: [0, 1, 0] }}
          transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
        />
      )}
      <span
        className={`relative rounded-full border px-2.5 py-0.5 text-[10px] font-mono uppercase tracking-wider ${
          isLight ? 'border-slate-200 bg-white text-slate-600' : 'border-slate-700 bg-[#070b14] text-slate-300'
        }`}
      >
        {label}
      </span>
    </div>
  );
}

function NodeChip({ node, tone, isLight, onClick }: { node: MapNode; tone: Tone; isLight: boolean; onClick?: (id: string) => void }) {
  const t = TONES[tone];
  const gate = node.gate
    ? isLight
      ? 'border-rose-300 bg-rose-50 hover:border-rose-400'
      : 'border-rose-400/50 bg-rose-950/50 hover:border-rose-300'
    : isLight
      ? t.chipLight
      : t.chipDark;
  return (
    <button
      type="button"
      onClick={() => onClick?.(node.id)}
      title={node.hint}
      className={`group relative flex min-w-0 items-start gap-2 rounded-xl border px-2.5 py-2 text-left transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg cursor-pointer ${gate}`}
    >
      <span className="text-lg leading-none" aria-hidden>
        {node.emoji}
      </span>
      <span className="min-w-0">
        <span className={`flex items-center gap-1.5 text-[12px] font-semibold leading-tight ${isLight ? 'text-slate-900' : 'text-white'}`}>
          <span className="truncate">{node.label}</span>
          {node.isNew && (
            <span
              className={`shrink-0 rounded px-1 py-px text-[8px] font-mono font-bold uppercase tracking-wider ${
                isLight ? 'bg-fuchsia-600 text-white' : 'bg-fuchsia-500 text-white'
              }`}
            >
              new
            </span>
          )}
        </span>
        <span className={`mt-0.5 block text-[10.5px] leading-snug ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>{node.hint}</span>
      </span>
    </button>
  );
}

function Tier({ tier, isLight, onNodeClick, columns }: { tier: MapTier; isLight: boolean; onNodeClick?: (id: string) => void; columns: string }) {
  const t = TONES[tier.tone];
  return (
    <section className={`rounded-2xl border bg-gradient-to-br p-3 ${isLight ? t.light : t.dark}`}>
      <header className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <h4 className={`flex items-center gap-1.5 text-[13px] font-display font-bold ${isLight ? t.titleLight : t.title}`}>
          <span aria-hidden>{tier.emoji}</span>
          {tier.title}
        </h4>
        <span className={`text-[10px] font-mono ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>{tier.caption}</span>
      </header>
      <div className={`grid gap-2 ${columns}`}>
        {tier.nodes.map((node) => (
          <NodeChip key={`${tier.id}-${node.label}`} node={node} tone={tier.tone} isLight={isLight} onClick={onNodeClick} />
        ))}
      </div>
    </section>
  );
}

export default function ArchitectureMap({ onNodeClick }: { onNodeClick?: (id: string) => void }) {
  const { isLight } = useTheme();
  const columns: Record<string, string> = {
    people: 'grid-cols-1 sm:grid-cols-3',
    browser: 'grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-4',
    edge: 'grid-cols-1 sm:grid-cols-3',
    api: 'grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-4',
  };
  return (
    <div className="space-y-0" role="group" aria-label="Full-stack architecture map">
      {TIERS.map((tier, i) => (
        <div key={tier.id}>
          <Tier tier={tier} isLight={isLight} onNodeClick={onNodeClick} columns={columns[tier.id]} />
          <Connector label={i < LINKS.length ? LINKS[i] : 'Least-privilege service account'} color={TONES[tier.tone].line} isLight={isLight} />
        </div>
      ))}
      <div className="grid gap-3 md:grid-cols-3">
        {PLANES.map((plane) => (
          <Tier key={plane.id} tier={plane} isLight={isLight} onNodeClick={onNodeClick} columns="grid-cols-1 min-[420px]:grid-cols-2 md:grid-cols-1" />
        ))}
      </div>
      <Connector label="Ship" color={TONES.lime.line} isLight={isLight} />
      <Tier
        tier={{ id: 'delivery', emoji: '🚢', title: 'Delivery', caption: 'CI gate on every PR → deploy from main', tone: 'lime', nodes: DELIVERY }}
        isLight={isLight}
        onNodeClick={onNodeClick}
        columns="grid-cols-1 sm:grid-cols-3"
      />
    </div>
  );
}
