# Proof Portal — Lean 48-Hour Launch Roadmap

**Companion document:** `design-system.md` (Phase 15 visual specification, §§1–9 only)  
**Baseline:** Completed Phases 1–14 (`T001–T095`) — Next.js App Router, strict TypeScript, React, Tailwind CSS v4, Drizzle/PostgreSQL/PGlite, image + MP4/H.264 video proofing, watermarks, pin comments, revision caps, and locked master downloads.  
**Audience:** Coding agent & solo founder  
**Objective:** Ship a high-converting, production-ready commercial v1.0 in 48 hours. **Explicitly defer** full Kanban/Tasks, CRM, Expense/Tax Accounting, Calendar/Time Tracking, OAuth Integration Hubs, Visual Automation Builders, and MCP Servers until after paying customers validate demand.

---

## 0. Agent Execution Contract

1. **Inspect before editing:** Read `AGENTS.md`, `.specify/memory/constitution.md`, `tasks.md`, Drizzle schemas, and existing services. Reuse existing domain services, RBAC guards, storage adapters, and email adapters.
2. **Preserve all core invariants:**
   - Tenant-scoped RBAC (`owner` / `admin` / `member`) and anonymous signed revocable guest links (`/review/[token]`).
   - Private master storage separation; server-side `canDownloadMaster` authorization per request.
   - Immutable version render settings, sequential versioning, single revision round per submitted batch, and exact latest ordered-set approval checks (including stale `409` recovery).
   - **Strict state separation:** Project approval, payment status, and final master release remain independent state machines. Never let a webhook, reminder, or external link auto-approve work or auto-release originals.
3. **Additive migrations only:** Never drop or break existing tables or records.
4. **No mock UI or stubbed routes:** Every visible control must be persisted, permission-checked, and wired end to end.
5. **Run quality gates after each phase:** `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm test:e2e`, `pnpm build`.

---

## Phase 15 — Atrium-Inspired Visual Modernization (`T096–T105`)

Implement `design-system.md` §§1–9 in place across existing routes (`/`, auth/onboarding, `/dashboard`, `/projects/[projectId]`, `/review/[token]`, settings/watermarks/billing).

- [ ] **T096–T105:** Execute the Phase 15 visual refresh from `design-system.md` §9 without altering existing API contracts, pin/timestamp coordinate math, or security assertions.
- **Exit gate:** Existing 6-page commission, mixed image/video review, watermark precedence, stale `409` approval, and locked download regressions pass on desktop (`1440px`, `1024px`) and mobile (`390px`, `375px`).

---

## Phase 16 — 7 High-Impact Commercial Features (`T106–T115`)

Build only the features that directly solve freelancer pain points, unlock wider creative niches, and justify upgrading from Free → Solo ($19/mo) → Studio ($49/mo).

### 16.1 Multi-Page PDF Proofing + Basic Drawing Markup
*Unlocks graphic designers, brand studios, and layout/book artists without forcing them onto expensive enterprise tiers.*

- [ ] **T106 — PDF Proofing Pipeline:**
  - Extend the media registry and upload validator to accept safe, non-encrypted PDFs (enforce strict max file size and page count limits, e.g., 50 MiB / 50 pages; reject password-protected or malformed PDFs with clear errors).
  - Render paginated watermarked preview images per page in an isolated worker/adapter; store original PDF in private master storage.
  - Reuse the existing page navigator in Studio Proofs and `/review/[token]` so PDF pages behave like ordered proof pages with page-scoped comments, normalized pin coordinates, and version comparison.
- [ ] **T107 — Vector Drawing Markup (Rectangle, Arrow, Freehand):**
  - Extend the annotation schema to optionally store normalized vector geometry (`kind: "pin" | "rect" | "arrow" | "freehand"`, normalized `0..1` coordinates) tied to a specific asset version and page.
  - Add a compact markup toolbar on the dark proof stage (Pin, Rectangle, Arrow, Freehand, Undo/Cancel before submit). Preserve exact image/PDF aspect ratio and resize alignment; never mutate the underlying artwork.

