<p align="center">
  <img src="./public/pwa-192x192.png" width="96" height="96" alt="Mohammed Sufyan — hexagon MS brand mark" />
</p>

<h1 align="center">Mohammed Sufyan</h1>

<p align="center">
  <strong>Software Engineer</strong><br/>
  Security data platforms · multi-cloud systems · applied AI
</p>

<p align="center">
  <a href="https://www.mohammedsufyan.com/"><strong>Live site</strong></a>
  ·
  <a href="https://www.linkedin.com/in/mohammed-sufyan">LinkedIn</a>
  ·
  <a href="./docs/CI.md">CI</a>
  ·
  <a href="./docs/ARCHITECTURE.md">Architecture</a>
  ·
  <a href="./docs/SECURITY.md">Security</a>
</p>

<p align="center">
  <a href="https://github.com/mosufyan/sufyan-portfolio/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/mosufyan/sufyan-portfolio/actions/workflows/ci.yml/badge.svg" /></a>
  <a href="https://www.mohammedsufyan.com/"><img alt="Live" src="https://img.shields.io/badge/site-mohammedsufyan.com-0ea5e9?style=flat" /></a>
  <a href="./package.json"><img alt="Version" src="https://img.shields.io/badge/version-v1.13.4-22c55e?style=flat" /></a>
  <img alt="Node" src="https://img.shields.io/badge/node-22+-339933?style=flat&logo=node.js&logoColor=white" />
  <img alt="Tests" src="https://img.shields.io/badge/tests-1000%2B_passing-10b981?style=flat" />
  <img alt="E2E" src="https://img.shields.io/badge/E2E-phone_·_tablet_·_desktop-8b5cf6?style=flat" />
  <img alt="Languages" src="https://img.shields.io/badge/languages-8-f59e0b?style=flat" />
  <img alt="PWA" src="https://img.shields.io/badge/PWA-installable-ec4899?style=flat" />
</p>

<p align="center">
  <a href="https://www.mohammedsufyan.com/og-card.svg?track=executive&theme=dark">
    <img
      src="./docs/assets/readme-share-card.png"
      alt="Mohammed Sufyan — portfolio share card"
      width="720"
    />
  </a>
</p>

---

Interactive portfolio and operations console for recruiters and the owner: skill-filtered experience, a **role-fit matcher**, OTP-gated contact & CV Studio, grounded chat and voice, the site in **8 languages**, an interactive **Portfolio Architecture** map, and a full owner console with an AI assistant — deployed on **Cloud Run**.

## 🗺️ At a glance

```mermaid
flowchart LR
  P["👥 Visitors · recruiters"] --> B["🖥️ React PWA<br/>8 languages · themes"]
  O["👑 Owner · delegates"] --> B
  Bot["🔎 Search & preview bots"] --> E
  B --> E["🛡️ Cloudflare · Turnstile<br/>CSP · origin · rate limits"]
  E --> A["⚙️ Express on Cloud Run<br/>OTP · chat · role fit · owner APIs"]
  A --> D[("🗄️ Firestore · Redis<br/>Upstash Vector")]
  A --> I["🤖 Grok · Claude<br/>Whisper · ElevenLabs"]
  A --> M["🔭 Metrics · Sentry<br/>Slack · uptime · vitals"]
  G["🚦 CI gates<br/>tests · scans · E2E"] --> A
  class P,O,Bot visitor
  class B client
  class E edge
  class A app
  class D data
  class I ai
  class M obs
  class G gate
  classDef visitor fill:#312e81,stroke:#818cf8,stroke-width:2px,color:#eef2ff
  classDef client fill:#134e4a,stroke:#2dd4bf,stroke-width:2px,color:#f0fdfa
  classDef edge fill:#4c1d95,stroke:#a78bfa,stroke-width:2px,color:#f5f3ff
  classDef app fill:#701a75,stroke:#e879f9,stroke-width:2px,color:#fdf4ff
  classDef data fill:#064e3b,stroke:#34d399,stroke-width:2px,color:#ecfdf5
  classDef ai fill:#78350f,stroke:#fbbf24,stroke-width:2px,color:#fffbeb
  classDef obs fill:#881337,stroke:#fb7185,stroke-width:2px,color:#fff1f2
  classDef gate fill:#9f1239,stroke:#fda4af,stroke-width:2px,color:#fff1f2
```

