# 🚢 Continuous Integration (CI)

Workflow: [`.github/workflows/ci.yml`](../.github/workflows/ci.yml)

Each row below is a **separate GitHub Actions check** so a SemVer or CSP failure is never mislabeled as “lint.”

```mermaid
flowchart LR
  subgraph PR["Pull request → main"]
    A[SemVer tag]
    B[Typecheck / rules lint / unit / coverage / audit]
    C[Production build]
    C --> D[CSP smoke]
    C --> E[Bundle size]
    C --> E2[E2E + axe]
    F[Firestore rules tests]
    G[Gitleaks / Bandit / Semgrep / CodeQL]
  end
  subgraph Gate["After quality + SAST"]
    H[Docker build] --> I[Trivy scan]
  end
  subgraph Main["Push to main only"]
    J[Deploy Cloud Run]
    J --> K[Post-deploy smoke]
    K --> L[GitHub Release tag]
    L --> M[Delete old images]
  end
  B --> H
  G --> H
  C --> H
  H --> J
  classDef visitor fill:#312e81,stroke:#818cf8,stroke-width:2px,color:#eef2ff
  classDef client fill:#134e4a,stroke:#2dd4bf,stroke-width:2px,color:#f0fdfa
  classDef edge fill:#4c1d95,stroke:#a78bfa,stroke-width:2px,color:#f5f3ff
  classDef app fill:#701a75,stroke:#e879f9,stroke-width:2px,color:#fdf4ff
  classDef data fill:#064e3b,stroke:#34d399,stroke-width:2px,color:#ecfdf5
  classDef ai fill:#78350f,stroke:#fbbf24,stroke-width:2px,color:#fffbeb
  classDef obs fill:#881337,stroke:#fb7185,stroke-width:2px,color:#fff1f2
  classDef gate fill:#9f1239,stroke:#fda4af,stroke-width:2px,color:#fff1f2
  class A,C,E,E2,H app
  class B ai
  class D edge
  class F data
  class G,I,J,K,L,M gate
```

---

## ⚡ Triggers

| Event | What runs |
|-------|-----------|
| **Pull request → `main`** | All checks except Deploy |
| **Push / merge → `main`** | Same checks (SemVer skipped) + **Firestore rules/indexes deploy** + **Deploy Cloud Run** + release tag + old-image clean-up |

Concurrency: one run per branch/ref; newer PR pushes cancel in-progress runs.

### Who can merge

`main` only accepts pull requests, and each one needs the owner's approval (ruleset **Owner approval before main**). Force pushes and deleting `main` are blocked. GitHub does not let anyone approve their own pull request, so for one opened from the owner's account the owner ticks the bypass option on the pull request page. Checks are not a merge requirement in GitHub, so wait for them to be green; a failed check on `main` still stops the deploy. Workflows from outside contributors wait for the owner's approval, and merged branches are deleted.

---

## 🚢 Checks (what / why / how)

### SemVer tag
- **Significance:** Stops shipping the same `package.json` version twice. Footer/`/api/health` version must match a fresh release.
- **How:** Reads `package.json` version → if `refs/tags/vX.Y.Z` already exists on `origin`, fails. **PR-only** (so `main` deploy can create the tag). **Skipped (passes) for `dependabot[bot]`** — dependency bumps are not releases.
- **Fix:** Bump version (and lockfile) before merge (human PRs).

### Typecheck
- **Significance:** Catches TypeScript breakage before runtime.
- **How:** `npm ci` → `npm run lint` (`tsc --noEmit`).

### Firestore rules lint (+ indexes JSON)
- **Significance:** Static lint of `firestore.rules` and shape-check of `firestore.indexes.json` on every PR — **no prod deploy**.
- **How:** `npm run lint:rules` (ESLint Firebase rules plugin) + Node parse/validate of indexes JSON.

