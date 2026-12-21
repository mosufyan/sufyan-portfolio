import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Activity,
  Boxes,
  CheckCircle2,
  ChevronRight,
  Cloud,
  Database,
  Eye,
  GitBranch,
  KeyRound,
  Layers,
  Lock,
  MessageSquare,
  MousePointerClick,
  Radar,
  Server,
  Shield,
  Sparkles,
  Workflow,
  Globe2,
  X,
  XCircle,
} from 'lucide-react';
import {
  ARCHITECTURE_INTEGRATIONS,
  INTEGRATION_CATEGORIES,
  findIntegrationByDiagramNode,
  findIntegrationById,
  type ArchitectureIntegration,
  type IntegrationCategory,
} from '../data/architectureIntegrations';
import { useTheme } from '../theme/ThemeProvider';
import { EASE_OUT_EXPO } from './MotionPrimitives';
import ArchitectureMap from './ArchitectureMap';
import {
  FLOW_CHART,
  OTP_SEQUENCE,
  CHAT_SEQUENCE,
  PTT_SEQUENCE,
  S2S_SEQUENCE,
  OWNER_ASSISTANT_SEQUENCE,
  ROLE_FIT_SEQUENCE,
  INSIGHTS_SEQUENCE,
  ARCADE_SEQUENCE,
  BACKUP_SEQUENCE,
} from '../data/architectureFlows';

import SecurityMermaidChart from './SecurityMermaidChart';

interface ControlStatus {
  turnstile: boolean;
  redis: boolean;
  adminWrites: boolean;
  mail: boolean;
  incidentMode: boolean;
  sentry: boolean;
  slackAlerts: boolean;
  sessionSecret: boolean;
  appCheck?: boolean;
  piiClientCreatesDenied?: boolean;
  cspReporting?: boolean;
  httpsIpIntel?: boolean;
  cloudflareEdge?: boolean;
  uaBlocklist?: boolean;
  honeypot?: boolean;
}

interface StatusPayload {
  ok: boolean;
  goldPathScore?: string;
  controls?: ControlStatus;
  metricsPath?: string;
}

interface SecurityArchitectureModalProps {
  open: boolean;
  onClose: () => void;
}

type HubTab = 'overview' | 'platform' | 'integrations' | 'security' | 'flows' | 'readiness';
type LayerId = 'edge' | 'application' | 'data' | 'observability';
type DiagramTab = 'system' | 'flow' | 'otp' | 'chat' | 'ptt' | 's2s' | 'ownerAssistant' | 'roleFit' | 'insights' | 'backup' | 'arcade';
type IntegrationFilter = 'all' | IntegrationCategory;

interface LayerDetail {
  id: LayerId;
  title: string;
  icon: typeof Shield;
  color: string;
  barColor: string;
  summary: string;
  design: string[];
  items: string[];
}

interface PlatformPillar {
  id: string;
  title: string;
  icon: typeof Boxes;
  accent: string;
  summary: string;
  bullets: string[];
}

const HUB_TABS: Array<{ id: HubTab; label: string; icon: typeof Shield }> = [
  { id: 'overview', label: 'Overview', icon: Sparkles },
  { id: 'platform', label: 'Platform', icon: Boxes },
  { id: 'integrations', label: 'Integrations', icon: Globe2 },
  { id: 'security', label: 'Security', icon: Shield },
  { id: 'flows', label: 'Flows', icon: Workflow },
  { id: 'readiness', label: 'Live status', icon: Activity },
];

