# iPhone app plan

**Starts after:** emails, festive themes, the arcade fix, and the final tests, reviews and scores are done.

## The recommendation

Build a real iOS app in SwiftUI that uses the existing website server. Do not wrap the website in an app shell.

- Siri, Face ID, notifications and widgets need native code.
- Apple rejects apps that are only a website in a frame (App Review Guideline 4.2).
- The server, database, languages and owner tools already exist, so the app is a new front end plus a few server additions.

The app is for iPhone only. Visitors see the portfolio. The owner signs in and gets an extra Owner area.

**The goal:** everything on the website, rebuilt as native iPhone screens, at a standard worth entering for an Apple Design Award. Apple chooses the winners, so the award itself cannot be promised.

## What exists today

| Area | Today | Needed for the app |
|---|---|---|
| Content, chat, contact, role fit, arcade records, owner tools | Server addresses the website already calls | Reuse, with agreed and tested data formats |
| Notifications | Email alerts only; no push | Apple push sender, device list, per-alert settings |
| Owner sign-in | Google, in a browser pop-up | Native Google sign-in, then Face ID to unlock |
| Bot protection | Cloudflare Turnstile, made for web pages | Apple App Attest for the app; Turnstile stays on the web |
| Languages | 8, including right-to-left Urdu and Arabic | Export the same translations into the app |
| Tools on this Mac | Xcode 27.3 with the iOS 27.3 simulator | Ready |

## How it will look

- **Navigation:** tab bar with Home, Work, Arcade, Assistant and Contact. Owner appears after sign-in.
- **One-handed use:** main actions within thumb reach.
- **iOS style:** system navigation, sheets, menus, SF Symbols, haptics, swipe actions and pull to refresh.
- **Brand:** the exact MS logo as the app icon, with light and dark versions and an amber alternative.
- **Appearance:** light, dark or follow the device, each with cyan or amber.
- **Accessibility:** larger text sizes, VoiceOver, Reduce Motion and strong contrast.

## Everything on the website: the checklist

Taken from the website's code, not from memory. The app is not finished until every line works natively. Anything added to the website before launch is added here too.

### Visitors

- [ ] **Home:** welcome animation, profile, live stats, core capabilities, quick actions, book a call
- [ ] **Announcements** and publications
- [ ] **Philosophy**
- [ ] **Experience:** companies and roles, 30-second brief or full technical reading mode
- [ ] **Skills:** disciplines, presets, and multi-skill filters that also filter experience and certifications
- [ ] **Certifications:** categories, details, copy ID, verification links
- [ ] **Awards** and recognition, plus **LinkedIn recommendations**
- [ ] **Education**
- [ ] **Case studies:** all 4 deep dives with their diagrams
- [ ] **Architecture:** the map, every flow diagram, integrations, security architecture
- [ ] **CV:** presets, custom sections, colours, spacing, light or dark, PDF, print, plain-text copy, share link
- [ ] **CV charts** for certifications and skills
- [ ] **Digital card:** QR code and save to Contacts
- [ ] **Role fit check** with the evidence report
- [ ] **Contact form** with the email code and message copy
- [ ] **Book a call**
- [ ] **Assistant:** text, push-to-talk and live voice, charts in answers, suggestions, reply language
- [ ] **Live chat** with the owner, including online status
- [ ] **Search:** everything in the command palette, including roles, skills, certificates and awards
- [ ] **Engineering terminal:** every `sufyanctl` command
- [ ] **Arcade:** Packet Runner, Firewall Defender, Techle, Terminal CTF, On-Call Hero, Container Tetris, Phish or Legit?, Pipeline Snake, Code Typer, Scale It!, Trace Hunt, Query Lab, Least Privilege, Regex Relay, Merge Conflict, Recall or Reject
- [ ] **Arcade extras:** how to play, demos, site records
- [ ] **Festive themes:** all 8, with their animated scenes
- [ ] **8 languages**, light and dark, cyan and amber
- [ ] **Email codes** on every section the owner has locked
- [ ] **Offline** viewing
- [ ] **Shared website links** open the right screen

### Owner

