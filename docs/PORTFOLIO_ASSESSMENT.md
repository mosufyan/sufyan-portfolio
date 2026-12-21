# 📊 Portfolio Assessment — Rating, Gaps & Roadmap

Honest maturity review of **mohammedsufyan.com** after gold-path closure **and** production ops wiring.  
Related: [SECURITY.md](./SECURITY.md) · [SECURITY_CONFIGURATION.md](./SECURITY_CONFIGURATION.md) · [EXTERNAL_TOOLS_AND_COSTS.md](./EXTERNAL_TOOLS_AND_COSTS.md) · [ARCHITECTURE.md](./ARCHITECTURE.md) · [CI.md](./CI.md)

**Reassessment date:** 2026-12-19 evening (PT) — uptime clock recounted, live gold path rechecked, and the pre-launch security checklist reviewed against the portfolio. v1.7.3 is on `main` (preview-host and unknown-path hardening) and is not deployed yet; production is still v1.7.2. Earlier the same day: v1.7.0 added six investigation games; v1.6.0 added the Engineering Arcade; v1.5.1 and v1.5.0 added festive themes; v1.4.1 refreshed the architecture map; v1.4.0 added Web Vitals, role-fit, crawler pre-render, backup / restore, and local CI. Previous: 2026-12-14 — 98 overall.

> Scores below are the current written assessment. Live production proof is from v1.7.2. v1.7.3 hardening counts after the local Cloud Run deploy.

---

## 🏆 Executive verdict

| Goal | Realistic target | Where you are today |
|------|------------------|---------------------|
| Security | Defense-in-depth, no known high-severity gold-path gaps | **~98/100** (unchanged. The 2026-12-19 checklist review found the live gold path intact. v1.7.3 tightens preview hosts and returns 404 for unknown paths, and that code is on `main` but not live yet. Remaining points are still the unfinished 30-day uptime window, optional strict styles, and the open follow-ups below) |
| Observability | Product telemetry + SRE hooks | **~99/100** (was 98: the listed gap — real-user Core Web Vitals — is closed, by device, plus section dwell time, scroll depth, skill-filter demand and role-fit runs, all readable by the Owner Assistant) |
| Product polish | Recruiter-ready + control map | **~99/100** (was 98: "Does he fit your role?" job-description matcher, crawler-readable page + rich JSON-LD + hreflang, owner backup / restore, larger owner-assistant call view) |
| **Overall** | World-class personal security portfolio | **~98/100** (unchanged; the 99 criteria below are time- and review-based) |

Live proof (2026-12-19, 10:49 PM PT): production `/api/health` gold path **10/10**, `productionReady: true`, version **v1.7.2**. `/api/uptime` returned **ok** with Redis and mail true. The current Cloud Run instance had been up about 6 hours; that instance age is separate from the external monitor.

**Uptime clock:** started **2026-11-28 3:56 AM PT**, when UptimeRobot was marked live. By 2026-12-19 10:49 PM PT, **22 days** had elapsed. Thirty consecutive days land on **2026-12-28 about 3:56 AM PT**. The public site and `/api/uptime` were healthy at this reassessment. The UptimeRobot dashboard was not readable from this review, so a clean 22-day green streak is the calendar progress, not a downloaded incident log.

**Why not 99?** The 30-day window is past the 20-day mark and still short of 30. Other 99 criteria are also still open:

1. Finish **~30 consecutive days** of UptimeRobot green (8 days remain as of this reassessment). Confirm the dashboard stayed green across that window.
2. Optional: `CSP_STRICT_STYLES=true` after `/api/csp-report` is quiet for style-src-elem/attr. Live status still reports `cspStrictStyles: false`.
3. Reviewed translations and a case-study section, as already listed for the overall 99.

