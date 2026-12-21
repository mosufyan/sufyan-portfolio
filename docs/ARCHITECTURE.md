# 🗺️ Portfolio Architecture

Living documentation for the Mohammed Sufyan portfolio (v1.12.6) — React/Vite client in 8 languages, Express API, Firebase Auth/Firestore, Portfolio CMS, festive themes, role-fit matcher (OTP gated), Engineering Arcade, arcade site records, case-study deep dives (OTP gated), real-user insights, SEO pre-render, owner backup, and owner governance.

Related: [SECURITY.md](./SECURITY.md) · [SECURITY_CONFIGURATION.md](./SECURITY_CONFIGURATION.md) · [EXTERNAL_TOOLS_AND_COSTS.md](./EXTERNAL_TOOLS_AND_COSTS.md) · [PORTFOLIO_ASSESSMENT.md](./PORTFOLIO_ASSESSMENT.md) · [CI.md](./CI.md) · [README](../README.md)

---

## 🧭 System overview

<p align="center">
  <img alt="People" src="https://img.shields.io/badge/👤_People-312e81?style=flat-square" />
  <img alt="Browser" src="https://img.shields.io/badge/🖥️_Browser-134e4a?style=flat-square" />
  <img alt="Edge" src="https://img.shields.io/badge/🛡️_Edge-4c1d95?style=flat-square" />
  <img alt="API" src="https://img.shields.io/badge/⚙️_API-701a75?style=flat-square" />
  <img alt="Data" src="https://img.shields.io/badge/🗄️_Data-064e3b?style=flat-square" />
  <img alt="AI" src="https://img.shields.io/badge/🤖_AI_&_voice-78350f?style=flat-square" />
  <img alt="Observability" src="https://img.shields.io/badge/🔭_Observability-881337?style=flat-square" />
  <img alt="Gates" src="https://img.shields.io/badge/🚦_Gates_&_delivery-9f1239?style=flat-square" />
</p>

```mermaid
flowchart LR
  P["👥 Visitors · recruiters"] --> B["🖥️ React PWA<br/>8 languages · themes"]
  O["👑 Owner · delegates"] --> B
  Bot["🔎 Search & preview bots"] --> E
  B --> E["🛡️ Cloudflare · Turnstile<br/>CSP · origin · rate limits"]
  E --> A["⚙️ Express on Cloud Run<br/>OTP · chat · role fit · owner APIs"]
  A --> D[("🗄️ Firestore · Redis<br/>Upstash Vector")]
  A --> I["🤖 Grok · Claude<br/>Whisper · ElevenLabs"]
  A --> M["🔭 Metrics · Sentry<br/>Slack · uptime · vitals"]
  G["🚦 CI gates<br/>tests · scans · E2E"] --> A
  class P,O,Bot visitor
  class B client
  class E edge
  class A app
  class D data
  class I ai
  class M obs
  class G gate
  classDef visitor fill:#312e81,stroke:#818cf8,stroke-width:2px,color:#eef2ff
  classDef client fill:#134e4a,stroke:#2dd4bf,stroke-width:2px,color:#f0fdfa
  classDef edge fill:#4c1d95,stroke:#a78bfa,stroke-width:2px,color:#f5f3ff
  classDef app fill:#701a75,stroke:#e879f9,stroke-width:2px,color:#fdf4ff
  classDef data fill:#064e3b,stroke:#34d399,stroke-width:2px,color:#ecfdf5
  classDef ai fill:#78350f,stroke:#fbbf24,stroke-width:2px,color:#fffbeb
  classDef obs fill:#881337,stroke:#fb7185,stroke-width:2px,color:#fff1f2
  classDef gate fill:#9f1239,stroke:#fda4af,stroke-width:2px,color:#fff1f2
```

<details>
<summary>🔍 Detailed component map</summary>


```mermaid
flowchart TB
  subgraph Client["Browser client"]
    UI[Portfolio UI]
    Arch["#architecture hub<br/>Integrations · Mermaid · PTT/S2S"]
    Chat[ChatWidget]
    Owner["Owner Console<br/>CMS · insights · backup"]
    RoleFit["Role-fit modal"]
    Beacon["Web Vitals + engagement beacon"]
    TS[Turnstile]
  end
  Bots["Search & preview bots"]

  subgraph Edge["Express API — server.ts"]
    Sec[Security middleware<br/>CSP · origin · bots]
    RL[Distributed rate limits<br/>memory / Upstash fail-closed]
    OTP[OTP + MX checks]
    ChatAPI["/api/chat/*"]
    Contact["/api/contact*"]
    CV["/api/cv-*"]
    OwnerAPI["/api/owner/*<br/>assistant · backup · telemetry"]
    RoleFitAPI["/api/role-fit"]
    Insights["/api/telemetry/insights"]
    Seo["SPA shell<br/>crawler snapshot · JSON-LD · hreflang"]
    Status["/api/status · /api/health<br/>/api/metrics"]
  end

  subgraph Data["Persistence"]
    FS[(Firestore<br/>CMS · announcements · PII)]
    Redis[(Upstash Redis<br/>limits · policy · OTP · hot cache)]
    FSMetrics[(Firestore owner_metrics<br/>site + chat_cache)]
    Disk[(.owner-chat-cache.json<br/>local fallback)]
  end

  subgraph External["External services"]
    FB[Firebase Auth]
    Mail[Resend / SMTP]
    Vector[(Upstash Vector<br/>chat RAG)]
    Grok[Grok xAI API]
    Claude[Claude Anthropic API<br/>text failover]
    Groq[Groq Whisper STT]
    Eleven[ElevenLabs TTS]
    CF[Cloudflare Turnstile]
  end

  subgraph CICD["CI/CD"]
    GH[GitHub Actions<br/>PR verify · main deploy]
  end

  UI --> Sec
  Bots --> Seo
  RoleFit --> TS
  RoleFit --> RoleFitAPI
  RoleFitAPI --> Grok
  RoleFitAPI --> Claude
  Beacon --> Insights
  Insights --> Redis
  Insights --> FSMetrics
  OwnerAPI --> FS
  Arch --> Status
  Chat --> ChatAPI
  Chat --> TS --> CF
  Owner --> FB
  Owner --> OwnerAPI
  Owner --> FS
  Sec --> RL
  RL --> Redis
  ChatAPI --> OTP
  ChatAPI --> Vector
  ChatAPI --> Grok
  ChatAPI --> Claude
  ChatAPI --> Groq
  ChatAPI --> Eleven
  ChatAPI --> Disk
  ChatAPI --> Redis
  ChatAPI --> FSMetrics
  Contact --> OTP
  Contact --> Mail
  Contact --> FS
  OTP --> Redis
  CV --> OTP
  CV --> FS
  OwnerAPI --> Mail
  OwnerAPI --> Redis
  OwnerAPI --> FSMetrics
  Status --> Redis
  GH --> Edge
  classDef visitor fill:#312e81,stroke:#818cf8,stroke-width:2px,color:#eef2ff
  classDef client fill:#134e4a,stroke:#2dd4bf,stroke-width:2px,color:#f0fdfa
  classDef edge fill:#4c1d95,stroke:#a78bfa,stroke-width:2px,color:#f5f3ff
  classDef app fill:#701a75,stroke:#e879f9,stroke-width:2px,color:#fdf4ff
  classDef data fill:#064e3b,stroke:#34d399,stroke-width:2px,color:#ecfdf5
  classDef ai fill:#78350f,stroke:#fbbf24,stroke-width:2px,color:#fffbeb
  classDef obs fill:#881337,stroke:#fb7185,stroke-width:2px,color:#fff1f2
  classDef gate fill:#9f1239,stroke:#fda4af,stroke-width:2px,color:#fff1f2
  class UI,Arch,Chat,Owner,RoleFit,Beacon,Mail client
  class TS,Bots,Sec,OTP,FB,CF edge
  class ChatAPI,Contact,CV,OwnerAPI,RoleFitAPI,Seo app
  class Insights,Status obs
  class FS,Redis,FSMetrics,Disk data
  class Vector,Grok,Claude,Groq,Eleven ai
  class GH gate
```