### Unit tests
- **Significance:** Fast regression suite for server security, chat, voice, governance utils, theme accents.
- **How:** `npm test` (Vitest). Excludes emulator rules tests and any optional e2e.

### Coverage
- **Significance:** Keeps a floor on tested surface area for `server/`, `src/utils/`, `src/theme/`.
- **How:** `npm run test:coverage` with thresholds in `vitest.config.ts` (lines/functions/statements ≥ 50%, branches ≥ 40%).

### npm audit
- **Significance:** Blocks known **high+** vulnerabilities in production dependencies.
- **How:** `npm run security:audit` (`npm audit --omit=dev --audit-level=high`).

### Production build
- **Significance:** Proves the Vite SPA builds with client env baked in; feeds downstream smokes.
- **How:** `npm run build` with `VITE_*` secrets → uploads `dist` artifact. **Dependabot PRs** use `write-vite-public-env.mjs --stub` then `vite build` (Dependabot does not receive repo secrets by default).

### Docker build
- **Significance:** Proves the production image builds before Trivy / deploy.
- **How:** `docker build` with `VITE_*` build-args. **Dependabot** sets `VITE_PUBLIC_ENV_STUB=true` so the Dockerfile stubs public env (no secrets) while still producing an image for Trivy.

### Dependabot
- Config: [`.github/dependabot.yml`](../.github/dependabot.yml) — weekly npm with **one** open PR (`open-pull-requests-limit: 1`) and a single `npm-minor-patch` group (prod+dev), so lockfile bumps do not stack and conflict; majors stay ungrouped but still queue behind the limit. Monthly Actions also limit 1.
- Do **not** auto-upgrade on every CI run; scheduled grouped PRs keep lockfiles reproducible.
- Optional later: enable Dependabot secrets in repo Settings if you want real `VITE_*` keys on bot PRs (stub SPA/Docker builds are enough for CI gates).

### CSP headers smoke
- **Significance:** Catches production CSP regressions (e.g. Live S2S needing `wss://api.x.ai`, TTS `media-src`).
- **How:** Download `dist` → start Express (`npm start`) → `curl -sI /` → assert CSP / nosniff / Referrer-Policy / Permissions-Policy (`scripts/ci-csp-headers-smoke.sh`).

### E2E + accessibility (Playwright, axe)
- **Significance:** Proves the built site works end to end in a real browser (desktop + mobile Chromium) and blocks WCAG 2.1 A/AA regressions: section rendering, skill-filter share links and their link previews, command palette, Book a Call visibility, the `booking_click` beacon, CSP allowing our inline theme script, and axe scans of the home page, an active filter, and the palette.
- **How:** Download `dist` → `npm run test:e2e:install` → `npm run test:e2e`. Playwright starts `npm start` with no secrets (`e2e/.env.e2e`) and the browser aborts every non-local request, so runs are hermetic and never touch production Firebase / Upstash / mail. On failure the HTML report and traces upload as the `playwright-report` artifact. Specs live in `e2e/`.

### Arcade E2E (games × devices × themes)
- **Significance:** The arcade is off by default, so the main E2E only proves it stays hidden. This job opens the picker and every game on phone and tablet (touch, both ways up), laptop and a 4K viewport in light and dark themes with both the cyan and amber accents: the first-play walkthrough shows and passes axe, the game starts from its last step, fits the screen without sideways scrolling, pauses and resumes, passes axe, draws in the chosen accent (DOM colours or canvas pixels; no cyan left in amber), and Packet Runner plays to a game-over score saved as a personal best. It also turns the device mid-run in every game, taps a touchscreen laptop, and checks the walkthrough's keyboard / touch toggle, Skip, that it is remembered, the mid-game ? help, deep links, the featured game, one-game mode and the Site Controls preview.
- **How:** Six jobs side by side, one per screen size, each with its own report. A placeholder settings file is written first, because the preview page loads the sign-in code. `npm run test:e2e:install` → `npm run test:e2e:arcade -- --project=<size>` (`playwright.arcade.config.ts` starts Vite and loads the dev-only `arcade-preview.html`; no build, backend or Firebase). Report and traces upload as `playwright-report-arcade` on failure. Specs live in `e2e-arcade/`.