```mermaid
%%{init: {'themeVariables': {'quadrant1Fill': '#064e3b', 'quadrant2Fill': '#4c1d95', 'quadrant3Fill': '#881337', 'quadrant4Fill': '#78350f', 'quadrant1TextFill': '#ecfdf5', 'quadrant2TextFill': '#f5f3ff', 'quadrant3TextFill': '#fff1f2', 'quadrant4TextFill': '#fffbeb', 'quadrantPointFill': '#fbbf24', 'quadrantPointTextFill': '#fbbf24'}}}%%
quadrantChart
    title Maturity map
    x-axis Low observability --> High observability
    y-axis Thin security --> Strong security
    quadrant-1 Gold path
    quadrant-2 Harden next
    quadrant-3 Early stage
    quadrant-4 Observe next
    This portfolio = ops-proven target: [0.82, 0.9]
    Typical personal site: [0.15, 0.25]
```

---

## 📊 Scorecard (0–100)

```mermaid
%%{init: {'themeVariables': {'xyChart': {'plotColorPalette': '#a78bfa'}}}}%%
xychart-beta
  title "📊 Scorecard (axis zoomed to 90–100)"
  x-axis ["🛡️ Security", "🔭 Observability", "✨ Polish", "🎯 Hiring", "🏆 Overall"]
  y-axis "Score" 90 --> 100
  bar [98, 99, 99, 98, 98]
```

| Dimension | Score | Rationale |
|-----------|------:|-----------|
| **Security** | **98** (=) | **v1.4.0:** `POST /api/telemetry/insights` (JSON only, origin check, telemetry switch + incident mode, 30/window per IP, every field bounded and allow-listed, skill labels charset-checked, 60-key cap). `POST /api/role-fit` (owner switch, incident mode, 8/window per IP, Turnstile, job description passed to the model only as quoted data, reply schema-validated with a model-free fallback, nothing stored). Backup / restore primary-owner only (delegates 403), 2 MB body only for bearer-token requests, every item re-validated by the console's own planners, restore never deletes, audited. Crawler snapshot only for search / preview bots (AI crawlers excluded), `?lang=` allow-listed, JSON-LD `<`-escaped. `enableRoleFit` optional + boolean in `firestore.rules` (rules test). Earlier: production CSP was blocking the inline theme boot script (stale hash, light-theme flash): fixed + `themeBootScriptHash.test.ts`. Booking URL: https + scheduler allow-list in `firestore.rules`, client save and render. `siteLocalesEnabled` validated in rules. Security review of the change set: no findings ≥ 8/10 confidence. Prior gold path + Owner Assistant always-confirm writes, actor-bound pending claim, delegate read/write matrix, settings/alerts Firestore sync + `settings_updated` audits, PTT origin/IP gate before multipart |
| **Observability** | **99** (+1) | **Real-user Web Vitals** (LCP, INP, CLS, FCP, TTFB; one sample per metric per page view; good / needs work / poor split and p75, phone vs desktop) and **engagement** (seconds and views per section, scroll depth 25–100 %, skill-filter demand, role-fit runs) as replica-mergeable counters in the durable telemetry. Owner dashboard + Owner Assistant `stats.get` `performance` / `engagement` charts. `role_fit` structured log. Earlier: `booking_click` engagement → owner KPI tile + digest. Prior stack + Owner Assistant asks/confirms/cancels/voice/realtime Prometheus counters and structured logs |
| **Feature polish** | **99** (+1) | **v1.4.0:** role-fit matcher (hero, ⌘K; evidence per requirement, copy report, book a call; 8 languages), owner **Backup & Restore** with dry-run preview, Owner Assistant expand mode and slim call controls, `backup.summary` tool. Earlier: Book a Call (owner-controlled). Shareable multi-skill links with `?skill=` link previews (production previews were generic before: static `index.html` bypassed the OG handler — fixed). The whole visitor site in 8 languages, with an owner on/off per language and an owner panel to translate and correct CMS text, RTL for Urdu/Arabic. Light-theme contrast fixes. **Playwright + axe**: 105 E2E tests on desktop / tablet / mobile, all theme × accent combos, in CI before deploy |
| **Hiring narrative** | **98** (+1) | A recruiter can paste their posting and get requirement-by-requirement evidence in seconds; search engines and link unfurlers read the whole profile (credentials, education, skills) without running JavaScript. Earlier: recruiters can book time directly and send a filtered link ("his Kubernetes + Zero Trust experience"); site readable in the languages of Indian and Gulf hiring markets. Live control map + gold-path 10/10 + metrics + uptime vendor + owner AI ops surface |
| **Overall** | **98** (=) | 22 of 30 uptime days have elapsed. The score stays 98 until that window finishes, translations are reviewed, and a case-study section exists. v1.7.3 is merged and waiting on the local deploy |