</details>

---

## 🤖 Chat & live agent flow

```mermaid
sequenceDiagram
  autonumber
  actor V as 👤 Visitor
  participant W as 🖥️ ChatWidget
  participant API as ⚙️ Express /api/chat
  participant TS as 🛡️ Turnstile
  participant Mail as 🖥️ Email OTP
  participant Vec as 🤖 Upstash Vector
  participant LLM as 🤖 Grok or Claude
  participant Own as 🖥️ Owner Console

  V->>W: Open widget
  W->>API: GET /status
  V->>W: Register (name/email)
  W->>TS: Challenge
  W->>API: POST /live/start + turnstileToken
  API->>Mail: Send 6-digit OTP
  V->>W: Enter OTP
  W->>API: POST /live/verify
  API-->>W: sessionId + receipt
  Note over W,API: Receipt via X-Chat-Receipt header only
  V->>W: Ask question
  W->>API: POST /ask + X-Chat-Receipt
  API->>API: Quota by IP or verified email
  API->>Vec: Semantic retrieve portfolio chunks
  Note over API,Vec: Falls back to keyword ranking if Vector unset/weak
  opt enableChatLlm + GROK_API_KEY or ANTHROPIC_API_KEY
    API->>LLM: Enrich grounded answer (context = retrieved chunks)
    Note over API: LLM quota consumed only on AI success
  end
  API-->>W: Concise answer + follow-ups
  Own->>API: Presence + reply to live session
```

### Chat retrieval modes

| Mode | When | Behavior |
|------|------|----------|
| Keyword | Vector unset / weak scores | Score curated `portfolioData` chunks |
| Vector | `UPSTASH_VECTOR_*` set | Upstash Vector + BGE embeddings; hybrid merge with keyword |
| AI enrich | Owner `enableChatLlm` + `GROK_API_KEY` and/or `ANTHROPIC_API_KEY` | Rewrite from retrieved context, with failover; else show grounded text |
| LLM off | Toggle off | Vector/keyword answer only — no `api.x.ai` or `api.anthropic.com` calls |

### AI provider failover

Written replies (visitor chat, Owner Assistant) go through `server/llm/`: the assistant's first provider, then the other one.

| Failure | Effect |
|---------|--------|
| Out of credits, spend cap, rejected key | Switch now; skip that provider for 15 minutes |
| Rate limit, timeout, outage | Switch for this request; after 3 failures within 2 minutes of each other, skip it for 1 minute |
| Unknown model, rejected request, refusal, empty reply | Switch for this request only |
| Both fail | Visitors get the grounded answer; the Owner Assistant reports the reason |

Within one Owner Assistant question the backup continues from the tool results so far. Provider pauses are shared between replicas through Redis. Settings (first provider, models, timeout, failover, Claude on/off, daily backup cap) are in Owner Console → Site Controls → **AI providers & failover**, stored in `owner_metrics/ai_providers` and served by `GET/POST /api/owner/ai-providers` and `POST /api/owner/ai-providers/test` (primary owner only). Speech always uses its own providers.

### Voice agent (dual path)

```mermaid
sequenceDiagram
  autonumber
  actor V as 👤 Visitor
  participant W as 🖥️ ChatWidget
  participant T as ⚙️ VoiceTransport
  participant API as ⚙️ Express voice turn
  participant Groq as 🤖 GroqWhisper
  participant Vec as 🤖 UpstashVector
  participant LLM as 🤖 Grok
  participant EL as 🤖 ElevenLabs
  participant Live as 🤖 Grok Live S2S

  alt Push-to-talk
    V->>W: Hold mic / release
    W->>T: submitUtterance blob
    Note over T: HttpTurnTransport
    T->>API: POST /api/chat/voice/turn multipart
    API->>Groq: Transcribe
    API->>Vec: RAG retrieve
    opt enableChatLlm
      API->>LLM: Enrich
    end
    opt ELEVENLABS_API_KEY
      API->>EL: TTS Flash
    end
    API-->>W: transcript + answer + optional audio
  else Live S2S
    V->>W: Start Live Call
    W->>Live: wss://api.x.ai (CSP allowlisted)
    Note over W,Live: Realtime speech · gated by enableVoiceRealtime
  end
```

| Piece | Detail |
|-------|--------|
| PTT gate | Owner `enableVoiceAgent` + `GROK_API_KEY` → `voiceAgentAvailable` on `/api/chat/status` |
| Live S2S | Owner `enableVoiceRealtime` + Grok Live; production CSP allows `wss://api.x.ai` |
| Quotas | Consumes **voice** + **question** counters (`chatMaxVoiceTurnsPerVisitor`, default 8) |
| Client abstraction | `VoiceTransport` in `src/utils/voiceTransport.ts` — `HttpTurnTransport` for PTT; Live Call uses Grok WebSocket |
| Owner Console | PTT transcripts append with `channel: ptt`; Live S2S start notice + captions via `/api/chat/voice/realtime-log` (`channel: s2s`); thread filter chips All/Text/PTT/S2S |
| Multilingual replies | Locale packs `en-US` / `en-GB` / `hi-IN` / `te-IN` / `kn-IN` / `ta-IN` / `ur-IN` / `ar-SA` in `src/utils/voiceLocales.ts`. Owner enables via `chatVoiceLocalesEnabled` + default (Firestore `portfolio_settings/global` + policy-sync); visitor picks in ChatWidget (compact language row on narrow viewports); server validates and applies STT/TTS language + LLM/S2S reply instructions. Session `locale` + aggregate `localeUsage` shown in Owner Chat. The whole visitor site is translated too (see *Site languages*). |

### Quota keys (anti-spoof)

| Visitor state | Quota key material |
|---------------|--------------------|
| Anonymous | `sha256(ip:…)` |
| OTP-verified | `sha256(email:…)` |
| Client `visitorId` | **Ignored** for quotas (spoofable) |

---

## 🔔 Owner alert routing

```mermaid
flowchart LR
  E[Event<br/>live_chat / new_inquiry / …] --> C{Map to class<br/>urgent / warning / digest / off}
  C -->|urgent| Imm[Immediate email]
  C -->|warning| Imm
  C -->|digest| Q[Digest queue]
  C -->|off| X[Drop]
  Imm --> Dedupe[Dedupe window]
  Q --> Digest[Periodic digest email]
  classDef visitor fill:#312e81,stroke:#818cf8,stroke-width:2px,color:#eef2ff
  classDef client fill:#134e4a,stroke:#2dd4bf,stroke-width:2px,color:#f0fdfa
  classDef edge fill:#4c1d95,stroke:#a78bfa,stroke-width:2px,color:#f5f3ff
  classDef app fill:#701a75,stroke:#e879f9,stroke-width:2px,color:#fdf4ff
  classDef data fill:#064e3b,stroke:#34d399,stroke-width:2px,color:#ecfdf5
  classDef ai fill:#78350f,stroke:#fbbf24,stroke-width:2px,color:#fffbeb
  classDef obs fill:#881337,stroke:#fb7185,stroke-width:2px,color:#fff1f2
  classDef gate fill:#9f1239,stroke:#fda4af,stroke-width:2px,color:#fff1f2
  class E,C,Q,X,Dedupe app
  class Imm,Digest client
```