### Bundle size
- **Significance:** Guards accidental JS bloat that hurts first load.
- **How:** `scripts/ci-bundle-size.mjs` sums `dist/assets/*.js`; fails if total or largest chunk exceeds budget (**~9.5 MiB** total / **~3.0 MiB** largest — includes lazy Mermaid v12 diagram chunks for the Portfolio Architecture hub Integrations / PTT / S2S flows, and the lazy arcade game chunks, ~0.25 MiB). Site-language dictionaries have their own limit (~0.55 MiB each) and only the largest counts toward the total, because a visitor loads one at most.

### Firestore rules tests
- **Significance:** Behavioral proof of deny-by-default and public vs draft announcement reads.
- **How:** Java + Firebase emulator → `npm run test:rules` (`firestore.rules.test.ts` via `@firebase/rules-unit-testing`).

### Gitleaks (secrets)
- **Significance:** Stops accidental commit of API keys/tokens.
- **How:** Working-tree `gitleaks detect --no-git` with `.gitleaks.toml`. One exception: the field name `isVpnSuspected` in the iPhone app's sample data looks like a LinkedIn client id. GitHub's own secret scanning and push protection are also on.

### Bandit check
- **Significance:** Python SAST if any tracked `.py` exists (no-op skip when none).
- **How:** `bandit -ll` on `git ls-files '*.py'`.

### Semgrep
- **Significance:** JS/TS security patterns (injection, unsafe APIs, etc.).
- **How:** `semgrep` with `p/javascript`, `p/typescript`, `p/security-audit`. Reviewed lines carry a `nosemgrep` comment that names the rule and says why.

### Code Guard check (CodeQL)
- **Significance:** Deeper semantic vulnerability analysis for JS/TS.
- **How:** `github/codeql-action` init → autobuild → analyze (config under `.github/codeql/`). Analysis always runs; SARIF upload to GitHub Code Scanning is best-effort (`continue-on-error`), so an upload problem does not fail the check.

### Docker build
- **Significance:** Proves the Cloud Run image builds (multi-stage Node slim).
- **How:** After quality + SAST gates → `docker/build-push-action` load locally → `docker save` artifact. Uses `.npmrc` (`legacy-peer-deps`) so `npm ci` matches CI/local.

### Trivy scan
- **Significance:** Blocks CRITICAL/HIGH OS/library/misconfig/secret findings in the image.
- **How:** Load saved image → `aquasecurity/trivy-action` with `exit-code: 1`.

### Deploy Cloud Run + Firestore (`main` only)
- **Significance:** Production delivery after all gates.
- **How:** Workload Identity → **`firebase deploy --only firestore:rules,firestore:indexes`** (ADC; no Firebase CI token) → build/push Artifact Registry image → `gcloud run deploy` → smoke `/api/uptime`, `/api/health`, `/api/status`, `/api/chat/status` + SPA Firebase `apiKey` bake check → create `v*` tag + GitHub Release if missing.
- **Old images:** after the smoke test and release tag, `scripts/cleanup-images.mjs --delete` removes old images. It keeps the 2 newest releases (`KEEP_IMAGES`), the live one and the one to go back to, and whatever the live service uses, and a failure is only a warning. `npm run ci:local -- --deploy` does the same. Run the script without `--delete` to preview. The deploy SA needs `roles/artifactregistry.repoAdmin` on the image store.
- **IAM:** deploy SA has `roles/firebaserules.admin` + `roles/datastore.indexAdmin` + `roles/serviceusage.serviceUsageViewer` + `roles/serviceusage.serviceUsageConsumer` (firebase-tools checks API enablement via Service Usage; granted; also in `scripts/setup-github-actions-deploy.sh` for new setups).

