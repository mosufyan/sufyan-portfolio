# 🛡️ Security

This portfolio combines a public showcase with hardened lead-capture APIs (`/api/contact*`, `/api/cv-*`), RS256-authenticated owner policy synchronization (`/api/owner/policy-sync`), and Firebase Auth + Firestore Security Rules for owner analytics and governance. Note that CV/PWA "unlock" via `sessionStorage` provides verified **lead telemetry**, not DRM over publicly rendered portfolio text.

## 🛡️ Controls in place

```mermaid
flowchart LR
  R["👤 Request"] --> L1["🛡️ 1 · Edge<br/>Cloudflare · Turnstile · bot UA filter"]
  L1 --> L2["🛡️ 2 · Transport<br/>HSTS · CSP · origin / Sec-Fetch"]
  L2 --> L3["⚙️ 3 · App<br/>OTP · rate limits · validation"]
  L3 --> L4["🗄️ 4 · Data<br/>Firestore rules · Admin SDK · Redis"]
  L4 --> L5["🔭 5 · Watch<br/>audit · metrics · Sentry · Slack"]
  L1 -. blocked .-> X["🚦 403 / 429"]
  L3 -. denied .-> X
  L4 -. PERMISSION_DENIED .-> X
  class R visitor
  class L1,L2 edge
  class L3 app
  class L4 data
  class L5 obs
  class X gate
  classDef visitor fill:#312e81,stroke:#818cf8,stroke-width:2px,color:#eef2ff
  classDef client fill:#134e4a,stroke:#2dd4bf,stroke-width:2px,color:#f0fdfa
  classDef edge fill:#4c1d95,stroke:#a78bfa,stroke-width:2px,color:#f5f3ff
  classDef app fill:#701a75,stroke:#e879f9,stroke-width:2px,color:#fdf4ff
  classDef data fill:#064e3b,stroke:#34d399,stroke-width:2px,color:#ecfdf5
  classDef ai fill:#78350f,stroke:#fbbf24,stroke-width:2px,color:#fffbeb
  classDef obs fill:#881337,stroke:#fb7185,stroke-width:2px,color:#fff1f2
  classDef gate fill:#9f1239,stroke:#fda4af,stroke-width:2px,color:#fff1f2
```