Configured in Owner Profile → Alert notify prefs (`alertClass*`, `alertEmail*`).

---

## 🤖 Owner Portfolio Assistant

Separate from the visitor chat assistant: Firebase owner/delegate session auth, tool-calling agent (Grok or Claude), and **always-confirm** writes. Spec: [2026-12-12-owner-portfolio-assistant-design.md](./superpowers/specs/2026-12-12-owner-portfolio-assistant-design.md).

### Routing & feature flags

| Surface | Detail |
|---------|--------|
| Console hash | `#owner/assistant` (`OWNER_CONSOLE_SECTIONS` in `src/utils/ownerConsoleRouting.ts`) |
| Primary flag | `enableOwnerAssistant` — hides nav + returns **503** on assistant APIs when off |
| Delegates | `enableOwnerAssistantForDelegates` + per-delegate area matrix in Firestore |

### HTTP routes (owner auth only)

Visitors and anonymous callers get **401**; feature off → **503**. Same `verifyActor` pattern as other Owner Console APIs (session cookie and/or Firebase ID token).

| Route | Purpose |
|-------|---------|
| `POST /api/owner/assistant/ask` | Text turn → `{ reply, pendingAction?, provider }` |
| `POST /api/owner/assistant/confirm` | Apply pending write `{ actionId }` |
| `POST /api/owner/assistant/cancel` | Discard pending `{ actionId }` |
| `POST /api/owner/assistant/voice/turn` | PTT multipart STT → ask → TTS (no visitor receipts) |
| `POST /api/owner/assistant/voice/realtime-session` | Mint Grok Live client secret for S2S |
| `POST /api/owner/assistant/voice/realtime-tool` | Live tool calls (writes → `pendingAction`, not applied) |

Handlers: `server/ownerAssistantHandlers.ts`; wiring in `server.ts`.

### Permissions (`src/utils/ownerAssistantPermissions.ts`)

Areas: `cms`, `settings`, `rules`, `messages`, `downloads`, `chat`, `funnel`, `alerts`, `audit`, `delegates`, `profile`. Primary owner has full read/write when the feature is on. Delegates need the master delegate flag plus per-area **read** / **write**; write implies read. Delegate **write** on `delegates` is denied (primary owner only for delegate CRUD and permission edits).

Tool gate: `canAssistantAccess` + `buildAssistantAccessActor` in `server/ownerAssistantTools.ts` before each tool runs.

### Confirm protocol (`server/ownerAssistantPending.ts`)

Write tools never mutate immediately. They stash a `pendingAction` (in-memory + optional Redis TTL, default **10 min**), return summary / before / after / `risk`, and emit audit `owner_assistant_proposed`. Confirm claims the id first (Redis `DEL` / memory delete), then `confirmOwnerAssistantPending` → existing CMS/settings/rules/ops helpers and standard mutation audits (`settings_updated`, `cms_mutated`, …) plus `owner_assistant_confirmed`. Cancel (`owner_assistant_cancelled`) drops the id. Pending rows are **single-use**, bound to `actorUid`, and expire softly (404 + re-ask). Multi-write tool rounds keep only the **last** pending card (earlier ids are cancelled).

Read-only knowledge tools: `portfolio.facts` (published experience, skills, certifications, awards — same grounding as visitor chat) and `architecture.explain` (`server/ownerAssistantArchitecture.ts`). The architecture tool answers from `src/data/architectureKnowledge.ts`, attaches the matching flow from `src/data/architectureFlows.ts` (the same Mermaid sources the `#architecture` hub renders: whole stack, request security, OTP, chat/RAG, PTT, Live S2S, Owner Assistant, role fit, insights, backup) and, for stack questions, an integrations-by-layer chart. Visitor chat and visitor voice still decline architecture questions.

Observability: Prometheus counters `sufyan_portfolio_owner_assistant_{asks,confirms,cancels,voice_turns,realtime_sessions}_total` and structured logs `owner_assistant_*` from `server/ownerAssistantHandlers.ts`.

UI (`src/components/OwnerAssistantPanel.tsx`): in-thread Confirm/Cancel cards only — **no spoken approve/cancel**. Text, PTT, and Live S2S are blocked while a pending card is open.

### Voice notes

Reuses `VoiceTransport` (`src/utils/voiceTransport.ts`) with owner-specific endpoints — **not** `/api/chat/voice/*` and not visitor session receipts. PTT requires owner voice agent flags + STT/TTS config; Live S2S uses `grokRealtimeVoice` with assistant realtime-session/tool routes. TTS for PTT speaks assistant reply and pending summary only (not auto-confirming writes).

### Server modules

| Module | Role |
|--------|------|
| `server/ownerAssistantLlm.ts` | Tool loop (Grok or Claude) |
| `server/ownerAssistantTools.ts` | Tool catalog + permission checks |
| `server/ownerAssistantServer.ts` | Runtime policy snapshots + apply helpers |
| `server/ownerAssistantCms.ts` / `Ops.ts` / `Rules.ts` / `Delegates.ts` | Area-specific reads and confirmed writes |
| `server/ownerAssistantVoice.ts` | PTT turn + Live proxy |
| `server/ownerAssistantArchitecture.ts` | `architecture.explain` answers, flow + chart |

---

## 📣 Announcements visibility

```mermaid
flowchart TD
  Q[Firestore query] --> Own{Caller is admin?}
  Own -->|yes| All[orderBy createdAt<br/>all statuses]
  Own -->|no| Pub["status == published<br/>orderBy createdAt"]
  Own -->|no| Due["status == scheduled<br/>publish time has passed"]
  Pub --> Rules["Rules: list only published<br/>or scheduled and due"]
  Due --> Rules
  All --> RulesAdmin[Rules: isAdmin]
  classDef visitor fill:#312e81,stroke:#818cf8,stroke-width:2px,color:#eef2ff
  classDef client fill:#134e4a,stroke:#2dd4bf,stroke-width:2px,color:#f0fdfa
  classDef edge fill:#4c1d95,stroke:#a78bfa,stroke-width:2px,color:#f5f3ff
  classDef app fill:#701a75,stroke:#e879f9,stroke-width:2px,color:#fdf4ff
  classDef data fill:#064e3b,stroke:#34d399,stroke-width:2px,color:#ecfdf5
  classDef ai fill:#78350f,stroke:#fbbf24,stroke-width:2px,color:#fffbeb
  classDef obs fill:#881337,stroke:#fb7185,stroke-width:2px,color:#fff1f2
  classDef gate fill:#9f1239,stroke:#fda4af,stroke-width:2px,color:#fff1f2
  class Q data
  class Own,RulesAdmin visitor
  class All,Pub,Due obs
  class Rules app
```

Visitors run both queries (`src/utils/announcementQueries.ts`). Rules are not filters, so each query must carry every condition the rule checks; the scheduled one also asks for a minute earlier than the visitor's clock, in case it runs fast. Drafts and posts not yet due stay admin-only.

Composite indexes: `announcements` — `status` ASC + `createdAt` DESC, and `status` ASC + `scheduledAtMs` DESC (`firestore.indexes.json`).

---

## 👑 Portfolio CMS

