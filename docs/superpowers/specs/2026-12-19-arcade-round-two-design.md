# Arcade round two: six investigation games and touch fixes

**Date:** 2026-12-19  
**Status:** Approved by owner request (implement the recommended games)

## Goal

Add six short, technical browser games to the Engineering Arcade, fix Firewall Defender so a tap shoots, and keep every game playable on phone, tablet, laptop and 4K, in light and dark themes, with cyan and amber accents. Touch is the input on phones and tablets; keyboard is the input on desktop. Owner Console, Owner Assistant and the visitor assistant all know the new games and how to play them.

## Games

| Id | Title | Loop | Play |
|---|---|---|---|
| `trace-hunt` | Trace Hunt | Eight request traces. Tap the span that caused the failure or slowdown. | 2–4 min |
| `query-lab` | Query Lab | Six incident questions. Build a filter with chips; the result grid must match the expected rows. | 3–6 min |
| `least-privilege` | Least Privilege | Eight jobs. Grant only the permissions the job needs. Extra grants fail. | 2–3 min |
| `regex-relay` | Regex Relay | Six log sets. Type a pattern that matches every bad line and no clean line. | 3–5 min |
| `merge-conflict` | Merge Conflict | Six pull requests. Pick the resolution that keeps the tests green. | 3–5 min |
| `recall-or-reject` | Recall or Reject | Six questions. Keep the passages that support the answer and reject the look-alikes. | 2–4 min |

## Rules that apply to every new game

- Pure `logic.ts` (no DOM) with Vitest coverage; the component only renders and handles input.
- No network, no `eval`, no `new Function`, no `innerHTML`. Visitor text is rendered as React text.
- Regex Relay never constructs a JavaScript `RegExp` from visitor input. A bounded matcher accepts a small syntax and stops after a fixed step budget.
- Query Lab evaluates a structured chip query over an in-memory table. Nothing typed is executed.
- Colours come only from `--arcade-*` tokens so light, dark, cyan and amber apply.
- Layout is a centred column: full width on a phone, capped on large screens so 4K does not stretch the board. The game area may scroll vertically. No horizontal page scroll.
- Touch targets are at least 44 px. Keyboard shortcuts are listed in the walkthrough. `P` pauses.
- `prefers-reduced-motion` skips motion that is not required to play.
- Root element carries `data-arcade-game`, `data-state`, `data-score`.
- Score is capped in `ARCADE_SCORE_CAP`.

## Existing games

- Firewall Defender: on a coarse pointer, touching the playfield moves the turret and fires while the finger is down. The Fire button stays as a second way to shoot. Desktop still uses click-and-hold or Space.
- Other existing games already expose tap, swipe or on-screen controls. The arcade E2E matrix continues to cover them, and Firewall Defender gets a tap-to-fire check.

## Platform

- Catalog grows from 10 to 16 ids. Firestore `arcadeGamesEnabled` size limit becomes 16. Unknown ids are still dropped on read.
- Site Controls lists the new games automatically from the catalog.
- Owner Assistant `settings.patch` already resolves game titles; the new titles are included because they come from the catalog. The assistant prompt and architecture knowledge describe all 16 games and can explain how to play and what each game teaches.
- Visitor assistant answers "how do I play …" from the same how-to-play copy, including keyboard and touch controls. This does not open internal architecture answers.
- Docs: README, ARCHITECTURE, SECURITY, PORTFOLIO_ASSESSMENT, LOCAL_TESTING, CI, architecture map hint.

## Testing

- Unit tests for each new `logic.ts`, catalog, rules size, assistant how-to answers, and the regex step budget.
- Arcade Playwright matrix: phone, phone landscape, tablet, laptop, and a 4K viewport; light and dark; cyan and amber.
- Firewall Defender: a touch tap on the canvas sets firing.
- `npm run lint`, `npm test`, `npm run test:rules`, arcade E2E, production build, bundle size.

## Out of scope

- Public leaderboards, multiplayer, and translating game content into other languages.
