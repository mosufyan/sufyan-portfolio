# Owner Portfolio Assistant Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship an Owner Console Assistant (text + PTT + Live S2S) that can perform all Owner Console operations with always-confirm writes and per-delegate read/write permissions.

**Architecture:** Separate owner tool-calling agent from the visitor chat stack. Write tools create TTL-bound `pendingAction` records; UI Confirm calls existing mutation helpers. Permissions gate every tool. Voice reuses STT/TTS/Realtime patterns but never spoken-approves writes.

**Tech Stack:** TypeScript, React, Express, Vitest, Firebase Auth/Firestore, Redis (pending actions + policy), Grok chat completions + voice (STT/TTS/Realtime).

**Spec:** `docs/superpowers/specs/2026-12-12-owner-portfolio-assistant-design.md`

## Global Constraints

- Always confirm before any write (UI Confirm/Cancel only; no spoken approve).
- Primary owner: full access when `enableOwnerAssistant` is on.
- Delegates need `enableOwnerAssistantForDelegates` + per-area `{ read, write }` on `AdminDelegateRecord.assistantPermissions`.
- Visitors never access `/api/owner/assistant/*`.
- Mutations must reuse existing validated writers (CMS, settings, rules, triage, chat).
- Pending actions: actor-bound, single-use, ~10 min TTL, Redis+memory.
- SemVer bump required on each PR that merges to `main`.
- Do not weaken visitor `chatScope` portfolio-only gate.

## File map (create / modify)

| File | Responsibility |
|---|---|
| `src/utils/ownerAssistantPermissions.ts` | Area keys, matrix helpers, sanitize permissions |
| `src/utils/ownerAssistantPermissions.test.ts` | Permission unit tests |
| `src/utils/ownerGovernance.ts` | Settings flags + `AdminDelegateRecord.assistantPermissions` |
| `src/utils/ownerGovernance.test.ts` | Sanitize / defaults tests |
| `server/ownerAssistantPending.ts` | pendingAction store (create/get/consume/cancel) |
| `server/ownerAssistantPending.test.ts` | TTL / replay / actor binding |
| `server/ownerAssistantTools.ts` | Tool definitions + executors (read + pending writes) |
| `server/ownerAssistantTools.test.ts` | Tool permission + pending behavior |
| `server/ownerAssistantLlm.ts` | Owner system prompt + completions loop with tools |
| `server/ownerAssistantLlm.test.ts` | Prompt/tool-loop tests (mocked fetch) |
| `server.ts` | `/api/owner/assistant/*` routes |
| `src/components/OwnerAssistantPanel.tsx` | Split-console chat UI + confirm cards |
| `src/components/OwnerConsolePage.tsx` | `#owner/assistant` section wiring |
| `src/utils/ownerConsoleRouting.ts` | Add `assistant` section |
| `src/components/OwnerGovernancePanels.tsx` | Delegate permission checkboxes + toggles |
| `src/components/ChatConfigFields.tsx` or Site Controls | `enableOwnerAssistant*` toggles |
| `src/contexts/FirebaseContext.tsx` | Persist delegate permissions; policy sync flags |
| `firestore.rules` | Allow new settings fields + delegate permission shape |
| `server/ownerAssistantVoice.ts` | PTT + S2S bootstrap for owner tools |
| `docs/ARCHITECTURE.md` | Document owner assistant |

---

### Task 1: Permission model + settings flags

**Files:**
- Create: `src/utils/ownerAssistantPermissions.ts`
- Create: `src/utils/ownerAssistantPermissions.test.ts`
- Modify: `src/utils/ownerGovernance.ts`
- Modify: `src/utils/ownerGovernance.test.ts`

**Interfaces:**
- Produces: `OWNER_ASSISTANT_AREAS`, `OwnerAssistantArea`, `AssistantAreaPermission`, `AssistantPermissions`, `canAssistantAccess(actor, area, access)`, `sanitizeAssistantPermissions(input)`
- Extends: `PortfolioSettings` with `enableOwnerAssistant`, `enableOwnerAssistantForDelegates`; `AdminDelegateRecord` with optional `assistantPermissions`

- [ ] **Step 1: Write failing permission tests**

