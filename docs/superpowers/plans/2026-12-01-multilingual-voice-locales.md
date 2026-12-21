# Multilingual Voice Locales Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship locale profile packs for visitor chat/voice replies with owner enablement and usage tracking.

**Architecture:** Shared `voiceLocales` catalog + sanitize helpers; owner policy fields; status/API wiring; ChatWidget picker; session.locale + stats; Owner Chat badges.

**Tech Stack:** TypeScript, Vitest, existing Grok STT/TTS/Realtime, Firebase portfolio settings, Express policy sync.

## Global Constraints

- Scope B only (replies multilingual; chrome stays English).
- Locale ids: `en-US`, `en-GB`, `hi-IN`, `te-IN`, `kn-IN`, `ta-IN`, `ur-IN`, `ar-SA` only.
- Default enabled: all eight; default locale: `en-US`.
- Branch: `cursor/multilingual-voice-locales-9825`.

---

### Task 1: Locale catalog + tests

**Files:**
- Create: `src/utils/voiceLocales.ts`
- Create: `src/utils/voiceLocales.test.ts`

- [ ] Write failing tests for catalog ids, sanitize enabled list, resolve default, public option projection
- [ ] Implement catalog + helpers
- [ ] Run tests

### Task 2: Owner settings sanitize + UI

**Files:**
- Modify: `src/utils/ownerGovernance.ts`, `src/utils/ownerGovernance.test.ts`
- Modify: `src/components/ChatConfigFields.tsx`
- Modify: `src/contexts/FirebaseContext.tsx` (policy sync payload)

- [x] Add `chatVoiceLocalesEnabled` + `chatVoiceLocaleDefault`
- [x] Extend `firestore.rules` `isValidPortfolioSettings` for locale fields
- [ ] Owner checklist + default select in ChatConfigFields
- [ ] Sync fields in policy payload

### Task 3: Runtime policy + chat status

**Files:**
- Modify: `server.ts`, `server/distributedStore.ts`

- [ ] Extend RuntimeOwnerPolicy + load/sync
- [ ] Expose `voiceLocales` + `voiceLocaleDefault` on `/api/chat/status`

### Task 4: Session locale + stats

**Files:**
- Modify: `server/chatSessions.ts`, related tests
- Modify: `src/components/OwnerChatPanel.tsx`, `OwnerProfilePanel.tsx` as needed

- [ ] `ChatSession.locale` + `setChatSessionLocale`
- [ ] Aggregate `localeUsage` in stats
- [ ] Owner UI badges / counts

### Task 5: Wire ask / PTT / S2S

**Files:**
- Modify: `server/voiceRealtime.ts`, `server/voiceTurn.ts`, `server/grokLlm.ts`, `server.ts`
- Modify: `src/utils/voiceTransport.ts`, `src/components/ChatWidget.tsx`

- [ ] Accept + validate locale on endpoints
- [ ] STT/TTS language; LLM + S2S instructions
- [ ] Visitor language control UI

### Task 6: Docs + verify

**Files:**
- Modify: `docs/ARCHITECTURE.md`, `docs/EXTERNAL_TOOLS_AND_COSTS.md` (voice locale note)
- Spec/plan already written

- [ ] Update docs
- [ ] Run lint/tests
- [ ] Security + bugbot reviews
- [ ] Commit, PR, merge
