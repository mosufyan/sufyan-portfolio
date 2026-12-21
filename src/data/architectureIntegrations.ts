export type IntegrationCategory =
  | 'edge'
  | 'compute'
  | 'data'
  | 'ai'
  | 'messaging'
  | 'observability'
  | 'delivery';

export type ArchitectureLayerId = 'edge' | 'application' | 'data' | 'observability';

export interface ArchitectureIntegration {
  id: string;
  name: string;
  category: IntegrationCategory;
  usedFor: string;
  securesHow: string;
  diagramNodes: string[];
  statusKey?: string;
  layer?: ArchitectureLayerId;
}

export const INTEGRATION_CATEGORIES: Record<IntegrationCategory, string> = {
  edge: 'Edge',
  compute: 'Compute',
  data: 'Data',
  ai: 'AI & voice',
  messaging: 'Messaging',
  observability: 'Observability',
  delivery: 'Delivery',
};

export const ARCHITECTURE_INTEGRATIONS: ArchitectureIntegration[] = [
  {
    id: 'cloudflare',
    name: 'Cloudflare',
    category: 'edge',
    usedFor: 'TLS termination, Bot Fight, and Block AI Bots in front of Cloud Run.',
    securesHow: 'Proxy headers and bot scores at the edge; origin allowlist rejects traffic that bypasses Cloudflare.',
    diagramNodes: ['CF'],
    statusKey: 'cloudflareEdge',
    layer: 'edge',
  },
  {
    id: 'turnstile',
    name: 'Cloudflare Turnstile',
    category: 'edge',
    usedFor: 'Human challenge on OTP, CV download, chat, and architecture access gates.',
    securesHow: 'Server-side siteverify with fail-closed checks before OTP issuance or gated surface unlock.',
    diagramNodes: ['Turnstile', 'CF'],
    statusKey: 'turnstile',
    layer: 'edge',
  },
  {
    id: 'cloud-run',
    name: 'Google Cloud Run',
    category: 'compute',
    usedFor: 'Hosts the Express origin serving the SPA, APIs, and owner tooling.',
    securesHow: 'Managed HTTPS, least-privilege service account, and no shell on the request path.',
    diagramNodes: ['CloudRun', 'API'],
    layer: 'application',
  },
  {
    id: 'firebase-auth',
    name: 'Firebase Auth',
    category: 'data',
    usedFor: 'Owner Google Sign-In for the console, CMS, and governance surfaces.',
    securesHow: 'Google OAuth only; owner routes require verified ID tokens, not visitor OTP receipts.',
    diagramNodes: ['Auth'],
    layer: 'data',
  },
  {
    id: 'firestore',
    name: 'Cloud Firestore',
    category: 'data',
    usedFor: 'Leads, portfolio CMS, announcements, settings, and audit metadata.',
    securesHow: 'Rules deny client PII creates; sensitive writes use Admin SDK with schema validation.',
    diagramNodes: ['FS'],
    statusKey: 'adminWrites',
    layer: 'data',
  },
  {
    id: 'app-check',
    name: 'Firebase App Check',
    category: 'data',
    usedFor: 'Attested client tokens when App Check is enabled on Firebase surfaces.',
    securesHow: 'Rejects unattested SDK traffic when enforcement is on; site key only in public config.',
    diagramNodes: ['AppCheck'],
    statusKey: 'appCheck',
    layer: 'data',
  },
  {
    id: 'upstash-redis',
    name: 'Upstash Redis',
    category: 'data',
    usedFor:
      'OTP challenges, rate limits, PTT/S2S quotas, shared policy, and Owner Assistant pending-action TTL/claim.',
    securesHow:
      'Fail-closed counters and incident switches; Owner Assistant confirms use Redis DEL as a single-use gate; secrets stay server-side.',
    diagramNodes: ['Redis'],
    statusKey: 'redis',
    layer: 'application',
  },
  {
    id: 'upstash-vector',
    name: 'Upstash Vector',
    category: 'data',
    usedFor: 'RAG chunk retrieval for grounded portfolio chat and voice follow-ups.',
    securesHow: 'Query path runs server-side after OTP/receipt; no direct visitor access to index credentials.',
    diagramNodes: ['Vec'],
    layer: 'data',
  },
  {
    id: 'grok',
    name: 'Grok (xAI)',
    category: 'ai',
    usedFor:
      'Visitor chat enrichment, Live S2S, and Owner Assistant tool-calling (CMS/settings/ops) with always-confirm writes.',
    securesHow:
      'API keys on server only; Live S2S uses CSP-allowlisted wss://api.x.ai; Owner Assistant writes stay pending until UI Confirm.',
    diagramNodes: ['Grok'],
    layer: 'application',
  },
  {
    id: 'claude',
    name: 'Claude (Anthropic)',
    category: 'ai',
    usedFor:
      'Automatic failover for written replies: takes over visitor chat and Owner Assistant when Grok is unavailable, and the reverse.',
    securesHow:
      'API key on server only; owner-only provider settings; daily cap on backup visitor answers; Owner Assistant writes still need UI Confirm.',
    diagramNodes: ['Grok'],
    layer: 'application',
  },
  {
    id: 'whisper',
    name: 'Groq Whisper',
    category: 'ai',
    usedFor: 'Push-to-talk speech-to-text before RAG and optional Grok enrich.',
    securesHow: 'Audio posted to Express only; no raw audio persisted—captions and metadata in owner chat.',
    diagramNodes: ['Whisper'],
    layer: 'application',
  },
  {
    id: 'elevenlabs',
    name: 'ElevenLabs',
    category: 'ai',
    usedFor: 'TTS playback for PTT replies and optional chat voice output.',
    securesHow: 'Synthesis invoked server-side after quota checks; playback URLs are short-lived where applicable.',
    diagramNodes: ['EL'],
    layer: 'application',
  },
  {
    id: 'resend',
    name: 'Resend / SMTP',
    category: 'messaging',
    usedFor: 'HMAC OTP delivery, contact notifications, and owner reply mail.',
    securesHow: 'Provider credentials in env/KMS; MX verification and rate limits before send.',
    diagramNodes: ['Mail'],
    statusKey: 'mail',
    layer: 'application',
  },
  {
    id: 'github-actions',
    name: 'GitHub Actions',
    category: 'delivery',
    usedFor: 'CI, WIF deploy to Cloud Run, and Firestore rules test gates.',
    securesHow: 'OIDC workload identity to GCP—no long-lived deploy keys in the repository.',
    diagramNodes: ['GHA'],
  },
  {
    id: 'web-vitals',
    name: 'Web Vitals (real users)',
    category: 'observability',
    usedFor:
      'Google `web-vitals` measures LCP, INP, CLS, FCP and TTFB in real visits; the beacon also reports section time, scroll depth and skill-filter use.',
    securesHow:
      'No personal data: counters only. The endpoint is origin-checked and rate-limited, and every field is bounded and allow-listed before it is counted.',
    diagramNodes: ['Vitals'],
    layer: 'observability',
  },
  {
    id: 'search-crawlers',
    name: 'Search engines & link previews',
    category: 'edge',
    usedFor:
      'Googlebot, Bing, LinkedIn, Slack and similar bots receive a pre-rendered page, Person + credentials JSON-LD, and hreflang links for all 8 languages.',
    securesHow:
      'Only known search and preview user agents get the snapshot; AI training crawlers are blocked in robots.txt; JSON-LD is escaped so data cannot break out of the script tag.',
    diagramNodes: ['Crawlers'],
    layer: 'edge',
  },
  {
    id: 'sentry',
    name: 'Sentry',
    category: 'observability',
    usedFor: 'Client and server error telemetry for production incidents.',
    securesHow: 'DSN is public-safe; PII scrubbing and no secrets in breadcrumb payloads.',
    diagramNodes: ['Sentry'],
    statusKey: 'sentry',
    layer: 'observability',
  },
  {
    id: 'slack',
    name: 'Slack webhooks',
    category: 'observability',
    usedFor: 'Urgent and warning alerts routed to the owner channel.',
    securesHow: 'Webhook URLs stored as secrets; messages are operational summaries only.',
    diagramNodes: ['Slack'],
    statusKey: 'slackAlerts',
    layer: 'observability',
  },
  {
    id: 'uptime-robot',
    name: 'UptimeRobot',
    category: 'observability',
    usedFor: 'External probes against `/api/uptime` for availability checks.',
    securesHow: 'Dedicated lightweight endpoint with no sensitive data in the response body.',
    diagramNodes: ['Uptime'],
    layer: 'observability',
  },
  {
    id: 'prometheus',
    name: 'Prometheus metrics',
    category: 'observability',
    usedFor:
      'Scrapes `/api/metrics` for request, quota, dependency, and Owner Assistant ask/confirm/cancel/voice counters.',
    securesHow:
      'Counters only (including `owner_assistant_*`); METRICS_TOKEN Bearer gate in production—no env values in exposition.',
    diagramNodes: ['Metrics'],
    layer: 'observability',
  },
];

export function findIntegrationByDiagramNode(nodeId: string): ArchitectureIntegration | undefined {
  const needle = nodeId.trim().toLowerCase();
  if (!needle) return undefined;
  return ARCHITECTURE_INTEGRATIONS.find((integration) =>
    integration.diagramNodes.some((node) => node.toLowerCase() === needle)
  );
}

export function findIntegrationById(id: string): ArchitectureIntegration | undefined {
  return ARCHITECTURE_INTEGRATIONS.find((integration) => integration.id === id);
}