- **Security headers**: Strict CSP, HSTS (HTTPS), `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, COOP (`same-origin-allow-popups`), `X-Frame-Options` / `frame-ancestors`, and `X-Robots-Tag: noindex, nofollow, noarchive` on API routes. Production `script-src` uses a sha256 hash for the theme-boot inline script (no `'unsafe-inline'`). Styles default to compatible `style-src 'unsafe-inline'`; set `CSP_STRICT_STYLES=true` to enforce `style-src-elem`/`style-src-attr` split (attrs still allowed). `Content-Security-Policy-Report-Only` always reports a stricter style policy to `/api/csp-report` so you can measure impact before flipping the flag. Production `connect-src` allows `wss://api.x.ai` for Live S2S (dev still allows broad `ws:`/`wss:` for Vite HMR). CI **CSP headers smoke** starts the prod server and asserts these headers on every PR. Preview framing and the preview origin allowlist apply only on AI Studio hosts (`ais-dev-*` / `ais-pre-*`), using the request `Host` header. A generic `*.run.app` Cloud Run URL stays on the production frame policy. Unknown paths return 404; the portfolio document is served only at `/` and `/index.html`.
- **CI security gates (separate checks):** SemVer tag, typecheck, unit tests, coverage, npm audit, CSP smoke, bundle size, Firestore rules lint + emulator tests, Playwright + axe E2E (security headers, hermetic network), Gitleaks, Bandit, Semgrep, CodeQL, Docker build, Trivy — see [CI.md](./CI.md).
- **Observability export:** `GET /api/metrics` exposes Prometheus counters (OTP, chat RAG hits/misses, voice, CSP reports, HTTP). In production, `METRICS_TOKEN` is **required** (Bearer only — query `?token=` is ignored). Dev stays open when unset. `/api/status` includes an `observability` snapshot for the architecture map. Production gold path is **strict**: `STRICT_PROD_HARDENING=true` makes `/api/health` and `/api/uptime` return 503 if required secrets are missing; **UptimeRobot** probes `/api/uptime` externally; Sentry + Slack are wired via Secret Manager.
- **Portfolio CMS hardening:** Public CMS docs exclude soft-deleted bodies (`portfolio_seed_hides` markers + `deleted == false` queries); writes require `cms_mutated` admin audit; experience roles validated in Firestore rules; Mermaid SVG sanitized with DOMPurify before DOM insert.
- **Validation & sanitization**: Field length caps, strict email syntax + DNS MX check, E.164 phone validation, CR/LF/control header stripping, `escapeHtml()` across HTML emails and dynamic OG tags, and validated `Host` allowlisting in `resolveSafeBaseUrl`.
- **Mandatory Contact OTP & Adaptive CV OTP**: 6-digit single-use HMAC-signed challenges verified before dispatch or export (`10m` TTL, capped attempts).
- **Portfolio Architecture gate**: Owner toggles `enablePortfolioArchitecture` + `requireOtpForArchitecture` (defaults **enabled + OTP**). Incident mode forces architecture OTP. When OTP is on, AccessGate runs for **all** visitors including a signed-in owner (same as CV unlock — owner auth is not an OTP bypass). When OTP is off, the map is publicly readable — Site Controls warn clearly.
- **Book a Call gate**: `requireOtpForBooking` (default **on**) keeps the scheduling link out of the public settings document. The server releases it only for a signed, unexpired receipt backed by an entered email code (a domain check alone is not enough). Once a verified visitor has the link, the scheduling page itself is public.
- **Engagement telemetry**: `POST /api/engagement/track` persists architecture views, PWA installs, and digital-card (`.vcf` / QR / social card) downloads into durable `owner_metrics/site`. Kill switch: `enableSiteTelemetry` or `incidentMode` → `204` no-op. Feature-off skips architecture/PWA increments. Rate-limited (60/min/IP); optional HMAC receipt for unique visitor counts — no secrets or raw PII in the body.
- **Role-fit matcher** (`POST /api/role-fit`): origin allowlist, owner switch `enableRoleFit` (off in incident mode), email code while `requireOtpForRoleFit` is on (default; checked on the server, entered codes only), Turnstile when configured, 8 checks per window per IP, 80–8,000 characters. The job description goes to the model as quoted, untrusted data with a JSON-only instruction; the reply is validated against the extracted requirements and falls back to the grounded keyword report. Nothing pasted is stored or logged — only score, requirement count, length and provider.
- **Engineering Arcade**: off by default (`enableArcade`). Games run entirely in the browser: no network calls, no `eval`, no HTML injection (text is rendered as React text, including Terminal CTF output and phishing-card highlights). Terminal CTF is an in-memory simulated file system with fake flags; phishing scenarios use fictional brands and reserved-style domains. Personal bests stay in `localStorage` (clamped, validated on read). Firestore rules shape-check the arcade fields (bool, list ≤ 16, `^[a-z-]{0,24}$`); unknown ids are dropped on read. Regex Relay parses visitor patterns with a bounded matcher and never constructs a `RegExp` from that text. Query Lab applies chip filters to an in-memory table; nothing typed is executed. Telemetry adds per-game plays / finishes / seconds, a first-play flag (players are counted with a per-browser `localStorage` marker, never an id) and the visit's best score, all capped per beacon and limited to known ids. A score counts only with a finished run and is capped at that game's real maximum (`ARCADE_SCORE_CAP`) on write and on read, so a forged beacon cannot plant an impossible top score; typed input is never sent.
- **Real-user insights** (`POST /api/telemetry/insights`): JSON only, origin allowlist, `enableSiteTelemetry` / incident-mode kill switch, 30 per window per IP, allow-listed metric, section and arcade game names, clamped values, display-safe skill labels with a 60-key cap. No URLs, user agents, IPs or receipts are stored with the counters; owner devices and the owner view never send.
- **Owner Backup & Restore**: primary owner only (delegates 403, anonymous 401), 10 requests per window each for export and restore, 2 MB body only for bearer-authenticated restore calls. Restores are dry-run by default and re-validated with the same planners the console uses; nothing is deleted; each apply is audited. Exports leave out inquiries, CV downloads, chats, audit logs, delegates and translations.
- **Festive themes** (`portfolio_settings/festive`): public read, owner-only write. The rules accept only the 8 known festival ids, `mode` auto / on / off, boolean `banner`, title ≤ 80 and subtitle ≤ 160 characters, `updatedByUid` equal to the caller and `updatedAt` equal to request time; no other fields. Banner text renders as plain React text (no HTML), the `?festive=` preview only accepts known ids, and saves are audited. Animations run on a canvas behind the content with `pointer-events: none`, respect `prefers-reduced-motion`, and pause in hidden tabs.
- **SEO snapshot**: crawler HTML is built from published portfolio data only; JSON-LD escapes `<` so content cannot break out of the script tag; `?lang=` accepts only the 8 known locales. AI dataset crawlers stay blocked, and `noai, noimageai, noarchive` is kept.
- **Dual Rate Limiting + shared OTP/sessions**: Shared Upstash Redis counters when `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` are set (rate limits, owner policy, OTP challenges, chat quotas/sessions); otherwise in-memory per-IP buckets (`15 / 15 min` on contact & CV access; `40 / 15 min` on repeat events) plus per-email OTP buckets (`5 / 15 min`) with `Retry-After` headers.
- **Anti-Bot & Anti-Crawler Layers**: Honeypot fields, Cloudflare Turnstile on Contact / CV / chat forms, `Sec-Fetch-Site: cross-site` rejection, `Origin`/`Referer` allowlisting, `robots.txt` + `<meta name="robots" content="noai, noimageai, noarchive" />`, and User-Agent filtering that always blocks AI dataset scrapers (`GPTBot`, `ClaudeBot`, `CCBot`, `Bytespider`, `AI2Bot`, `PetalBot`, …) plus scanners (`sqlmap`, `nikto`, …). On sensitive `POST` mutations, headless browsers and agent frameworks (`Playwright`, `Puppeteer`, `browser-use`, `curl`, `python-requests`, …) are also rejected. Live readiness is exposed as `botProtection` on `/api/status` and `/api/health` (including whether the request arrived via Cloudflare edge headers).
- **Production builds**: Vite `build.sourcemap` is disabled so public JS bundles do not ship original TypeScript sources.
- **Firebase Auth & Firestore Security Rules**: Default-deny catch-all, PII collection isolation (`cv_downloads`, `contact_messages`, `admin_audit_logs`, `access_rules`, `admins`), strict field/type/length/timestamp validation, and zero-read owner list rules.
- **Optional App Check**: Client initializes Firebase App Check (reCAPTCHA Enterprise) when `recaptchaSiteKey` / `VITE_RECAPTCHA_SITE_KEY` is set.
- **Optional Admin telemetry writes**: When `FIREBASE_SERVICE_ACCOUNT_JSON` (or `GOOGLE_APPLICATION_CREDENTIALS`) is configured, Express persists `cv_downloads` / `contact_messages` via the Admin SDK after OTP verification and sets `telemetryPersistedByServer: true` so the browser skips the public Firestore create path.
- **Owner Policy Sync**: Allowlist/blocklist (`email`, `domain`, `ip`) and pause/strict-OTP toggles synced with verified Firebase RS256 ID tokens; mirrored to Redis when Upstash is configured.
- **Secret Hygiene**: Mail credentials, `SESSION_SECRET`, Turnstile keys, Redis tokens, and Firebase service-account JSON stay strictly on the server (`.env` gitignored).

