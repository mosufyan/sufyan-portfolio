# Architecture Integrations Hub Implementation Plan

> **Status:** Implemented in **v1.2.1**. Spec: `docs/superpowers/specs/2026-11-28-architecture-integrations-hub-design.md`.

**Goal:** Integrations catalog + richer diagram + PTT/S2S flows + owner enable/OTP + durable Architecture/PWA/digital-card stats + docs.

**Files:**
- `src/data/architectureIntegrations.ts` (new)
- `src/components/SecurityArchitectureModal.tsx`
- `src/utils/ownerGovernance.ts` + Site Controls UI
- `server.ts` + firebase admin telemetry writes
- `firestore.rules` + tests
- Entry points: App/Navbar/Footer/CommandPalette + AccessGate
- `docs/ARCHITECTURE.md`, README if needed
- Version: package.json / lock / index.html / ThemeProvider / README badge

## Tasks
1. Catalog data module + Integrations tab + SYSTEM_CHART/Flows (PTT/S2S)
2. Settings `enablePortfolioArchitecture` + `requireOtpForArchitecture` (default true/true)
3. Gate entry points with enable + OTP (reuse AccessGate)
4. Record architecture_view + pwa_install events; Owner funnel counters
5. Docs + SemVer 1.2.1 + PR