Owner Console hub at `#owner/cms/<tab>` (legacy hashes still resolve). Seed data in `portfolioData` merges with Firestore overrides; soft-delete of seeds uses `portfolio_seed_hides` markers (no content tombstones).

```mermaid
flowchart LR
  Seed[Static portfolioData] --> Merge[portfolioContentMerge]
  FS[(Firestore CMS docs)] --> Merge
  Hides[(portfolio_seed_hides)] --> Merge
  Merge --> Public[Public portfolio UI]
  Owner[Owner CMS tabs] --> FS
  Owner -->|hide seed| Hides
  Owner -->|cms_mutated| Audit[(admin_audit_logs)]
  classDef visitor fill:#312e81,stroke:#818cf8,stroke-width:2px,color:#eef2ff
  classDef client fill:#134e4a,stroke:#2dd4bf,stroke-width:2px,color:#f0fdfa
  classDef edge fill:#4c1d95,stroke:#a78bfa,stroke-width:2px,color:#f5f3ff
  classDef app fill:#701a75,stroke:#e879f9,stroke-width:2px,color:#fdf4ff
  classDef data fill:#064e3b,stroke:#34d399,stroke-width:2px,color:#ecfdf5
  classDef ai fill:#78350f,stroke:#fbbf24,stroke-width:2px,color:#fffbeb
  classDef obs fill:#881337,stroke:#fb7185,stroke-width:2px,color:#fff1f2
  classDef gate fill:#9f1239,stroke:#fda4af,stroke-width:2px,color:#fff1f2
  class Seed,Merge,Hides app
  class FS data
  class Public client
  class Owner visitor
  class Audit obs
```

| Collection | Public read | Admin write notes |
|------------|-------------|-------------------|
| `portfolio_certifications` / `_awards` / `_recommendations` / `_disciplines` | Non-deleted only (`deleted == false`) | Schema-validated; soft-delete via `deleted` or seed hide |
| `portfolio_seed_hides` | Yes (markers only) | Admin create/delete; `collection` + `entityId` |
| `portfolio_experience` | Yes | Keys `cisco` / `hcl` / `tcs`; deep `roles[]` validation |
| `portfolio_cisco_role` | Yes | Singleton `current` |

Composite indexes: each CMS collection — `deleted` ASC + `updatedAt` DESC.

**Counts are never hard-coded.** Every number shown to visitors — hero tiles (years, `Nx` certifications, `N+` awards), Cloud and Impact radars (pillars are derived per item in `src/utils/recognitionPillars.ts`), CV / ATS export, share cards, command palette, terminal — is computed from the merged lists exposed by `usePortfolioContent()`, so adding or removing an item in the CMS updates them immediately. Current-company durations count completed months and are refreshed from the start date on every render, including text saved through the CMS (`refreshCurrentTenure`).

```mermaid
flowchart LR
  OC["👑 Owner Console / Assistant"] -->|add · edit · hide| FS[("🗄️ Firestore CMS")]
  FS -->|live listeners| UI["🖥️ Every visitor surface<br/>hero · radars · CV · cards"]
  FS -->|every 3 min + after confirm / restore| SNAP["⚙️ livePortfolioContent"]
  SNAP --> CHAT["🤖 Chat · voice grounding"]
  SNAP --> VEC[("🗄️ Upstash Vector<br/>upsert + delete")]
  SNAP --> SEO["🔎 Crawler snapshot · OG cards"]
  class OC visitor
  class FS,VEC data
  class UI client
  class SNAP,SEO app
  class CHAT ai
  classDef visitor fill:#312e81,stroke:#818cf8,stroke-width:2px,color:#eef2ff
  classDef client fill:#134e4a,stroke:#2dd4bf,stroke-width:2px,color:#f0fdfa
  classDef edge fill:#4c1d95,stroke:#a78bfa,stroke-width:2px,color:#f5f3ff
  classDef app fill:#701a75,stroke:#e879f9,stroke-width:2px,color:#fdf4ff
  classDef data fill:#064e3b,stroke:#34d399,stroke-width:2px,color:#ecfdf5
  classDef ai fill:#78350f,stroke:#fbbf24,stroke-width:2px,color:#fffbeb
  classDef obs fill:#881337,stroke:#fb7185,stroke-width:2px,color:#fff1f2
  classDef gate fill:#9f1239,stroke:#fda4af,stroke-width:2px,color:#fff1f2
```

**Server snapshot.** `server/livePortfolioContent.ts` reads the same CMS collections with the Admin SDK and keeps live exports (`CERTIFICATIONS`, `AWARDS`, `STATS`, …) for chat grounding, the crawler snapshot, OG share cards, voice and the vector index (removed items are deleted from Upstash Vector). It refreshes every 3 minutes, and immediately after an Owner Assistant confirm or a backup restore.

Interactive control map for recruiters: `#architecture` / `#security` (Mermaid flows, Integrations catalog, layer pills, live `/api/status` readiness).

---

## 🗺️ Portfolio Architecture hub

`SecurityArchitectureModal` (`#architecture` / `#security`) is the visitor-facing architecture map. Owner Site Controls:

| Setting | Default | Behavior |
|---------|---------|----------|
| `enablePortfolioArchitecture` | `true` | When false: hide nav/footer/command-palette entry; hash does not open the modal |
| `requireOtpForArchitecture` | `true` | When true: AccessGate OTP before open; incident mode forces OTP on |

**Book a Call** uses the same AccessGate (`action: booking`, `BookingGate.tsx`):

| Setting | Default | Behavior |
|---------|---------|----------|
| `enableBooking` + `bookingUrl` | `false` / empty | Contact card and ⌘K action appear only when both are set |
| `requireOtpForBooking` | `true` | The link is left out of `portfolio_settings/public`; `POST /api/booking-link` (`server/bookingLink.ts`) returns it only for a receipt with status `otp_verified` |

Hub tabs: **Overview** (summary chips + colorful full-stack map) · **Platform** · **Integrations** (catalog from `architectureIntegrations.ts`, category chips, diagram-node deep links) · **Security** · **Flows** (full-stack map, security flow, OTP, chat, PTT, Live S2S, Owner Assistant, role fit, insights, backup) · **Live status**.

The full-stack map (`src/components/ArchitectureMap.tsx`) is HTML, not Mermaid: tiers for people, browser, edge, Cloud Run API, then data / AI / observability planes and delivery, each node a button with an emoji, a one-line hint and a **new** badge for v1.4.0 features. It stays readable at phone width and follows dark / light themes (its colors avoid cyan / sky / blue, which the amber accent remaps). Sequence diagrams use Mermaid with theme-aware class colors and a minimum width, so phones scroll sideways instead of shrinking labels.

Catalog rows document each integration’s *used for* / *secures how* and optional `/api/status` control key. Clicking a node opens the matching Platform pillar or Integration, then falls back to the security layer.

### Engagement telemetry (durable)

`POST /api/engagement/track` records owner funnel events into `owner_metrics/site` (Admin SDK / Redis merge via `ownerDurableState`). Types:

| Type | When | Unique key |
|------|------|------------|
| `architecture_view` | Modal opens (after gate when OTP required) | Verified receipt email when present |
| `pwa_install` | `appinstalled` / confirmed install after unlock | Same |
| `vcf_download` | Digital card `.vcf` export | Same |
| `qr_download` | Digital card QR download | Same |
| `social_card_download` | Share / social card image download | Same |
| `booking_click` | "Book a call" scheduling link (Contact / ⌘K) | Same |

