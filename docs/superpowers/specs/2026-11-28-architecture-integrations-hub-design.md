# Portfolio Architecture — Integrations Hub + Voice Flows

**Date:** 2026-11-28  
**Status:** Implemented (v1.2.1)  

**Approach:** B — Integrations catalog + richer Mermaid diagram (approved)  
**Add-ons:** Push-to-talk (PTT) + Live speech-to-speech (S2S) E2E flows; owner enable + OTP gate for the architecture hub

## Problem

The Portfolio Architecture modal (`#architecture` / `#security`) shows a Full-stack Mermaid chart with some external tools named, but it does not clearly answer:

1. **What** external tools we use  
2. **What for** (product purpose)  
3. **How we secure** each integration  
4. How **PTT** and **Live S2S** voice paths differ from text chat  
5. Whether the map itself is **on/off** and **OTP-gated** (today it is always public via hash — no owner control)  
6. Owner Console has no funnel for **who verified and opened Architecture** or **who verified and installed the PWA**

Visitors and reviewers need a comprehensive, interactive map — not only security layers. Owners need Site Controls to enable/disable it and to require OTP (beyond the verify gate) or not, plus **stats** for verified architecture views and PWA installs.

## Goals

Ship **end-to-end** in one implementation (not a partial slice):

- Add an **Integrations** hub tab as the catalog source of truth for every external tool.
- Enrich the Full-stack diagram with clearer service names + an Observability subgraph.
- Wire diagram clicks to Integrations detail (and link to Security layers).
- Add **PTT** and **Live S2S** sequence diagrams under Flows that show the **complete path** (visitor → edge/gates → Express → providers → captions/owner), not truncated stubs.
- Keep Overview copy as a short architecture story that matches those E2E paths.
- Owner **enable/disable** Portfolio Architecture + **require OTP** toggle (defaults: **enabled + OTP required**).
- Owner Console **stats**: verified visitors who opened Portfolio Architecture; verified visitors who installed / completed PWA install.
- Never expose secrets — only public purpose / security posture / `/api/status` booleans.

## Non-goals

- Custom graph engine (keep Mermaid)
- New status endpoints beyond existing access-config / policy sync patterns
- Rewriting Platform / Security layer prose wholesale
- Showing API keys, tokens, or env values
- Splitting Integrations / voice / access-control across separate PRs — deliver together

## Hub information architecture

| Tab | Role |
|-----|------|
| Overview | Short architecture summary + system diagram + pillar shortcuts + readiness teaser |
| Platform | Existing platform pillars |
| **Integrations** *(new)* | Filterable catalog + detail panel |
| Security | Existing four layers + controls |
| Flows | Full stack · Security flow · OTP · Chat/RAG · **PTT** · **Live S2S** |
| Live status | Existing gold-path readiness |

## Data model

```ts
type IntegrationCategory =
  | 'edge'
  | 'compute'
  | 'data'
  | 'ai'
  | 'messaging'
  | 'observability'
  | 'delivery';

interface Integration {
  id: string;
  name: string;
  category: IntegrationCategory;
  usedFor: string;          // one-line product purpose
  securesHow: string;       // how this surface is hardened / constrained
  diagramNodes: string[];   // Mermaid node ids that select this entry
  statusKey?: keyof ControlStatus; // optional live boolean
  layer?: LayerId;          // optional Security tab deep-link
}
```

### Initial catalog (minimum set)

| id | name | category | usedFor (summary) |
|----|------|----------|-------------------|
| cloudflare | Cloudflare | edge | TLS terminate, Bot Fight, Block AI Bots |
| turnstile | Cloudflare Turnstile | edge | Human challenge on OTP / CV / chat gates |
| cloud-run | Google Cloud Run | compute | Express origin (SPA + API) |
| firebase-auth | Firebase Auth | data | Owner Google Sign-In |
| firestore | Cloud Firestore | data | Leads, CMS, announcements, audit |
| app-check | Firebase App Check | data | Attested clients when configured |
| upstash-redis | Upstash Redis | data | OTP challenges, rate limits, shared quotas |
| upstash-vector | Upstash Vector | data | RAG chunks for grounded chat |
| grok | Grok (xAI) | ai | Chat enrichment + Live S2S realtime |
| whisper | Groq Whisper | ai | PTT speech → text |
| elevenlabs | ElevenLabs | ai | PTT / chat TTS playback |
| resend | Resend / SMTP | messaging | OTP + owner reply mail |
| github-actions | GitHub Actions | delivery | CI, WIF deploy, Firestore rules |
| sentry | Sentry | observability | Error telemetry |
| slack | Slack webhooks | observability | Urgent / warning alerts |
| uptime-robot | UptimeRobot | observability | Probes `/api/uptime` |
| prometheus | Prometheus metrics | observability | Scrapes `/api/metrics` |