---

## 🚀 Local equivalents

```bash
npm run lint
npm test
npm run test:coverage
npm run test:rules          # needs Java (Firestore emulator)
npm run security:audit
npm run build
npm run ci:csp-smoke        # needs dist/
npm run ci:bundle-size      # needs dist/
npm run test:e2e:install    # once: Playwright Chromium
npm run test:e2e            # needs dist/ (npm run build)
npm run test:e2e:arcade     # every arcade game × 5 viewports × light / dark × cyan / amber (Vite dev, no dist needed)
```

Pre-commit (Husky): Gitleaks + typecheck (+ rules lint when `*.rules` staged).

### All of it in one command

> **Fallback.** GitHub Actions is the real gate and deploy path. Use the deploy options only when GitHub is unavailable, and never while a CI deploy is running.

```bash
npm run ci:local                     # every job above + gitleaks, bandit, semgrep, docker, trivy (when installed)
npm run ci:local -- --fast           # skip coverage, E2E and docker
npm run ci:local -- --only=e2e,semgrep --keep-going
npm run ci:local -- --deploy         # checks, then deploy what is on origin/main
npm run ci:local -- --deploy-only    # rules + indexes, image, Cloud Run, smoke test (live version = package.json), tag + release
```

Checks run with a clean environment like GitHub Actions; only the deploy steps read `.env` (build args). Deploy refuses a dirty tree, a branch other than `main`, or a `main` that differs from `origin/main`. Rules emulator tests run when Java 21 is installed (`brew install openjdk@21`).

---

## 🛡️ Auth & secrets (deploy / build)

| Kind | Names |
|------|--------|
| Secrets | `GCP_WORKLOAD_IDENTITY_PROVIDER`, `GCP_SERVICE_ACCOUNT`, `VITE_FIREBASE_API_KEY`, `VITE_TURNSTILE_SITE_KEY`, `VITE_RECAPTCHA_SITE_KEY` |
| Vars | `GCP_PROJECT`, `GCP_REGION`, `CLOUD_RUN_SERVICE` |

One-time GCP WIF setup: `./scripts/setup-github-actions-deploy.sh`.

**Runtime secrets** live in one Secret Manager entry, `portfolio-secrets`, because Google bills per stored version. Cloud Run passes it in as `APP_SECRETS`, and `server/secretBundle.ts` spreads it into the environment at startup. The live site has used it since 2026-12-20. Change a value with `node scripts/site-settings.mjs set NAME` (it reads the new value from the environment variable of the same name). Do not use the `wire-*-secrets.sh` scripts: they create separate secrets, and the combined one wins over them. CI never reads or changes these values.

---

## 📚 Related docs

- [ARCHITECTURE.md](./ARCHITECTURE.md) — system layout + short CI table
- [SECURITY.md](./SECURITY.md) — threat model & CSP notes
- [SECURITY_CONFIGURATION.md](./SECURITY_CONFIGURATION.md) — env / ops checklists
- [EXTERNAL_TOOLS_AND_COSTS.md](./EXTERNAL_TOOLS_AND_COSTS.md) — Actions cost context

## 👑 Owner metrics durability (ops note)

Cloud Run disk is ephemeral. Lifetime pageviews/OG and chat sessions/counters now persist via:

1. **Firestore** `owner_metrics/site` + `owner_metrics/chat_cache` (Admin SDK; survives redeploys)
2. **Upstash Redis** hot cache (`owner:site-telemetry`, `owner:chat-cache`)
3. Local JSON only as a warm cache on the current container

Requires `FIREBASE_SERVICE_ACCOUNT_JSON` (or ADC) on Cloud Run so `serverTelemetryWrites` / Admin path is live. Confirm `/api/health` shows `distributedStore: "redis"` and `serverTelemetryWrites: true`.