### 16.2 Downloadable Approval Certificate (Sign-Off Receipt PDF)
*Eliminates "I never approved that" disputes and chargebacks.*

- [ ] **T108 — Approval Certificate Generator:**
  - On atomic project approval, persist an immutable approval snapshot: workspace name, project title, client name/email (if provided), approval timestamp (UTC), reviewer IP/user-agent hash, agreed scope text, and the exact ordered list of approved filenames, version numbers, and SHA-256 file checksums.
  - Add a server-generated, downloadable 1-page PDF endpoint (`GET /api/projects/[projectId]/approval-certificate` and guest equivalent via valid signed token) available to both the studio and the client after approval.

### 16.3 Internal Studio Notes + Passphrase-Protected Review Links
*Core team privacy and client security features that justify the $49/mo Studio plan.*

- [ ] **T109 — Internal Studio-Only Comments:**
  - Add `visibility: "public" | "internal"` (default `"public"`) to review comments/threads.
  - Studio members can toggle **"Internal note (hidden from client)"** in the feedback composer; visually distinguish internal threads with a subtle amber/neutral badge.
  - **Strict server guard:** Guest `/review/[token]` API responses, SSE streams, and exports MUST filter out `visibility = "internal"` server-side.
- [ ] **T110 — Passphrase / PIN Protection for Review Links:**
  - Add optional `passphraseHash` (scrypt/argon2) to review links.
  - When set, `/review/[token]` renders a clean passphrase gate before loading any project metadata, thumbnails, or SSE streams. Issue a short-lived, `HttpOnly`, token-scoped verification cookie upon match, with rate limiting against brute force.

### 16.4 Automated Client "Nudge" Reminders
*Stops ghosting clients from stalling studio cash flow.*

- [ ] **T111 — Project Review Reminder Toggle:**
  - Add per-project reminder settings: `reminderEnabled` (boolean, default `false`), `reminderIntervalDays` (default `3`), `reminderMaxCount` (default `3`), `recipientEmail`, `lastRemindedAt`, `remindersSentCount`.
  - Add an idempotent scheduled job/cron endpoint (protected by secret header) that emails the client via the existing email adapter only when the project is actively awaiting client review/approval, the link is valid, and `remindersSentCount < reminderMaxCount`.
  - Automatically stop reminders once feedback is submitted, the project is approved, or the link is revoked. Log each send in the project activity feed.

### 16.5 Simple "Pay-to-Unlock" Link + White-Label Branding
*Delivers the #1 freelancer monetization hook without building accounting software.*

- [ ] **T112 — External "Pay-to-Unlock" Payment Link:**
  - Add optional `paymentUrl` (validated `https://` URL), `paymentAmountLabel` (e.g., `"$850 USD"`), and `paymentInstructions` to the project's existing payment-hold delivery configuration.
  - On `/review/[token]`, when a project is **Approved** and **Awaiting Payment**, display a clear callout card: *"Approved — Complete payment to unlock your final originals"* with a button opening the studio's external payment link (Stripe Payment Link, PayPal, Wise, etc.).
  - Final master download remains strictly locked until the studio records payment and releases files via the existing server-gated delivery controls.
- [ ] **T113 — White-Label Guest Branding (Studio Plan Entitlement):**
  - Allow Studio-plan workspaces to upload a workspace logo, set a brand accent color, and toggle **"Hide 'Powered by Proof Portal' badge"** on `/review/[token]`.
  - Free and Solo plans display a clean, non-intrusive **"Proofed & delivered with Proof Portal"** footer link pointing to the marketing site with UTM parameters.

### 16.6 Discord & Slack Incoming Webhook Alerts (No OAuth)
*Zero third-party app review delays; instant team notifications.*