const LAYERS: LayerDetail[] = [
  {
    id: 'edge',
    title: 'Edge',
    icon: Radar,
    color: 'from-sky-500/25 to-cyan-500/10',
    barColor: 'bg-sky-400',
    summary: 'Stop bots and scrapers before they reach Cloud Run.',
    design: [
      'Cloudflare terminates TLS and applies Bot Fight / Block AI Bots.',
      'Turnstile challenges prove a human before OTP or CV flows.',
      'Origin allowlist + Sec-Fetch-Site reject cross-site browser abuse.',
      'Expanded UA denylist blocks known agent frameworks on contact / CV / chat.',
      'Search and link-preview bots get a pre-rendered page; AI training crawlers are blocked in robots.txt and get no snapshot.',
    ],
    items: [
      'Cloudflare proxy / Bot Fight / Block AI Bots / Turnstile',
      'Origin allowlist + Sec-Fetch-Site checks',
      'AI-agent + headless UA blocking on contact / CV / chat',
      'Crawler snapshot for search / preview bots only',
    ],
  },
  {
    id: 'application',
    title: 'Application',
    icon: Lock,
    color: 'from-violet-500/25 to-fuchsia-500/10',
    barColor: 'bg-violet-400',
    summary: 'Request-time policy: CSP, OTP, fail-closed quotas, incident switches.',
    design: [
      'CSP + HSTS harden the browser; production builds ship without source maps.',
      'HMAC OTP + MX verification binds lead/chat identity to a mailbox.',
      'Redis-backed rate limits fail closed when Upstash is unreachable.',
      'Chat receipt headers keep tokens out of query strings and logs.',
      'Owner Assistant writes never apply until a Confirm tap — voice only proposes pending actions.',
      'Role-fit matcher: email code (owner can switch it off), owner switch, 8 checks per window per connection, Turnstile; the job description reaches the model only as quoted data and the reply is schema-validated.',
      'Insights beacon: JSON only, origin-checked, rate-limited, every field bounded and allow-listed.',
    ],
    items: [
      'CSP · HSTS · no production source maps',
      'HMAC OTP + MX verification for leads & chat',
      'Fail-closed Redis rate limits + shared chat quotas',
      'Chat receipt headers (no query-string tokens)',
      'Incident mode + per-feature visitor switches',
      'Owner Assistant: always-confirm writes · claim-before-apply pending store',
      'Role-fit + insights endpoints: email code for role fit · owner switch · rate limit · bounded input',
    ],
  },
  {
    id: 'data',
    title: 'Data',
    icon: Server,
    color: 'from-emerald-500/25 to-teal-500/10',
    barColor: 'bg-emerald-400',
    summary: 'Firestore deny-by-default; PII writes only via Admin SDK; CMS soft-delete safe.',
    design: [
      'Rules default-deny every collection; each path has an explicit schema.',
      'cv_downloads / contact_messages deny client creates — server Admin SDK only.',
      'Owner replies are admin-bound (no unbound mail relay).',
      'Announcement drafts stay private until published/scheduled.',
      'Portfolio CMS merges seed data with Firestore overrides; soft-deletes use portfolio_seed_hides + deleted==false public queries.',
      'Experience role payloads are schema-validated in rules; CMS writes emit cms_mutated audit events.',
      'Owner Assistant pending actions use Redis DEL (or memory) as a single-use claim gate, actor-bound.',
      'Backup & Restore is primary-owner only: every item is re-validated like a console edit, restore never deletes, and each restore is audited.',
    ],
    items: [
      'Firestore deny-by-default schemas',
      'Admin-bound owner replies (no unbound mail relay)',
      'Portfolio CMS + seed hides (no soft-delete body leak)',
      'Announcement visibility rules (drafts never public)',
      'Owner Assistant pending claim (Redis / memory)',
      'Validated backup / restore (never deletes)',
    ],
  },
  {
    id: 'observability',
    title: 'Observability',
    icon: Eye,
    color: 'from-amber-500/25 to-orange-500/10',
    barColor: 'bg-amber-400',
    summary: 'Trace every request; Prometheus scrape; owner console + Owner Assistant metrics.',
    design: [
      'X-Request-Id on every response + structured JSON logs (chat RAG / voice / CSP / owner_assistant_*).',
      'GET /api/metrics exposes Prometheus counters including owner_assistant_asks/confirms/cancels/voice/realtime; METRICS_TOKEN Bearer gate in production.',
      'Owner Console surfaces funnel, CRM triage, chat (text / PTT / S2S), CMS, Owner Assistant, and audit history.',
      'Sentry DSN + Slack urgent/warning webhooks on the gold path.',
      '/api/status exposes boolean gold-path readiness + observability snapshot — never secrets.',
      'STRICT_PROD_HARDENING makes /api/health and /api/uptime return 503 if gold path is incomplete.',
      'UptimeRobot probes GET /api/uptime; Mermaid SVGs are DOMPurify-sanitized before DOM insert.',
      'Real-user Core Web Vitals (LCP, INP, CLS, FCP, TTFB) by phone / desktop plus section time, scroll depth and skill-filter demand — durable counters, readable by the Owner Assistant.',
    ],
    items: [
      'X-Request-Id + structured JSON logs',
      'Prometheus GET /api/metrics (+ owner_assistant_* + token)',
      'Owner Console funnel / CRM / CMS / chat / Owner Assistant / audit',
      'Sentry + Slack + UptimeRobot /api/uptime',
      'Gold-path checklist + STRICT_PROD_HARDENING',
      'Real-user Web Vitals + engagement insights',
    ],
  },
];

const PLATFORM: PlatformPillar[] = [
  {
    id: 'client',
    title: 'Browser client',
    icon: Layers,
    accent: 'from-sky-500/30 to-cyan-500/10 border-sky-400/40',
    summary: 'React + Vite SPA with motion, PWA, CV Studio, and owner console.',
    bullets: [
      'Public portfolio, CV Studio, command palette, digital card',
      'Chat widget · dual voice (PTT + Live S2S) · live owner handoff',
      'Owner Console: CMS, funnel, triage, chat + Owner Assistant',
      'Role-fit matcher (hero + ⌘K) · 8 languages incl. RTL',
      'Engineering Arcade: 10 lazy-loaded tech mini-games, owner-picked',
      'Web Vitals + engagement beacon (sent on page hide)',
      'Owner Console: insights, Backup & Restore, expandable assistant',
    ],
  },
  {
    id: 'edge-api',
    title: 'Express API',
    icon: Cloud,
    accent: 'from-violet-500/30 to-fuchsia-500/10 border-violet-400/40',
    summary: 'Cloud Run origin with security middleware and feature APIs.',
    bullets: [
      'CSP · origin · Turnstile · honeypot · UA denylist',
      '/api/chat · /api/contact · /api/cv-* · /api/owner/* · /api/metrics',
      '/api/owner/assistant/* (ask · confirm · cancel · PTT · Live)',
      '/api/role-fit · /api/telemetry/insights · /api/owner/backup',
      'Crawler snapshot + JSON-LD + hreflang on the SPA shell',
      '/api/uptime · /api/health (STRICT_PROD_HARDENING aware)',
    ],
  },
  {
    id: 'persistence',
    title: 'Persistence',
    icon: Database,
    accent: 'from-emerald-500/30 to-teal-500/10 border-emerald-400/40',
    summary: 'Firestore + Redis with deny-by-default rules and CMS merge.',
    bullets: [
      'Firestore: leads, portfolio CMS, settings, audit, assistants flags',
      'Seed hides + deleted==false for public CMS reads',
      'Rules + indexes deploy on main via GitHub Actions (WIF)',
      'Durable telemetry: funnel, Web Vitals, engagement (Redis + Firestore)',
      'Upstash Redis: OTP, limits, policy, Owner Assistant pending TTL',
    ],
  },
  {
    id: 'ai',
    title: 'AI & messaging',
    icon: MessageSquare,
    accent: 'from-amber-500/30 to-orange-500/10 border-amber-400/40',
    summary: 'Visitor chat + Owner Assistant tool-calling (text / PTT / S2S).',
    bullets: [
      'Upstash Vector RAG + keyword hybrid fallback (visitors)',
      'Grok / Claude failover · Live S2S · Owner Assistant tools · Whisper · ElevenLabs',
      'Role-fit reports grounded in portfolio facts',
      'Owner writes always pending → UI Confirm (never spoken approve)',
      'Resend / SMTP for OTP and owner replies',
    ],
  },
];