### What moved the needle (2026-12-19 evening)

| Before | After |
|--------|-------|
| Assessment still said the 30-day uptime clock “starts now” | Clock recounted from **2026-11-28**: **22 days** elapsed, **8 days** left, target **2026-12-28** |
| Pre-launch checklist had not been walked against this app | Checklist review: auth, Firestore rules, HTTPS, headers, rate limits, and owner session cookies are in place. Password reset and payments do not apply. Live gold path **10/10** |
| Generic `*.run.app` hosts were treated as preview hosts, and unknown paths returned the homepage | **v1.7.3 on `main`:** only `ais-dev-*` / `ais-pre-*` hosts get the preview policy, security decisions use `Host`, and unknown paths return 404. Production stays on v1.7.2 until `npm run ci:local -- --deploy-only` |

### What moved the needle (2026-12-19, v1.5.0)

| Before | After |
|--------|-------|
| Nothing for a visitor to *do* beyond reading | **Engineering Arcade**: owner-picked tech mini-games (networking, security, Kubernetes, CI/CD, system design, tracing, event queries, least privilege, log patterns, merges, retrieval), lazy-loaded, responsive and theme-aware, with anonymous per-game players, plays, finishes, run time and top score in Owner Insights. v1.7.0 adds six investigation games and lets both assistants explain how to play |

### What moved the needle (2026-12-18, v1.4.0)

| Before | After |
|--------|-------|
| No real-user performance data | **Core Web Vitals** by device in the owner console and Owner Assistant |
| Page views only | **Section dwell time, scroll depth, skill-filter demand** |
| Recruiters map their posting to the site by hand | **Role-fit matcher** with grounded evidence (AI when enabled, keyword evidence otherwise) |
| Crawlers without JavaScript saw an empty `#root`; minimal JSON-LD | **Semantic snapshot** for search / preview bots, Person + credentials + education JSON-LD, hreflang for 8 languages, self-canonical `?lang=` pages |
| Content only recoverable from Firestore backups | **Owner backup / restore** (JSON, dry-run preview, validated, never deletes) |
| GitHub Actions minutes exhausted → no gate | **`npm run ci:local`** (temporary fallback while minutes are exhausted) runs every CI job locally (incl. rules emulator on Java 21) and `--deploy` ships rules, image, Cloud Run, smoke test and release |
| Architecture overview was one wide Mermaid chart, unreadable on phones | **v1.4.1:** colorful, clickable full-stack map (people → browser → edge → API → data / AI / observability → delivery) with v1.4.0 features badged, plus role-fit, insights and backup sequence flows; docs brought up to date |

### What moved the needle (2026-12-14)

| Before | After |
|--------|-------|
| No booking path; contact form only | **Book a Call** card + ⌘K action, owner switch + link, click KPI |
| Skill filters not shareable; `?skill=` previews generic in production | **Share Filter** in 3 sections, clean URLs, previews named after the skills |
| English only | **8 languages**, owner chooses which are live, RTL layout for ur/ar |
| Unit tests only (no browser tests) | **105 Playwright tests** + axe WCAG 2.1 AA, 3 viewports × 4 themes, CI gate before deploy |
| CSP silently blocked the theme boot script | Hash fixed + drift test |
| Light theme: several AA contrast failures | All theme × accent combos pass axe |

### What moved the needle this reassessment

