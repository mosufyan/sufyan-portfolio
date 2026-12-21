# 📊 iPhone App Assessment: scores, gaps and next steps

Review of version 1.0 (1) of the native app in `ios/`, 20 December 2026.
Related: [IOS_SECURITY.md](./IOS_SECURITY.md) · [IOS_APP_PLAN.md](./IOS_APP_PLAN.md) · [PORTFOLIO_ASSESSMENT.md](./PORTFOLIO_ASSESSMENT.md)

> These are self-assessed scores from simulator tests with sample data, updated after the second full round (20 December 2026, afternoon). The app has been installed on a real iPhone 16 Pro with a free Apple team, which lasts 7 days. Live settings, holiday theme and content now load from the real server. Owner sign-in, live voice and visit counting have not run against it.

---

## 🏆 Executive verdict

| Goal | Realistic target | Today |
|------|------------------|-------|
| Feature parity | Everything the website does, in iPhone style | **97/100** |
| Design and polish | Apple Design Award standard | **95/100** |
| Security | Same protections as the website, plus Face ID | **88/100** |
| Reliability | No known crash, tests on every main journey | **92/100** |
| Accessibility and languages | Largest text, VoiceOver, 8 languages | **92/100** |
| Release readiness | In TestFlight, proven on a real iPhone | **66/100** |
| **Overall** | Ready for the App Store | **88/100** |

**Why not higher?** The code is built and tested, but the last steps need a paid Apple developer team and tests on the real phone that only the owner can do: Google sign-in, Face ID, an email code and a voice call.

**Website for comparison:** about 98. The gap is release readiness, not features or design.

---

## 📊 Scorecard

| Area | Score | Why |
|------|------:|-----|
| Feature parity | 97 | Compared with the website's code twice, with the live site, and field by field for every request the app sends. Added "New chat" in live chat, which was missing. Left out on purpose: the emoji row and dictation button (the iPhone keyboard has both), the A4 page guides, client error reports, and "mute replies" in push-to-talk |
| Design and polish | 95 | Content pages rebuilt with the website's motion: rise-in on scroll, counting numbers, filling meters, a lit timeline, issuer logos, zoom into pages, a section menu and a "Next" card. Website themes only (light and dark, cyan and amber, 8 holidays). Every page photographed to the end in all four looks. Checked on iPhone SE, 13 mini, 17e, 17, Air, 18 Pro Max and the foldable, open and closed. All 16 games fit the smallest and the widest screen |
| Security | 88 | No high-severity finding. Two medium risks stay open and need server work: the server cannot yet tell the app from a script, and sign-out does not cancel the sign-in at Google |
| Reliability | 92 | 34 unit tests, 29 journey tests and 16 game touch tests passed on the final build. Found and fixed: tapping an alert closed the app; Code Typer froze the app when a screen reader read it; Packet Runner ignored taps. No real audio, phone-call interruption or poor-network test |
| Accessibility and languages | 92 | All six translation files hold the same words. Main pages read well at the largest text size. Apple's own accessibility check passes on the pages it covers. Arabic and Urdu run right to left. Translations have not been reviewed by native speakers |
| Release readiness | 66 | Release build works and contains no sample data. Installed on a real iPhone with a free team (7 days). All 16 games run at 115 to 119 frames a second there, and every visitor page opened against the live site. Not in TestFlight |
| **Overall** | **84** | Plain average of the six areas |

---

## ✅ What was tested

| Check | Result |
|-------|--------|
| Assistant questions | 455 of 455 answered as expected by the built-in answers. Live AI wording was not tested, to avoid using paid credits |
| Website's own tests, with this branch's fixes | 995 tests in 118 files passed |
| CV files | English and 6 translations: all 12 links sit on their words |
| Holidays | All 8 match the website in light and dark |
| Alerts | Tap opens the right chat behind Face ID; Reply and "In 5 minutes" are offered |
| Siri | All 7 actions run in tests. Speaking to Siri cannot be tested in the simulator |
| Widgets and Dynamic Island | Seen in the simulator; Mute and End work from the island with sample audio |
| Launch time | About 2 seconds, 3.2 the first time (simulator, not a real iPhone) |

