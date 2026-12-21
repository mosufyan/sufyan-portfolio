/**
 * Published Portfolio Architecture flow diagrams (Mermaid). Shown in the #architecture hub and,
 * for owner questions, in Owner Assistant replies.
 */

export const FLOW_CHART = `flowchart LR
  V["👤 Visitor / Bot"] --> E["🛡️ Edge<br/>Cloudflare · Turnstile"]
  E --> A["🔐 Application<br/>CSP · OTP · quotas"]
  A --> D["🗄️ Data<br/>Firestore · Redis"]
  A --> O["🔭 Observability<br/>logs · metrics · vitals"]
  D --> O
  class V visitor
  class E edge
  class A app
  class D data
  class O obs`;

export const OTP_SEQUENCE = `sequenceDiagram
  autonumber
  actor U as Visitor
  participant E as Edge
  participant A as App
  participant R as Redis
  participant M as Mail
  U->>E: Submit email
  E->>A: Turnstile + honeypot OK
  A->>R: Rate-limit + store challenge
  A->>M: Send HMAC OTP
  Note over M,U: 6-digit code · MX verified
  U->>A: Submit OTP
  A->>R: Verify + consume
  A-->>U: Verified session / receipt`;

export const CHAT_SEQUENCE = `sequenceDiagram
  autonumber
  actor V as Visitor
  participant W as ChatWidget
  participant API as Express
  participant Vec as Vector
  participant LLM as Grok
  participant Own as Owner
  V->>W: Ask / live request
  W->>API: OTP gate + receipt header
  API->>Vec: Retrieve grounded chunks
  opt LLM enabled
    API->>LLM: Enrich from context
  end
  API-->>W: Answer + follow-ups
  opt Live handoff
    Own->>API: Presence + reply
    API-->>W: Owner message
  end`;

export const PTT_SEQUENCE = `sequenceDiagram
  autonumber
  actor V as Visitor
  participant W as ChatWidget
  participant E as Edge (Turnstile)
  participant API as Express
  participant R as Redis
  participant STT as Whisper (Groq)
  participant Vec as Upstash Vector
  participant G as Grok (optional)
  participant EL as ElevenLabs
  participant Own as Owner Chat
  Note over V,W: Chat gate · OTP/receipt already established
  V->>W: Hold PTT · capture audio
  W->>E: Turnstile / UA checks
  E->>API: Audio + receipt header
  API->>R: PTT turn quotas · fail-closed
  alt quota denied
    API-->>W: Turn rejected
  else allowed
    API->>STT: Speech-to-text
    STT-->>API: Transcript
    API->>Vec: RAG retrieve
    opt Grok enrich
      API->>G: Context enrich
      G-->>API: Reply text
    end
    API->>EL: TTS synthesis
    EL-->>API: Playback payload
    API-->>W: Audio + on-screen captions
    API->>Own: Tag turn as PTT · no raw audio
  end
  Note over API,Own: Redis quotas · CSP · captions only`;

export const S2S_SEQUENCE = `sequenceDiagram
  autonumber
  actor V as Visitor
  participant W as ChatWidget
  participant API as Express
  participant R as Redis
  participant Live as Grok Live (wss)
  participant Own as Owner Chat
  V->>W: Start Live S2S
  W->>API: Session start · receipt header
  API->>R: Session + minute quotas
  alt quota or incident deny
    API-->>W: S2S blocked
  else allowed
    API-->>W: Allow wss://api.x.ai (CSP)
    W->>Live: Bidirectional audio stream
    Live-->>W: Realtime audio + captions
    API->>R: Window counters
    API->>Own: Tag session S2S · no raw audio archive
  end
  Note over V,Own: OTP/receipt · Redis authority · Owner Console filters`;

