# Owner Portfolio Assistant

**Date:** 2026-12-12  
**Status:** Approved  
**Approach:** Tool-calling owner agent + Confirm cards (full Owner Console coverage)

## Goal

Give the primary portfolio owner (and optionally delegates) a conversational **Owner Portfolio Assistant** inside Owner Console that can perform **all Owner Console operations** via text, push-to-talk (PTT), and live speech-to-speech (S2S)—with **always-confirm** before any write.

This is a separate product surface from the visitor portfolio assistant (different auth, tools, system prompt, and quotas).

## Decisions (locked)

| Topic | Choice |
|---|---|
| Scope | Entire Owner Console (not CMS-only) |
| Mutation safety | Always confirm first (no auto-write) |
| Modalities | Text + PTT + Live S2S |
| Delegate access | Master enable + per-area **read** / **write** |
| Voice confirmation | UI tap only (voice drafts; Confirm/Cancel on screen) |
| Shell layout | Split console — `#owner/assistant` nav section (Approach A) |
| Architecture | Tool-calling agent → `pendingAction` → Confirm → existing mutation paths |

## Non-goals

- Spoken approve/cancel for writes (UI Confirm/Cancel only)
- Sharing Owner Assistant with visitors
- Auto-executing mutations without Confirm
- Replacing the existing form-based CMS / Site Controls UI (assistant is additive)
- Storing raw audio

## Product surface

- New Owner Console section: `#owner/assistant` (added to `OWNER_CONSOLE_SECTIONS`)
- Desktop/tablet: left Owner nav + assistant main pane (split)
- Mobile: full-width assistant stack; Confirm/Cancel full-width stacked buttons
- Header modality chips: Text / PTT / Live S2S
- Composer: text input + Send + voice affordances
- **Confirm card** appears in-thread when a write is proposed

Mockup references (brainstorm): desktop / tablet / mobile confirm-card layouts under `.superpowers/brainstorm/` (not shipped assets).

## Actors & permissions

### Feature flag

- `enableOwnerAssistant` must be on for the Assistant section and APIs to be available (primary owner and delegates).
- When the flag is off, `#owner/assistant` is hidden and assistant routes return 503.

### Primary owner

- When the feature is on: full read/write across all areas (no per-area matrix needed)
- Sole actor who may **write** `delegates` (add/remove delegates, edit assistant permissions)

### Delegates

Requires all of:

1. `enableOwnerAssistant` is on
2. `enableOwnerAssistantForDelegates` is on
3. Per-delegate permission map grants the needed **read** and/or **write** for the tool area

Write implies read for that area.

### Visitors / unverified users

- No access to Owner Assistant routes or UI

### Per-area matrix

| Area key | Maps to console | Read | Write (Confirm required) |
|---|---|---|---|
| `cms` | CMS tabs | List/get portfolio CMS entities | Upsert / soft-delete / seed-hide restore |
| `settings` | Site Controls | Get portfolio settings/policy | Patch toggles, models, quotas, alert prefs |
| `rules` | Access rules | List rules | Add / remove allow·block rules |
| `messages` | Messages / CRM | List/search messages | Triage, notes, CRM fields, reply helpers |
| `downloads` | CV analytics / downloads | List logs | Delete log (if UI allows); quick allow/block from log |
| `chat` | Owner chat | Sessions/transcripts | Close session, owner reply, handoff actions already supported |
| `funnel` | Funnel | Stats / aggregates | — (read-focused; write only if a console mutation exists) |
| `alerts` | Alerts | Alert config / inbox signals | Patch alert routing / digest prefs (where console allows) |
| `audit` | Audit | List admin audit events | — (no writes) |
| `delegates` | Delegates | List delegates (owner; optional read for delegates) | Add/remove · permission edits — **primary owner only** |
| `profile` | Profile | Session / profile readouts | Non-destructive prefs if exposed in console |

### Delegates UI

Primary owner manages in **Delegates** (mirrored summary toggles in Site Controls):