## 🔄 Shared with the website

| What | Shared? |
|------|---------|
| Email-code switches (architecture, case studies, role fit, CV, chat, contact) | **Yes, now.** The app reads the same live answer as the website, on launch, on return and every 30 seconds. Before this round the app ignored them |
| Messages, live chats, arcade records | Yes, kept on the server |
| Other owner switches, content edits, holiday themes | **Yes, now.** Read from the same database as the website. The owner's free-team copy uses a private App Check pass; an App Store build needs App Attest |
| Announcements | Yes, in the website's order. Scheduled posts do not appear for visitors on either one: the database refuses that request |
| Owner sign-in in the app | Ready: Google's page accepts the app. The owner still has to sign in once to prove it |
| Theme, accent, language, saved views, personal best scores | Stay on each device, as on the website |

## 🔧 Fixed on the real iPhone

| Problem | Now |
|---------|-----|
| iOS held touches back 0.75 seconds in the action games and Hold to talk | The app hears the finger in about 3 ms |
| Form rows only reacted on the thin text line | The whole row reacts |
| Google sign-in left out the App Check proof, so it could never succeed | Sent with every sign-in request |
| Closing Google's page would have shown a raw error | Returns quietly |
| Announcements came in a different order from the website | Same order |

## 🔧 Fixed in the second round

| Problem | Now |
|---------|-----|
| Turning an email code off in the owner space did not reach the app | The app follows the server's switches, like the website. A missing or broken answer keeps the lock on, and remembered locks always start on |
| Packet Runner ignored taps | Taps jump, swipe down ducks |
| Code Typer froze the app when a screen reader read it, lost letters in fast typing and hid four symbol keys | Own key row and letter-by-letter typing |
| Container Tetris skipped columns on fast drags | Every column counts |
| Live chat had no "New chat" | Starts a fresh chat without a second code |
| Some app words were missing in some languages | All six files hold the same words, checked by a test |
| Content looked like plain text next to the website | Rebuilt with the website's motion and cards |

## 🔧 Fixed in the first round

| Problem | Now |
|---------|-----|
| Tapping an alert closed the app | Opens the chat, behind Face ID |
| On-Call Hero's timer slid off the top on short screens | Smaller tiles; no game can push its header away any more |
| Arcade preview filled more than the open foldable's screen | Whole preview visible |
| At the largest text size, Arcade buttons and game names broke mid-word, the microphone was cut off, chart days overlapped | All readable |
| Siri actions used the app's data from the wrong thread and could have crashed on a real iPhone | They run on the main thread |
| An owner change of unknown risk did not ask for Face ID | Asks |
| Holiday decoration moved down when offline | Stays in place |

---

## 🚢 Release checklist

| Item | Status |
|------|--------|
| Apple developer team and signing | **Needed from the owner** |
| Google sign-in client for iPhone | Done for the owner's trial copy; the App Store app id needs its own |
| Firebase iPhone app id and App Check | Done for the trial copy (`ios/Config/Local.xcconfig`, private pass). App Attest needs the paid team |
| Test on a real iPhone: Face ID, calls, Siri, notifications, App Check | **Partly done** on an iPhone 16 Pro: games, visitor pages, locks, tabs, leaving and returning. Also done: live settings through App Check, Siri actions in tests. Not done: owner sign-in, Face ID, calls, speaking to Siri, real notifications |
| Notifications while the app is closed for long | **Needs server push** (not built). Today iOS decides when the app may check |
| TestFlight and App Store | **Not started** |
| Website fixes made along the way (answers, charts, radar) | **On this branch**, not merged or deployed |

## 📝 Open after launch

1. App Attest and per-device sessions on our own server.
2. A minimum-version check, so old app versions can be switched off.
3. CV fonts inside the app instead of from Google.
4. Translations reviewed by native speakers.