| Before (code-ready) | After (ops-proven) |
|---------------------|--------------------|
| App Check site key only | **Enforcement on** Firestore |
| Secrets documented | **Secret Manager → Cloud Run** (gold path 10/10) |
| `STRICT_PROD_HARDENING` optional | **Enabled** — health/uptime 503 if gold path breaks |
| `/api/uptime` exists | **UptimeRobot** monitor + email alerts |
| Manual `firebase deploy` | Deployed + **CI auto-deploy on `main`** (#56) |

---

## ✅ Closed (code + ops)

- Client **PII creates denied** (`cv_downloads` / `contact_messages` → Admin SDK only)  
- **`portfolio_settings/public`** UX slice vs **`global`** owner policy  
- IP intel **HTTPS-only**; CSP report-uri + Report-Only; optional `CSP_STRICT_STYLES`  
- Production CSP **`wss://api.x.ai`** for Live S2S + CI CSP smoke  
- Dual voice: PTT + Live S2S; Owner Chat channel tags (text / PTT / S2S)  
- Portfolio Architecture hub + Portfolio CMS + seed-hide soft-delete  
- Prometheus `GET /api/metrics` + structured chat/voice/CSP logs  
- **Ops:** App Check enforce · secrets green · `STRICT_PROD_HARDENING` · UptimeRobot · rules/indexes live  
- **CI:** separate PR gates; `main` deploys Cloud Run (+ Firestore rules/indexes with #56) — [CI.md](./CI.md)

Vendor inventory (incl. UptimeRobot, Sentry, Slack): [EXTERNAL_TOOLS_AND_COSTS.md](./EXTERNAL_TOOLS_AND_COSTS.md).

---

## 🚢 Ops checklist (production)

| Item | Status |
|------|--------|
| App Check Enforcement | **Done** |
| Secrets green (Secret Manager → Cloud Run) | **Done** (gold path 10/10) |
| `STRICT_PROD_HARDENING=true` | **Done** |
| External uptime (UptimeRobot → `/api/uptime`) | **In progress** — clock started 2026-11-28; **22 of 30 days** elapsed as of 2026-12-19 evening PT. Live `/api/uptime` was ok. Confirm the UptimeRobot history stayed green. |
| Deploy rules + indexes | **Done** (manual + automated on `main` via #56) |
| CI/CD | **Degraded this month** — GitHub Actions minutes are exhausted, so jobs exit before a runner starts. Use `npm run ci:local` and `npm run ci:local -- --deploy-only` until minutes reset. [CI.md](./CI.md) |
| v1.7.3 production deploy | **Pending** — `main` has the hardening; live health still reports v1.7.2 |

---

## 📝 Residual (not blockers)

1. UptimeRobot has passed **20+ days**. Keep it green through **2026-12-28**, then confirm the dashboard history before raising the score.
2. Deploy v1.7.3 with `npm run ci:local -- --deploy-only` while GitHub Actions minutes are exhausted. After deploy, `/api/health` should report `1.7.3` and `/.env` should return 404.
3. Optionally enable `CSP_STRICT_STYLES=true` after Report-Only is quiet.  
4. Spot-check Live Call + Owner Chat filters after each deploy.  
5. **Translations are machine-drafted**: have native speakers review each language (or untick it in Site Controls). LinkedIn recommendations are translated too, so check those wordings with care. Architecture diagrams and the ATS text export stay English.  
6. Web Vitals and engagement start at zero on deploy; give them a week of traffic before drawing conclusions.  
7. Next feature gaps: 2.6 MB main bundle (code-split), projects / case studies.
8. Open security follow-ups from the 2026-12-19 review, none of which blocked the live gold path: confirm the Firebase web API key is domain-restricted (an older copy remains in git history), keep the raw Cloud Run URL unpublished until v1.7.3 is live, and treat public `/api/health` detail as intentional status rather than a secret leak.

Honest ceiling without theater: **~98 today**, with 22 of 30 uptime days elapsed. **~99** after the month of clean uptime is confirmed, translations are reviewed, and a case-study section exists.