- `enableOwnerAssistantForDelegates` master switch
- Per delegate: area checkboxes **Read** / **Write**
- Audit action: `delegate_assistant_permissions_updated`

## Architecture

```
Owner/Delegate (text | PTT | S2S)
  → Owner Assistant UI (#owner/assistant)
  → /api/owner/assistant/*  (Firebase owner session + server session)
  → Permission gate (primary | delegate matrix)
  → Owner LLM + tools
       ├─ read tools → grounded answer
       └─ write tools → pendingAction (no side effects yet)
  → Confirm card in UI
  → POST /api/owner/assistant/confirm { actionId }
  → Existing mutation helpers (CMS, settings, rules, triage, …)
  → admin_audit_logs + owner-assistant transcript
```

### Pending action protocol

Write tools never mutate. They return:

```ts
{
  actionId: string;
  area: OwnerAssistantArea;
  op: string;
  summary: string;
  before: unknown;
  after: unknown;
  risk: 'low' | 'medium' | 'high';
  expiresAtMs: number;
  actorUid: string;
}
```

Rules:

- Bound to actor UID + owner session
- Single-use; TTL ≈ 10 minutes
- One active pending write per session (new propose cancels/supersedes prior after UI notice)
- Confirm executes; Cancel discards; expiry is soft-fail with “ask again”
- Replay of used `actionId` is rejected

### Confirm / Cancel API

- `POST /api/owner/assistant/confirm` — `{ actionId }`
- `POST /api/owner/assistant/cancel` — `{ actionId }`
- Audit (required): `owner_assistant_proposed` when a write tool creates a pendingAction; `owner_assistant_confirmed` / `owner_assistant_cancelled` on resolve

## Tool catalog (full console)

Tools are namespaced; each declares `area` + `access: 'read' | 'write'`.

### CMS (`cms`)

- `cms.list` / `cms.get` — announcements, credentials, recognition, recommendations, disciplines, experience
- `cms.upsert` → pending
- `cms.softDelete` / `cms.restoreSeed` → pending  
Validation reuses `portfolioContentValidation` / existing CMS writers; soft-delete / seed-hide invariants unchanged.

### Settings (`settings`)

- `settings.get`
- `settings.patch` → pending (Site Controls keys only; never API secrets)

### Access rules (`rules`)

- `rules.list`
- `rules.add` / `rules.remove` → pending

### Messages (`messages`)

- `messages.search` / `messages.get`
- `messages.updateTriage` / `messages.updateCrm` → pending
- `messages.draftOwnerReply` — read-only compose helper (returns draft text in chat)
- `messages.sendOwnerReply` → pending (only if console supports sending from owner)

### Downloads / analytics logs (`downloads`)

- `downloads.search` / `downloads.get`
- `downloads.delete` → pending (only if console already supports)
- `downloads.quickRule` → pending (allow/block email·domain·IP from a log row)

### Chat ops (`chat`)

- `chat.listSessions` / `chat.getTranscript`
- `chat.closeSession` / `chat.ownerReply` / `chat.handoff` → pending when mutating

### Funnel & alerts (`funnel`, `alerts`)

- `funnel.summary` (read)
- `alerts.getConfig` / `alerts.patchConfig` → pending where applicable

### Audit (`audit`)

- `audit.search` (read-only)

### Delegates (`delegates`)

- `delegates.list` (read; policy-gated)
- `delegates.add` / `delegates.remove` / `delegates.setAssistantPermissions` → pending, **primary owner only**

### Profile (`profile`)

- `profile.get` (read)
- Optional non-destructive prefs patch → pending if console supports

## Modalities

### Text

Standard chat turn against owner assistant completions endpoint; tools as above.

### PTT

Reuse visitor voice pipeline pattern (STT → agent → TTS) but:

- Owner session auth
- Owner tools + permissions
- TTS speaks draft/pending **summary only**
- Confirm remains UI-only

### Live S2S

Separate Grok Live session config from visitor S2S:

- Owner system instructions (console operator, always propose confirm for writes)
- Owner tool set (not visitor `portfolio_answer`)
- Spoken summary of pending action; **no spoken Confirm**
- Transcripts stored as owner-assistant channel (not visitor chat quotas)

## System prompt (owner)

- You are the Owner Portfolio Assistant for mohammedsufyan.com Owner Console
- Help only with Owner Console operations and published portfolio content management
- Use tools for facts and mutations; never invent IDs or settings
- Every write must go through a pending action for UI Confirm
- Respect permission denials; explain which area needs read/write
- Do not assist with visitor-jailbreak / out-of-scope personal advice

## Settings / policy keys (new)

| Key | Purpose |
|---|---|
| `enableOwnerAssistant` | Product on/off for Owner Assistant |
| `enableOwnerAssistantForDelegates` | Master delegate access |
| Per-delegate `assistantPermissions` | `{ [area]: { read: boolean, write: boolean } }` |
| Optional model overrides | Reuse or parallel owner-assistant LLM / voice model fields if needed |

Persist via existing portfolio settings / Firestore admin docs + policy sync patterns.

## Security invariants

1. Owner Firebase auth + server owner session required on every assistant route  
2. Permission check before every tool  
3. Visitor chat routes must not accept owner tools or pending actions  
4. Pending actions: actor-bound, single-use, TTL, no replay  
5. Mutations go through existing validated writers (CMS schema, rules validators, etc.)  
6. Separate rate limits from visitor chat  
7. No raw audio storage; CSP allowlists unchanged in spirit  
8. Audit every confirm/cancel and permission change  

## UX details

### Confirm card

- Label: `PENDING WRITE · {AREA}` (+ risk)
- Body: action summary + before → after
- Actions: Confirm / Cancel
- Desktop/tablet: inline buttons; mobile: stacked full-width
- High-risk (block IP, delete, delegates, destructive settings): stronger color treatment

### Errors

- Permission denied → name area + needed access  
- Validation failure → do not create pendingAction (or create failed draft message)  
- Expired/used actionId → ask user to re-run the request  
- Voice disconnect → pending card remains until TTL/cancel  

## Rollout phases (one feature, staged slices)

All phases are part of this design; implementation may land as stacked PRs:

1. **Foundation** — `#owner/assistant` section, auth, permission model storage, text chat, pendingAction confirm protocol, audit hooks  
2. **CMS tools** — full CMS coverage via assistant  
3. **Governance** — Settings + Access Rules tools  
4. **Ops** — Messages, Downloads, Chat ops, Funnel/Alerts  
5. **Delegates + Audit** — permission editor UI; owner-only delegate tools; audit read  
6. **Voice** — PTT then Live S2S on the same confirm protocol  

SemVer: bump `package.json` per merge as usual.

## Testing plan

- Unit: permission matrix; pendingAction TTL/replay/single-use; tool area mapping  
- Integration: confirm calls real mutation helpers; cancel has no side effects  
- UI: split layout desktop/tablet; mobile stacked confirms; modality chips  
- Delegate: write denied without permission; read-only cannot confirm writes  
- Security: unauthenticated / visitor cannot hit `/api/owner/assistant/*`  
- Voice: PTT/S2S produce pending cards without auto-write  
- Regression: visitor portfolio assistant scope gate unchanged  

## Implementation defaults (resolved)

- Store `assistantPermissions` on each `AdminDelegateRecord` (optional field; missing ⇒ no assistant access for that delegate even if master toggle is on)
- Funnel tools are read-only unless a console write API already exists
- Owner assistant LLM starts on the same Grok chat-completions stack as enrichment; Site Controls may add overrides in a follow-up slice
- Pending-action store: server memory + Redis (same durability pattern as other owner ephemeral state), keyed by `actionId`

## Success criteria

- Primary owner can drive any Owner Console write path through assistant with Confirm  
- Delegates only see/do what the matrix allows  
- No mutation occurs without UI Confirm  
- Text, PTT, and S2S all produce the same pending-action UX  
- Audit trail shows propose/confirm/cancel and permission changes  