```ts
import { describe, expect, it } from 'vitest';
import {
  canAssistantAccess,
  sanitizeAssistantPermissions,
  OWNER_ASSISTANT_AREAS,
} from './ownerAssistantPermissions.ts';

describe('ownerAssistantPermissions', () => {
  it('lists all console areas from the spec', () => {
    expect(OWNER_ASSISTANT_AREAS).toEqual([
      'cms',
      'settings',
      'rules',
      'messages',
      'downloads',
      'chat',
      'funnel',
      'alerts',
      'audit',
      'delegates',
      'profile',
    ]);
  });

  it('primary owner has full access when feature enabled', () => {
    expect(
      canAssistantAccess(
        { kind: 'primary', featureEnabled: true },
        'cms',
        'write'
      )
    ).toBe(true);
  });

  it('denies everyone when feature disabled', () => {
    expect(
      canAssistantAccess(
        { kind: 'primary', featureEnabled: false },
        'cms',
        'read'
      )
    ).toBe(false);
  });

  it('delegate requires master + area write', () => {
    const actor = {
      kind: 'delegate' as const,
      featureEnabled: true,
      delegatesEnabled: true,
      permissions: sanitizeAssistantPermissions({
        cms: { read: true, write: true },
        audit: { read: true, write: false },
      }),
    };
    expect(canAssistantAccess(actor, 'cms', 'write')).toBe(true);
    expect(canAssistantAccess(actor, 'audit', 'write')).toBe(false);
    expect(canAssistantAccess(actor, 'settings', 'read')).toBe(false);
  });

  it('write implies read', () => {
    const perms = sanitizeAssistantPermissions({
      rules: { read: false, write: true },
    });
    expect(perms.rules).toEqual({ read: true, write: true });
  });

  it('delegates cannot gain delegates write via sanitize alone', () => {
    const perms = sanitizeAssistantPermissions({
      delegates: { read: true, write: true },
    });
    // stored shape may keep write true, but canAssistantAccess for delegate+delegates+write is false
    expect(
      canAssistantAccess(
        {
          kind: 'delegate',
          featureEnabled: true,
          delegatesEnabled: true,
          permissions: perms,
        },
        'delegates',
        'write'
      )
    ).toBe(false);
  });
});
```

- [ ] **Step 2: Run tests — expect FAIL (module missing)**

Run: `npx vitest run src/utils/ownerAssistantPermissions.test.ts`  
Expected: FAIL cannot find module

- [ ] **Step 3: Implement `ownerAssistantPermissions.ts` + governance fields**

```ts
export const OWNER_ASSISTANT_AREAS = [
  'cms',
  'settings',
  'rules',
  'messages',
  'downloads',
  'chat',
  'funnel',
  'alerts',
  'audit',
  'delegates',
  'profile',
] as const;
export type OwnerAssistantArea = (typeof OWNER_ASSISTANT_AREAS)[number];
export type AssistantAreaPermission = { read: boolean; write: boolean };
export type AssistantPermissions = Partial<
  Record<OwnerAssistantArea, AssistantAreaPermission>
>;

export function sanitizeAssistantPermissions(
  input: unknown
): AssistantPermissions {
  const out: AssistantPermissions = {};
  if (!input || typeof input !== 'object') return out;
  const raw = input as Record<string, unknown>;
  for (const area of OWNER_ASSISTANT_AREAS) {
    const row = raw[area];
    if (!row || typeof row !== 'object') continue;
    const write = Boolean((row as { write?: unknown }).write);
    const read = Boolean((row as { read?: unknown }).read) || write;
    if (read || write) out[area] = { read, write };
  }
  return out;
}

export type AssistantAccessActor =
  | { kind: 'primary'; featureEnabled: boolean }
  | {
      kind: 'delegate';
      featureEnabled: boolean;
      delegatesEnabled: boolean;
      permissions: AssistantPermissions;
    };

export function canAssistantAccess(
  actor: AssistantAccessActor,
  area: OwnerAssistantArea,
  access: 'read' | 'write'
): boolean {
  if (!actor.featureEnabled) return false;
  if (actor.kind === 'primary') return true;
  if (!actor.delegatesEnabled) return false;
  if (area === 'delegates' && access === 'write') return false;
  const perm = actor.permissions[area];
  if (!perm) return false;
  if (access === 'write') return perm.write === true;
  return perm.read === true || perm.write === true;
}
```

Also in `ownerGovernance.ts`:
- Add `enableOwnerAssistant: false`, `enableOwnerAssistantForDelegates: false` to `PortfolioSettings` + defaults + `sanitizePortfolioSettings`
- Extend `AdminDelegateRecord` with `assistantPermissions?: AssistantPermissions`
- Add labels for Site Controls

- [ ] **Step 4: Run tests — expect PASS**

Run: `npx vitest run src/utils/ownerAssistantPermissions.test.ts src/utils/ownerGovernance.test.ts`

- [ ] **Step 5: Commit**