export const OWNER_ASSISTANT_SEQUENCE = `sequenceDiagram
  autonumber
  actor O as Owner / Delegate
  participant UI as Owner Assistant
  participant API as Express
  participant G as Grok tools
  participant P as Pending store
  participant FS as Firestore / policy
  O->>UI: Ask text · PTT · or Live S2S
  UI->>API: /api/owner/assistant/*
  API->>G: Tool-calling loop
  alt read tool
    G-->>API: Snapshot
    API-->>UI: Reply only
  else write tool
    G->>P: Create pending action
    API-->>UI: Reply + Confirm card
    Note over UI: Voice never auto-confirms
    alt Confirm tap
      UI->>API: POST confirm
      API->>P: Claim single-use
      API->>FS: Apply + audit
      API-->>UI: Applied
    else Cancel tap
      UI->>API: POST cancel
      API->>P: Drop pending
      API-->>UI: No changes
    end
  end`;

export const ROLE_FIT_SEQUENCE = `sequenceDiagram
  autonumber
  actor R as 🧑‍💼 Recruiter
  participant M as 🎯 Role-fit modal
  participant E as 🛡️ Edge
  participant API as ⚙️ Express
  participant K as 📚 Portfolio facts
  participant G as 🤖 Grok / Claude
  opt Email code on (owner switch)
    R->>API: Work email, then the 6-digit code
    API-->>M: Signed session receipt
  end
  R->>M: Paste job description
  M->>E: Turnstile token · receipt
  E->>API: POST /api/role-fit
  API->>API: Owner switch · receipt · rate limit · 80–8000 chars
  API->>K: Rank matching facts
  K-->>API: Evidence per requirement
  opt AI enabled
    API->>G: Facts + quoted job description
    G-->>API: JSON report
    API->>API: Validate or keep grounded report
  end
  API-->>M: Score · Matches / Related / Not shown
  Note over M,R: Nothing pasted is stored`;

export const INSIGHTS_SEQUENCE = `sequenceDiagram
  autonumber
  participant B as 🌐 Browser
  participant API as ⚙️ Express
  participant R as ⚡ Redis
  participant F as 🔥 Firestore
  participant O as 👑 Owner Console
  participant A as 🤖 Owner Assistant
  B->>B: Web Vitals · section time · scroll depth
  B->>API: Page hidden → POST /api/telemetry/insights
  API->>API: Origin · rate limit · bound every field
  API->>R: Add to counters
  API->>F: Durable copy (merge with max)
  O->>API: GET /api/owner/telemetry
  API-->>O: p75 · good / poor share · engagement
  A->>API: stats.get performance / engagement
  API-->>A: Charts in the reply`;

export const BACKUP_SEQUENCE = `sequenceDiagram
  autonumber
  actor O as 👑 Primary owner
  participant P as 💾 Backup panel
  participant API as ⚙️ Express
  participant F as 🔥 Firestore
  O->>P: Download backup
  P->>API: GET /api/owner/backup
  API->>F: Settings · CMS · hidden items · rules
  API-->>P: JSON file
  O->>P: Upload backup
  P->>API: POST restore (dry run)
  API->>API: Validate each item like a console edit
  API-->>P: Create / update / unchanged preview
  O->>P: Apply
  P->>API: POST restore (apply)
  API->>F: Create + update only, never delete
  API->>F: Audit entry
  API-->>P: Applied · failed list`;

export const ARCADE_SEQUENCE = `sequenceDiagram
  autonumber
  actor O as 👑 Owner
  participant S as 🛠️ Site Controls
  participant F as 🔥 Firestore
  actor V as 👤 Visitor
  participant L as 🕹️ Arcade launcher
  participant G as 🎮 Game chunk
  participant API as ⚙️ Express
  O->>S: Arcade on · pick games · featured
  S->>F: Settings + public slice (shape-checked rules)
  V->>L: Play button · ⌘K · #arcade link
  L->>G: Load only the chosen game
  G-->>L: Score when the run ends
  L->>L: Personal best + first-play marker in localStorage
  L->>API: Page hidden → plays · finishes · seconds · new player · best score
  Note over L,API: No visitor id · score capped per game
  API-->>O: Owner Insights → players, plays, top score per game`;

