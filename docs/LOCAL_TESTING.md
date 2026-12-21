# 🧪 Local testing — Book a Call, share links, site languages, role fit, insights, SEO, backup, arcade, E2E

How to try the latest features on your machine. Covers dark / light × cyan / amber on phone, tablet, and desktop.

```mermaid
flowchart LR
  Dev["🚀 npm run dev"] --> Unit["🧪 Vitest<br/>npm test"]
  Unit --> Rules["🛡️ Rules emulator<br/>npm run test:rules"]
  Rules --> E2E["🖥️ Playwright + axe<br/>phone · tablet · desktop"]
  E2E --> CI["🚦 npm run ci:local"]
  CI --> Ship["⚙️ --deploy-only<br/>Cloud Run"]
  class Dev visitor
  class Unit,E2E client
  class Rules edge
  class CI gate
  class Ship app
  classDef visitor fill:#312e81,stroke:#818cf8,stroke-width:2px,color:#eef2ff
  classDef client fill:#134e4a,stroke:#2dd4bf,stroke-width:2px,color:#f0fdfa
  classDef edge fill:#4c1d95,stroke:#a78bfa,stroke-width:2px,color:#f5f3ff
  classDef app fill:#701a75,stroke:#e879f9,stroke-width:2px,color:#fdf4ff
  classDef data fill:#064e3b,stroke:#34d399,stroke-width:2px,color:#ecfdf5
  classDef ai fill:#78350f,stroke:#fbbf24,stroke-width:2px,color:#fffbeb
  classDef obs fill:#881337,stroke:#fb7185,stroke-width:2px,color:#fff1f2
  classDef gate fill:#9f1239,stroke:#fda4af,stroke-width:2px,color:#fff1f2
```

## 🚀 1. Start the app

```bash
npm install
npm run dev            # http://localhost:3000 (uses your .env)
```

> ⚠️ `npm run dev` talks to the **production** Firebase project from your `.env`. Until the new `firestore.rules` are deployed, **Save** in Owner Console → Site Controls is rejected, because the rules don't allow the new booking and site-language fields yet. Use the preview page (step 2) to see Book a Call without saving anything.

Production-like run (what CI and E2E use):

```bash
npm run build
npm start              # http://localhost:3000, NODE_ENV=production
```

## 📅 2. Book a Call

**Preview (no Firestore, works now):** open <http://localhost:3000/booking-preview.html> with `npm run dev` running. It renders the real Contact section, command palette, and Site Controls field with booking switched on.

| Check | How |
|-------|-----|
| Contact card | Scroll to **Let's Connect**: a green **Book a Call — Pick a 30-minute slot** card above LinkedIn opens `cal.com/preview/30min` in a new tab |
| Palette action | <http://localhost:3000/booking-preview.html?palette=1>, then type `book`: **Book a 30-Minute Call** |
| Site Controls field | Bottom card. `?field=valid`, `?field=empty`, `?field=invalid` show the three hint states (invalid = red message listing allowed schedulers) |
| Themes | Appearance menu (top-right in the real site) or DevTools console: `localStorage.setItem('portfolio-site-theme','light'); localStorage.setItem('portfolio-site-accent','amber'); location.reload()` |
| Screen sizes | DevTools device toolbar: iPhone 14 (390px), iPad Air (820px), desktop (≥1280px) |

**Code gate:** add `?gate=1` to the preview address. The card then opens the email-code check first and shows the scheduling link only after verification. The owner switch is **Require OTP for Book a Call** (on by default).

**Real flow (after rules are deployed):** Owner Console → **Site Controls** → **Visitor Feature Switches** → turn on **Book a Call** → paste a link such as `https://cal.com/<you>/30min` into **Booking Link** → **Save & Sync**. On the public site:
- Contact shows the card, and ⌘K / Ctrl+K → `book` shows the action.
- Each click adds to **Owner Console → Profile/KPIs → Book a call clicks**.
- Links that aren't https on an allowed scheduler (Cal.com, Calendly, Google Calendar, Zcal, SavvyCal, TidyCal, Outlook) are refused on save.
- Turning the switch off, or Incident Mode, hides it everywhere.

