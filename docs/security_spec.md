# 🛡️ Firestore Security Specification — Announcements & Admin RBAC

Automated coverage: `firestore.rules.test.ts` via `npm run test:rules` (Firebase emulator; CI job **Firestore rules tests**). Lint: `npm run lint:rules` (CI job **Firestore rules lint**).

```mermaid
flowchart LR
  W["👤 Client write"] --> A{"🛡️ Signed in?<br/>admin / owner"}
  A -->|no| D["🚦 PERMISSION_DENIED"]
  A -->|yes| S{"📏 Schema<br/>keys · types · sizes"}
  S -->|invalid| D
  S -->|valid| T{"⏱️ Server timestamps<br/>immutable fields"}
  T -->|tampered| D
  T -->|ok| OK[("🗄️ Firestore write + audit")]
  class W visitor
  class A,S,T edge
  class D gate
  class OK data
  classDef visitor fill:#312e81,stroke:#818cf8,stroke-width:2px,color:#eef2ff
  classDef client fill:#134e4a,stroke:#2dd4bf,stroke-width:2px,color:#f0fdfa
  classDef edge fill:#4c1d95,stroke:#a78bfa,stroke-width:2px,color:#f5f3ff
  classDef app fill:#701a75,stroke:#e879f9,stroke-width:2px,color:#fdf4ff
  classDef data fill:#064e3b,stroke:#34d399,stroke-width:2px,color:#ecfdf5
  classDef ai fill:#78350f,stroke:#fbbf24,stroke-width:2px,color:#fffbeb
  classDef obs fill:#881337,stroke:#fb7185,stroke-width:2px,color:#fff1f2
  classDef gate fill:#9f1239,stroke:#fda4af,stroke-width:2px,color:#fff1f2
```

## 📏 Phase 0: Data Invariants
1. **Owner-Only Mutations**: Only the verified portfolio owner (`sufyan.net@gmail.com` with `email_verified == true` or a trusted UID record in `/admins/{uid}`) may create, update, or delete announcements.
2. **Public Non-PII Read**: `/announcements` stores strictly public portfolio announcements (no emails, phones, or PII) and is readable by visitors without authentication. Visitors can list only `published` posts, or `scheduled` posts with `0 < scheduledAtMs <= now`; drafts and posts not yet due are admin-only.
3. **Immutable Provenance & Temporal Integrity**: `authorUid` must match `request.auth.uid`, `createdAt == request.time` on creation, `createdAt` and `authorUid` are immutable on updates, and `updatedAt == request.time`.
4. **Strict Field Allowlisting**: Extra/ghost fields (`isVerified`, `role`, etc.) are rejected via `keys().hasOnly(...)` on create and `affectedKeys().hasOnly(...)` on update.
5. **Admin Self-Promotion Impossible**: `/admins/{adminId}` denies all client `list`, `create`, `update`, and `delete` operations.

## 🧨 Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated `create` on `/announcements/ann-x` -> **DENIED** (`!isSignedIn()`).
2. Signed-in non-owner user (`attacker@example.com`, verified) `create` on `/announcements/ann-x` -> **DENIED** (`!isAdmin()`).
3. Spoofed admin email with `email_verified: false` -> **DENIED** (`request.auth.token.email_verified != true`).
4. Owner creates doc with extra ghost field `{ ..., isPinned: true }` -> **DENIED** (`keys().hasOnly(...)`).
5. Owner creates doc missing required field (`linkUrl` omitted) -> **DENIED** (`keys().hasAll(...)`).
6. Owner creates doc with client-forged timestamp (`createdAt: new Date(0)`) -> **DENIED** (`createdAt == request.time`).
7. Owner creates doc with `authorUid` set to someone else's UID -> **DENIED** (`authorUid == request.auth.uid`).
8. Owner updates doc changing `createdAt` or `authorUid` -> **DENIED** (`affectedKeys().hasOnly(...)` + immutability).
9. Owner injects `javascript:alert(1)` or `http://` into `linkUrl` -> **DENIED** (`^$|^https://[^\\s]+$`).
10. Owner injects invalid `badge` value (`"HACKED"`) -> **DENIED** (`badge in [...]`).
11. Oversized `summary` (> 600 chars) or `title` (> 180 chars) or document ID (> 128 chars / invalid chars) -> **DENIED**.
12. Authenticated user attempts `create` or `list` on `/admins/{uid}` -> **DENIED** (`allow list, create, update, delete: if false`).
13. Visitor `list` on `/announcements` with no filter, or for drafts or posts not yet due -> **DENIED** (`isPubliclyListableAnnouncement()`).

