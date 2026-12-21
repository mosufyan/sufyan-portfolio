# Owner Assistant reply language (visitor-enabled list)

## Goal
Add Reply language selection to Owner Assistant (TEXT / PTT / Live), using the same enabled locales as visitor chat (`chatVoiceLocalesEnabled` + `chatVoiceLocaleDefault`).

## Files
- `src/components/OwnerAssistantPanel.tsx` — Globe select; pass `locale` on ask / PTT / realtime-session
- `server/ownerAssistantHandlers.ts` — resolve locale via deps; forward to ask / voice / mint
- `server/ownerAssistantLlm.ts` — append `voiceLocaleReplyInstruction` to system prompt
- `server/ownerAssistantVoice.ts` — STT/TTS language + realtime instructions include locale
- `server.ts` — pass multipart `locale`; wire `resolveVoiceLocale` on deps
- `server/ownerAssistantServer.ts` — pass resolveLocale into handler deps factory if needed
- Tests: LLM prompt includes locale; voice turn passes STT language; ask handler forwards locale

## Non-goals
- Separate Site Controls for owner-only locales
- Translating Confirm card chrome (stays English)