Guards: `enableSiteTelemetry` + not `incidentMode`; feature-off no-ops for architecture/PWA; origin allowlist; 60/min IP rate limit. Bodies carry only `type` + optional receipt — no raw PII. Owner Profile KPIs show totals + unique visitors for each counter.

### Real-user insights (Web Vitals & engagement)

`src/utils/siteInsightsBeacon.ts` (started from `App.tsx`; skipped for owner devices, the owner view, or when site telemetry is off) measures with Google `web-vitals` — **LCP, INP, CLS, FCP, TTFB**, one sample per metric per page view — plus the dominant section each second (counted after 2 s, paused after 60 s idle), the deepest scroll milestone (25 / 50 / 75 / 100 %), skill filters used and arcade activity (opens, plays, finishes, seconds, first plays and the visit's best score per game). On page hide it sends deltas to `POST /api/telemetry/insights` with `keepalive`.

The server (`src/utils/siteInsights.ts`, shared with the client) validates everything — JSON only, origin check, `enableSiteTelemetry` + not incident mode, 30 requests per window per IP, allow-listed metric / section names, bounded values, display-safe skill labels, 60 skill keys max — and adds it to bucketed counters in `SiteTelemetryState.vitals` / `.engagement` (Redis `owner:site-telemetry` + Firestore `owner_metrics/site`, merged across replicas with `max`). `GET /api/owner/telemetry` returns an `insights` summary (p75 per metric and device, good / poor share, average seconds per section, scroll depth, top skills, role-fit runs, arcade players / plays / finishes / average run / top score per game) shown in **Visitor Funnel, Performance & Engagement** (`OwnerInsightsPanel.tsx`) and to the Owner Assistant (`stats.get` topics `performance` / `engagement`, with charts).

---

## 🎯 Role-fit matcher

"Does he fit your role?" (`RoleFitModal.tsx`, opened from the hero and ⌘K) lets a recruiter paste a job description (80–8,000 characters).

```mermaid
sequenceDiagram
  autonumber
  actor R as 👤 Recruiter
  participant M as 🖥️ RoleFitModal
  participant API as ⚙️ POST /api/role-fit
  participant K as 🛡️ Knowledge chunks
  participant L as 🤖 Grok / Claude
  opt requireOtpForRoleFit on
    R->>API: Name, email, role, then the 6-digit code
    API-->>M: Session receipt (otp_verified)
  end
  R->>M: Paste job description
  M->>API: Text + locale + Turnstile token + receipt
  API->>API: Origin · enableRoleFit · incident mode · receipt · 8 per window per IP
  API->>K: Extract requirements, rank chunks
  K-->>API: Grounded report (met / partial / gap)
  opt Chat AI on
    API->>L: Facts + job description as quoted data
    L-->>API: JSON report
    API->>API: Validate, else keep grounded report
  end
  API-->>M: Score, verdict, evidence per requirement
```

`server/roleFit.ts`: requirement extraction, keyword evidence, prompt (the job description is untrusted data inside triple quotes; JSON-only reply), reply validation. Score: met = 1, partial = ½; verdict strong ≥ 75, good ≥ 50, otherwise partial. Nothing pasted is stored; runs are counted in engagement and logged as `role_fit` (provider, requirement count, score, length). Owner switches (Site Controls): **Role-fit matcher** (`enableRoleFit`; forced off in incident mode) and **Require OTP for “Does he fit your role?”** (`requireOtpForRoleFit`, on by default). The gate tells visitors why a code is needed (each check runs live AI in their language). The server enforces it in `/api/role-fit`: `roleFitReceiptAccepted` takes only receipts from an entered code, not from a domain check; a 401 reopens the gate and keeps the pasted text.

---

## 🕹️ Engineering Arcade

Sixteen optional tech mini-games for visitors (`src/arcade/`), off by default. Site Controls → **Arcade** (`OwnerArcadeField.tsx`) has the on/off switch (`enableArcade`), one checkbox per game (`arcadeGamesEnabled`), a featured game shown first (`arcadeFeaturedGame`), a **Show arcade site records** switch (`showArcadeRecords`), a live preview of the picker and a **Try it** button that runs the unsaved selection.

| Game | Type | Teaches |
|------|------|---------|
| Packet Runner | Canvas endless runner | Firewalls, latency, timeouts |
| Firewall Defender | Canvas shooter | Blocking attacks without false positives |
| Techle | Daily word game | Tech vocabulary |
| Terminal CTF | Simulated shell (in-memory FS) | `ls -a`, `grep -r`, `find`, `base64`, secrets hygiene |
| On-Call Hero | Dashboard whack-a-mole | Error budgets, alert triage |
| Container Tetris | Canvas Tetris | Pods packed onto nodes |
| Phish or Legit? | Swipe cards | Phishing, prompt injection, OAuth scopes |
| Pipeline Snake | Canvas Snake | CI/CD stages |
| Code Typer | Typing test | Python / TypeScript / Bash / YAML |
| Scale It! | System design sim | CDN, LB, cache, replicas, queues |
| Trace Hunt | Trace diagnosis | Finding the span that caused a failure or delay |
| Query Lab | Event-table filters | Answering an incident question from security events |
| Least Privilege | Permission review | Granting only the access a job needs |
| Regex Relay | Bounded pattern matcher | Catching bad log lines without matching clean ones |
| Merge Conflict | Pull-request choices | Keeping the behaviour the tests require |
| Recall or Reject | Retrieval check | Keeping passages that support an answer |

```mermaid
flowchart LR
  SC["👑 Site Controls<br/>enableArcade · games · featured"] -->|settings/global + public slice| FS[("🔥 Firestore")]
  FS --> APP["🖥️ App.tsx<br/>playableArcadeGames()"]
  APP --> NAV["Navbar Play · ⌘K · #arcade section · #arcade/&lt;game&gt;"]
  NAV --> L["🕹️ ArcadeLauncher<br/>(lazy chunk)"]
  L --> SH["ArcadeGameShell<br/>walkthrough · intro · pause · game over"]
  SH -->|React.lazy per game| G["🎮 games/&lt;id&gt;<br/>logic.ts + index.tsx"]
  SH -->|best · played markers| LS[("💾 localStorage<br/>arcade:best / arcade:played")]
  SH -->|open · start + first play · finish + seconds + score| B["📈 insights beacon"]
  B --> T["POST /api/telemetry/insights<br/>capped per game"]
  T --> OI["👑 Owner Insights → Arcade<br/>players · plays · finished · avg run · top score"]
```

- **Loading:** when the arcade is off nothing but the catalog (ids + labels) ships in the main bundle. The launcher is a lazy chunk and every game is its own chunk loaded on pick.
- **How to play:** `ArcadeWalkthrough.tsx` shows three steps from `howToPlay.ts` before a visitor's first run of each game: the goal with a colour legend of what is on screen (same `--arcade-*` tokens the game draws with), controls as key caps or touch gestures (toggle, defaulting to the device's pointer), and scoring with a tip. Skip or Play stores `arcade:tour:<id>` locally; returning players get a short intro with a **How to play** button, and the header's **?** button pauses the run and reopens the walkthrough. ←/→ move between steps, Escape closes it.
- **Contract** (`src/arcade/types.ts`): a game receives `paused`, `reducedMotion`, `onFinish(score)`, `onRequestPause()`; its root carries `data-arcade-game`, `data-state`, `data-score`. Rules live in pure, seeded `logic.ts` files with Vitest tests; the component only draws and handles input.
- **Look:** each game has its own world (`engine/world.ts`: sky, floor and light colour for light, dark, cyan and amber), set as CSS variables on the shell so panels, tiles and buttons follow it. `engine/art.ts` paints the lit canvas shapes (cubes, gems, drones, walls), `engine/fx.ts` the sparks and floating points (points only under reduced motion), `GameArt.tsx` the cover pictures, `Hud.tsx` the score line and `puzzleUi.tsx` the shared puzzle screen. A game measures its own box (`wide-box:` / `short-box:` variants), so turning a phone or tablet rearranges the same run.
- **Engine** (`src/arcade/engine/`): the rules run on a fixed logical play area (same difficulty on every screen) while the scene fills the space it has (DPR capped at 2.5, canvas capped at 5 million pixels), fixed-step 60 Hz loop, swipe / key / touch helpers (on-screen controls show on touch-first devices, and on a touchscreen laptop from the first touch), theme palette from `--arcade-*` CSS variables (light, dark, cyan, amber; glow only in dark), personal bests.
- **Shell:** auto-pauses on tab hide or window blur, Escape pauses then closes, focus trap, full-screen on phones both ways up (`100dvh`, safe areas), up to 2200 × 1500 on large screens, on-screen controls for touch, 44 px+ targets, retry if a chunk fails to load.
- **Owner metrics:** the insights beacon adds opens, plays, finishes, play seconds, first plays and the visit's best score per game id (`EngagementState.arcade`). **Players** are counted with a per-browser `localStorage` marker (`arcade:played`, `arcade:played:<id>`), so no visitor id is ever sent. **Top score** needs a finished run and is capped at the game's real maximum (`ARCADE_SCORE_CAP` in `catalog.ts`) on write and on read. Owner Insights → Arcade shows a table per game: players, plays, finished, average run, top score; the Owner Assistant gets the same numbers.
- **Site records:** when `showArcadeRecords` is on, `GET /api/arcade/records` returns only those capped top scores for the enabled games. Game cards, the game header, and the game-over screen show **Your best** and **Site record**. A matching personal best says the visitor matched the site record. There are no names, ranks, or visitor ids. The Owner Assistant can turn the records switch with `settings.patch`.
- **Security:** no network calls, `eval` or HTML injection in games; Terminal CTF is a simulated file system with fake flags; phishing scenarios use fictional brands and domains. Firestore rules check the arcade fields' shape (bool, list of ≤ 16, `^[a-z-]{0,24}$`); unknown ids are dropped on read by `sanitizeArcadeGames`. Regex Relay never builds a JavaScript `RegExp` from visitor text. Query Lab evaluates filter chips over an in-memory table.
- **Tests:** unit tests per game, `catalog` / `engine` / insights tests, rules test, and `e2e-arcade/` (Playwright against `arcade-preview.html`, phone and tablet both ways up / laptop / 4K × light / dark × cyan / amber, with accent checks on DOM colours and canvas pixels) plus a main-site check that the arcade is hidden by default. Firewall Defender fires while a finger is held on the playfield, every game keeps its run when the device is turned, and touch controls appear on a touchscreen laptop.
- **Owner Assistant:** `settings.get` / `settings.patch` cover `enableArcade`, `arcadeGamesEnabled` (game ids or titles) and `arcadeFeaturedGame`, with the usual Confirm card; `stats.get` returns the per-game arcade numbers. `architecture.explain` and `portfolio.facts` can describe how to play each game, including touch and keyboard controls, and what it teaches. The visitor assistant answers the same how-to-play questions from `src/arcade/knowledge.ts`.