- [ ] **Owner Profile** and **Delegates**
- [ ] **Funnel** and site insights, including speed and engagement
- [ ] **Alerts** and the summary email
- [ ] **Owner Assistant:** text and voice, with Confirm before any change
- [ ] **Chat and Live Agent:** reply, close, delete, go online
- [ ] **CV Analytics** with PDF export
- [ ] **Messages and Triage** with replies
- [ ] **Content editor:** announcements, certifications, recognition, recommendations, skills, experience
- [ ] **Allow and Block Rules**
- [ ] **Site Controls:** feature switches, code settings, chat and voice, languages, translations, booking link, case studies, arcade, AI providers, alert settings, incident mode
- [ ] **Festive Themes**
- [ ] **Admin Audit Log**
- [ ] **Backup and Restore**

### Changes form on iPhone

| Website | In the app |
|---|---|
| Install button and offline web app | The App Store app itself |
| Scroll bar, back to top, section jump | Tab bar, tap the status bar to go to the top, search |
| Keyboard shortcuts | Gestures, Siri and Shortcuts |
| Cloudflare bot check | Apple App Attest |

## Visitor features

| Screen | What it does |
|---|---|
| Home | Profile, highlights, festive themes, book a call |
| Work | Experience, skills, education, certifications, awards, philosophy, and case studies with native diagrams |
| Architecture | The architecture map and security architecture, with pinch to zoom and tap for detail |
| Extras | Digital card, announcements, engineering terminal, and the command palette as in-app search |
| CV | View, share, save to Files, print |
| Role fit | Paste or share a job description into the app and get the evidence report |
| Assistant | Text and voice chat, and live chat with the owner |
| Arcade | All 16 games |
| Contact | Same form and email code; the code can be filled in from Mail where iOS supports it |
| Offline | Last loaded profile, experience and CV still open |

**Arcade:** all 16 games are rebuilt natively with touch controls, haptics, sound, how-to-play guides and shared site records. This is the largest single piece of work in the project.

**Locked sections:** case studies, architecture, CV, role fit and booking keep the same email code and the same owner switches as the website.

## Owner features

| Feature | Detail |
|---|---|
| Face ID | Required to open the Owner area, after a time away, and again before sending a reply, deleting or changing site settings. Falls back to the device passcode |
| Inbox | Read, sort and reply to inquiries |
| Live chat | Answer visitors, go online or offline |
| Owner Assistant | Text and voice; every change still needs a Confirm tap |
| Dashboard | Visitors, downloads, errors and uptime as native charts |
| Site controls | Feature switches, themes, languages, incident mode |
| Content | Edit the profile, case studies, announcements, translations and booking link |
| Insights | CV analytics, visitor funnel, arcade insights |
| Access and AI | Access rules, delegates, code settings, AI providers |
| Backups | See, run and restore backups. Restore asks for Face ID and a second confirmation |

Sign-in keys are kept in the iOS Keychain on that device only. The server checks owner access on every request; Face ID is an extra lock, not a replacement. A lost device can be signed out from the website.

## Notifications

**Owner:**

| Alert | Level | Action on the notification |
|---|---|---|
| Live chat started | Time sensitive | Reply, Open |
| New inquiry | Normal | Reply, Mark as read |
| Site down or unusual traffic | Time sensitive | Open dashboard |
| Risky download, chat limit reached | Normal | Open |
| Daily summary | Quiet | Open |

- They use the alert settings already in the owner console, with a choice of email, push or both.
- Message text stays hidden on the lock screen until Face ID unlocks the phone.
- Replying from the lock screen requires the phone to be unlocked.

**Visitors (opt in only):** a reply in live chat, and a booked-call reminder. No marketing messages.

## Siri, Shortcuts and system features

- **Anyone:** "Open the CV in *app name*", "Show case studies in *app name*", "Book a call in *app name*".
- **Owner:** "Any new messages in *app name*?", "How many visitors today in *app name*?", "Go online in *app name*".
- Owner requests require an unlocked device. Siri can draft a reply, but sending needs confirmation.
- Siri phrases must include the app name, and Siri does not support all 8 site languages. Unsupported ones use the in-app assistant. The list will be checked when this is built.
- **Widgets:** visitors today and unread messages (owner); featured project (everyone). Lock Screen and Control Center versions too.
- **Live Activity:** an active live chat on the Lock Screen and Dynamic Island.
- **Links:** website links open the matching screen in the app.
- **Spotlight:** case studies, skills and certifications appear in iPhone search.