## 🛡️ Threat model (summary)

```mermaid
%%{init: {'themeVariables': {'pie1': '#a78bfa', 'pie2': '#e879f9', 'pie3': '#34d399', 'pie4': '#fbbf24', 'pie5': '#2dd4bf', 'pie6': '#fb7185', 'pie7': '#818cf8', 'pie8': '#fda4af', 'pieSectionTextColor': '#ffffff', 'pieStrokeColor': '#0f172a', 'pieOuterStrokeWidth': '2px'}}}%%
pie showData
  title 🎯 Threat model coverage
  "✅ Strong" : 4
  "🛡️ Mitigated" : 9
  "🧱 Layered controls" : 3
  "📝 Expected for a public site" : 1
```

| Threat | Coverage |
|--------|----------|
| Spam / mail-bombing | Per-IP & per-email OTP rate limits + Turnstile + Honeypot |
| Automated AI scraping / scanner probes | `robots.txt` + `X-Robots-Tag` + expanded UA middleware (pair with Cloudflare Bot Fight / Block AI Bots for headless farms) |
| Agentic browser form abuse | Turnstile + honeypot + POST-only script/agent UA block + Redis rate limits |
| XSS / HTML injection in inbound mail or OG cards | Strong (`escapeHtml` + validated `Host` origin) |
| Email header injection | Strong (`sanitizeHeaderValue` / `sanitizeDisplayName`) |
| Cross-site API forgery | Strong (`Origin`/`Referer` allowlist + `Sec-Fetch-Site: cross-site` block) |
| Unauthorized Firestore PII read | Strong (strict owner-only Firestore rules + RS256 token verification) |
| Unauthenticated Firestore create abuse | Mitigated via App Check +/or Admin SDK server writes (see below) |
| Soft-deleted CMS content leak | Mitigated (`deleted == false` public queries + `portfolio_seed_hides`; Mermaid SVG DOMPurify) |
| Voice transcript spoof into owner thread | Mitigated (`/api/chat/voice/realtime-log` requires chat receipt; roles limited to visitor/bot; rate-limited) |
| Engagement telemetry spam / KPI inflation | Mitigated (origin allowlist, 60/min IP limit, telemetry kill switch, feature-off no-ops, unique emails only from verified receipts) |
| Prompt injection via pasted job description | Mitigated (quoted untrusted data, JSON-only reply, server-side validation, grounded fallback, no tools) |
| Web Vitals / engagement counter inflation | Mitigated (origin allowlist, 30/window IP limit, allow-listed names, clamped values, kill switch) |
| Malicious backup file on restore | Mitigated (primary owner only, size + item caps, dry-run preview, same validators as console writes, no deletes, audit) |
| Unauthenticated architecture map scrape | Mitigated by default OTP gate; owner may disable OTP (warned); disable feature to hide entry points |
| Scraping public client portfolio copy | Expected for unauthenticated public SPAs (mitigate further with Cloudflare Bot Fight Mode / WAF) |
| Multi-instance rate-limit bypass | Mitigated when Upstash Redis is configured |