const CONTROL_META: Array<{
  key: keyof ControlStatus;
  label: string;
  layer: LayerId;
  detail: string;
}> = [
  { key: 'turnstile', label: 'Turnstile', layer: 'edge', detail: 'Cloudflare Turnstile human challenge on OTP-gated flows.' },
  { key: 'cloudflareEdge', label: 'CF Edge', layer: 'edge', detail: 'Detected Cloudflare proxy headers at origin.' },
  { key: 'uaBlocklist', label: 'UA block', layer: 'edge', detail: 'Agent / headless user-agent denylist active.' },
  { key: 'honeypot', label: 'Honeypot', layer: 'edge', detail: 'Hidden form field traps scripted bots.' },
  { key: 'redis', label: 'Redis', layer: 'application', detail: 'Upstash Redis shared limits across Cloud Run replicas.' },
  { key: 'sessionSecret', label: 'Session', layer: 'application', detail: 'SESSION_SECRET configured for signed cookies.' },
  { key: 'mail', label: 'Mail', layer: 'application', detail: 'Transactional mail provider ready for OTP / replies.' },
  { key: 'incidentMode', label: 'Incident', layer: 'application', detail: 'Incident mode flag available (locks visitor features when on).' },
  { key: 'adminWrites', label: 'Admin SDK', layer: 'data', detail: 'Server Admin SDK path for PII writes enabled.' },
  { key: 'piiClientCreatesDenied', label: 'PII deny', layer: 'data', detail: 'Client creates denied on PII collections in rules.' },
  { key: 'appCheck', label: 'App Check', layer: 'data', detail: 'App Check site key present for attested clients.' },
  { key: 'sentry', label: 'Sentry', layer: 'observability', detail: 'Error telemetry DSN configured.' },
  { key: 'slackAlerts', label: 'Slack', layer: 'observability', detail: 'Urgent/warning Slack webhooks configured.' },
  { key: 'cspReporting', label: 'CSP report', layer: 'observability', detail: 'CSP violation reporting endpoint wired.' },
  { key: 'httpsIpIntel', label: 'IP intel', layer: 'observability', detail: 'HTTPS IP intelligence enrichment available.' },
];