/** Compact whole-stack flow for chat replies (the hub itself uses the interactive HTML map). */
export const SYSTEM_FLOW = `flowchart TB
  P["👥 Visitors · recruiters · owner"] --> E["🛡️ Edge<br/>Cloudflare · Turnstile · origin guards"]
  B["🔎 Search & preview bots"] --> E
  E --> A["⚙️ Cloud Run · Express API<br/>CSP · OTP · role fit · insights · owner APIs"]
  A --> D["🗄️ Data<br/>Firestore · Redis · Vector"]
  A --> I["🤖 AI & messaging<br/>Grok · Claude · Whisper · ElevenLabs · Resend"]
  A --> O["🔭 Observability<br/>metrics · Sentry · Slack · uptime · vitals"]
  G["🚢 GitHub Actions"] --> A
  class P visitor
  class B visitor
  class E edge
  class A app
  class D data
  class I ai
  class O obs
  class G gate`;

export interface ArchitectureFlow {
  id: string;
  title: string;
  /** Lower-case phrases that pick this flow for a question. */
  keywords: string[];
  chart: string;
}

export const ARCHITECTURE_FLOWS: ArchitectureFlow[] = [
  { id: 'arcade', title: 'Engineering Arcade flow', keywords: ['arcade', 'mini-game', 'mini game', 'games', 'game'], chart: ARCADE_SEQUENCE },
  { id: 'role-fit', title: 'Role-fit matcher flow', keywords: ['role fit', 'role-fit', 'job description', 'fit your role', 'matcher'], chart: ROLE_FIT_SEQUENCE },
  { id: 'insights', title: 'Web Vitals & engagement flow', keywords: ['web vitals', 'vitals', 'insights', 'engagement', 'telemetry', 'performance', 'scroll depth'], chart: INSIGHTS_SEQUENCE },
  { id: 'backup', title: 'Backup & restore flow', keywords: ['backup', 'restore'], chart: BACKUP_SEQUENCE },
  { id: 'owner-assistant', title: 'Owner Assistant flow', keywords: ['owner assistant', 'assistant', 'confirm card', 'pending'], chart: OWNER_ASSISTANT_SEQUENCE },
  { id: 's2s', title: 'Live speech-to-speech flow', keywords: ['s2s', 'live voice', 'speech-to-speech', 'speech to speech', 'realtime', 'live call'], chart: S2S_SEQUENCE },
  { id: 'ptt', title: 'Push-to-talk flow', keywords: ['ptt', 'push-to-talk', 'push to talk', 'whisper', 'elevenlabs', 'voice'], chart: PTT_SEQUENCE },
  { id: 'otp', title: 'Email OTP flow', keywords: ['otp', 'one-time', 'verification code', 'email code', 'verify email', 'sign-in flow', 'sign in flow'], chart: OTP_SEQUENCE },
  { id: 'chat', title: 'Chat & RAG flow', keywords: ['chat', 'rag', 'vector', 'retrieval', 'live agent', 'handoff'], chart: CHAT_SEQUENCE },
  { id: 'security', title: 'Request security flow', keywords: ['security flow', 'request flow', 'defense', 'defence', 'layers', 'edge', 'turnstile', 'cloudflare'], chart: FLOW_CHART },
  { id: 'system', title: 'Whole-stack overview', keywords: ['architecture', 'stack', 'overview', 'system', 'infrastructure', 'diagram', 'flow', 'how is it built', 'how it works'], chart: SYSTEM_FLOW },
];

/** Best flow for a question; falls back to the whole-stack overview. */
export function architectureFlowFor(question: string): ArchitectureFlow {
  const q = question.toLowerCase();
  return ARCHITECTURE_FLOWS.find((f) => f.keywords.some((k) => q.includes(k))) ?? ARCHITECTURE_FLOWS[ARCHITECTURE_FLOWS.length - 1]!;
}