## 📮 Reporting

Email security concerns to **sufyan.net@gmail.com**. Please allow reasonable time for response before public disclosure of non-critical issues.

Full Cloudflare / Cloud Run / Firebase / Resend checklists, upgrade paths, and **cost/limit tables** live in:

- [SECURITY_CONFIGURATION.md](./SECURITY_CONFIGURATION.md)
- [EXTERNAL_TOOLS_AND_COSTS.md](./EXTERNAL_TOOLS_AND_COSTS.md)
- [ARCHITECTURE.md](./ARCHITECTURE.md)
- [security_spec.md](./security_spec.md)

## 🛡️ Operations & Hardening — how to implement each recommendation

### 1. Edge WAF + no production source maps (scraper bar)

**In-repo (done):** Vite production builds set `build.sourcemap: false`.

**Cloudflare (recommended for the live domain):**

1. Add the production hostname to Cloudflare DNS and set the orange-cloud **Proxy** status.
2. Security → Bots → enable **Bot Fight Mode** (or Super Bot Fight Mode on paid plans).
3. Security → WAF → Managed rules → enable the Cloudflare Managed ruleset; add a custom rule that **Managed Challenge**s suspicious ASNs / empty `Accept-Language` / known automation paths if needed.
4. Keep `TRUST_PROXY=1` (or the hop count to Cloudflare) so Express sees the real visitor IP for rate limits.

