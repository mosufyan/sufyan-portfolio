# 🛡️ iPhone app: security audit

Audit of the native app in `ios/`, 20 December 2026. The server side is covered by [SECURITY.md](./SECURITY.md); this page covers what the app adds.

**How it was done:** every Swift file was read once, the settings, permissions and privacy files were checked, and the app's own files were searched for keys. Nobody outside this project has reviewed it, and no penetration test was run. Items marked *not proven* have never run against the real service.

## 🛡️ Controls in place

| Area | What the app does | Where |
|------|-------------------|-------|
| Owner sign-in | Google sign-in in Apple's own sign-in window, with PKCE (S256) and a `state` check. The server must also accept the account as an owner. *The app is registered and Google's page accepts it; a full sign-in still has to be done by the owner* | `Core/Owner.swift` |
| Stored sign-in | Only the refresh token and email are kept, in the Keychain, readable only while this phone is unlocked and never copied to another device. Cleared on a fresh install and at sign-out | `Core/Owner.swift` |
| Owner lock | Face ID or passcode to open. Locks when the app leaves the screen, after 15 idle minutes, and after 8 hours whatever happens, with a 2 minute warning | `Core/Owner.swift`, `SufyanApp.swift` |
| Dangerous changes | Risk pop-up before every assistant change; high-risk ones ask for Face ID | `Owner/OwnerStore.swift` |
| App switcher | The owner space is covered before iOS takes its picture | `SufyanApp.swift` |
| Siri | Reading, replying and switching need an unlocked phone | `Core/Siri.swift` |
| Network | HTTPS only, no exceptions to Apple's rule. Replies, cookies and tokens are never written to disk. A redirect may only lead to the same secure host | `Core/API.swift`, `Core/AppCheck.swift` |
| Human check | Cloudflare Turnstile on the same forms as the website, with a new token after each use. Its page may open nothing but Cloudflare's own frame | `Core/Gate.swift` |
| Database | App Check on direct Firestore calls and on Firebase sign-in. A paid-team build uses Apple's App Attest (*not proven*). The owner's free-team copy uses a private pass instead: with it, public data loads and owner data is still refused without sign-in | `Core/AppCheck.swift`, `Core/Firestore.swift` |
| Email codes | Same server-checked codes as the website. The app cannot skip them | `Core/Gate.swift` |
| Links | Only `sufyan://` and the two exact website hosts open app screens. Owner links stop at the lock. Unsafe booking links are refused | `Core/Router.swift` |
| Built-in pages | The CV, card and holiday drawings cannot navigate anywhere | `Screens/Cv.swift`, `Screens/Share.swift`, `Design/Festive.swift` |
| Visitor details | Copied details stay on this phone and leave the clipboard after 2 minutes. Owner exports are encrypted while the phone is locked and removed at sign-out and at each start | `Core/API.swift`, `Core/Owner.swift` |
| Test data | Sample replies and test switches are compiled out of the Release build | `#if DEBUG` |
| Keys | No API keys or private keys found in the app's files or settings | search of `ios/` |
| Privacy | Privacy manifests for the app and widgets; no tracking | `PrivacyInfo.xcprivacy` |

## 🔎 Found and fixed in this audit

| Severity | Problem | Fix |
|----------|---------|-----|
| Medium | Backups and CSV exports with visitor details stayed in temporary storage | Protected folder, cleared at sign-out and at each start |
| Medium | Links could open features the owner had switched off | Every page checks its switch first |
| Medium | An assistant change with no known risk level showed "Confirm with Face ID" but did not ask for it | Unknown levels now count as high risk and ask |
| Low | Data loading while the owner signed out could reappear | Results that arrive after sign-out are dropped |
| Low | A sign-in being renewed during sign-out could stay in memory | The renewed token is dropped when the saved one is gone |
| Low | Notifications stayed on the phone after sign-out | Removed at sign-out |
| Low | The human check's page could load more than it needed | Limited to its own page and Cloudflare's frame |
| Medium | Google sign-in did not send the App Check proof, so Firebase refused it | The proof goes with every sign-in request |
| Low | An assistant change already confirmed could ask again | Each change remembers how it ended |

No high-severity problem was found.

## ⚠️ Still open

| Risk | Level | What closes it |
|------|-------|----------------|
| The server cannot tell the app from a script on its own API. Codes, rate limits and Turnstile still apply | Medium | App Attest on our own server (not built) |
| Signing out removes the sign-in from the phone but does not cancel it at Google | Medium | Per-device sessions on the server (not built) |
| Face ID guards the app's screens; the Keychain item itself needs only an unlocked phone | Low | Bind the Keychain item to Face ID. Background refresh would then stop working |
| The owner's own iPhone copy holds a private App Check pass. Anyone who got it could pass that one check, but not the owner sign-in or the data rules. It is read only when the build has the `TRIAL` flag, and kept in `Config/Local.xcconfig`, outside git | Low | Delete the pass in Firebase (App Check, Apps, Manage debug tokens) once a paid team is used |
| Old app versions cannot be turned off | Low | A minimum-version check on the server (not built) |
| The CV page loads its fonts from Google when online | Low | Ship the fonts inside the app |
| No certificate pinning | Accepted | Normal HTTPS checks apply; pinning can lock users out when certificates change |

## 🎯 Threat model

| Threat | Coverage |
|--------|----------|
| Someone picks up the unlocked phone | Strong: Face ID on the owner space, idle and 8 hour limits, covered app switcher |
| Stolen locked phone or copied backup | Strong: Keychain items need this phone unlocked |
| Another app catches the sign-in reply | Strong: PKCE and `state` |
| Harmful link opens the app | Strong: exact hosts, owner lock, feature switches |
| Spam through contact, CV or chat | Same as the website: codes, Turnstile, rate limits |
| Scripts pretending to be the app | Partly covered (see above) |
| An AI reply tries to change the site | Strong: the owner confirms each change |