Exact copy can be tightened in implementation; each row must include `securesHow`.

## UI behavior

### Integrations tab

1. Category filter chips (All + each category).
2. Compact list/cards: name, category, one-line `usedFor`, optional status pill.
3. Selecting a row opens a **detail panel**:
   - Purpose (`usedFor`)
   - Security role (`securesHow`)
   - Live status (if `statusKey` present)
   - Actions: “View security layer” (when `layer` set), “Show on diagram” (switch Overview + highlight / re-select)
4. No cards-for-decoration in the hero of the modal; list rows are the interaction surface.

### Diagram enrichment (`SYSTEM_CHART`)

- Rename nodes so services are obvious (e.g. `Turnstile`, `Firestore`, `Upstash Redis`, `Upstash Vector`, `Grok`, `Whisper`, `ElevenLabs`, `Resend`, `Sentry`, `Slack`).
- Add subgraph **Observability** (Sentry · Slack · Metrics · Uptime).
- `onNodeClick` resolves via `diagramNodes` → select Integration → set hub tab to `integrations`. Prefer Integrations over jumping straight to Security; detail panel links to Security.

### Overview

- Add a 2–3 sentence architecture summary above the system chart (browser → Cloudflare/Cloud Run → Express → Firestore/Redis/Vector → AI/mail → observability).
- Tip text: “Click a node → Integrations detail”.

### Flows — end-to-end journeys

Keep existing: Full stack · Security flow · OTP · Chat / RAG.  
Add: **PTT** · **Live S2S**. Each voice tab is a full Mermaid `sequenceDiagram` (autonumber) covering gate → providers → response → owner visibility.

#### Chat / RAG (existing — ensure E2E labels)

Visitor → ChatWidget → Express (OTP/receipt) → Upstash Vector → optional Grok enrich → answer + follow-ups → optional owner handoff.

#### Push-to-talk (PTT) — end-to-end

Actors: Visitor · ChatWidget · Edge (Turnstile/UA as applicable) · Express · Redis · Whisper (Groq) · Vector · Grok (optional) · ElevenLabs · Owner Chat

1. Visitor authenticated for chat (OTP / receipt header already established).
2. Visitor holds PTT; browser captures audio (barge-in can cancel in-flight turn).
3. Request hits Express; **fail-closed Redis** enforces PTT turn quotas / incident switches.
4. Express → **Groq Whisper** (STT) → transcript.
5. Transcript → **Upstash Vector** RAG (+ optional **Grok** text enrich).
6. Reply text → **ElevenLabs** TTS → browser playback + on-screen captions.
7. Turn metadata / captions tagged **PTT** in Owner Chat (**no raw audio persisted**).

#### Live speech-to-speech (S2S) — end-to-end

Actors: Visitor · ChatWidget · Express · Redis · Grok Live (xAI WSS) · Owner Chat

1. Visitor starts Live S2S after chat gate; Express checks **session + minute quotas** in Redis.
2. Browser realtime path allowed only via CSP (`wss://api.x.ai`); policy/incident switches can deny.
3. Bidirectional audio via **Grok Live S2S**; Express remains the policy/quota authority.
4. Captions / session stats tagged **S2S** in Owner Chat (**no raw audio archive**).
5. Owner Console surfaces S2S sessions / minutes / window counters.

Shared callouts on both voice diagrams: **OTP/receipt · Redis quotas · CSP allowlist · no raw audio storage · Owner Console PTT/S2S filters**.

## Interaction map

| Source | Action |
|--------|--------|
| Overview Mermaid node | → Integrations tab + select matching integration |
| Flows Mermaid (where mapped) | → Integrations when node maps; else Security layer (legacy) |
| Integrations “View security layer” | → Security tab + layer |
| Live status control with `statusKey` | Optional deep-link → Integrations entry |