<p align="center">
  <img alt="People" src="https://img.shields.io/badge/👤_People-312e81?style=flat-square" />
  <img alt="Browser" src="https://img.shields.io/badge/🖥️_Browser-134e4a?style=flat-square" />
  <img alt="Edge" src="https://img.shields.io/badge/🛡️_Edge-4c1d95?style=flat-square" />
  <img alt="API" src="https://img.shields.io/badge/⚙️_API-701a75?style=flat-square" />
  <img alt="Data" src="https://img.shields.io/badge/🗄️_Data-064e3b?style=flat-square" />
  <img alt="AI" src="https://img.shields.io/badge/🤖_AI_&_voice-78350f?style=flat-square" />
  <img alt="Observability" src="https://img.shields.io/badge/🔭_Observability-881337?style=flat-square" />
  <img alt="Gates" src="https://img.shields.io/badge/🚦_Gates_&_delivery-9f1239?style=flat-square" />
</p>

## ✨ Highlights

| | |
|---|---|
| ✨ **Portfolio** | Multi-skill filters with shareable links, `⌘K` command palette, `sufyanctl` terminal, dark / light × cyan / amber themes, digital card, PWA |
| 🎉 **Festive themes** | Animated full-page scenes and greeting banners for Christmas, Thanksgiving, Diwali, New Year, Eid al-Fitr, Eid al-Adha and Islamic New Year — automatic dates (incl. Umm al-Qura Hijri), owner override, editable banner, preview; reduced-motion and phone friendly |
| 🎯 **Role fit** | "Does he fit your role?" — paste a job description, get evidence per requirement (Matches / Related / Not shown), copy the report or book a call; behind an email code the owner can switch off |
| 🕹️ **Arcade** | Sixteen engineering mini-games (Packet Runner, Firewall Defender, Techle, Terminal CTF, On-Call Hero, Container Tetris, Phish or Legit?, Pipeline Snake, Code Typer, Scale It!, Trace Hunt, Query Lab, Least Privilege, Regex Relay, Merge Conflict, Recall or Reject) — a three-step how-to-play walkthrough on first play, phone, tablet, desktop and large screens, light / dark × cyan / amber, touch and keyboard; the owner switches the arcade on and picks the games in Site Controls; both assistants can explain how to play |
| 🌍 **Languages** | English (US / UK), Hindi, Telugu, Kannada, Tamil, Urdu, Arabic — right-to-left layout for Urdu and Arabic; owner chooses which are live |
| 📅 **Leads** | Book a Call, contact + CV export with email OTP, Turnstile, honeypot, owner triage inbox |
| 💬 **Chat & voice** | Upstash Vector RAG, optional Grok with Claude failover, push-to-talk and live speech-to-speech with captions, live owner handoff |
| 🛠️ **Owner console** | Google Sign-In, visitor funnel, **real-user Web Vitals & engagement**, CRM/alerts, **Portfolio CMS**, **Festive Themes**, **Backup & Restore**, announcements, delegates, incident mode, audit log |
| 🤖 **Owner Assistant** | Text, push-to-talk and live voice with charts; reads stats, performance, engagement and backups; every write waits for a Confirm tap |
| 🗺️ **Architecture map** | Interactive `#architecture` hub — colorful full-stack map, security layers, integrations, sequence flows, live readiness |
| 🔎 **SEO** | Pre-rendered page for search and link-preview bots, Person + credentials JSON-LD, hreflang for 8 languages; AI crawlers blocked |
| 🔭 **Observability** | Request IDs, JSON logs, Sentry/Slack, Prometheus `GET /api/metrics`, `/api/status` readiness, Core Web Vitals by device |
| 🚢 **Delivery** | CI: SemVer · typecheck · Vitest/coverage · rules emulator · Playwright + axe E2E (phone / tablet / desktop) · CSP · bundle size · Gitleaks · Bandit/Semgrep · CodeQL · Trivy · Cloud Run on `main` — [docs/CI.md](./docs/CI.md) |

## 🧩 Stack

<p align="center">
  <img alt="React" src="https://img.shields.io/badge/React_19-61DAFB?logo=react&logoColor=black" />
  <img alt="Vite" src="https://img.shields.io/badge/Vite_8-646CFF?logo=vite&logoColor=white" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white" />
  <img alt="Express" src="https://img.shields.io/badge/Express-222222?logo=express&logoColor=white" />
  <img alt="Firebase" src="https://img.shields.io/badge/Firebase-FFCA28?logo=firebase&logoColor=black" />
  <img alt="Tailwind" src="https://img.shields.io/badge/Tailwind_4-06B6D4?logo=tailwindcss&logoColor=white" />
  <img alt="Cloud Run" src="https://img.shields.io/badge/Cloud_Run-4285F4?logo=googlecloud&logoColor=white" />
</p>