## 🎉 Festive themes

A full-page animated scene plus a greeting banner for eight festivals. While a festival shows, a navbar button (its emoji) turns the scene on or off and stays available after the banner is dismissed. The owner controls them in Governance → **Festive Themes** (`OwnerFestivePanel.tsx`, primary owner only); visitors read the public `portfolio_settings/festive` doc.

| Festival | Scene | Automatic dates |
|----------|-------|-----------------|
| ❄️ Christmas | Ice crystals, icicles under the header, light snow | Dec 20 – 26 |
| 🍁 Thanksgiving | Maple boughs, warm string lights, drifting leaves | 4th Thursday of November – Sunday |
| 🪔 Diwali | Gold fireworks and spark fountains over a lit town | Main day ± 2 (table, 2026 – 2035) |
| 🎆 New Year | Fireworks over a city skyline, reflected in water | Dec 31 – Jan 2 |
| 🌙 Eid al-Fitr | Crescent night over a domed city | 1 – 3 Shawwal |
| 🕌 Eid al-Adha | Emerald night: hanging gold stars and crescents over an eight-point lattice | 10 – 13 Dhu al-Hijjah |
| 🌙 Islamic New Year | Moon over calm water with soft clouds (respectful, no celebration motifs) | 1 – 2 Muharram, ending well before Ashura |
| 🪁 Sankranti | Harvest sunrise: kites, village huts, ripe paddy | Jan 13 – 16 |

```mermaid
flowchart LR
  O["👑 Owner<br/>Auto / On / Off · banner text"]:::owner --> D[("🗄️ portfolio_settings/festive")]:::data
  D --> H["🪝 useFestiveSettings"]:::client
  C["📅 festiveCalendar<br/>Gregorian · Umm al-Qura Hijri · Diwali table"]:::client --> A{"🎯 activeFestival"}:::client
  H --> A
  P["🔗 ?festive=id preview"]:::client --> A
  A --> B["🖼️ FestiveBackdrop<br/>canvas behind content"]:::ui
  A --> G["🎉 FestiveBanner<br/>translated default or owner text"]:::ui
  classDef owner fill:#7c3aed,stroke:#c4b5fd,color:#fff
  classDef data fill:#0f766e,stroke:#5eead4,color:#fff
  classDef client fill:#1d4ed8,stroke:#93c5fd,color:#fff
  classDef ui fill:#b45309,stroke:#fcd34d,color:#fff
```

- **Dates** (`src/utils/festiveCalendar.ts`): Islamic dates come from the browser's `Intl` Umm al-Qura calendar, so there is no table to maintain. A festival forced **On** wins; otherwise the first **Auto** festival whose dates match today. One festival can be forced on at a time.
- **Scenes** (`src/festive/festiveScenes.ts`): one canvas fixed behind the page (`.site-theme` is `isolate`; section backgrounds go transparent under `.festive-on`). Light-theme colours, about half the particles on phones, device-pixel ratio capped at 1.5 / 2, ~60 fps cap, paused when the tab is hidden, and a still frame for `prefers-reduced-motion`. Hidden inside the Owner Console and when printing.
- **Banner**: default greetings are in the translation catalog (all 8 languages); owner text is shown exactly as written (`translate="no"`), and `{year}` becomes the year being celebrated. Visitors can dismiss it (remembered per festival per year) or turn the effects off (remembered on the device).
- **Rules**: public read; owner-only write with a strict schema (known festival ids, `mode` in auto / on / off, title ≤ 80, subtitle ≤ 160, `updatedByUid` = caller, `updatedAt` = request time). Saves are audited as `settings_updated`; the doc is included in Backup & Restore.
- **Owner Assistant:** `festive.get` and `festive.patch` (`server/ownerAssistantFestive.ts`, primary owner only, Confirm card) read and change the same doc: master switch, each festival's auto / on / off, banner and text. Turning one festival on sets any other forced-on festival back to auto.

---

## 🔎 SEO & crawler snapshot

`server/seoSnapshot.ts` runs on every SPA HTML response (dev and prod):

