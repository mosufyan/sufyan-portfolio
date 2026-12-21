/**
 * Published Portfolio Architecture facts shared by visitor chat RAG and Owner Assistant.
 * Source of truth for integration catalog: architectureIntegrations.ts.
 */
import {
  ARCHITECTURE_INTEGRATIONS,
  INTEGRATION_CATEGORIES,
  type ArchitectureIntegration,
} from './architectureIntegrations';
import { arcadeKnowledgeChunks } from '../arcade/knowledge';

export interface ArchitectureKnowledgeChunk {
  id: string;
  topic: string;
  text: string;
  keywords: string[];
}

const OVERVIEW_TEXT = [
  'Portfolio Architecture (open #architecture / #security on mohammedsufyan.com) is the published map of this site’s production stack.',
  'Layers: Edge (Cloudflare TLS/bots, Turnstile), Application (Cloud Run Express SPA/API, Owner Console, chat/voice), Data (Firestore deny-by-default, Upstash Redis quotas/OTP/pending, Upstash Vector RAG), Observability (request IDs, Prometheus /api/metrics, Sentry, Slack alerts, UptimeRobot).',
  'Visitor chat uses keyword + Vector RAG over published portfolio facts, optional AI enrich (Grok or Claude, with automatic failover), PTT (Whisper STT + optional TTS), and Live S2S (Grok realtime on wss://api.x.ai).',
  'Owner Assistant is a separate tool-calling agent for Owner Console ops; writes always create a pending Confirm card and never auto-apply from voice.',
  'Role-fit matcher ("Does he fit your role?"): a recruiter pastes a job description and gets evidence per requirement (Matches / Related / Not shown) grounded in published portfolio facts, with an optional validated AI report; it is behind an email code (OTP) that the owner can switch off, because every check runs live AI in the visitor’s language; it is also rate-limited, Turnstile-protected, owner-switchable, and nothing pasted is stored.',
  'Engineering Arcade: sixteen optional tech mini-games (Packet Runner, Firewall Defender, Techle, Terminal CTF, On-Call Hero, Container Tetris, Phish or Legit?, Pipeline Snake, Code Typer, Scale It!, Trace Hunt, Query Lab, Least Privilege, Regex Relay, Merge Conflict, Recall or Reject) that the owner switches on and picks in Site Controls; each game is lazy-loaded, works on phone, tablet, desktop and large screens in light and dark themes with cyan or amber accents, keeps personal bests only in the visitor’s browser, and reports anonymous per-game players, plays and a capped top score to Owner Insights. How to play, including touch and keyboard controls, is published for each game.',
  'Real-user insights: each visit reports Core Web Vitals (LCP, INP, CLS, FCP, TTFB) by phone or desktop, time per section, scroll depth and skill-filter use as anonymous counters shown in the Owner Console and to the Owner Assistant.',
  'Search: search engines and link-preview bots receive a pre-rendered page with Person and credentials structured data (JSON-LD) and hreflang links for all 8 site languages; AI training crawlers are blocked.',
  'Owner Backup & Restore exports Site Controls, CMS content, hidden items and access rules as JSON; restore previews every change, validates each item, never deletes, and is audited.',
  'Deploy path: GitHub Actions with Workload Identity Federation builds and deploys Cloud Run; Firestore rules/indexes deploy on main.',
  'Do not invent unlisted vendors, secrets, or private infrastructure details — only these published map facts.',
].join(' ');

const PLATFORM_TEXT = [
  'Browser client: React + Vite SPA, PWA in 8 languages, CV Studio, chat widget (text / PTT / Live S2S), role-fit matcher, Engineering Arcade (lazy-loaded mini-games), Web Vitals beacon, Owner Console (insights, Backup & Restore), Portfolio Architecture hub.',
  'Express API on Cloud Run: CSP, origin allowlist, Turnstile, honeypot; routes for chat, contact, CV, role fit, telemetry insights, owner APIs (CMS, assistant, backup), metrics, uptime/health; crawler snapshot + JSON-LD on the SPA shell.',
  'Persistence: Firestore for leads/CMS/settings/audit; Redis for OTP, limits, policy, Owner Assistant pending TTL/claim.',
  'AI & messaging: Upstash Vector RAG, Grok (enrich + Live S2S + Owner Assistant tools), Claude (failover for written replies), Whisper STT, ElevenLabs TTS, Resend/SMTP for OTP and owner replies.',
].join(' ');

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9+#.\-\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1)
    .slice(0, 48);
}

function integrationText(row: ArchitectureIntegration): string {
  const category = INTEGRATION_CATEGORIES[row.category];
  return [
    `${row.name} (${category}${row.layer ? `, ${row.layer} layer` : ''}).`,
    `Used for: ${row.usedFor}`,
    `Secures how: ${row.securesHow}`,
  ].join(' ');
}

/** Compact overview for Owner Assistant tool responses. */
export function getArchitectureOverviewPayload(): {
  overview: string;
  platform: string;
  integrations: Array<{
    id: string;
    name: string;
    category: string;
    usedFor: string;
    securesHow: string;
  }>;
  hub: string;
} {
  return {
    overview: OVERVIEW_TEXT,
    platform: PLATFORM_TEXT,
    integrations: ARCHITECTURE_INTEGRATIONS.map((row) => ({
      id: row.id,
      name: row.name,
      category: INTEGRATION_CATEGORIES[row.category],
      usedFor: row.usedFor,
      securesHow: row.securesHow,
    })),
    hub: 'Visitors open #architecture / #security on the portfolio for the interactive map.',
  };
}

/** Knowledge chunks for visitor chat RAG / Vector sync. */
export function listArchitectureKnowledgeChunks(): ArchitectureKnowledgeChunk[] {
  const chunks: ArchitectureKnowledgeChunk[] = [
    {
      id: 'arch-overview',
      topic: 'Portfolio Architecture overview',
      text: OVERVIEW_TEXT,
      keywords: tokenize(
        'architecture portfolio architecture tech stack infrastructure cloud run cloudflare firestore redis vector grok whisper elevenlabs security map #architecture #security how chat works how voice works s2s ptt owner assistant role fit job description web vitals seo backup'
      ),
    },
    {
      id: 'arch-platform',
      topic: 'Portfolio Architecture platform pillars',
      text: PLATFORM_TEXT,
      keywords: tokenize(
        'platform client spa express api cloud run firestore redis vector rag chat voice ptt live s2s owner console deploy github actions'
      ),
    },
  ];

  for (const row of ARCHITECTURE_INTEGRATIONS) {
    chunks.push({
      id: `arch-int-${row.id}`,
      topic: `Architecture integration — ${row.name}`,
      text: integrationText(row),
      keywords: tokenize(
        `${row.name} ${row.id} ${row.category} ${row.layer || ''} ${row.usedFor} ${row.securesHow} ${row.diagramNodes.join(' ')} architecture integration`
      ),
    });
  }

  for (const chunk of arcadeKnowledgeChunks()) {
    chunks.push({
      id: chunk.id,
      topic: chunk.topic,
      text: chunk.text,
      keywords: chunk.keywords,
    });
  }

  return chunks;
}