**Google Cloud Armor (if staying on Cloud Run / GCP LB only):**

1. Attach a Cloud Armor security policy to the HTTPS load balancer backend service.
2. Enable Google’s preconfigured WAF rules + adaptive protection; challenge or deny obvious bot signatures.
3. Forward `X-Forwarded-For` and set Express `TRUST_PROXY` accordingly.

### 2. Firebase App Check and/or Admin SDK telemetry writes

**Path A — App Check (attest browser sessions):**

1. Firebase Console → App Check → Register the web app with **reCAPTCHA Enterprise**.
2. Copy the site key into `firebase-applet-config.json` → `recaptchaSiteKey` **or** set `VITE_RECAPTCHA_SITE_KEY` and rebuild.
3. Enable App Check **enforcement** for Cloud Firestore once metrics look healthy.
4. Optionally tighten `firestore.rules` creates for `cv_downloads` / `contact_messages` to require `request.app != null`.

**Path B — Server-only writes (done in code; enable with credentials):**

1. Create a Firebase service account with Firestore write access.
2. Set `FIREBASE_SERVICE_ACCOUNT_JSON` to the stringified JSON key (Cloud Run secret) **or** mount the key and set `GOOGLE_APPLICATION_CREDENTIALS`.
3. Redeploy. `/api/health` reports `serverTelemetryWrites: true`; verify/OTP responses include `telemetryPersistedByServer: true`.
4. After confirming owner console still receives logs, change Firestore create rules for those collections to deny public creates (`allow create: if false`) so only Admin SDK can insert.

### 3. Redis / Upstash for shared rate limits & owner policy

**In-repo (done):** `server/distributedStore.ts` uses Upstash REST when configured; otherwise falls back to process memory.

1. Create an Upstash Redis database and copy the REST URL + token.
2. Set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` on every Cloud Run / container replica.
3. Redeploy. `/api/health` reports `distributedStore: "redis"`.
4. Owner policy sync (`/api/owner/policy-sync`) mirrors to Redis so all replicas share pause/allow/block flags.
5. OTP challenges and live-chat sessions also write-through to Redis when configured (memory/disk remain the local cache / single-replica fallback). Set an explicit `SESSION_SECRET` so HMAC OTP / chat receipts stay stable across restarts.

### Portfolio chatbot & live agent

- **Retrieval:** Curated chunks from `portfolioData`. With `UPSTASH_VECTOR_REST_URL` + `UPSTASH_VECTOR_REST_TOKEN`, semantic search via **Upstash Vector** (BGE embeddings) + keyword hybrid; otherwise keyword ranking only.
- **LLM (optional):** **Grok (xAI)** enrichment when `GROK_API_KEY` is set and Owner Profile / Site Controls enable `enableChatLlm`. **Claude (Anthropic)** takes over written replies when Grok fails (and the reverse) if `ANTHROPIC_API_KEY` is set, so visitor questions and Owner Assistant text may be sent to either company. Settings live in the server-only `owner_metrics/ai_providers` document and are owner-only (`/api/owner/ai-providers`); keys are never returned.
- **Voice agent (optional):** Dual paths — **push-to-talk** (STT → answer → TTS) and **Live S2S** (browser WebSocket to Grok realtime with ephemeral client secrets from `/api/chat/voice/realtime-session`). PTT uses **Groq Whisper** (`GROQ_API_KEY`) + optional **ElevenLabs** / Grok TTS; browser `speechSynthesis` / blob playback fallback. Owner toggles `enableVoiceAgent` / `enableVoiceRealtime`. Keys stay server-side; audio is not stored. Live Call requires production CSP `wss://api.x.ai`. With LLM off, visitors still get Vector/keyword answers (no `api.x.ai` LLM calls).
- **Per-visitor caps** (default 10 questions / window, plus LLM + live-session caps) are owner-configurable and enforced server-side (Redis-shared when Upstash Redis is set; fail-closed on Redis errors); tracking KPIs appear on the Owner Profile.
- **Live agent** requires email OTP (same mail transport as contact/CV). Sessions use in-process memory + `.owner-chat-cache.json` with optional Redis write-through for multi-replica; owner console `#owner/chat` replies in near-real-time while presence heartbeats mark you online.
- Rate-limited under the `chat` bucket; allow/block rules still apply to live-chat emails.
- **Owner alert router** — classify events (live chat, risk CV, inquiry, chat limits, etc.) as `urgent` / `warning` / `digest` / `off` in Owner Profile; urgent/warning email immediately when enabled; digest-class items flush with “Email digest now”.