- Replaces the static JSON-LD with a `@graph` of **ProfilePage + WebSite + Person** (job title, employer, location, `alumniOf`, `knowsAbout`, `hasCredential` for each certification, awards, LinkedIn). `<` is escaped so data cannot close the script tag.
- Adds `hreflang` alternates for all 8 locales + `x-default`; `?lang=<locale>` pages get a self-referencing canonical and matching `<html lang>` (only real locales are accepted). `public/sitemap.xml` lists the same alternates.
- For known search / link-preview user agents (Googlebot, Bingbot, DuckDuckBot, Applebot, LinkedInBot, Twitterbot, facebookexternalhit, Slackbot, Discord, WhatsApp, …) puts a semantic HTML snapshot (headings, experience, skills, certifications, honors, education, contact) inside `#root`; React replaces it on the client. AI training crawlers are not in the list and stay blocked in `robots.txt`; the `noai, noimageai, noarchive` robots meta is kept.

---

## 👑 Owner Backup & Restore

Governance → **Backup & Restore** (`OwnerBackupPanel.tsx`), primary owner only (delegates get 403).

| Route | Purpose |
|-------|---------|
| `GET /api/owner/backup` | JSON download: Site Controls, festive themes, the 6 CMS collections (deleted items skipped), hidden seed items, access rules. No inquiries, CV downloads, chats, audit logs, delegates or translations. |
| `POST /api/owner/backup/restore` | `{ backup, apply: false }` → dry-run preview (create / update / unchanged per item, settings that change, invalid items). `apply: true` → applies settings, festive themes, CMS, hidden items, rules, then refreshes the server rules policy. |

`server/ownerBackup.ts` re-validates every item with the console's own planners (`planCmsUpsert`, `planRulesAdd`, `sanitizePortfolioSettings`), so the Admin SDK never writes anything a console edit could not. Restore never deletes. Limits: 2 MB body (only for requests with a bearer token), 500 items per collection, 10 requests per window. Each restore writes an audit entry. The Owner Assistant can describe what a backup would contain (`backup.summary`).

---

## 🌍 Site languages

The visitor site is available in en-US, en-GB, hi-IN, te-IN, kn-IN, ta-IN, ur-IN and ar-SA (RTL for Urdu / Arabic). `scripts/i18n-extract.mjs` builds `src/i18n/catalog.en.json` from visitor components (Owner Console files are excluded and stay English); `scripts/i18n-translate.mjs` drafts translations into `src/i18n/dictionaries/*.json`; `src/i18n/domTranslator.ts` applies them at runtime and skips anything marked `translate="no"`. The owner picks live languages in Site Controls and can correct CMS text in the Site Translations panel.

---

## 🔭 Observability surface

| Endpoint | Audience | Contents |
|----------|----------|----------|
| `GET /api/status` | Public | Controls, bot protection, gold-path score, `observability` snapshot, `metricsPath` |
| `GET /api/health` | Ops | Gold-path checklist; may 503 under `STRICT_PROD_HARDENING` |
| `GET /api/metrics` | Scrapers / ops | Prometheus counters (OTP, chat RAG/LLM, voice, CSP, HTTP); production requires `METRICS_TOKEN` Bearer |
| `GET /api/uptime` | External monitors (UptimeRobot) | Lightweight probe; 503 under `STRICT_PROD_HARDENING` if gold path incomplete |
| `GET /api/owner/observability` | Owner | Authenticated richer view |
| `POST /api/engagement/track` | Public (rate-limited) | Architecture / PWA / digital-card engagement beacons → durable site telemetry |
| `POST /api/telemetry/insights` | Public (rate-limited) | Web Vitals + section time + scroll depth + skill filters + arcade players / plays / top scores → durable counters |
| `GET /api/owner/telemetry` | Owner | Funnel, pageviews, OG shares, engagement + `insights` summary |

---

## 🗺️ Module map

| Path | Responsibility |
|------|----------------|
| `server.ts` | HTTP routes, OTP, chat, owner reply binding, health/status/uptime/metrics |
| `server/security.ts` | Headers, CSP reports, Turnstile, honeypot, origin checks |
| `server/distributedStore.ts` | Upstash rate limits (fail-closed), policy, OTP/session KV helpers |
| `server/telemetry.ts` | IP/ASN risk, MX/phone checks, Redis-backed OTP bridge |
| `server/observability.ts` | Request IDs, structured logs, Prometheus counters, Sentry/Slack hooks |
| `server/chatLimits.ts` | Per-visitor question / LLM / live caps (Redis-shared) |
| `server/chatKnowledge.ts` | Curated knowledge chunks + keyword ranking + concise answers |
| `server/portfolioVector.ts` | Upstash Vector RAG (embed/sync/query) + keyword hybrid fallback |
| `server/grokLlm.ts` | Optional AI enrichment of visitor chat answers |
| `server/llm/` | Grok and Claude clients, failover, provider health, owner settings endpoints |
| `.github/workflows/ci.yml` | Separate PR checks (SemVer, typecheck, tests, coverage, CSP, bundle size, rules, SAST, Docker/Trivy); `main`: deploy Cloud Run — see [CI.md](./CI.md) |
| `scripts/ci-bundle-size.mjs` | JS budget (~9.5 MiB total / ~3.0 MiB largest; Mermaid v12 and arcade lazy chunks) |
| `server/secretBundle.ts` | Spreads the one combined secret (`APP_SECRETS`) into the environment at startup |
| `scripts/site-settings.mjs` | Change values in the combined secret `portfolio-secrets` |
| `scripts/cleanup-images.mjs` | Delete old Cloud Run images after a deploy; keeps the 2 newest and the live one |
| `scripts/setup-github-actions-deploy.sh` | One-time WIF + deploy SA for GitHub → Cloud Run |
| `server/chatSessions.ts` | Live session store + disk + Redis hot cache + Firestore `owner_metrics/chat_cache` |
| `server/ownerDurableState.ts` | Merge/sanitize helpers for durable pageviews / OG / engagement / chat snapshots |
| `owner_metrics/*` (Firestore) | Durable `site` (pageviews/OG/architecture/PWA/vcf/qr/social) + `chat_cache`; Admin SDK write, owner read |
| `src/data/architectureIntegrations.ts` | Integrations catalog (used-for / secures-how / diagram node ids) |
| `src/utils/engagementTelemetry.ts` | Client beacons for architecture / PWA / digital-card downloads |
| `server/chatReceipt.ts` | Header-based session receipt extraction |
| `server/ownerNotify.ts` | Urgent / warning / digest router |
| `server/firebaseAdmin.ts` | Admin SDK PII writes + inquiry reply binding |
| `src/components/ChatWidget.tsx` | Visitor chat UI + Turnstile + dual voice |
| `src/components/OwnerConsolePage.tsx` | Full-page owner console + Portfolio CMS hub |
| `src/components/SecurityArchitectureModal.tsx` | Portfolio Architecture hub — overview, platform, integrations, security, flows, live status (`#architecture` / `#security`) |
| `src/components/ArchitectureMap.tsx` | Colorful, clickable full-stack map (HTML, theme-aware) |
| `src/components/RoleFitModal.tsx` · `server/roleFit.ts` | Role-fit matcher UI · requirement extraction, grounding, prompt, reply validation |
| `src/utils/siteInsights.ts` · `src/utils/siteInsightsBeacon.ts` | Web Vitals / engagement types, validation, aggregation, summaries · browser beacon |
| `src/components/OwnerInsightsPanel.tsx` | Performance & engagement dashboard (in Visitor Funnel) |
| `src/arcade/` · `src/components/ArcadeSection.tsx` · `src/components/OwnerArcadeField.tsx` | Engineering Arcade: catalog, engine, launcher / shell, 10 lazy games · page section · Site Controls field with preview |
| `src/data/caseStudies.ts` · `src/components/CaseStudies.tsx` · `src/components/CaseStudyDiagrams.tsx` | Generic public case studies (`#case-studies`) with colorful workflow maps, flowcharts and sequence diagrams. Site Controls can turn the section off or choose which write-ups visitors see |
| `server/seoSnapshot.ts` | JSON-LD, hreflang, self-canonical `?lang=`, crawler snapshot |
| `server/ownerBackup.ts` · `server/ownerBackupServer.ts` · `src/components/OwnerBackupPanel.tsx` | Backup build / parse / plan / apply · routes · owner UI |
| `src/components/SecurityMermaidChart.tsx` | Lazy Mermaid + DOMPurify SVG sanitize |
| `src/contexts/PortfolioContentContext.tsx` | CMS listeners, seed hides, `cms_mutated` audits |
| `src/utils/portfolioContentMerge.ts` | Seed + cloud merge / soft-delete semantics |
| `src/utils/ownerConsoleRouting.ts` | `#owner/cms/<tab>`, `#owner/assistant`, legacy hash parse |
| `src/utils/ownerGovernance.ts` | Settings sanitize + access rules + feature toggles |
| `src/utils/ownerAssistantPermissions.ts` | Delegate area read/write matrix + `canAssistantAccess` |
| `src/components/OwnerAssistantPanel.tsx` | Owner Assistant UI (text / PTT / Live + confirm cards) |
| `server/ownerAssistantHandlers.ts` | `/api/owner/assistant/*` HTTP handlers |
| `server/ownerAssistantPending.ts` | TTL pending write store (confirm protocol) |
| `firestore.rules` | Deny-by-default; CMS public non-deleted; Admin-only PII creates |
| `firestore.indexes.json` | Announcements + CMS `deleted`+`updatedAt` composites |
| `docs/` | Architecture, security config, costs, assessment, CI |