| Layer | Choices |
|-------|---------|
| **UI** | React 19 · Vite 8 · Tailwind 4 · Motion · Recharts |
| **API** | Express (OTP, chat, role fit, owner policy, telemetry + Web Vitals, backup, dynamic OG + crawler snapshot) |
| **Data** | Firebase Auth + Firestore (strict rules) |
| **AI / cache** | Upstash Vector + Redis · optional xAI Grok with Claude failover |
| **Host** | Cloud Run · GitHub Actions (Workload Identity) |

```mermaid
%%{init: {'themeVariables': {'pie1': '#a78bfa', 'pie2': '#e879f9', 'pie3': '#34d399', 'pie4': '#fbbf24', 'pie5': '#2dd4bf', 'pie6': '#fb7185', 'pie7': '#818cf8', 'pie8': '#fda4af', 'pieSectionTextColor': '#ffffff', 'pieStrokeColor': '#0f172a', 'pieOuterStrokeWidth': '2px'}}}%%
pie showData
  title 🧩 Production integrations by layer
  "🛡️ Edge" : 3
  "⚙️ Compute" : 1
  "🗄️ Data" : 5
  "🤖 AI & voice" : 4
  "✉️ Messaging" : 1
  "🔭 Observability" : 5
  "🚢 Delivery" : 1
```

## 🚀 Quick start

**Requires** Node.js 22+ and npm 10+.

```bash
git clone https://github.com/mosufyan/sufyan-portfolio.git
cd sufyan-portfolio
npm install
cp .env.example .env   # optional — needed for live OTP / Turnstile / chat
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

| Script | Purpose |
|--------|---------|
| `npm run dev` | Express + Vite local server |
| `npm run build` / `npm start` | Production build + serve |
| `npm test` / `npm run lint` | Vitest · TypeScript |
| `npm run test:coverage` | Coverage + thresholds |
| `npm run test:rules` | Firestore rules tests (emulator, Java 21) |
| `npm run test:e2e` | Playwright + axe on phone / tablet / desktop |
| `npm run i18n:extract` / `i18n:translate` | Refresh the site-text catalog / draft translations |
| `npm run ci:csp-smoke` | Assert prod CSP / security headers |
| `npm run precommit` | Gitleaks + typecheck + rules lint |
| `npm run release -- 1.1.20` | SemVer bump + annotated `v*` tag |

> PRs fail if `package.json` still uses an already-released `v*` tag (**SemVer tag** check) — bump before merge. Merging to `main` needs the owner's approval, then deploys. After a green deploy on `main`, CI publishes the matching GitHub Release. Full CI check list: [docs/CI.md](./docs/CI.md).

## 📚 Docs

| Doc | Topic |
|-----|--------|
| 🚢 [CI](./docs/CI.md) | Each GitHub Actions check — what / why / how |
| 🗺️ [Architecture](./docs/ARCHITECTURE.md) | System layout, APIs, data flow |
| 🛡️ [Security](./docs/SECURITY.md) | Threat model & hardening notes |
| ⚙️ [Security configuration](./docs/SECURITY_CONFIGURATION.md) | Env, secrets, operational controls |
| 💸 [External tools & costs](./docs/EXTERNAL_TOOLS_AND_COSTS.md) | Firebase, Upstash, Grok, Cloudflare, GCP |
| 🧪 [Local testing](./docs/LOCAL_TESTING.md) | Run and test everything on your machine |
| ✉️ [Emails](./docs/EMAILS.md) | Every email the site sends, with screenshots |
| 📊 [Portfolio assessment](./docs/PORTFOLIO_ASSESSMENT.md) | Maturity scores, gaps, ops checklist |
| 📱 [iPhone app](./ios/README.md) | Run, build and test the native app |

## 🗺️ Layout

```text
src/                 React UI · Owner Console · CMS · Chat · Role fit · Arcade · Resume Studio · Architecture map · i18n
server.ts            Express APIs + SPA hosting (+ /api/metrics)
server/              Security, chat, vector, AI providers, role fit, backup, SEO, observability
e2e/                 Playwright + axe tests (3 viewports × 4 themes)
e2e-arcade/          Arcade tests (every game × devices × themes)
ios/                 Native iPhone app (SwiftUI)
docs/                Architecture · security · CI · costs · assessment
firestore.rules      Default-deny schema-validated rules (CMS + seed hides)
firestore.indexes.json  Announcements + CMS deleted/updatedAt composites
.github/workflows/   CI gates · Trivy · Cloud Run deploy · releases
```

## 📜 License

The source is public to read. No licence to reuse it is granted. All rights reserved © Mohammed Sufyan.