## 📏 CV Download Audit Logs (`/cv_downloads/{downloadId}`) Invariants
6. **Strict PII Isolation**: `/cv_downloads` contains `visitorEmail`, `visitorPhone`, and `ipAddress`. Public visitors and non-owner signed-in users are strictly forbidden from reading (`get` or `list`) any document. Only verified owner `sufyan.net@gmail.com` (or trusted `/admins/{uid}`) may read/list/delete.
7. **Immutable Append-Only Audit Trail**: Updates to `/cv_downloads/{downloadId}` are globally denied (`allow update: if false`).
8. **Admin-Only Creates**: Client `create` is denied (`allow create: if false`). After OTP verification, Express persists records via the Firebase Admin SDK when `FIREBASE_SERVICE_ACCOUNT_JSON` / `GOOGLE_APPLICATION_CREDENTIALS` is configured. Server-side writes still enforce the same schema blueprint.

## 🧨 Additional Dirty Dozen Checks for `/cv_downloads/{downloadId}`
- Unauthenticated or non-owner signed-in `get` / `list` on `/cv_downloads` -> **DENIED**.
- Spoofed `sufyan.net@gmail.com` with `email_verified: false` attempting `list` or `delete` on `/cv_downloads` -> **DENIED**.
- Public visitor attempting `update` on `/cv_downloads/{id}` -> **DENIED**.
- Public visitor attempting `create` (any payload) -> **DENIED** (Admin SDK only).
- Non-owner signed-in user attempting `create` -> **DENIED**.

## 📏 Contact Inquiry Logs (`/contact_messages/{messageId}`) Invariants
9. **Strict PII Isolation**: `/contact_messages` stores sender emails, phones, message bodies, and IP addresses. Public visitors and non-owner signed-in users are strictly forbidden from reading (`get` or `list`) any record. Only verified `sufyan.net@gmail.com` (or trusted `/admins/{uid}`) may read/list/delete/triage.
10. **Admin-Only Creates + Owner Triage Updates**: Client `create` is denied (`allow create: if false`); Express writes via Admin SDK after OTP. Core message fields are immutable. Only verified admins may update triage fields (`triageStatus`, `ownerNote`, `triagedAt` with `triagedAt == request.time`, plus CRM fields when present).
11. **Schema & Size Bounds**: Server creates and owner updates validate the shared `isValidContactMessageLog` blueprint (`affectedKeys().hasOnly([...])` on update), preventing Denial-of-Wallet payload bloat.

## 📏 Admin Audit Logs (`/admin_audit_logs/{auditId}`) Invariants
12. **Owner-Only Governance Trail**: Strictly restricted to verified `sufyan.net@gmail.com` (or `/admins/{uid}`) for `get`, `list`, `create`, and `delete`; updates are globally denied (`allow update: if false`). `actorUid == request.auth.uid` and `createdAt == request.time` are enforced on create.

## 📏 Portfolio Feature & Maintenance Settings (`/portfolio_settings/{settingsId}`) Invariants
13. **Public UX Slice + Owner Policy**: Document ID `'public'` may be publicly `get`-read for visitor feature flags / non-sensitive UX. Document ID `'global'` (and other owner policy docs) stay owner-only. `list` is denied. Create/update requires verified owner/admin, strict key allowlist (including `chatVoiceLocalesEnabled` / `chatVoiceLocaleDefault` for multilingual replies, `siteLocalesEnabled` which must contain `en-US`, `enableBooking` / `bookingUrl` on an allowed https scheduler / `requireOtpForBooking`, and boolean `enableRoleFit`), `updatedByUid == request.auth.uid`, and `updatedAt == request.time`. Deletes are denied.