## 🔗 3. Shareable skill-filter links

1. Open <http://localhost:3000/?utm_source=test#contact>.
2. In **Experience**, click a preset such as **AWS + Zero Trust**. The filter banner appears.
3. Click **Share Filter**, then paste. You should get `http://localhost:3000/?skill=…&skill=…` with **no** `utm_source` and **no** `#…`.
4. Open the pasted link in a new tab. The same filter is restored and the page scrolls to Experience.
5. Link preview (production build only): `curl -s "http://localhost:3000/?skill=Kubernetes&skill=Zero%20Trust" | grep og:title` should show `Mohammed Sufyan — Kubernetes + Zero Trust Experience`.

The same **Share Filter** button exists in Skills and Certifications.

## 🌍 4. Site languages (8)

The whole visitor site (sections, roles and bullets, recommendations, dialogs, CV studio, chat window, terminal) is available in English (US/UK), हिन्दी, తెలుగు, ಕನ್ನಡ, தமிழ், اردو and العربية. These stay in English: the Owner Console, what a visitor types, names (people, companies, certificates, awards, technologies), terminal commands, architecture diagrams and the ATS plain-text export.

| Check | How |
|-------|-----|
| Switch language | Desktop (≥1280px): the 🌐 menu left of the theme button. Phone / tablet: ☰ menu → language picker at the top |
| Remembered | Reload: the choice sticks (`localStorage['portfolio-site-locale']`) |
| Shared link | <http://localhost:3000/?lang=ar-SA> opens in Arabic for that visit only |
| Right-to-left | Arabic / Urdu mirror the layout (`<html dir="rtl">`); names that stay English read left-to-right inside it |
| First visit | With no saved choice, the browser language is used if enabled (Chrome → Settings → Languages, move Hindi to the top, reload) |
| Owner control | Owner Console → **Site Controls** → **Site languages**: tick / untick languages, **Save & Sync** (needs the new rules deployed). English (US) is always on; with only English on, the menu disappears |
| Dialogs | In Hindi or Arabic open the Digital Card, CV Studio (`/?cv=full`), Ctrl/⌘+K palette and chat: all text follows the language |
| CMS text | Owner Console → **Site Controls** → **Site translations**: shows how much of your current text each language covers, translates what is missing with AI, and lets you search and correct any text. Needs the new rules deployed and Firebase Admin on the server |

**Changing site text in code:** run `npm run i18n:extract` (CI fails if you forget), then `npm run i18n:en-gb` for British spelling and `npm run i18n:translate` (needs `GROK_API_KEY`) or edit `src/i18n/dictionaries/<language>.json` by hand. Until a text is translated it shows in English.

> Translations are machine-drafted. Ask a native speaker to skim a language before leaving it on; untick it in Site Controls in the meantime. All eight are on by default.

## ✨ 5. v1.4.0 features