- [ ] **T114 — Workspace Webhook Settings:**
  - Add a compact **Notifications / Webhooks** section in Workspace Settings allowing owners/admins to save a validated Slack (`https://hooks.slack.com/...`) or Discord (`https://discord.com/api/webhooks/...`) incoming webhook URL and choose which events to send (`review.opened`, `feedback.submitted`, `revision.requested`, `project.approved`).
  - Include a **"Send test notification"** button. Dispatch asynchronously with short timeouts and failure isolation so webhook errors never block core review actions. Never log or expose raw webhook URLs in client-side responses after save (return masked values).

### 16.7 Public, No-Login Client-Side SEO Mini-Tools
*Free organic traffic magnets that funnel freelancers into signups.*

- [ ] **T115 — 2 Public Marketing Mini-Tools (`/tools/*`):**
  - Build two fast, 100% client-side (zero server compute/storage cost) public utilities linked from the marketing footer and hero:
    1. **`/tools/watermark` — Instant Image Watermarker:** Drop an image, add text/tiled watermark in HTML5 Canvas, download immediately. CTA below: *"Need client approvals and locked final downloads? Try Proof Portal free."*
    2. **`/tools/revision-calculator` — Freelance Revision & Scope-Creep Calculator:** Input project rate, included rounds, and extra hours to calculate lost revenue + generate a copy-pasteable revision policy clause. CTA below: *"Enforce your revision limit automatically with Proof Portal."*

---

## Phase 17 — Free Tier, Viral Loop & Production Launch (`T116–T120`)

- [ ] **T116 — Permanent Free Plan Tier:**
  - Add a `free` plan to the canonical entitlements matrix alongside existing `solo` ($19/mo, $180/yr) and `studio` ($49/mo, $468/yr):
    - **Free:** 1 seat, 2 active projects, 2 GB storage, standard watermark, "Proofed with Proof Portal" guest footer, no custom branding/passphrases/internal notes.
    - **Solo ($19/mo):** Existing limits (1 seat, 5 active projects, 15 GB) + PDF proofing, approval certificates, reminders, Pay-to-Unlock link, Discord/Slack webhooks.
    - **Studio ($49/mo):** Existing limits (5 seats, 150 GB) + unlimited active projects (or canonical cap), internal studio notes, passphrase-protected links, white-label branding (remove footer badge).
  - Ensure existing paid subscribers' entitlements are never reduced.
- [ ] **T117 — Storage & Egress Cost Protection:**
  - Verify the S3-compatible storage adapter works cleanly with **Cloudflare R2** (zero egress fees for video/PDF previews) using presigned uploads/downloads and strict content-length limits.
- [ ] **T118 — Live Billing / Merchant of Record Verification:**
  - Verify the billing adapter supports live checkout, webhook signature verification, idempotent plan sync, and cancellation/past-due guards (compatible with Stripe or a Merchant of Record such as Paddle / Lemon Squeezy / Dodo Payments).
- [ ] **T119 — Security & Abuse Checklist:**
  - Verify rate limiting on auth, passphrase attempts, guest feedback, and public endpoints.
  - Verify strict tenant isolation, no internal-note leaks on guest routes, no pre-approval master URL leaks, and HTTPS-only validation on `paymentUrl` and webhook URLs (block localhost/private IP ranges).
- [ ] **T120 — Full Quality Gates & Production Smoke Test:**
  - Run `pnpm typecheck && pnpm lint && pnpm test && pnpm test:e2e && pnpm build`.
  - Complete one full end-to-end production smoke test: Free signup → create project with PDF + MP4 → set passphrase + Pay-to-Unlock link → open guest link → post internal vs public comment → request revision → upload v2 → approve → download Approval Certificate → record payment → release & download approved originals.

---

## Explicitly Deferred (Do Not Build Before First 10 Paying Customers)

- Kanban boards, subtasks, and recurring task engines
- Full CRM, brief builders, and unified email inboxes
- Server-side FFmpeg/PDF file converter suites
- Full invoicing, tax rounding, expense tracking, and legal e-sign contracts
- Calendar views and time trackers
- 12-provider OAuth integration hub, visual automation builder, and MCP client/server