## 📏 Access Allowlist / Blocklist Rules (`/access_rules/{ruleId}`) Invariants
14. **PII-Isolated Security Policy**: Rule values (emails, domains, IPs) are strictly owner-only for `get`, `list`, `create`, and `delete` (`update` denied). `createdByUid == request.auth.uid` and `createdAt == request.time` are enforced on create.

## 🧨 Additional Dirty Dozen Checks
- Unauthenticated or non-owner user attempting `get`, `list`, or `update` on `/contact_messages`, `/admin_audit_logs`, or `/access_rules` -> **DENIED**.
- Public visitor attempting `create` on `/contact_messages` with pre-populated `triageStatus` or `ownerNote` -> **DENIED**.
- Owner attempting `update` on `/contact_messages` altering `senderEmail`, `message`, or `createdAt` -> **DENIED**.
- Unauthenticated or non-owner user attempting `create` or `update` on `/portfolio_settings/global`, or `get` on `/portfolio_settings/other` -> **DENIED**.
- Spoofed `actorUid` or `createdByUid` or `updatedByUid` differing from `request.auth.uid` -> **DENIED**.

## 📏 Portfolio CMS (`/portfolio_*`) Invariants
15. **Public Non-Deleted Bodies**: `/portfolio_certifications`, `/portfolio_awards`, `/portfolio_recommendations`, and `/portfolio_disciplines` allow public `list` only when `deleted == false`, and public `get` when `deleted == false` or the field is absent. A list rule must not accept a missing field: that let an unfiltered list return removed items. Soft-deleted cloud docs must not be readable by visitors.
16. **Seed Hides Are Markers Only**: `/portfolio_seed_hides/{hideId}` stores `collection` + `entityId` (+ author/timestamps) — no portfolio body text. Public may `get`/`list` markers; only admins create/update/delete. `collection` must be one of the four CMS body collections above.
17. **Admin-Only Writes + Schema Bounds**: CMS creates/updates require `isAdmin()`, valid IDs, string length caps, `deleted == false` on write payloads for body collections, and `hasAuthorAndTimestamps`. Hard deletes are admin-only.
18. **Experience Role Depth**: `/portfolio_experience/{companyKey}` allows public read; writes require `companyKey in ['cisco','hcl','tcs']`, matching `companyKey` field, and deep `isValidExperienceRoles` validation (role/period/highlights/technologies bounds per role).
19. **Cisco Role Singleton**: `/portfolio_cisco_role/{roleId}` is public-readable; writes/deletes only for `roleId == 'current'` by admins.
20. **CMS Audit Trail**: Owner CMS upserts/deletes emit `admin_audit_logs` events with `action == 'cms_mutated'` (allowed by `isValidAdminAuditLog`).

## 🧨 Portfolio CMS Dirty Dozen Checks
- Public visitor `get` on a CMS doc with `deleted: true` -> **DENIED** (`isPublicCmsDoc()`).
- Public visitor `list` on a CMS collection without `deleted == false` in the query -> **DENIED** (`isListableCmsDoc()`).
- Non-admin signed-in user `create`/`update`/`delete` on any `/portfolio_*` body collection -> **DENIED**.
- Admin create on `/portfolio_seed_hides` with unknown `collection` or missing `entityId` -> **DENIED**.
- Admin write on `/portfolio_experience/foo` (invalid company key) -> **DENIED**.
- Admin write experience role missing `highlights` / oversized strings -> **DENIED** (`isValidExperienceRole`).
- Admin create audit log with `action: 'cms_mutated'` and spoofed `actorUid` -> **DENIED**.

## 📏 Owner Backup & Restore (Admin SDK) Invariants
21. **Same Bounds as Console Writes**: `POST /api/owner/backup/restore` writes through the Admin SDK, which bypasses rules, so the server re-validates every item with the console planners (`planCmsUpsert`, `planRulesAdd`, `sanitizePortfolioSettings`) before writing. Anything the rules above would reject is reported as invalid and skipped.
22. **Primary Owner, Additive, Audited**: only the primary owner may export or restore (delegates 403); restore never deletes documents; every applied restore writes an `admin_audit_logs` entry. Exports never include `contact_messages`, `cv_downloads`, chat data, `admin_audit_logs`, delegates or translations.