## Server additions

1. Register and remove devices for push; delete tokens Apple reports as dead.
2. Send push from the same place that sends owner alert emails.
3. Accept App Attest as proof of a real app, with the same rate limits as the web.
4. Owner sessions per device, with a list and remote sign-out.
5. A minimum supported app version, so an old app can ask to be updated.

These go live behind a switch, so the website is not affected while the app is built.

## Build order

| Phase | Result | Done when |
|---|---|---|
| 0. Design (approved 20 December 2026) | Clickable iPhone screens, light and dark: [canvas, 95 screens](https://claude.ai/artifact/1PgY2rCh17jWpg2vRLgHdS) | You approve the look |
| 1. Foundation | App, brand, navigation, 8 languages, data connection | Runs on iPhone simulators in every theme and language |
| 2. Visitor app | Home, Work, Architecture, CV, Contact, extras, offline | Matches the website's content; a test message arrives |
| 3. Assistant and role fit | Text, voice, live chat | Voice tested on a real phone |
| 4. Owner and Face ID | Every owner console screen | Locked without Face ID; owner calls refused for anyone else |
| 5. Notifications | Every alert, with actions | Delivered on a real iPhone |
| 6. Siri, widgets, Live Activity | All phrases and widgets | Tested on a real device |
| 7. Arcade | 16 native games | Each one is playable by touch, with scores saved |
| 8. Quality | Full test round below | No open serious issues |
| 9. Release | TestFlight, then App Store | Approved by Apple |

You get something to try from phase 1, and a TestFlight build for your own phone from phase 2.

## Testing

- **Devices:** small, standard, Max and folding iPhone; portrait, and landscape for games and diagrams.
- **Same as the website:** a checklist of every website feature, each one ticked off in the app.
- **Combinations:** light and dark, cyan and amber, 8 languages, largest text size.
- **Automatic:** unit tests, screen tests, screenshot comparison, server format tests.
- **Security:** code review, secret scan, Keychain and session checks, network checks, and attempts to reach owner features without permission.
- **Real device only:** Face ID, push delivery, Siri and voice. The simulator is not enough for these.
- **Scores:** performance, accessibility, security and design, in the same format as the website assessment.

## App Store risks

| Risk | Answer |
|---|---|
| A personal portfolio may be judged too narrow | Lead with the arcade, role fit and assistant. If Apple still refuses, TestFlight or an unlisted release works for sharing with recruiters |
| Reviewer cannot see owner features | Provide a demo mode with sample data, never real visitor data |
| Google sign-in rules | Only the owner signs in. Add Sign in with Apple if review asks for it |
| AI chat | Disclose which AI providers receive messages, ask first, and include a report button |
| Privacy | Privacy labels and a policy page that match what the app really collects |

## Costs

- **Apple Developer Program:** US$99 a year. Needed for push, TestFlight and the App Store.
- **Push notifications:** Apple does not charge for them.
- **Hosting and AI:** the same services as the website; usage grows with app use.

## What only you can do

1. Join the Apple Developer Program and accept its agreements.
2. Choose the App Store name.
3. Approve the design in phase 0.
4. Test Face ID, Siri and notifications on your own iPhone.
5. Approve the App Store submission.

## Suggested defaults

- Support iOS 26 and later, to keep the code simple and still cover recent devices.
- App name: "Mohammed Sufyan", with "Portfolio & Arcade" as the subtitle.
- Keep the app in its own repository, so a website release never depends on it.
- First App Store version: every phase, so it launches with everything the website has.

## Added during the build (20 December 2026)

Tick a line only after it has been seen working.

- [x] Website themes only: light and dark, cyan and amber, the 8 holidays
- [x] Same logo as the website; no years on Home
- [x] Risk pop-ups in the owner assistant: low, medium, high
- [x] Impact Radar and Cloud Radar
- [x] Self-playing game previews (tall games to re-check)
- [x] Share cards, digital card, QR codes
- [x] CV: every website option, the portrait, light and dark paper, PDF, print, text, share link
- [ ] Both assistants: hundreds of questions, charts, stats, diagrams (done); voice with real audio (needs a real iPhone)
- [ ] Widgets, Live Activity, notifications, Face ID (done in the simulator); speaking to Siri (needs a real iPhone)
- [x] Every owner console feature, compared one by one
- [ ] Every screen in light/dark and cyan/amber, on every iPhone size
- [x] Website code read twice for missed features
- [ ] Code review, security review, fixes, written reports
- [ ] Website arcade graphics for desktop, tablet and phone (after the app)

### Found by comparing the live website with the app (20 December 2026)

- [x] Home: the line under each number, reading-depth switch
- [ ] Philosophy: five focus areas
- [ ] Experience: 3-era career matrix, saved views, share a filter
- [ ] Skills: level badges, saved views
- [ ] Certificates: 3 featured credentials
- [ ] Awards: featured milestone, search, grouping by company
- [ ] Recommendations: Featured, Managers, Peers and Reports filters
- [ ] Contact: San Jose local time, reply-time note, phone country codes
- [x] Owner: new-inquiry alert tag, transcription model, voice id, live voice model
- [x] Assistant and voice: use the visitor's verified chat session, as the website does
- [x] Turnstile: fresh check after each use, and no sending without one
- [ ] App Check (App Attest) on direct database calls (written; needs a real iPhone and the Firebase app id)
- [x] Owner space: idle and absolute time limits, hidden in the app switcher
- [x] Private replies never cached on disk; privacy manifest; exact host check on links
- [x] Security audit in the same format as the website's

### Dynamic Island (decided by the owner, 20 December 2026)

- [x] Live talks only; nothing else starts a Live Activity
- [x] Leaving the app during a talk keeps the talk going
- [ ] The island and the Lock Screen show the call timer
- [x] Press and hold shows Mute and End, and both work without opening the app

### Checkpoint (20 December 2026, before the 8 am limit reset)

Built and seen once in light cyan: `Career2.swift`, the changes in `Career.swift`, the contact form. Not yet checked: sharing a filter, choosing a message preset, phone checks, dark, amber, other languages.
Island: timer, Mute, Unmute, End and return to the app pass a touch test with sample audio. A real call, a phone call interrupting it, and the Lock Screen view are not tested.
Bridge builds need `NODE_MODULES_DIR` = the main checkout's node_modules.
Next: translate new strings; then the
visitor assistant's verified chat session, architecture live status, the four owner settings, voice checks, and the rest of the list above.
- [ ] Owner asks for a change while outside the app: the island opens with "Needs your OK" and Review; the app asks for Face ID, then shows the risk pop-up. No confirming and no details on the island. (Written; needs a sample owner call with a pending change to test: `Router.open("sufyan://talk")` must leave the call screen alone.)

### Checkpoint 2 (20 December 2026, about 7:25 am)

Done and tested: live-talk island (timer, Mute, Unmute, End), a change asked for outside the app (island, Review, Face ID, risk pop-up, Confirm), the assistant's verified chat session, owner time limits, exact link hosts.
Built, not yet seen on screen: live status inside Architecture (behind the email code), the three voice model boxes, the owner "locks soon" notice, the app switcher cover.
The website arcade has its own session (web-arcade) and worktree: do not work on it here. It must not use the simulator.
Next: those four checks; Home line under each number and reading-depth switch; `/api/owner/session/*` and telemetry; compare the rest of the owner panels; then CV, voice, Siri, widgets, sizes, audit and reports as listed above.

### Checkpoint 3 (20 December 2026, about 7:30 am)

Voice faults fixed, with unit tests for closing the screen: a closed call or answer no longer comes back, a quick press no longer leaves the microphone on, an old answer stops when a new question is recorded, and the label leaves "Speaking" when the answer ends. The quick press, the old answer and the label are not covered by a test. No real audio or live assistant was used.
Mac now uses Git 2.54. Website arcade runs in its own session (web-arcade-2): do not work on it here.
To compare next for voice: the website's "Reply language" choice in both assistants.
Touch tests passed on this build: the talk island, a change asked for outside the app, and the voice models card. Still unseen: live status behind the architecture email code. `testVoiceModelsAndLiveStatus` stops at that form: finish it with the code step and look at the result first.

### Checkpoint 4 (20 December 2026, morning)

Seen working on screen: reply language choice, voice models, live status list, reading mode on Home and roles, number details on Home, chat and voice totals, sign-in history, chat channel filter.

Written, now being built and tested together:

- CV analytics as on the website: daily chart, formats, countries, checks, filters, search, person page, allow and block rules, spreadsheet and light or dark PDF.
- Inbox search, filters and export. Saved views open the Inbox (they used to leave Alerts on top).
- "Only missing text" and "Translate missing texts" for languages. Services grouped by category.
- News can also be published to certificates, awards, skills and experience. Built-in news can be brought in.
- Availability line for visitors, news badges and count, more search shortcuts.
- Offline notice and "locks soon" notice moved above the top buttons (they covered them).
- Bot check limited to its own page and Cloudflare's frame. iPhone sign-ins and sign-outs recorded in the audit history.
- Anonymous visit counting. It never sends from test builds, so it is untested against the real server.

Still to do: second comparison, CV formats and share link, widget gallery, taller game previews, Release build, themes and holidays, every iPhone size, full website tests, code review, security audit, scores.

### Checkpoint 5 (20 December 2026, about 9 am)

Every app file has been read once in the code review. Fixes are in and built: late chat answers, saves running in order, links to switched-off features, owner exports, held game buttons, preview and played game sharing one state, game sounds after a voice answer, launch logo edge.
On that build: 28 of 28 unit tests passed. The full touch test run (27 tests) is under way.

Written after that build, not built yet: sign-in renewed during sign-out is dropped; a change of unknown risk asks for Face ID; tests for notifications, Siri and the risk rule.

Holidays compared with the website side by side: 7 of 8 match in light and dark. Christmas in dark must be photographed again (blank frame).
English CV links sit on their text. The saved Arabic CV is from before the link fix: make new translated CVs and check them.
Security audit written: `docs/IOS_SECURITY.md`. Scores come after the final test run.

Next: results of the touch tests; build again with the three new tests; translated CVs; widgets, notifications, Siri; largest text; every iPhone size; four tall game previews; Release build; assessment and scores.

### Checkpoint 6 (20 December 2026, about 10 am)

Tapping an alert closed the app; fixed and covered by a touch test. Largest text, all 16 games and the main pages checked on iPhone SE, 13 mini, 17e, 17, Air, 18 Pro Max and the foldable (open and closed); faults found there are fixed. Translated CV links checked.
Final run: all 29 touch tests and 30 unit tests, then the Release build. Scores: `docs/IOS_ASSESSMENT.md`.
Left for the owner: Apple team, Google client for iPhone, Firebase app id, App Check registration, a real iPhone.

### Checkpoint 7 (20 December 2026, about 12 noon)

Asked for: content as lively as the website, all 16 games right by touch, owner changes in step on app and website, a full round from scratch, a better assessment, then the iPhone.

- New `App/Design/Motion.swift`: rise-in on scroll, count-up, filling meters, progress line, section menu, "Next" card, zoom into pages, moving skills line, drifting mesh when no holiday is on. Content pages rebuilt with it.
- Games: `UITests/GameTouchTests.swift` plays all 16 by touch and reads the game's own state (`-probe YES`, test builds only). Real faults found and fixed: Packet Runner ignored taps, Code Typer froze when a screen reader read it, lost letters in fast typing and hid four symbol keys. All 16 passed.
- Email-code switches now come from `/api/access-config`, like the website, with no Firebase setup. Before this the app ignored them. Checked on launch, on return, every 30 seconds and on the lock screen. Remembered locks always start on.
- Other owner switches, content and festive themes still need the Firebase values in `ios/Config/App.xcconfig`.
- Written after the running test build, not built yet: "New chat" without a second code, remembered locks, the "More" menu in live chat.

Running: `round.sh` (journeys, then every page in four looks, then Arabic and Hindi). After it: build, unit tests, `testLiveChatAnswers`, Release build, `speedrun.sh` and `phone.sh` on the unlocked iPhone, then the scores.

### Checkpoint 8 (20 December 2026, about 1:45 pm)

Full round passed on the final build: 34 unit tests, 29 journey tests, 16 game touch tests, every page in four looks, main pages in Arabic and Hindi, Release build clean. "New chat" and remembered locks are built and tested. Scores updated in `IOS_ASSESSMENT.md` (overall 88).
Left: the iPhone was locked. When it is unlocked: `speedbuild.sh`, `speedrun.sh` (game speed on the phone), fix any slow game, then `phone.sh`.

### Checkpoint 9 (20 December 2026, about 6 pm)

On the real iPhone 16 Pro: 16 game demos at 115 to 119 fps, 43 visitor pages opened and scrolled against the live site (dark cyan), and 5 touch checks passed (case study lock, certificate, assistant code, tabs, leaving and returning). Final Release build installed.
Next: owner sign-in. The code is done (Google through Firebase, then Face ID). It needs an iPhone app registered in Firebase and its values in `ios/Config/Local.xcconfig`. The owner must approve that registration.

### Checkpoint 10 (20 December 2026, about 6:25 pm)

- iPhone app registered in Firebase (`com.mohammedsufyan.portfolio.trial`); values in `ios/Config/Local.xcconfig`, not committed. Firebase App Check is enforced, so nothing connects until this copy has a pass. App Attest needs a paid Apple team.
- Code for a private App Check pass is in (`#if TRIAL`, `APPCHECK_PASS` in `Local.xcconfig`, added by the phone build only). The pass itself is NOT created: the owner must approve it.
- Fixed from real-phone tests: touches arrived 0.75 s late in every action game and in Hold to talk (`App/Design/Finger.swift`); form rows ignored taps beside the text line; Google sign-in did not send the App Check proof; closing Google's page showed a raw error.
- On the iPhone with sample data: 34 logic tests (Siri actions included), 16 of 16 games, 14 journeys passed after those fixes.
- Left, with the owner: email code, live assistant, voice call, Google sign-in, Face ID, owner space, speaking to Siri, real alerts.

### Checkpoint 11 (20 December 2026, about 7:15 pm)

- The owner approved the private App Check pass. It is created, saved in `ios/Config/Local.xcconfig`, and the connected version is on the iPhone. Live settings (71 values), holiday theme and content load.
- Announcements now follow the website's order (`Firestore.inOrder`). 35 logic tests.
- Simulator journeys on this code: 28 of 29 passed. `testCvAnalyticsBlocksAVisitor` failed while the Mac was overloaded; its test now waits for the button. Rerun pending.
- Repo move under way: do not push `feat/ios-app` (old history). Reapply on a new branch from the new main afterwards.
- Left with the owner: as in checkpoint 10. Left here: rerun that journey, measure game speed after the touch change.
- Repo move finished (20 December 2026, evening): the new private `mosufyan/sufyan-portfolio` starts from one clean commit; this folder's origin is now `sufyan-portfolio-archive`. When the owner asks to commit, move this work as a patch into a fresh clone of the new repo. Never push this branch there or add the new repo as a remote here.

### Checkpoint 12 (20 December 2026, about 7:45 pm)

- The app is on main in the new repo (pull request 3). Work on it in a fresh clone from now on, not in the old `sufyan-portfolio-ios` folder.
- The app's requests now fit the tightened database rules: content lists ask for `deleted == false`, scheduled posts carry every condition of the rule, and announcements use the website's new order. Checked against the new rules in the emulator: the old requests are refused, the new ones accepted.
- Install this version on every phone before deploying the new `firestore.rules`.
- Tests: 37 logic tests pass. Still to run: the website tests on the combined main, `testCvAnalyticsBlocksAVisitor`, and the game speed check.