| Feature | How to try it |
|---------|---------------|
| 🎯 Role fit | Hero → **Does he fit your role?** (or ⌘K → `role`), enter the emailed code. **Try a sample** loads a job description that scores ~100 %, strong fit. Paste your own (80+ characters) and check the per-requirement evidence, **Copy report** and **Book a call**. Owner switches: Site Controls → **Role-fit matcher** and **Require OTP for “Does he fit your role?”** |
| 📈 Web Vitals & engagement | Browse in a private window (owner devices don't send), scroll a few sections, use a skill filter, then close the tab. Owner Console → **Visitor Funnel** → **Performance & Engagement** shows p75 LCP / INP / CLS / FCP / TTFB by device, time per section, scroll depth and top skills |
| 🔎 Crawler snapshot | `npm run build && npm start`, then `curl -s -A Googlebot localhost:3000/ \| grep -c data-seo-snapshot` → `1`; a normal browser user agent → `0`. `curl -s "localhost:3000/?lang=hi-IN" \| grep canonical` shows the `?lang=hi-IN` self-canonical |
| 💾 Backup & Restore | Owner Console → **Governance → Backup & Restore** → **Download backup**, then **Choose backup file…** with it: a preview lists what would change (nothing is saved yet) → **Apply N change(s)**. Primary owner only |
| 🤖 Owner Assistant | Ask "How is site performance?" or "What would a backup contain?". In a live call, the top and bottom controls shrink to one slim row each and long answers scroll to your question |
| 🗺️ Architecture map | Footer or ⌘K → **Portfolio Architecture**. The Overview map is clickable; **Flows** has role fit, insights, backup and arcade sequences. Try it on a phone width and in light / amber |
| 🎉 Festive themes (v1.5.0) | Open `/?festive=christmas` (or `thanksgiving`, `diwali`, `newyear`, `eidfitr`, `eidadha`, `muharram`, `sankranti`; `?festive=off` hides any theme). Check the banner ✨ (effects on/off), ✕ (dismiss) and the navbar festival button (same toggle, still there after dismiss), dark / light × cyan / amber, and a phone width. With macOS **Reduce motion** on you get a still scene. Owner Console → **Governance → Festive Themes**: Auto / On / Off, banner text, **Preview**, then **Save** |

## 🕹️ 5b. v1.7.0 — Engineering Arcade

| What | How to try it |
|------|---------------|
| Turn it on | Owner Console → **Site Controls → Arcade**: tick **Show the arcade to visitors**, pick games, optionally a featured one, **Save**. **Try it** plays the unsaved selection right there |
| Visitor entry points | Navbar **Play** (phone: menu → **Play a game**), the **Arcade** section above Contact, ⌘K → `arcade` or a game name, links `#arcade` and `#arcade/techle` |
| Every game, no Firestore | `npm run dev`, then open `/arcade-preview.html#arcade` (add `?owner=1` for the console field, `?games=techle,code-typer` to limit). Use the browser's device toolbar for phone / tablet sizes and the theme button for light / dark (set the amber accent from the main site's theme menu; it is shared through `localStorage`). Clear `arcade:tour:<id>` in `localStorage` to see a game's first-play walkthrough again |
| Touch | On Firewall Defender, touch the playfield to aim and shoot; the Fire button still works. Other games use tap, swipe or on-screen controls on a phone or tablet, and the keyboard on a desktop. Turn the device mid-run: the same run carries on. On a touchscreen laptop the on-screen controls appear after the first touch |
| Assistants | Ask the visitor chat or the Owner Assistant “How do I play Trace Hunt?” for the goal, controls and what the game teaches |
| Automated | `npm run test:e2e:arcade` walks through each game's how-to-play steps and plays it on phone and tablet both ways up, laptop and 4K in light / dark × cyan / amber |
| Insights | Play a game in a private window, close the tab: **Visitor Funnel → Performance & Engagement → Arcade** shows players, opens and plays, and per game players, plays, finished runs, average run time and top score. Playing the same game again in that browser adds a play but not a player |


## 🛠️ 6. Fixes you should notice

- **Light theme**: selected pills (Deep-Dive / Brief, Grid / Citations views, tab filters) and the amber navbar **CV** button are now readable (WCAG AA contrast).
- **Theme on load**: in a production build, your saved theme applies before first paint. Previously the CSP blocked the boot script, so light-theme visitors saw a dark flash.
- **Screen readers**: the scroll-HUD section button and the Clear filter buttons now announce their visible text.

## 🚢 7. Automated checks

```bash
npm run lint                 # typecheck
npm test                     # unit tests (Vitest)
npm run build
npm run test:e2e:install     # once: Playwright Chromium
npm run test:e2e             # desktop + tablet + mobile; dark/light × cyan/amber; axe WCAG 2.1 AA
npx playwright test --ui     # same, interactive
```

E2E runs hermetically. The server starts without secrets (`e2e/.env.e2e`) and the browser blocks every non-local host.

All CI checks in one go (also the temporary deploy path while GitHub Actions minutes are used up): `npm run ci:local` — see [CI.md](./CI.md).
