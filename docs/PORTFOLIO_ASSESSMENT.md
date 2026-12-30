# 📊 Portfolio Assessment — Rating, Gaps & Roadmap

Honest maturity review of **mohammedsufyan.com** after gold-path closure **and** production ops wiring.  
Related: [SECURITY.md](./SECURITY.md) · [SECURITY_CONFIGURATION.md](./SECURITY_CONFIGURATION.md) · [EXTERNAL_TOOLS_AND_COSTS.md](./EXTERNAL_TOOLS_AND_COSTS.md) · [ARCHITECTURE.md](./ARCHITECTURE.md) · [CI.md](./CI.md)

**Reassessment date:** 2026-12-29 evening (PT), for v1.13.2. Checked again: the uptime record, live site, headers, private paths, GitHub alerts, packages, leaked secrets, browser security reports, and the code changed since v1.12.5.

> Scores below are the current written assessment, and count v1.13.2 as released. Live proof was taken the same evening, from v1.12.6 and v1.13.0. The lighter script and the font fix were measured on a production build before release.

---

## 🏆 Executive verdict

| Goal | Realistic target | Where you are today |
|------|------------------|---------------------|
| Security | Defense-in-depth, no known high-severity gold-path gaps | **~98/100** (unchanged. No open alerts from code scanning, secret scanning or Dependabot; 10 development-tool alerts were fixed on 2026-12-29. Readiness 10/10, private paths return 404. Still open: inline styles are allowed, and the domain's email policy only monitors) |
| Observability | Product telemetry + SRE hooks | **~99/100** (unchanged. The 30-day uptime record is now proven. Earlier: the listed gap — real-user Core Web Vitals — is closed, by device, plus section dwell time, scroll depth, skill-filter demand and role-fit runs, all readable by the Owner Assistant) |
| Product polish | Recruiter-ready + control map | **~99/100** (was 98. The main script is about 40% lighter, web fonts load for returning visitors again, and the owner had the translations checked by a native speaker. Earlier: "Does he fit your role?" job-description matcher, crawler-readable page + rich JSON-LD + hreflang, owner backup / restore, larger owner-assistant call view) |
| **Overall** | World-class personal security portfolio | **~99/100** (was 98. All three things the last review asked for are done: the uptime month, checked translations and a lighter main script) |

Live proof (2026-12-29, evening PT): production `/api/health` gold path **10/10**, `productionReady: true`, version **v1.12.6**, and `/api/uptime` returned **ok**.

**Uptime record: 30 days, no failures.** The site's own server logs show **8,502 UptimeRobot checks** from 2026-11-29 6:52 PM to 2026-12-29 6:47 PM PT. **Every one returned 200**, and the longest wait between two checks was 5.9 minutes, so none were missed. The clock started on 2026-11-28; logs are kept for 30 days, so the first day and a half is no longer in them. The UptimeRobot dashboard itself was not opened.

**What 99 needed, and where it stands:**

1. 30 consecutive days of UptimeRobot green: **done**, 2026-12-29.
2. Translations checked by a native speaker: **done**, confirmed by the owner on 2026-12-29. This review did not check the wording itself.
3. A lighter main script: **done** in v1.13.2, from about 870 KB to about 520 KB compressed.

Strict styles: **on for the live site since 2026-12-29** (`CSP_STRICT_STYLES=true`). `<style>` elements are refused; style attributes are still allowed. All 26 diagrams look identical with the rule on, and the owner confirmed sign-in and the diagrams on the live site. Security stays at 98 until DNSSEC is complete and DMARC rejects fake emails.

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
  bar [98, 99, 99, 98, 99]
```

| Dimension | Score | Rationale |
|-----------|------:|-----------|
| **Security** | **98** (=) | **2026-12-29:** 10 Dependabot alerts fixed (`tar`, `hono`, `minimatch`; development tools only), none open; the new email signature was reviewed: visitor text is still escaped and the scheduling link stays behind the email code. **2026-12-20:** no open CodeQL warnings (15 fixed, one tested false alarm); Dependabot alerts are on; visitors can no longer list drafts or removed items; `main` needs the owner's approval; secret scanning and push protection are on. **v1.4.0:** `POST /api/telemetry/insights` (JSON only, origin check, telemetry switch + incident mode, 30/window per IP, every field bounded and allow-listed, skill labels charset-checked, 60-key cap). `POST /api/role-fit` (owner switch, incident mode, 8/window per IP, Turnstile, job description passed to the model only as quoted data, reply schema-validated with a model-free fallback, nothing stored). Backup / restore primary-owner only (delegates 403), 2 MB body only for bearer-token requests, every item re-validated by the console's own planners, restore never deletes, audited. Crawler snapshot only for search / preview bots (AI crawlers excluded), `?lang=` allow-listed, JSON-LD `<`-escaped. `enableRoleFit` optional + boolean in `firestore.rules` (rules test). Earlier: production CSP was blocking the inline theme boot script (stale hash, light-theme flash): fixed + `themeBootScriptHash.test.ts`. Booking URL: https + scheduler allow-list in `firestore.rules`, client save and render. `siteLocalesEnabled` validated in rules. Security review of the change set: no findings ≥ 8/10 confidence. Prior gold path + Owner Assistant always-confirm writes, actor-bound pending claim, delegate read/write matrix, settings/alerts Firestore sync + `settings_updated` audits, PTT origin/IP gate before multipart |
| **Observability** | **99** (=) | **2026-12-29:** 30-day uptime record proven from server logs (8,502 checks, all 200). **Real-user Web Vitals** (LCP, INP, CLS, FCP, TTFB; one sample per metric per page view; good / needs work / poor split and p75, phone vs desktop) and **engagement** (seconds and views per section, scroll depth 25–100 %, skill-filter demand, role-fit runs) as replica-mergeable counters in the durable telemetry. Owner dashboard + Owner Assistant `stats.get` `performance` / `engagement` charts. `role_fit` structured log. Earlier: `booking_click` engagement → owner KPI tile + digest. Prior stack + Owner Assistant asks/confirms/cancels/voice/realtime Prometheus counters and structured logs |
| **Feature polish** | **99** (+1) | **2026-12-29:** the CV studio, digital card, role fit, architecture, terminal and owner console load when first opened, and the PDF tools when a PDF is made; fonts load for returning visitors; translations checked by a native speaker. **2026-12-20:** rich graphics for all 16 arcade games and a native iPhone app. **v1.4.0:** role-fit matcher (hero, ⌘K; evidence per requirement, copy report, book a call; 8 languages), owner **Backup & Restore** with dry-run preview, Owner Assistant expand mode and slim call controls, `backup.summary` tool. Earlier: Book a Call (owner-controlled). Shareable multi-skill links with `?skill=` link previews (production previews were generic before: static `index.html` bypassed the OG handler — fixed). The whole visitor site in 8 languages, with an owner on/off per language and an owner panel to translate and correct CMS text, RTL for Urdu/Arabic. Light-theme contrast fixes. **Playwright + axe**: 105 E2E tests on desktop / tablet / mobile, all theme × accent combos, in CI before deploy |
| **Hiring narrative** | **98** (=) | A recruiter can paste their posting and get requirement-by-requirement evidence in seconds; search engines and link unfurlers read the whole profile (credentials, education, skills) without running JavaScript. Earlier: recruiters can book time directly and send a filtered link ("his Kubernetes + Zero Trust experience"); site readable in the languages of Indian and Gulf hiring markets. Live control map + gold-path 10/10 + metrics + uptime vendor + owner AI ops surface |
| **Overall** | **99** (+1) | The uptime month, checked translations and a lighter main script are all done |

### What moved the needle (2026-12-29)

| Before | After |
|--------|-------|
| Uptime was a calendar count, not a checked record | **30 days proven** from server logs: 8,502 checks, all 200, none missed |
| 10 Dependabot alerts (2 high) in development tools | **All fixed**, none open |
| Every visitor downloaded the owner console, CV studio and PDF tools at the start | They load when opened: main script **870 KB → 520 KB** compressed, with a size limit that keeps it there |
| Fonts could fail for returning visitors: all 12 failed in a test with no saved copies | All 12 load in the same test |
| Translations were machine-drafted and unchecked | The owner had them checked by a native speaker |
| Site emails had no signature | Replies and message copies carry a signature; code emails keep one link ([EMAILS.md](./EMAILS.md)) |

### What moved the needle (2026-12-20)

| Before | After |
|--------|-------|
| This report still listed case studies as missing | Four case studies checked on the live site |
| CodeQL ran, but its results could not be shown on a private repository | **Results are visible.** All 16 warnings are closed: 15 fixed, one tested false alarm |
| A chat message written for the purpose could freeze the browser tab showing it | The same text is handled at once, with a test that keeps it that way |
| The arcade tests could not finish on GitHub | They run on six machines side by side, about 10 minutes each |
| Visitors could list drafts and removed items if they knew how (none were stored) | List rules require the exact conditions, tested in the emulator and live |
| No CI on GitHub while the minutes were used up | Every check runs on each pull request; merging needs the owner's approval and then deploys by itself, first proven with v1.12.5 |
| Around 30 separate secrets | One combined secret |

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
| GitHub Actions minutes exhausted → no gate | **The repository is public, so standard runners are free** and every check runs on GitHub again. `npm run ci:local` stays as a fallback |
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
| Secrets green (one combined secret in Secret Manager → Cloud Run) | **Done** (gold path 10/10) |
| `STRICT_PROD_HARDENING=true` | **Done** |
| External uptime (UptimeRobot → `/api/uptime`) | **Done** — 30 days to 2026-12-29: 8,502 checks in the server logs, all 200 |
| Deploy rules + indexes | **Done** (manual + automated on `main` via #56) |
| CI/CD | **On** — GitHub Actions runs on every pull request; merging to `main` needs the owner's approval and then deploys. [CI.md](./CI.md) |

---

## 📝 Residual (not blockers)

1. The site is close to its download-size limits (9.13 of 9.5 MiB in total, 0.52 of 0.55 MiB for Tamil). Make it smaller before adding much more.
2. Finish DNSSEC (the DS record at the registrar) and change DMARC from `p=none` to `p=reject`.
3. Spot-check Live Call + Owner Chat filters after each deploy.
4. New text is machine-drafted, so have a native speaker check it when it is added. Architecture diagrams and the ATS text export stay English.
5. Web Vitals and engagement start at zero on deploy; give them a week of traffic before drawing conclusions.
6. Firebase's database code is now the largest part of the main script. Loading it later is the next saving, if one is needed.
7. From the 2026-12-19 security review: the live Firebase web key is limited to the site's own addresses, and the public repository starts from one clean commit, so older keys are not in its history. Treat public `/api/health` detail as intentional status rather than a secret leak.
8. The domain's email policy (DMARC) is `p=none`, which only monitors, and no SPF record was found on the main domain. Confirm which address the site sends from, then tighten both.
9. Look at GitHub's Security page now and then: code scanning, secret scanning and Dependabot alerts all report there.

Honest answer: **~99 today**, once v1.13.2 is live. 100 is not a claim any live site can prove.