```bash
git add src/utils/ownerAssistantPermissions.ts src/utils/ownerAssistantPermissions.test.ts src/utils/ownerGovernance.ts src/utils/ownerGovernance.test.ts
git commit -m "feat: owner assistant permission model and settings flags"
```

---

### Task 2: Pending action store

**Files:**
- Create: `server/ownerAssistantPending.ts`
- Create: `server/ownerAssistantPending.test.ts`

**Interfaces:**
- Produces: `PendingOwnerAction`, `createPendingAction`, `getPendingAction`, `consumePendingAction`, `cancelPendingAction`
- Consumes: Redis helpers already used by `server/ownerDurableState.ts` / chat limits patterns

- [ ] **Step 1: Write failing tests**

```ts
import { describe, expect, it, vi } from 'vitest';
import {
  createPendingAction,
  consumePendingAction,
  cancelPendingAction,
  getPendingAction,
  __resetPendingActionsForTests,
} from './ownerAssistantPending.ts';

describe('ownerAssistantPending', () => {
  it('creates actor-bound action and consumes once', async () => {
    __resetPendingActionsForTests();
    const pending = await createPendingAction({
      actorUid: 'owner1',
      area: 'cms',
      op: 'cms.upsert',
      summary: 'Update Cisco highlights',
      before: { highlights: ['a'] },
      after: { highlights: ['a', 'b'] },
      risk: 'medium',
      payload: { collection: 'experience', id: 'x' },
      ttlMs: 60_000,
    });
    expect(pending.actionId).toMatch(/^oa_/);
    const got = await getPendingAction(pending.actionId);
    expect(got?.actorUid).toBe('owner1');
    const consumed = await consumePendingAction(pending.actionId, 'owner1');
    expect(consumed?.op).toBe('cms.upsert');
    expect(await consumePendingAction(pending.actionId, 'owner1')).toBeNull();
  });

  it('rejects other actor and supports cancel', async () => {
    __resetPendingActionsForTests();
    const pending = await createPendingAction({
      actorUid: 'owner1',
      area: 'rules',
      op: 'rules.add',
      summary: 'Block IP',
      before: null,
      after: { ip: '1.2.3.4' },
      risk: 'high',
      payload: { matchType: 'ip', value: '1.2.3.4' },
      ttlMs: 60_000,
    });
    expect(await consumePendingAction(pending.actionId, 'other')).toBeNull();
    expect(await cancelPendingAction(pending.actionId, 'owner1')).toBe(true);
    expect(await getPendingAction(pending.actionId)).toBeNull();
  });

  it('expires after ttl', async () => {
    vi.useFakeTimers();
    __resetPendingActionsForTests();
    const pending = await createPendingAction({
      actorUid: 'owner1',
      area: 'settings',
      op: 'settings.patch',
      summary: 'Toggle',
      before: {},
      after: {},
      risk: 'low',
      payload: {},
      ttlMs: 1_000,
    });
    await vi.advanceTimersByTimeAsync(1_100);
    expect(await getPendingAction(pending.actionId)).toBeNull();
    vi.useRealTimers();
  });
});
```

- [ ] **Step 2: Run — expect FAIL**

Run: `npx vitest run server/ownerAssistantPending.test.ts`

- [ ] **Step 3: Implement store** (memory map + Redis JSON with TTL; key `owner:assistant:pending:{actionId}`; `actionId = oa_` + random)

- [ ] **Step 4: Run — expect PASS**

- [ ] **Step 5: Commit**

```bash
git add server/ownerAssistantPending.ts server/ownerAssistantPending.test.ts
git commit -m "feat: owner assistant pending-action store"
```

---

### Task 3: Owner assistant text API (foundation loop)

**Files:**
- Create: `server/ownerAssistantLlm.ts`
- Create: `server/ownerAssistantLlm.test.ts`
- Create: `server/ownerAssistantTools.ts` (stub catalog: `settings.get`, `cms.list` read-only first)
- Create: `server/ownerAssistantTools.test.ts`
- Modify: `server.ts` — routes under `/api/owner/assistant`

**Interfaces:**
- Produces routes:
  - `POST /api/owner/assistant/ask` `{ message }` → `{ reply, pendingAction? }`
  - `POST /api/owner/assistant/confirm` `{ actionId }`
  - `POST /api/owner/assistant/cancel` `{ actionId }`
- Consumes: owner session middleware already used by `/api/owner/chat/*`, `canAssistantAccess`, pending store

- [ ] **Step 1: Write failing route/tool tests** (mock owner session; assert 401 without session; assert settings.get works for primary; assert write tool returns pendingAction without mutating)