### Agent / AI bot hardening (owner actions)

**In-repo (done):** expanded UA denylist, honeypot + Turnstile on forms, PII Firestore creates denied, `botProtection` signals on `/api/status`.

**You still need to flip these in dashboards (cannot be done from this repo alone):**

1. Cloudflare → DNS: confirm **Proxied** (orange cloud) for apex + `www`.
2. Cloudflare → Security → Bots → **Bot Fight Mode On**; enable **Block AI Bots** if shown.
3. Cloudflare → SSL/TLS → **Full (strict)** + Always Use HTTPS.
4. Cloud Run → set `TRUST_PROXY=1`, `TURNSTILE_*`, `SESSION_SECRET`, optional Upstash Redis + `FIREBASE_SERVICE_ACCOUNT_JSON`.
5. Firebase → App Check (reCAPTCHA Enterprise) → set `VITE_RECAPTCHA_SITE_KEY` → rebuild → enforce App Check for Firestore when metrics look healthy.

After deploy, open **Portfolio Architecture** on the site (`#architecture` / `#security`, or `GET /api/status`) and confirm `cloudflareEdge`, `turnstile`, and `redis` pills are green when those pieces are live. Optional: scrape `GET /api/metrics` (set `METRICS_TOKEN` in production).

### Quick env checklist

```bash
# Edge / Express
TRUST_PROXY=1
SESSION_SECRET=...
TURNSTILE_SECRET_KEY=...
VITE_TURNSTILE_SITE_KEY=...

# App Check (client)
VITE_RECAPTCHA_SITE_KEY=...   # or firebase-applet-config.json recaptchaSiteKey

# Server telemetry (Admin SDK)
FIREBASE_SERVICE_ACCOUNT_JSON='{"type":"service_account",...}'

# Shared rate limits + policy (multi-instance)
UPSTASH_REDIS_REST_URL=https://....upstash.io
UPSTASH_REDIS_REST_TOKEN=...

# Optional Upstash Vector RAG for portfolio chat
UPSTASH_VECTOR_REST_URL=https://....upstash.io
UPSTASH_VECTOR_REST_TOKEN=...

# Optional Grok LLM enrichment (owner toggle enableChatLlm)
GROK_API_KEY=...
# GROK_API_BASE_URL=https://api.x.ai/v1
# CHAT_LLM_TIMEOUT_MS=12000

# Observability (optional gold path)
# SENTRY_DSN=...
# SLACK_ALERT_WEBHOOK_URL=...
# METRICS_TOKEN=...   # gate GET /api/metrics when publicly scrapable
```

On Cloud Run these live in one combined secret, `portfolio-secrets`. Change a value with `node scripts/site-settings.mjs set NAME`; see [CI.md](./CI.md).