function StatusPill({
  ok,
  label,
  onClick,
  active,
  isLight,
}: {
  ok: boolean;
  label: string;
  onClick?: () => void;
  active?: boolean;
  isLight: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[10px] font-mono uppercase tracking-wide transition-colors cursor-pointer ${
        active
          ? isLight
            ? 'border-sky-500 bg-sky-100 text-sky-800'
            : 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200'
          : ok
            ? isLight
              ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:border-emerald-400'
              : 'border-emerald-500/35 bg-emerald-950/40 text-emerald-300 hover:border-emerald-400/50'
            : isLight
              ? 'border-slate-200 bg-slate-100 text-slate-500 hover:border-slate-300'
              : 'border-slate-700 bg-slate-900/60 text-slate-400 hover:border-slate-500'
      }`}
    >
      {ok ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
      {label}
    </button>
  );
}

function mapDiagramNode(nodeId: string): LayerId | null {
  const id = nodeId.toLowerCase();
  if (
    id.includes('edge') ||
    id.includes('cloudflare') ||
    id.includes('turnstile') ||
    id === 'e' ||
    id === 'cf'
  ) {
    return 'edge';
  }
  if (
    id.includes('application') ||
    id.includes('express') ||
    id.includes('app') ||
    id.includes('api') ||
    id.includes('otp') ||
    id.includes('redis') ||
    id.includes('mail') ||
    id.includes('chat') ||
    id === 'a' ||
    id === 'r' ||
    id === 'm' ||
    id === 'w'
  ) {
    return 'application';
  }
  if (
    id.includes('data') ||
    id.includes('firestore') ||
    id.includes('vector') ||
    id.includes('persist') ||
    id === 'd' ||
    id === 'fs' ||
    id === 'vec'
  ) {
    return 'data';
  }
  if (
    id.includes('observ') ||
    id.includes('sentry') ||
    id.includes('slack') ||
    id.includes('owner') ||
    id === 'o' ||
    id === 'own'
  ) {
    return 'observability';
  }
  return null;
}

/** Map nodes that describe the app itself open the matching Platform pillar. */
const MAP_NODE_PILLAR: Record<string, string> = {
  visitor: 'client',
  owner: 'client',
  UI: 'client',
  chat: 'client',
  rolefit: 'client',
  arcade: 'client',
  'owner-console': 'client',
  assistant: 'client',
  confirm: 'client',
  otp: 'edge-api',
  'chat-api': 'ai',
  'rolefit-api': 'ai',
  insights: 'persistence',
  'owner-api': 'edge-api',
  'edge-guards': 'edge-api',
};

function integrationLiveStatus(
  integration: ArchitectureIntegration,
  controls: ControlStatus | undefined
): boolean | undefined {
  if (!integration.statusKey || !controls) return undefined;
  return Boolean(controls[integration.statusKey as keyof ControlStatus]);
}

export default function SecurityArchitectureModal({
  open,
  onClose,
}: SecurityArchitectureModalProps) {
  const shouldReduceMotion = useReducedMotion();
  const { isLight } = useTheme();
  const [status, setStatus] = useState<StatusPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [hubTab, setHubTab] = useState<HubTab>('overview');
  const [selectedLayer, setSelectedLayer] = useState<LayerId | null>('edge');
  const [selectedControl, setSelectedControl] = useState<string | null>(null);
  const [diagramTab, setDiagramTab] = useState<DiagramTab>('system');
  const [selectedPlatform, setSelectedPlatform] = useState(PLATFORM[0].id);
  const [selectedIntegrationId, setSelectedIntegrationId] = useState<string | null>(
    ARCHITECTURE_INTEGRATIONS[0]?.id ?? null
  );
  const [integrationFilter, setIntegrationFilter] = useState<IntegrationFilter>('all');

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    void fetch('/api/status')
      .then(async (res) => {
        if (!res.ok) throw new Error('status unavailable');
        return (await res.json()) as StatusPayload;
      })
      .then((payload) => {
        if (!cancelled) setStatus(payload);
      })
      .catch(() => {
        if (!cancelled) setStatus(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const controls = status?.controls;
  const activeLayer = LAYERS.find((l) => l.id === selectedLayer) || LAYERS[0];
  const activePlatform = PLATFORM.find((p) => p.id === selectedPlatform) || PLATFORM[0];

  const readinessBars = useMemo(() => {
    return CONTROL_META.map((meta) => {
      const ok = Boolean(controls?.[meta.key]);
      return { ...meta, ok };
    });
  }, [controls]);

  const readyCount = readinessBars.filter((b) => b.ok).length;
  const readyPct = readinessBars.length ? Math.round((readyCount / readinessBars.length) * 100) : 0;

  const layerStats = useMemo(() => {
    return LAYERS.map((layer) => {
      const items = readinessBars.filter((b) => b.layer === layer.id);
      const on = items.filter((b) => b.ok).length;
      const pct = items.length ? Math.round((on / items.length) * 100) : 0;
      return { layer, items, on, total: items.length, pct };
    });
  }, [readinessBars]);

  const shell = isLight
    ? 'border-slate-200 bg-white text-slate-900'
    : 'border-cyan-500/25 bg-[#070b14] text-slate-200';
  const panel = isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-[#0a101c]';
  const titleCls = isLight ? 'text-slate-900' : 'text-white';
  const mutedCls = isLight ? 'text-slate-500' : 'text-slate-400';
  const accentCls = isLight ? 'text-sky-700' : 'text-cyan-400';

  const activeChart =
    diagramTab === 'flow' || diagramTab === 'system'
      ? FLOW_CHART
        : diagramTab === 'otp'
          ? OTP_SEQUENCE
          : diagramTab === 'chat'
            ? CHAT_SEQUENCE
            : diagramTab === 'ptt'
              ? PTT_SEQUENCE
              : diagramTab === 's2s'
                ? S2S_SEQUENCE
                : diagramTab === 'roleFit'
                  ? ROLE_FIT_SEQUENCE
                  : diagramTab === 'insights'
                    ? INSIGHTS_SEQUENCE
                    : diagramTab === 'backup'
                      ? BACKUP_SEQUENCE
                      : diagramTab === 'arcade'
                        ? ARCADE_SEQUENCE
                        : OWNER_ASSISTANT_SEQUENCE;

  const filteredIntegrations = useMemo(() => {
    if (integrationFilter === 'all') return ARCHITECTURE_INTEGRATIONS;
    return ARCHITECTURE_INTEGRATIONS.filter((i) => i.category === integrationFilter);
  }, [integrationFilter]);

  const activeIntegration =
    findIntegrationById(selectedIntegrationId ?? '') ??
    filteredIntegrations[0] ??
    ARCHITECTURE_INTEGRATIONS[0];

  const selectFromDiagram = (nodeId: string) => {
    const pillar = MAP_NODE_PILLAR[nodeId];
    if (pillar) {
      setSelectedPlatform(pillar);
      setHubTab('platform');
      return;
    }
    const integration = findIntegrationByDiagramNode(nodeId);
    if (integration) {
      setSelectedIntegrationId(integration.id);
      setHubTab('integrations');
      return;
    }
    const layer = mapDiagramNode(nodeId);
    if (layer) {
      setSelectedLayer(layer);
      setSelectedControl(null);
      setHubTab('security');
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="site-overlay fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-0 sm:p-6 pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: shouldReduceMotion ? 0.01 : 0.2 }}
        >
          <button
            type="button"
            aria-label="Close portfolio architecture"
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={onClose}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="portfolio-arch-title"
            className={`modal-panel-h relative w-full max-w-5xl [--modal-lg-max:100dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border shadow-2xl ${shell}`}
            initial={shouldReduceMotion ? false : { y: 28, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={shouldReduceMotion ? undefined : { y: 16, opacity: 0 }}
            transition={{ duration: 0.35, ease: EASE_OUT_EXPO }}
          >
            <div
              className={`sticky top-0 z-10 border-b backdrop-blur ${
                isLight ? 'border-slate-200 bg-white/95' : 'border-slate-800/80 bg-[#070b14]/95'
              }`}
            >
              <div className="flex items-start justify-between gap-3 px-4 sm:px-5 pt-4 pb-3">
                <div className="min-w-0">
                  <p className={`text-[10px] font-mono uppercase tracking-[0.18em] ${accentCls}`}>
                    Interactive system map
                  </p>
                  <h2
                    id="portfolio-arch-title"
                    className={`font-display text-lg sm:text-xl font-bold tracking-tight ${titleCls}`}
                  >
                    Portfolio Architecture
                  </h2>
                  <p className={`mt-1 text-xs max-w-2xl ${mutedCls}`}>
                    Full stack — client, edge, API, data, AI, security, and live readiness. Click
                    cards and diagram nodes to explore. Booleans from{' '}
                    <code className={accentCls}>/api/status</code> — never secrets.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className={`shrink-0 rounded-lg border p-2 transition-colors ${
                    isLight
                      ? 'border-slate-300 text-slate-600 hover:bg-slate-100'
                      : 'border-slate-700 text-slate-300 hover:text-white hover:border-slate-500'
                  }`}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div
                className="flex items-center gap-1 overflow-x-auto px-4 sm:px-5 pb-3"
                role="tablist"
                aria-label="Architecture sections"
              >
                {HUB_TABS.map((tab) => {
                  const Icon = tab.icon;
                  const active = hubTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setHubTab(tab.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-mono transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        active
                          ? isLight
                            ? 'bg-sky-600 text-white font-semibold'
                            : 'bg-cyan-500 text-slate-950 font-semibold'
                          : isLight
                            ? 'text-slate-600 hover:bg-slate-100'
                            : 'text-slate-400 hover:bg-slate-800/70 hover:text-white'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="px-4 sm:px-5 py-5 space-y-6">
              {hubTab === 'overview' && (
                <>
                  <section className={`rounded-xl border p-4 space-y-3 ${panel}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className={`flex items-center gap-2 text-sm font-semibold ${titleCls}`}>
                        <GitBranch className={`h-4 w-4 ${accentCls}`} />
                        System overview
                      </div>
                      <div className={`inline-flex items-center gap-1 text-[10px] font-mono ${mutedCls}`}>
                        <MousePointerClick className="h-3 w-3" />
                        Click any box for details
                      </div>
                    </div>
                    <p className={`text-xs leading-relaxed ${mutedCls}`}>
                      Visitors, recruiters and search engines reach a React PWA through Cloudflare; Turnstile and an
                      Express origin on Cloud Run enforce CSP, OTP receipts and fail-closed Redis quotas. Recruiters can
                      paste a job description into the role-fit matcher, chat or talk to the portfolio, and every visit
                      reports real-user Web Vitals and engagement. The owner runs everything from the Owner Console and
                      an Owner Assistant whose writes always wait for a Confirm tap.
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        ['🌍', '8 languages'],
                        ['🛡️', 'Gold path 10/10'],
                        ['🎯', 'Role-fit matcher'],
                        ['📈', 'Real-user Web Vitals'],
                        ['💾', 'Backup & restore'],
                        ['🧪', 'E2E on phone · tablet · desktop'],
                      ].map(([emoji, label]) => (
                        <span
                          key={label}
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10.5px] font-mono ${
                            isLight ? 'border-slate-200 bg-white text-slate-700' : 'border-slate-700 bg-[#070b14] text-slate-300'
                          }`}
                        >
                          <span aria-hidden>{emoji}</span>
                          {label}
                        </span>
                      ))}
                    </div>
                    <ArchitectureMap onNodeClick={selectFromDiagram} />
                  </section>

                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                    {PLATFORM.map((pillar) => {
                      const Icon = pillar.icon;
                      return (
                        <button
                          key={pillar.id}
                          type="button"
                          onClick={() => {
                            setSelectedPlatform(pillar.id);
                            setHubTab('platform');
                          }}
                          className={`text-left rounded-xl border p-3 bg-gradient-to-br transition-all cursor-pointer hover:scale-[1.02] ${pillar.accent}`}
                        >
                          <Icon className={`h-4 w-4 mb-2 ${accentCls}`} />
                          <div className={`text-sm font-display font-semibold ${titleCls}`}>
                            {pillar.title}
                          </div>
                          <p className={`mt-1 text-[11px] leading-snug line-clamp-2 ${mutedCls}`}>
                            {pillar.summary}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  <div
                    className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
                      isLight ? 'border-sky-200 bg-sky-50/80' : 'border-cyan-500/25 bg-cyan-950/20'
                    }`}
                  >
                    <div>
                      <div className={`text-sm font-semibold ${titleCls}`}>Live gold-path readiness</div>
                      <p className={`text-[11px] ${mutedCls}`}>
                        {loading
                          ? 'Checking control plane…'
                          : `${readyCount}/${readinessBars.length} controls reporting ready`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setHubTab('readiness')}
                      className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-mono font-semibold cursor-pointer ${
                        isLight
                          ? 'bg-sky-600 text-white'
                          : 'bg-cyan-500 text-slate-950'
                      }`}
                    >
                      <span className="text-lg tabular-nums">{readyPct}%</span>
                      View chart
                    </button>
                  </div>
                </>
              )}

              {hubTab === 'platform' && (
                <section className={`rounded-xl border p-4 space-y-4 ${panel}`}>
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                    {PLATFORM.map((pillar) => {
                      const Icon = pillar.icon;
                      const active = selectedPlatform === pillar.id;
                      return (
                        <button
                          key={pillar.id}
                          type="button"
                          onClick={() => setSelectedPlatform(pillar.id)}
                          className={`text-left rounded-xl border p-3 bg-gradient-to-br transition-all cursor-pointer ${pillar.accent} ${
                            active
                              ? isLight
                                ? 'ring-2 ring-sky-400/50'
                                : 'ring-2 ring-cyan-500/40'
                              : ''
                          }`}
                        >
                          <Icon className={`h-4 w-4 mb-2 ${accentCls}`} />
                          <div className={`text-sm font-display font-semibold ${titleCls}`}>
                            {pillar.title}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={activePlatform.id}
                      initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={shouldReduceMotion ? undefined : { opacity: 0, y: -6 }}
                      transition={{ duration: 0.25, ease: EASE_OUT_EXPO }}
                      className={`rounded-xl border p-4 ${
                        isLight ? 'border-sky-200 bg-white' : 'border-slate-700 bg-[#070b14]'
                      }`}
                    >
                      <h3 className={`font-display font-semibold text-base ${titleCls}`}>
                        {activePlatform.title}
                      </h3>
                      <p className={`mt-1 text-xs ${mutedCls}`}>{activePlatform.summary}</p>
                      <ul className="mt-3 space-y-2">
                        {activePlatform.bullets.map((line) => (
                          <li key={line} className={`flex gap-2 text-[12px] leading-relaxed ${mutedCls}`}>
                            <ChevronRight className={`h-3.5 w-3.5 mt-0.5 shrink-0 ${accentCls}`} />
                            <span>{line}</span>
                          </li>
                        ))}
                      </ul>
                    </motion.div>
                  </AnimatePresence>
                </section>
              )}

              {hubTab === 'integrations' && (
                <section className={`rounded-xl border p-4 space-y-4 ${panel}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className={`flex items-center gap-2 text-sm font-semibold ${titleCls}`}>
                      <Globe2 className={`h-4 w-4 ${accentCls}`} />
                      External integrations
                    </div>
                    <span className={`text-[10px] font-mono ${mutedCls}`}>
                      {filteredIntegrations.length} services · purpose & security posture only
                    </span>
                  </div>

                  <div
                    className="flex gap-1.5 overflow-x-auto pb-1"
                    role="tablist"
                    aria-label="Integration categories"
                  >
                    <button
                      type="button"
                      onClick={() => setIntegrationFilter('all')}
                      className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-[11px] font-mono cursor-pointer transition-colors ${
                        integrationFilter === 'all'
                          ? isLight
                            ? 'border-sky-500 bg-sky-100 text-sky-900'
                            : 'border-cyan-500/50 bg-cyan-950/40 text-cyan-200'
                          : isLight
                            ? 'border-slate-200 text-slate-600 hover:bg-slate-100'
                            : 'border-slate-700 text-slate-400 hover:border-slate-500'
                      }`}
                    >
                      All
                    </button>
                    {(Object.keys(INTEGRATION_CATEGORIES) as IntegrationCategory[]).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setIntegrationFilter(cat)}
                        className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-[11px] font-mono cursor-pointer transition-colors whitespace-nowrap ${
                          integrationFilter === cat
                            ? isLight
                              ? 'border-sky-500 bg-sky-100 text-sky-900'
                              : 'border-cyan-500/50 bg-cyan-950/40 text-cyan-200'
                            : isLight
                              ? 'border-slate-200 text-slate-600 hover:bg-slate-100'
                              : 'border-slate-700 text-slate-400 hover:border-slate-500'
                        }`}
                      >
                        {INTEGRATION_CATEGORIES[cat]}
                      </button>
                    ))}
                  </div>

                  <div className="grid lg:grid-cols-5 gap-3 min-h-0">
                    <ul
                      className={`lg:col-span-2 space-y-1 max-h-[min(52vh,28rem)] overflow-y-auto rounded-xl border p-1 ${
                        isLight ? 'border-slate-200 bg-white' : 'border-slate-700 bg-[#070b14]'
                      }`}
                    >
                      {filteredIntegrations.map((integration) => {
                        const active = activeIntegration?.id === integration.id;
                        const live = integrationLiveStatus(integration, controls);
                        return (
                          <li key={integration.id}>
                            <button
                              type="button"
                              onClick={() => setSelectedIntegrationId(integration.id)}
                              className={`w-full text-left rounded-lg border px-3 py-2.5 transition-colors cursor-pointer ${
                                active
                                  ? isLight
                                    ? 'border-sky-400 bg-sky-50'
                                    : 'border-cyan-500/40 bg-cyan-950/25'
                                  : isLight
                                    ? 'border-transparent hover:bg-slate-50'
                                    : 'border-transparent hover:bg-slate-800/50'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <span className={`text-sm font-semibold ${titleCls}`}>{integration.name}</span>
                                {live !== undefined && (
                                  <span
                                    className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-mono uppercase ${
                                      live
                                        ? isLight
                                          ? 'bg-emerald-100 text-emerald-800'
                                          : 'bg-emerald-950/50 text-emerald-300'
                                        : isLight
                                          ? 'bg-slate-100 text-slate-500'
                                          : 'bg-slate-800 text-slate-400'
                                    }`}
                                  >
                                    {live ? 'ready' : 'off'}
                                  </span>
                                )}
                              </div>
                              <p className={`mt-0.5 text-[10px] font-mono uppercase tracking-wide ${mutedCls}`}>
                                {INTEGRATION_CATEGORIES[integration.category]}
                              </p>
                              <p className={`mt-1 text-[11px] leading-snug line-clamp-2 ${mutedCls}`}>
                                {integration.usedFor}
                              </p>
                            </button>
                          </li>
                        );
                      })}
                    </ul>

                    {activeIntegration && (
                      <div
                        className={`lg:col-span-3 rounded-xl border p-4 space-y-3 ${
                          isLight ? 'border-sky-200 bg-white' : 'border-slate-700 bg-[#070b14]'
                        }`}
                      >
                        <div>
                          <h3 className={`font-display text-base font-semibold ${titleCls}`}>
                            {activeIntegration.name}
                          </h3>
                          <p className={`mt-0.5 text-[10px] font-mono uppercase ${mutedCls}`}>
                            {INTEGRATION_CATEGORIES[activeIntegration.category]}
                          </p>
                        </div>
                        <div>
                          <p className={`text-[10px] font-mono uppercase tracking-wide ${accentCls}`}>Purpose</p>
                          <p className={`mt-1 text-xs leading-relaxed ${mutedCls}`}>{activeIntegration.usedFor}</p>
                        </div>
                        <div>
                          <p className={`text-[10px] font-mono uppercase tracking-wide ${accentCls}`}>
                            Security role
                          </p>
                          <p className={`mt-1 text-xs leading-relaxed ${mutedCls}`}>{activeIntegration.securesHow}</p>
                        </div>
                        {activeIntegration.statusKey && (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`text-[10px] font-mono uppercase ${mutedCls}`}>Live status</span>
                            <StatusPill
                              ok={Boolean(integrationLiveStatus(activeIntegration, controls))}
                              label={activeIntegration.statusKey}
                              isLight={isLight}
                            />
                          </div>
                        )}
                        <div className="flex flex-wrap gap-2 pt-1">
                          {activeIntegration.layer && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedLayer(activeIntegration.layer!);
                                setSelectedControl(null);
                                setHubTab('security');
                              }}
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-[11px] font-mono cursor-pointer ${
                                isLight
                                  ? 'border-slate-300 hover:bg-slate-100'
                                  : 'border-slate-600 hover:border-cyan-500/40'
                              }`}
                            >
                              <Shield className="h-3.5 w-3.5" />
                              View security layer
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setHubTab('overview')}
                            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-[11px] font-mono font-semibold cursor-pointer ${
                              isLight ? 'bg-sky-600 text-white' : 'bg-cyan-500 text-slate-950'
                            }`}
                          >
                            <GitBranch className="h-3.5 w-3.5" />
                            Show on diagram
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </section>
              )}

              {hubTab === 'security' && (
                <section className={`rounded-xl border p-4 space-y-3 ${panel}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className={`flex items-center gap-2 text-sm font-semibold ${titleCls}`}>
                      <Shield className={`h-4 w-4 ${accentCls}`} />
                      Defense-in-depth layers
                    </div>
                    <div className={`inline-flex items-center gap-1 text-[10px] font-mono ${mutedCls}`}>
                      <MousePointerClick className="h-3 w-3" />
                      Click a stage
                    </div>
                  </div>
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                    {LAYERS.map((layer, index) => {
                      const Icon = layer.icon;
                      const active = selectedLayer === layer.id;
                      return (
                        <button
                          key={layer.id}
                          type="button"
                          onClick={() => {
                            setSelectedLayer(layer.id);
                            setSelectedControl(null);
                          }}
                          className={`text-left rounded-xl border p-3 transition-all cursor-pointer bg-gradient-to-br ${layer.color} ${
                            active
                              ? isLight
                                ? 'border-sky-500 ring-2 ring-sky-400/40'
                                : 'border-cyan-400/70 ring-2 ring-cyan-500/30'
                              : isLight
                                ? 'border-slate-200 hover:border-sky-300'
                                : 'border-slate-700 hover:border-cyan-500/40'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <span className={`text-[10px] font-mono ${mutedCls}`}>0{index + 1}</span>
                            <Icon className={`h-4 w-4 ${accentCls}`} />
                          </div>
                          <div className={`text-sm font-display font-semibold ${titleCls}`}>
                            {layer.title}
                          </div>
                          <p className={`mt-1 text-[11px] leading-snug line-clamp-2 ${mutedCls}`}>
                            {layer.summary}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  <AnimatePresence mode="wait">
                    <motion.div
                      key={activeLayer.id}
                      initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={shouldReduceMotion ? undefined : { opacity: 0, y: -6 }}
                      transition={{ duration: 0.25, ease: EASE_OUT_EXPO }}
                      className={`rounded-xl border p-4 ${
                        isLight ? 'border-sky-200 bg-sky-50/80' : 'border-cyan-500/25 bg-cyan-950/20'
                      }`}
                    >
                      <div className="flex items-center gap-2 mb-2">
                        <ChevronRight className={`h-4 w-4 ${accentCls}`} />
                        <h3 className={`font-display font-semibold text-sm ${titleCls}`}>
                          How {activeLayer.title} is designed
                        </h3>
                      </div>
                      <ul className="space-y-2">
                        {activeLayer.design.map((line) => (
                          <li key={line} className={`flex gap-2 text-[12px] leading-relaxed ${mutedCls}`}>
                            <KeyRound className={`h-3.5 w-3.5 mt-0.5 shrink-0 ${accentCls}`} />
                            <span>{line}</span>
                          </li>
                        ))}
                      </ul>
                      <ul className="mt-3 flex flex-wrap gap-1.5">
                        {activeLayer.items.map((item) => (
                          <li
                            key={item}
                            className={`rounded-md border px-2 py-1 text-[10px] font-mono ${
                              isLight
                                ? 'border-slate-200 bg-white text-slate-600'
                                : 'border-slate-700 bg-[#070b14] text-slate-300'
                            }`}
                          >
                            {item}
                          </li>
                        ))}
                      </ul>
                    </motion.div>
                  </AnimatePresence>
                </section>
              )}

              {hubTab === 'flows' && (
                <section className={`rounded-xl border p-4 space-y-3 ${panel}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className={`flex items-center gap-2 text-sm font-semibold ${titleCls}`}>
                      <Activity className={`h-4 w-4 ${accentCls}`} />
                      Interactive diagrams
                    </div>
                    <div
                      className={`flex rounded-lg border p-0.5 overflow-x-auto ${
                        isLight ? 'border-slate-200' : 'border-slate-700'
                      }`}
                    >
                      {(
                        [
                          { id: 'system' as const, label: 'Full stack' },
                          { id: 'flow' as const, label: 'Security flow' },
                          { id: 'otp' as const, label: 'OTP sequence' },
                          { id: 'chat' as const, label: 'Chat / RAG' },
                          { id: 'ptt' as const, label: 'PTT' },
                          { id: 's2s' as const, label: 'Live S2S' },
                          { id: 'ownerAssistant' as const, label: 'Owner Assistant' },
                          { id: 'roleFit' as const, label: '🎯 Role fit' },
                          { id: 'insights' as const, label: '📈 Insights' },
                          { id: 'backup' as const, label: '💾 Backup' },
                          { id: 'arcade' as const, label: '🕹️ Arcade' },
                        ]
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setDiagramTab(tab.id)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-mono transition-colors cursor-pointer whitespace-nowrap ${
                            diagramTab === tab.id
                              ? isLight
                                ? 'bg-sky-600 text-white'
                                : 'bg-cyan-500 text-slate-950'
                              : mutedCls
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  {diagramTab === 'system' ? (
                    <ArchitectureMap onNodeClick={selectFromDiagram} />
                  ) : (
                    <SecurityMermaidChart
                      chart={activeChart}
                      onNodeClick={selectFromDiagram}
                      minWidth={diagramTab === 'flow' ? 560 : 720}
                    />
                  )}
                  <p className={`text-[10px] font-mono ${mutedCls}`}>
                    Tip: click diagram nodes for Integrations detail when mapped; otherwise jump to the
                    matching security layer.
                  </p>
                </section>
              )}

              {hubTab === 'readiness' && (
                <section className={`rounded-xl border p-4 space-y-4 ${panel}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className={`flex items-center gap-2 text-sm font-semibold ${titleCls}`}>
                      <Activity className={`h-4 w-4 ${accentCls}`} />
                      Live readiness by layer
                    </div>
                    <span className={`text-[10px] font-mono ${mutedCls}`}>
                      {loading ? 'checking…' : `${readyCount}/${readinessBars.length} ready · ${readyPct}%`}
                    </span>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-4 items-stretch">
                    <div
                      className={`relative mx-auto sm:mx-0 shrink-0 w-36 h-36 rounded-full border-8 flex items-center justify-center ${
                        isLight ? 'border-slate-200' : 'border-slate-800'
                      }`}
                      style={{
                        background: `conic-gradient(${
                          isLight ? '#0284c7' : '#22d3ee'
                        } ${readyPct * 3.6}deg, ${isLight ? '#e2e8f0' : '#1e293b'} 0)`,
                      }}
                    >
                      <div
                        className={`absolute inset-2 rounded-full flex flex-col items-center justify-center ${
                          isLight ? 'bg-white' : 'bg-[#0a101c]'
                        }`}
                      >
                        <span className={`text-2xl font-display font-bold tabular-nums ${titleCls}`}>
                          {readyPct}%
                        </span>
                        <span className={`text-[10px] font-mono ${mutedCls}`}>gold path</span>
                      </div>
                    </div>

                    <div className="flex-1 grid grid-cols-2 lg:grid-cols-4 gap-3 min-w-0">
                      {layerStats.map(({ layer, items, on, total, pct }) => {
                        const Icon = layer.icon;
                        const active = selectedLayer === layer.id;
                        return (
                          <button
                            key={layer.id}
                            type="button"
                            onClick={() => {
                              setSelectedLayer(layer.id);
                              setSelectedControl(null);
                            }}
                            className={`text-left rounded-xl border p-3 bg-gradient-to-br transition-all cursor-pointer ${layer.color} ${
                              active
                                ? isLight
                                  ? 'border-sky-500 ring-2 ring-sky-400/40'
                                  : 'border-cyan-400/60 ring-2 ring-cyan-500/30'
                                : isLight
                                  ? 'border-slate-200'
                                  : 'border-slate-700'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1 mb-3">
                              <Icon className={`h-4 w-4 ${accentCls}`} />
                              <span className={`text-[10px] font-mono tabular-nums ${mutedCls}`}>
                                {on}/{total}
                              </span>
                            </div>
                            <div className={`text-xs font-semibold ${titleCls}`}>{layer.title}</div>
                            <div
                              className={`mt-3 h-24 flex items-end rounded-lg px-2 pb-2 pt-1 ${
                                isLight ? 'bg-white/70' : 'bg-black/25'
                              }`}
                            >
                              <motion.div
                                className={`w-full rounded-md ${layer.barColor}`}
                                initial={{ height: 0 }}
                                animate={{ height: `${Math.max(pct, 8)}%` }}
                                transition={{
                                  duration: shouldReduceMotion ? 0 : 0.55,
                                  ease: EASE_OUT_EXPO,
                                }}
                              />
                            </div>
                            <div className={`mt-2 text-[10px] font-mono tabular-nums ${accentCls}`}>
                              {pct}%
                            </div>
                            <div className="mt-2 flex flex-wrap gap-1">
                              {items.map((item) => (
                                <span
                                  key={item.key}
                                  title={item.label}
                                  className={`h-2 w-2 rounded-full ${
                                    item.ok
                                      ? layer.barColor
                                      : isLight
                                        ? 'bg-slate-300'
                                        : 'bg-slate-600'
                                  }`}
                                />
                              ))}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {selectedLayer && (
                    <div
                      className={`rounded-xl border p-3 ${
                        isLight ? 'border-slate-200 bg-white' : 'border-slate-700 bg-[#070b14]'
                      }`}
                    >
                      <div className={`text-xs font-semibold mb-2 ${titleCls}`}>
                        {activeLayer.title} controls — click for detail
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {readinessBars
                          .filter((b) => b.layer === selectedLayer)
                          .map((bar) => (
                            <StatusPill
                              key={bar.key}
                              ok={bar.ok}
                              label={bar.label}
                              isLight={isLight}
                              active={selectedControl === bar.key}
                              onClick={() => {
                                setSelectedControl(bar.key);
                                setSelectedLayer(bar.layer);
                              }}
                            />
                          ))}
                      </div>
                      {selectedControl && (
                        <p className={`mt-2 text-[11px] leading-relaxed ${mutedCls}`}>
                          {CONTROL_META.find((m) => m.key === selectedControl)?.detail}
                        </p>
                      )}
                    </div>
                  )}
                </section>
              )}

              <p
                className={`text-[11px] leading-relaxed border-t pt-4 ${mutedCls} ${
                  isLight ? 'border-slate-200' : 'border-slate-800'
                }`}
              >
                Honest note: no public site is “100% secure.” This map shows defense-in-depth across
                the full portfolio stack and live readiness
                {status?.metricsPath ? (
                  <>
                    {' '}
                    · scrape{' '}
                    <a
                      className={`${accentCls} hover:underline underline-offset-2`}
                      href={status.metricsPath}
                    >
                      {status.metricsPath}
                    </a>
                  </>
                ) : null}
                . Responsible disclosure:{' '}
                <a
                  className={`${accentCls} hover:underline underline-offset-2`}
                  href="mailto:sufyan.net@gmail.com"
                >
                  sufyan.net@gmail.com
                </a>
                {' · '}
                <a
                  className={`${accentCls} hover:underline underline-offset-2`}
                  href="/.well-known/security.txt"
                >
                  security.txt
                </a>
              </p>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