- [ ] **Step 2: Implement owner system prompt + tool loop** (Grok chat completions with tools; on write tool call → `createPendingAction` + return card payload; never call mutation helpers here)

- [ ] **Step 3: Wire Express routes** with same owner auth as `app.post('/api/owner/chat/reply')`

- [ ] **Step 4: Confirm route** looks up pending, re-checks permission for `area`+`write`, executes stub executor map, audits `owner_assistant_confirmed`

- [ ] **Step 5: Run** `npx vitest run server/ownerAssistantLlm.test.ts server/ownerAssistantTools.test.ts` + lint

- [ ] **Step 6: Commit**

```bash
git commit -m "feat: owner assistant ask/confirm/cancel API foundation"
```

---

### Task 4: Owner Console UI — Assistant section + confirm cards

**Files:**
- Modify: `src/utils/ownerConsoleRouting.ts` — add `'assistant'` to `OWNER_CONSOLE_SECTIONS` (place after `alerts` or before `chat`)
- Modify: `src/utils/ownerConsoleRouting.test.ts`
- Create: `src/components/OwnerAssistantPanel.tsx`
- Modify: `src/components/OwnerConsolePage.tsx` — nav item + render panel when `section === 'assistant'`
- Modify: Site Controls / `ChatConfigFields` or `OwnerGovernancePanels` for `enableOwnerAssistant` toggles

- [ ] **Step 1: Routing tests** — `isOwnerConsoleSection('assistant') === true`; hash `#owner/assistant` parses

- [ ] **Step 2: Build `OwnerAssistantPanel`** matching approved mockups:
  - Message list, composer, modality chips (Text active; PTT/S2S disabled until Task 9–10)
  - When `pendingAction` present, render Confirm/Cancel card (stacked full-width on small screens via `flex-col sm:flex-row`)
  - Call `/api/owner/assistant/ask|confirm|cancel` with owner credentials (same pattern as OwnerChatPanel)

- [ ] **Step 3: Hide section when `!portfolioSettings.enableOwnerAssistant`** (primary can enable in Settings first)

- [ ] **Step 4: Lint + manual smoke in browser (owner login → enable flag → assistant ask → confirm)

- [ ] **Step 5: Commit**

```bash
git commit -m "feat: owner assistant console panel with confirm cards"
```

---

### Task 5: CMS tools (full)

**Files:**
- Modify: `server/ownerAssistantTools.ts`
- Modify: `server/ownerAssistantTools.test.ts`
- Reuse: `src/contexts/PortfolioContentContext.tsx` server-side writers / Firestore admin helpers already used by CMS panels (locate upsert/delete in FirebaseContext or server CMS routes)

- [ ] **Step 1: Tests** for `cms.list`, `cms.get`, `cms.upsert`→pending, confirm executes upsert, `cms.softDelete`→pending

- [ ] **Step 2: Implement tools** covering announcements, credentials, recognition, recommendations, disciplines, experience — validate with `portfolioContentValidation`

- [ ] **Step 3: Confirm executors** call the same functions the CMS UI uses

- [ ] **Step 4: Commit**

```bash
git commit -m "feat: owner assistant CMS tools with confirm execution"
```

---

### Task 6: Settings + Access Rules tools

**Files:**
- Modify: `server/ownerAssistantTools.ts` (+ tests)
- Reuse: policy sync / `sanitizePortfolioSettings`; access rule helpers in `ownerGovernance.ts` + FirebaseContext rule CRUD

- [ ] **Step 1: Tests** — `settings.get` / `settings.patch` pending; `rules.list` / `rules.add` / `rules.remove` pending; secrets never patchable

- [ ] **Step 2: Implement + wire confirm executors**

- [ ] **Step 3: Commit**

```bash
git commit -m "feat: owner assistant settings and access-rules tools"
```

---

### Task 7: Messages, Downloads, Chat ops, Funnel/Alerts tools

**Files:**
- Modify: `server/ownerAssistantTools.ts` (+ tests)
- Reuse: `/api/owner/reply-message`, `/api/owner/chat/*`, CV log delete paths, alert settings fields

- [ ] **Step 1: Tests per area** — search/read succeed with read perm; writes only via pending+confirm; delegate without write denied

- [ ] **Step 2: Implement tools**:
  - messages.search/get/updateTriage/updateCrm/draftOwnerReply/sendOwnerReply
  - downloads.search/get/delete/quickRule
  - chat.listSessions/getTranscript/closeSession/ownerReply/handoff
  - funnel.summary (read)
  - alerts.getConfig/patchConfig