## Access control (owner Site Controls)

Follow the same pattern as chat/contact/CV OTP toggles (`docs/superpowers/specs/2026-11-21-otp-require-toggles-design.md`).

### Portfolio settings fields

| Field | Default | Meaning |
|-------|---------|---------|
| `enablePortfolioArchitecture` | **`true`** | When false: hide nav/footer/command-palette entry; `#architecture` / `#security` do not open the modal (show disabled/unavailable UX). |
| `requireOtpForArchitecture` | **`true`** | When true: opening the map requires the visitor verify gate (OTP), same family as other surfaces. When false: map opens without OTP. |

**Resolved product default:** **B — enabled + require OTP** (stricter than today’s always-public hash).

### Owner console UX

In Site Controls (alongside other feature / OTP toggles):

1. **Enable Portfolio Architecture**  
2. **Require OTP for Portfolio Architecture** (disabled/irrelevant in UI when the feature itself is off; still persist both booleans)

Warn clearly when OTP is off: architecture map is publicly readable without email verification.

### Client behavior

- Gate all entry points on `enablePortfolioArchitecture`: Navbar / Footer / Command Palette / hash deep links / any “Architecture” CTA.
- When enabled and `requireOtpForArchitecture` is true: before opening `SecurityArchitectureModal`, run the existing visitor verify / OTP flow (reuse access-config + receipt patterns used by chat/contact/CV — do not invent a parallel auth system). After successful verify, open the modal; deep links wait until verified.
- When enabled and OTP not required: open modal immediately (current UX).
- Owner Console itself is already owner-authenticated; owners can always open the map from owner tooling if we expose it there — visitor gates do not apply to signed-in owners.

### Server / policy

- Extend `PortfolioSettings`, sanitize/defaults, Redis policy sync, `/api/access-config` (or equivalent) so the client receives effective `enablePortfolioArchitecture` + `requireOtpForArchitecture`.
- Incident mode: if architecture remains enabled, **force `requireOtpForArchitecture` effective true** (same lockdown pattern as other OTP surfaces). Optionally keep the map reachable under incident with OTP only — do not silently disable unless product later asks.
- Firestore rules: accept the two new bools in `isValidPortfolioSettings` (`hasAll` / `hasOnly` updates + tests).

### Architecture hub content note

Overview / Integrations copy may mention that visitor access is owner-controlled (enable + OTP) without exposing policy secrets.

## Owner Console stats (funnel / governance)

Track **verified** engagement — not anonymous raw clicks — so numbers align with OTP/receipt identity (same family as CV download logs / chat usage).

### Metrics (minimum)

| Metric | Meaning |
|--------|---------|
| `architectureViews` (all-time + window) | Count of Portfolio Architecture **opens after verify** (when OTP required) or opens while enabled (when OTP not required — still attach receipt/email if a session exists). Prefer **unique visitors per window** for “members” + total opens as a secondary counter. |
| `architectureUniqueVisitors` | Distinct verified emails / receipt subjects who opened the map in the window / all-time. |
| `pwaInstalls` (all-time + window) | Count of successful PWA install completions (`appinstalled` and/or confirmed install flow after AccessGate unlock). |
| `pwaUniqueInstallers` | Distinct verified emails / receipt subjects who completed install. |

### Instrumentation

1. **Architecture** — After gate success (or immediately when OTP not required) and modal actually opens, POST/beacon a server-recorded event (Admin SDK write), e.g. `architecture_views` or extend existing telemetry collections. Include timestamp, hashed/normalized email or receipt id, theme optional — **no secrets**. Dedupe unique visitors by identity key per day/window in aggregation.
2. **PWA** — On `appinstalled` and/or successful install confirmation after PWA AccessGate unlock (`AccessGateModal` / `PWAInstallButton` / `usePWAInstall`), record `pwa_installs` the same way. Manual “Add to Home Screen” without `appinstalled` may only count when the unlock+guide flow completes with an explicit “Installed” confirm if the browser does not fire the event (document that limitation in Owner UI helper text).

### Owner UI

