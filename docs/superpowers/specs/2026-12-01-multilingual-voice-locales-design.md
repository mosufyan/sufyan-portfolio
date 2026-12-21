# Multilingual voice & chat locales

**Date:** 2026-12-01  
**Status:** Approved (Approach 1 — locale profile pack; scope B)

## Goal

Let visitors choose a reply locale for portfolio chat (text + push-to-talk + live S2S). Owner Site Controls chooses which locales are offered. Owner Console tracks which visitor uses which locale.

## Scope (v1)

- **In:** Reply language for text chat, PTT, and live S2S; speech accent hints; owner enablement; session + aggregate tracking.
- **Out:** Full UI chrome localization; separate accent-vs-language pickers; auto-detect as primary UX.

## Locale catalog

| Id | Visitor label | Reply language | Speech accent | STT/TTS language |
|---|---|---|---|---|
| `en-US` | English (US) | English | American | `en` |
| `en-GB` | English (UK) | English | British | `en` |
| `hi-IN` | हिन्दी · Hindi | Hindi | Indian | `hi` |
| `te-IN` | తెలుగు · Telugu | Telugu | Indian | `te` |
| `kn-IN` | ಕನ್ನಡ · Kannada | Kannada | Indian | `kn` |
| `ta-IN` | தமிழ் · Tamil | Tamil | Indian | `ta` |
| `ur-IN` | اردو · Urdu | Urdu | Indian | `ur` |
| `ar-SA` | العربية · Arabic | Arabic | Modern Standard Arabic | `ar` |

## Owner settings

- `chatVoiceLocalesEnabled: string[]` — subset of catalog ids (default: all eight). Always keep at least one; coerce empty → `['en-US']`.
- `chatVoiceLocaleDefault: string` — must be in enabled list (default `en-US`).

Synced via existing owner policy → `/api/owner/policy-sync`. Exposed on `/api/chat/status` as public locale options (labels only).

## Visitor UX

- Compact language control in chat header (when chat is open).
- Only shows owner-enabled locales.
- Persists in `sessionStorage`; sent on `/api/chat/ask`, `/api/chat/voice/turn`, `/api/chat/voice/realtime-session`.
- Server validates against enabled list; invalid → default.

## Runtime behavior

- PTT: STT `language` + TTS `language` from locale pack; owner `voiceTtsVoiceId` still overrides voice id when set.
- Text + PTT answers: LLM system prompt includes reply-language + accent instruction. Non-English prefers Grok rewrite when configured.
- Live S2S: `buildPortfolioVoiceInstructions(locale)` speaks/replies in the locale accent/language.
- Site chrome remains English.

## Tracking

- `ChatSession.locale` — last selected locale for that visitor session.
- Aggregate `localeUsage: Record<localeId, count>` in chat stats (increment when session locale is set/changed).
- Owner Chat panel: per-session locale badge + usage strip.

## Security

- Locale ids allowlisted server-side only.
- Do not trust client labels; sanitize to catalog ids.
- No new PII; locale is preference metadata on existing chat sessions.