- [ ] **Step 3: Commit**

```bash
git commit -m "feat: owner assistant ops tools (messages, downloads, chat, funnel, alerts)"
```

---

### Task 8: Delegates permissions UI + audit/delegate tools

**Files:**
- Modify: `src/components/OwnerGovernancePanels.tsx` (`DelegatesPanel`)
- Modify: `src/contexts/FirebaseContext.tsx` — save `assistantPermissions` on add/update
- Modify: `firestore.rules` — validate permission map shape
- Modify: `server/ownerAssistantTools.ts` — `audit.search`, `delegates.*` (write primary-only)
- Modify: `src/utils/ownerGovernance.ts` — audit action constants

- [ ] **Step 1: UI** — master `enableOwnerAssistantForDelegates`; per-delegate Read/Write checkboxes per area; Write implies Read in UI

- [ ] **Step 2: Tests** — sanitize round-trip; rules unit test for settings fields; delegate write to `delegates` area rejected

- [ ] **Step 3: Tools** — `delegates.list/add/remove/setAssistantPermissions`; `audit.search`

- [ ] **Step 4: Commit**

```bash
git commit -m "feat: owner assistant delegate permissions UI and audit tools"
```

---

### Task 9: Owner PTT

**Files:**
- Create: `server/ownerAssistantVoice.ts` (+ tests)
- Modify: `server.ts` — `POST /api/owner/assistant/voice/turn`
- Modify: `src/components/OwnerAssistantPanel.tsx` — enable PTT chip; reuse mic capture patterns from `ChatWidget` / `voiceTransport`

- [ ] **Step 1: Tests** — STT text feeds owner ask loop; response may include pendingAction; no mutation without confirm

- [ ] **Step 2: Implement** STT → `runOwnerAssistantTurn` → optional TTS of reply/summary only

- [ ] **Step 3: UI PTT button wiring

- [ ] **Step 4: Commit**

```bash
git commit -m "feat: owner assistant push-to-talk"
```

---

### Task 10: Owner Live S2S

**Files:**
- Modify: `server/ownerAssistantVoice.ts` / `server/voiceRealtime.ts` patterns
- Modify: `server.ts` — `POST /api/owner/assistant/voice/realtime-session` + tool callback
- Modify: `src/components/OwnerAssistantPanel.tsx` — Live S2S using `grokRealtimeVoice` with owner tools
- Create owner instructions builder (never include visitor portfolio_answer)

- [ ] **Step 1: Tests** — session mint includes owner instructions; write tool creates pendingAction; no spoken confirm path

- [ ] **Step 2: Implement realtime session + tool proxy to pending store**

- [ ] **Step 3: UI** — show pending card when tool returns; Confirm still tap-only

- [ ] **Step 4: Commit**

```bash
git commit -m "feat: owner assistant live speech-to-speech"
```

---

### Task 11: Docs, SemVer, verification

**Files:**
- Modify: `docs/ARCHITECTURE.md` — Owner Assistant section
- Modify: `package.json` / lockfile SemVer as needed for PR
- Spec already approved

- [ ] **Step 1: Document** routes, permissions, confirm protocol, voice notes

- [ ] **Step 2: Run full verification**

```bash
npm run lint
npx vitest run src/utils/ownerAssistantPermissions.test.ts server/ownerAssistantPending.test.ts server/ownerAssistantTools.test.ts server/ownerAssistantLlm.test.ts src/utils/ownerConsoleRouting.test.ts src/utils/ownerGovernance.test.ts
```

- [ ] **Step 3: Manual checklist** — mobile/tablet/desktop confirm cards; delegate denied write; visitor 401 on assistant routes

- [ ] **Step 4: PR** with test plan from spec success criteria

---

## Spec coverage checklist

| Spec requirement | Task |
|---|---|
| Full console scope via tools | 5–8 |
| Always confirm / pendingAction | 2–3 |
| Text + PTT + S2S | 3, 9, 10 |
| Delegate read/write matrix | 1, 8 |
| UI tap-only confirm | 4, 9, 10 |
| Split `#owner/assistant` | 4 |
| Audit propose/confirm/cancel | 3, 8 |
| Security / visitor isolation | 3, 11 |
| Feature flags | 1, 4, 8 |
| Phased slices | Tasks ordered 1→11 |

## Execution notes

- Prefer stacking PRs per Task 4, 5, 6–7, 8, 9–10 if review load is high; each must stay green independently.
- Reuse visitor voice transport carefully — never share visitor session receipts with owner routes.