- Funnel / Site analytics panel (or adjacent card): show Architecture views + unique members; PWA installs + unique installers (all-time and current rate window if one exists).
- Optional recent list (email redacted / truncated) is **out of scope** unless trivial; counters first.
- Respect `enableSiteTelemetry` / existing telemetry kill switches if present — do not record when telemetry is disabled by owner policy.

### Security / privacy

- Server-side write only (client cannot invent inflated counters via open Firestore rules).
- Store minimal identity (email already collected at OTP, or receipt id); no raw audio, no tokens.
- Incident mode does not erase history; it may pause new public access per enable/OTP rules.

### Persistence (Owner Console — non-negotiable)

Everything the owner configures or sees as stats must **survive Cloud Run restarts / multi-instance hops**:

| Surface | Persist how |
|---------|-------------|
| `enablePortfolioArchitecture`, `requireOtpForArchitecture`, and all other Site Controls | Existing `PortfolioSettings` → Firestore + Redis policy sync (same path as chat/OTP toggles) |
| Architecture view + PWA install events / unique counters | Durable Admin SDK writes (dedicated collection or telemetry docs) + aggregate into Owner Funnel; **not** memory-only |
| Existing Owner Chat / PTT / S2S transcripts & voice stats | Keep Redis hot cache + Firestore durable snapshot; raise message retention so voice captions are not truncated mid-session |

No “UI-only” toggles or counters that reset on deploy.

## Files (expected touch set)

- `src/components/SecurityArchitectureModal.tsx` — tabs, catalog UI, charts, PTT/S2S sequences
- `src/components/SecurityMermaidChart.tsx` — only if click mapping needs extension
- `src/data/architectureIntegrations.ts` — catalog module (preferred)
- `src/utils/ownerGovernance.ts` (+ Site Controls UI) — new settings + labels
- `src/contexts/FirebaseContext.tsx` / policy sync — persist + effective settings
- `server.ts` — access-config / runtime policy defaults for the two flags
- `firestore.rules` (+ rules tests) — settings schema
- Entry points: `App.tsx` hash open, `Navbar` / `Footer` / Command Palette — honor enable + OTP gate
- PWA: `PWAInstallButton.tsx` / `usePWAInstall.ts` / `AccessGateModal.tsx` — install event logging after verify
- Owner funnel / governance panels — Architecture + PWA counters
- Server Admin write path + Firestore rules for new event collections (or extend existing telemetry docs)
- `docs/ARCHITECTURE.md` — short pointer (optional, same PR if small)

## Acceptance criteria

1. Integrations tab lists all catalog entries with purpose + security one-liners.
2. Full-stack diagram includes Observability and named external tools; node click opens Integrations detail.
3. Flows includes **PTT** and **Live S2S** **end-to-end** sequence diagrams (gate → providers → captions/owner), naming Whisper / ElevenLabs / Grok Live / Redis quotas / no raw audio.
4. Overview has a short architecture summary aligned with those E2E paths.
5. Owner can **enable/disable** Portfolio Architecture and **require OTP or not**; defaults are **enabled + OTP required**.
6. When OTP required, `#architecture` / `#security` and UI entry points do not show the map until verify succeeds; when disabled, entry points are hidden / no-op.
7. Incident mode forces OTP required for architecture when the feature is on.
8. Owner Console shows **Architecture** verified views + unique members, and **PWA** installs + unique installers (all-time and window).
9. Events are server-recorded after verify/install; clients cannot write raw counter docs.
10. No secrets rendered; status pills only from existing `/api/status` booleans.
11. Works in dark/light + cyan/amber accents; usable on mobile (filters scroll, detail stacks).
12. Single PR delivers Integrations hub + diagram enrichment + PTT/S2S flows + access controls + owner stats together.

## Open points (resolved defaults)

- Prefer Integrations on diagram click (not Security-first) — **yes**.
- Voice flows as Mermaid sequences under Flows — **yes**.
- Catalog may live in a dedicated data module — **yes if file size warrants**.
- Access defaults — **enabled + require OTP**.
- Owner stats — Architecture views + PWA installs (unique + totals) — **yes**.
- E2E single PR including access control + stats — **yes**.

## Review

Please review this spec (`docs/superpowers/specs/2026-11-28-architecture-integrations-hub-design.md`) and reply with approval or requested edits before implementation planning.