---

## 🛡️ Security control summary

```mermaid
mindmap
  root((Defense in depth))
    Edge
      CSP / HSTS
      Origin + Sec-Fetch-Site
      Bot UA blocklist
      Fail-closed Redis RL
    Identity
      Firebase Google owner
      HMAC OTP challenges
      Chat receipts in headers
      Turnstile on forms + live start
    Data
      Firestore field schemas
      PII collections owner-only
      Public announcements filter
      CMS non-deleted + seed hides
      Reply bound to inquiry email
    Abuse
      Honeypot
      Per-IP + per-email buckets
      Chat caps by IP/email
      Incident mode kill-switch
    Observe
      Request IDs + JSON logs
      Prometheus /api/metrics
      CSP report-uri
      Sentry / Slack hooks
```

---

## 🧪 Test layout

| Suite | Covers |
|-------|--------|
| `server/*.test.ts` | Security, chat limits/receipts/sessions/knowledge, Vector RAG, Grok LLM, notify, Redis, voice, **owner assistant** (tools, pending, LLM, voice) |
| `src/utils/*.test.ts` | Governance, announcements, CV/ATS, phone, skills, tracking, routing, **ownerAssistantPermissions** |
| `src/theme/*.test.ts` | Theme/accent packs (including amber hover-remap regression) |
| `src/arcade/**/*.test.ts` | Arcade catalog, engine (fit, swipe, RNG, scores) and each game's pure rules |
| `firestore.rules.test.ts` | Firestore rules unit tests (emulator via `npm run test:rules`) |
| `e2e/*.spec.ts` | Playwright + axe on desktop / tablet / mobile × 4 themes: smoke, features, role fit, chat, command palette, languages, security, skill share, a11y |
| `e2e-arcade/*.spec.ts` | Every arcade game's walkthrough and play on phone and tablet both ways up / laptop / 4K in light / dark × cyan / amber (Vite dev + `arcade-preview.html`) |

| Script | Purpose |
|--------|---------|
| `npm test` | Unit tests (Vitest) |
| `npm run test:coverage` | Coverage + thresholds (`server/`, `src/utils/`, `src/theme/`) |
| `npm run test:rules` | Firestore rules tests under Firebase emulator |
| `npm run lint` | TypeScript (`tsc --noEmit`) |
| `npm run lint:rules` | Firestore rules ESLint |
| `npm run security:audit` | Production dependency audit |
| `npm run ci:csp-smoke` | Start prod server; assert CSP / security headers |
| `npm run ci:bundle-size` | JS asset size budgets |
| `npm run test:e2e` | Playwright + axe E2E (needs `dist/`) |
| `npm run test:e2e:arcade` | Arcade games across devices and themes |

---

## 🚢 CI/CD

Full per-check documentation: **[CI.md](./CI.md)**.

Each item below is a **separate GitHub Actions check** (`.github/workflows/ci.yml`):

| Check | When | What |
|-------|------|------|
| **SemVer tag** | PR only | Fail if `package.json` version already has a released `v*` tag |
| **Typecheck** | PR + `main` | `tsc --noEmit` |
| **Firestore rules lint** | PR + `main` | ESLint on `*.rules` + `firestore.indexes.json` validate |
| **Unit tests** | PR + `main` | Vitest |
| **Coverage** | PR + `main` | Vitest coverage thresholds |
| **npm audit** | PR + `main` | High+ production advisories |
| **Production build** | PR + `main` | Vite build → `dist` artifact |
| **CSP headers smoke** | PR + `main` | Live prod CSP must include `wss://api.x.ai`, `media-src`, core headers |
| **Bundle size** | PR + `main` | JS asset budgets (~9.5 MiB total) |
| **E2E + accessibility** | PR + `main` | Playwright + axe WCAG 2.1 AA on 3 viewports × 4 themes |
| **Firestore rules tests** | PR + `main` | Emulator + `@firebase/rules-unit-testing` |
| **Gitleaks** | PR + `main` | Secret scan (working tree) |
| **Bandit** | PR + `main` | Python SAST (if any `.py`) |
| **Semgrep** | PR + `main` | JS/TS security-audit rulesets |
| **Code Guard (CodeQL)** | PR + `main` | CodeQL analyze |
| **Docker build** | After gates | Local image (no push) |
| **Trivy scan** | After Docker | CRITICAL/HIGH image vulns |
| **Deploy Cloud Run** | `main` push only | WIF → Firestore rules/indexes deploy → Cloud Run image + smoke + GitHub Release + old-image clean-up |

Auth: GitHub secrets `GCP_WORKLOAD_IDENTITY_PROVIDER` + `GCP_SERVICE_ACCOUNT`; vars `GCP_PROJECT` / `GCP_REGION` / `CLOUD_RUN_SERVICE`. Deploy SA also holds `roles/firebaserules.admin` + `roles/datastore.indexAdmin` for rules/indexes deploy, and `roles/artifactregistry.repoAdmin` on the image store for the clean-up. `main` accepts only pull requests approved by the owner.

Maturity scores: [PORTFOLIO_ASSESSMENT.md](./PORTFOLIO_ASSESSMENT.md) — Security ~98 · Observability ~99 · Feature polish ~98 · Overall ~98. Reassessed 2026-12-20 evening PT: 22 of 30 uptime days elapsed; no open CodeQL warnings.
