<div align="center">

# Proof Portal

**Multi-tenant client proofing, real-time collaborative review, revision tracking, and gated final delivery for creative studios.**

![Next.js](https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=next.js&logoColor=white)
![React](https://img.shields.io/badge/React-19-20232A?style=flat-square&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Drizzle_ORM-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Storage_%26_Realtime-3FCF8E?style=flat-square&logo=supabase&logoColor=white)
![Stripe](https://img.shields.io/badge/Stripe-Billing-635BFF?style=flat-square&logo=stripe&logoColor=white)
![Zod](https://img.shields.io/badge/Zod-4-3E67B1?style=flat-square&logo=zod&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-4-6E9F18?style=flat-square&logo=vitest&logoColor=white)
![Playwright](https://img.shields.io/badge/Playwright-E2E-2EAD33?style=flat-square&logo=playwright&logoColor=white)

[Overview](#project-overview) · [Features](#key-features) · [Architecture](#system-architecture) · [Security](#authentication-authorization--security) · [Local Setup](#local-installation--development) · [Status & Roadmap](#implementation-status--roadmap)

</div>

---

## Project Overview

Creative freelancers, illustrators, video editors, and design studios routinely lose time and revenue to fragmented approval workflows: draft files scattered across email threads, ambiguous feedback like *"move that part slightly left"*, unbilled scope creep from endless revision rounds, and unpaid high-resolution originals shared before sign-off.

**Proof Portal** is a full-stack, multi-tenant SaaS application built with Next.js App Router, Drizzle ORM, PostgreSQL, and Supabase that unifies the entire studio-to-client delivery lifecycle in one workspace:

- **Watermarked review vs. private originals:** Studios upload master images, H.264 MP4 videos, multi-page PDFs, or public website URLs. Originals stay strictly in private storage while watermarked preview renditions are served during review.
- **Zero-login client review rooms:** Clients open signed, expirable, revocable magic links on desktop or mobile—optionally protected by a passphrase—to inspect ordered deliverables and leave precise markup without creating an account.
- **Real-time collaborative feedback:** Studio members and authorized guests see live presence, normalized cursors, typing indicators, draft shapes, and follow-view state synchronized over Server-Sent Events (SSE), with an optional server-only Supabase Realtime Broadcast relay for multi-instance deployments.
- **Controlled revision limits & gated delivery:** Projects enforce configurable revision allowances, validate exact ordered version sets at approval, generate SHA-256 PDF approval certificates, and gate master downloads behind approval, optional studio release, and optional external payment verification.

> **Zero Runtime AI:** All media watermarking, PDF rasterization, video transcoding, version comparison, revision state transitions, and interactive landing-page demos run deterministically without external generative AI APIs.

---

## Preview

Captured locally by the repository's Playwright Phase 18 verification suite (no synthetic participant generator; real HTTP mutations, media processing, and SSE). See [`specs/001-client-proofing-portal/phase-18-verification.md`](specs/001-client-proofing-portal/phase-18-verification.md) for the recorded verification notes.

| Multi-page PDF Collaborative Review | Frame-Accurate Video Markup & Presence |
| :---: | :---: |
| ![Studio view of collaborative multi-page PDF review showing live cursors, draft rectangle markup, and watermarked artwork](specs/001-client-proofing-portal/screenshots/phase-18/desktop/studio.png) | ![Studio view of video review showing timestamped arrow feedback and live guest drawing on the same frame](specs/001-client-proofing-portal/screenshots/phase-18/desktop/frame.png) |

---

## Key Features

### Studio Workspace & Multi-Tenancy
- **Authentication & Onboarding:** Registration, sign-in, sign-out, password reset tokens, and guided onboarding creating an isolated studio workspace with configurable defaults.
- **Team Management & RBAC:** Workspace switching, email invitations with hashed tokens, and server-enforced `owner`, `admin`, and `member` permissions.
- **Actionable Dashboard & Three-Section Project View:** Projects display client name, due date, status badge, and state-derived next actions (`Upload Drafts`, `Share Review Link`, `Review Feedback`, `Record Payment`, `Release Files`, etc.) across `Overview`, `Proofs`, and `Delivery`.
- **Cross-Project Tasks & Insights:** Dedicated `/tasks` queue (with assignees and due dates) and `/insights` analytics over project statuses, media types, annotations, and active links filterable by time range (`7`, `30`, `90`, `all` days).
- **Activity Timeline:** Auditable `project_events` stream distinguishing review-link creation from first client access, comments, revisions, approvals, payments, releases, and reminders.

### Multi-Format Proofing & Media Pipeline
- **Images (`PNG`, `JPEG`, `WebP`):** Up to 25 MB; EXIF-oriented, resized within 1920×1920, watermarked via `sharp` SVG/logo compositing, and output as WebP previews.
- **Videos (`H.264 MP4`):** Up to 250 MB on local/S3 (50 MB on Supabase Free), max 8.3 MP (3840×2160) and configurable `VIDEO_MAX_SECONDS` (default `120s`); inspected and transcoded with `ffmpeg-static` to 720p H.264/AAC `+faststart` MP4 with burned-in watermark overlays and metadata stripped (`-map_metadata -1`).
- **Multi-Page PDFs:** Unencrypted PDFs up to 50 MB and 50 pages; validated with `pdf-lib`, rasterized per page via `pdfjs-dist` (`isEvalSupported: false`, `disableWorker: true`) and `@napi-rs/canvas`, then watermarked as WebP page previews.
- **Website Proofs:** Public `https://` URLs validated against SSRF; HTML is sanitized (`script-src 'none'`, stripped scripts/redirects) for sandboxed embedded preview alongside a fallback/optional Playwright screenshot capture for Desktop, Tablet, and Mobile viewports.
- **Ordered Deliverables, Versioning & Comparison:** Drag/accessible page reordering (`sortOrder`), sequential asset versions (`v1`, `v2`, `v3`), split comparison slider for images, and leader-synchronized dual playback for comparing video cuts.
- **Resumable Chunked Uploads:** When `STORAGE_PROVIDER=supabase`, browser uploads split files into 4 MB chunks with client-side SHA-256 checksums, retry/resume via `sessionStorage` + `storage_uploads`, and up to 3 concurrent active upload sessions per workspace.

### Client Review Rooms & Annotation Tools
- **Zero-Login Magic Links:** Signed, scoped, expirable, revocable links with optional Studio-tier passphrase gates and first/last access timestamps.
- **Rich Markup Tools:** Normalized coordinate (`0..1`) `pin`, `rect`, `arrow`, and `freehand` SVG annotations scoped to asset version, PDF page, viewport mode, or video `timestampMs`.
- **Threaded Discussions & Internal Notes:** Public client/studio threads with replies, open/resolved toggles, and Studio-tier `internal` notes strictly filtered out of guest APIs and realtime streams.
- **Revision-Round Tracker & Lock States:** Tracks `X of Y revisions used`, bundles open client pins into numbered `revision_rounds`, locks further requests at `revision_limit_reached`, and lets studios explicitly grant extra rounds.
- **Exact-Set Approval & PDF Certificates:** Verifies the submitted ordered `versionIds` array matches the latest ready proof set (`409 STALE_REVIEW_SET` on concurrent changes), freezes `approvedVersionId`, and generates an A4 PDF Approval Certificate listing UTC timestamp, agreed scope, hashed reviewer IP/UA, and per-file SHA-256 checksums.

### Delivery Gating, Notifications & Billing
- **Controlled Release & Payment-to-Unlock:** Supports `auto` or `manual` studio release, per-project and per-link `downloadsLocked` overrides, and external payment gating with client payment-proof screenshot uploads (`PNG`/`JPEG`/`WebP` ≤ 5 MB, re-encoded to JPEG, retained only until verified payment is recorded and then deleted).
- **Watermark Presets & White-Labeling:** Text (`center`/`tile`) and logo corner watermark presets plus Studio-tier custom accent color, brand logo, and optional removal of the "Proofed with Proof Portal" guest badge.
- **Email, Reminders & Webhooks:** Transactional notifications via `outbox` (local) or `Resend` (production) with retry; automated due-reminder endpoint (`/api/cron/reminders`) protected by `CRON_SECRET`; workspace Slack/Discord webhooks with allowlisted HTTPS destinations and masked URL display.
- **Subscription Billing & Plan Enforcement:** Three server-enforced tiers (`Free`, `Solo`, `Studio`) plus `trial` onboarding state, integrated with Stripe Checkout, Billing Portal, and idempotent signed webhook syncing (`/api/webhooks/stripe`), with a dev-only HMAC billing simulator disabled when `NODE_ENV=production`.

| Plan | Price (Monthly / Annual) | Seats | Active Projects | Storage Quota | Key Entitlements |
| :--- | :--- | :---: | :---: | :---: | :--- |
| **Free** | \$0 / forever | 1 | 2 | 2 GB | Standard watermark & PDF proofing; Proof Portal guest footer |
| **Solo** | \$19/mo · \$180/yr | 1 | 5 | 15 GB | Studio-name watermark, certificates, reminders, Pay-to-Unlock, Slack/Discord webhooks |
| **Studio** | \$49/mo · \$468/yr | 5 | Unlimited | 150 GB | Custom watermark/logo presets, internal notes, passphrase links, white-label guest branding |

> *Onboarding also supports a 14-day `trial` tier with the same seat/project/storage caps as Free (`1` seat, `2` projects, `2 GB`) while unlocking internal notes and passphrase links during evaluation.*

### Public Marketing & Free Utilities
- **Landing Page & Interactive Demo (`/`)**: Product showcase, monthly/annual pricing toggle, and a self-contained no-login interactive demo using local sample media (`public/amalfi-*`).
- **Browser Watermark Tool (`/tools/watermark`)**: Client-side HTML5 canvas watermarking utility.
- **Revision & Scope-Creep Calculator (`/tools/revision-calculator`)**: Interactive cost estimator generating a copyable contract revision clause.

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Framework & UI** | Next.js 16 (App Router, webpack build), React 19, TypeScript 5.9, Tailwind CSS 4, Radix UI (`dialog`, `tabs`), Lucide Icons, Motion (`motion/react`), Geist & JetBrains Mono fonts |
| **Validation & API** | Zod 4 strict schemas, 54 Next.js Route Handlers under `src/app/api/**`, structured redacted JSON logging |
| **Database & ORM** | PostgreSQL (production / Supabase Session pooler) & PGlite (local/test embedded Postgres), Drizzle ORM 0.45, 21 tables across 10 SQL migrations |
| **Storage Providers** | Local private filesystem (`.data/storage`), AWS S3 / Cloudflare R2 (`@aws-sdk/client-s3` + presigned URLs), Private Supabase Storage (3 buckets, server secret key) |
| **Realtime Transport** | Server-Sent Events (`text/event-stream`) with in-memory `EventEmitter` bus (`memory`) or private Supabase Realtime Broadcast relay (`supabase`) |
| **Media Processing** | `sharp` (images & SVG/logo overlays), `ffmpeg-static` (H.264/AAC MP4 transcoding), `pdf-lib` (PDF inspection & approval certificates), `pdfjs-dist` + `@napi-rs/canvas` (PDF rasterization) |
| **Billing & Email** | Stripe SDK (`stripe` v17) + HMAC local simulator; Resend REST API + local outbox |
| **Testing & Tooling** | Vitest 4 (6 unit + 17 integration test files), Playwright (10 desktop & mobile E2E specs), ESLint 9 (`eslint-config-next`), `pnpm` |

---

## System Architecture

Proof Portal follows a layered modular architecture separating Next.js UI/API entry points, pure domain logic, Drizzle repositories, and swappable infrastructure adapters (`storage`, `realtime`, `media`, `billing`, `email`).

```mermaid
flowchart TB
  subgraph Clients["Browser Clients"]
    StudioUI["Studio App<br/>(Dashboard, Projects, Tasks, Insights, Settings)"]
    GuestUI["Client Review Room<br/>(/review/[token] — No Login)"]
    MarketingUI["Marketing Site & Free Tools<br/>(/, /tools/watermark, /tools/revision-calculator)"]
  end

  subgraph NextServer["Next.js 16 App Router Server (Node.js Runtime)"]
    Routes["API Route Handlers (54 routes)<br/>Origin check · Zod validation · Rate limiting"]
    Domain["Domain Layer (src/domain)<br/>Auth/Sessions · RBAC · Entitlements<br/>Revision/Approval Services · SSRF & Token Checks"]
    Repos["Repository Layer (src/repositories)<br/>Workspace-scoped Drizzle queries & transactions"]
    Media["Media Pipeline (src/adapters/media)<br/>sharp · ffmpeg-static · pdfjs-dist · pdf-lib"]
    Room["Realtime Room & SSE Stream<br/>(src/adapters/realtime)"]
  end

  subgraph DataInfra["Persistence & External Services"]
    DB[("PostgreSQL / Supabase Pooler<br/>(or PGlite locally)<br/>RLS + proof_portal_app role")]
    Storage[("Private Object Storage<br/>Local FS | S3 / R2 | Supabase Storage<br/>(proof-originals, proof-previews, proof-deliverables)")]
    RT["Supabase Realtime Broadcast<br/>(Optional multi-instance relay)"]
    Stripe["Stripe API & Webhooks<br/>(or local simulator)"]
    Email["Resend Email API<br/>(or local outbox)"]
    Webhooks["Slack / Discord Webhooks"]
  end

  StudioUI -->|"Cookie session + REST"| Routes
  GuestUI -->|"Signed review token + unlock cookie"| Routes
  StudioUI <-->|"SSE (/api/realtime/projects/[projectId])"| Room
  GuestUI <-->|"SSE (/api/realtime/review/[token])"| Room
  MarketingUI -.->|"Static / client-only demo"| MarketingUI

  Routes --> Domain
  Domain --> Repos
  Domain --> Media
  Domain --> Room
  Repos --> DB
  Media --> Storage
  Routes --> Storage
  Room <-->|"HMAC-signed private broadcast"| RT
  Routes <-->|"Checkout / Portal / Signed Webhook"| Stripe
  Domain --> Email
  Domain --> Webhooks
```

### Architectural Highlights
- **Adapter Pattern for Portability:** `STORAGE_PROVIDER`, `REALTIME_PROVIDER`, `EMAIL_PROVIDER`, and `BILLING_PROVIDER` swap cleanly between local zero-dependency implementations (`local`, `memory`, `outbox`, `simulator`) and hosted production services (`supabase`/`s3`, `supabase`, `resend`, `stripe`) via Zod-validated environment configuration (`src/lib/env.ts`).
- **Database-Authoritative Projections:** Realtime messages for durable mutations act as invalidation signals only. Clients always re-fetch the authoritative studio or guest projection from PostgreSQL so dropped broadcasts or reconnects never leave inconsistent state.
- **Deterministic Build & Native Packages:** `next.config.ts` marks `@electric-sql/pglite`, `ffmpeg-static`, `sharp`, `pg`, `@napi-rs/canvas`, and `pdfjs-dist` in `serverExternalPackages`, and `pnpm build` runs `next build --webpack`.

---

## Studio-to-Client Proofing Workflow

```mermaid
sequenceDiagram
  actor Studio as Studio Member
  participant API as Proof Portal Server
  participant DB as PostgreSQL + Storage
  actor Client as Client (No Login)

  Studio->>API: Create project (revision limit, release mode, payment gate)
  Studio->>API: Upload images / MP4 / PDF / website URL
  API->>DB: Store master privately, generate watermarked preview, bump version
  Studio->>API: Generate magic review link (optional expiry & passphrase)
  API-->>Studio: Signed /review/[token] URL (SHA-256 hash stored in DB)

  Client->>API: Open /review/[token] (+ unlock passphrase if required)
  API->>DB: Verify live link, record first/last access, return watermarked proofs
  Client->>API: Place pin / rect / arrow / freehand markup (normalized coords / timestamp)
  Client->>API: Submit revision round (if status == in_review & used < limit)
  API->>DB: Increment revisionsUsed, lock open client pins to round, emit SSE + email

  Studio->>API: Upload v2 on revised page(s)
  Note over Client,API: If revisionsUsed == revisionLimit, Request Revisions locks until Studio grants an extra round

  Client->>API: Approve proofs (submits ordered versionIds)
  API->>DB: Atomic lock: verify exact set (else 409 STALE_REVIEW_SET), freeze approvedVersionId, save SHA-256 certificate

  opt Payment Required
    Client->>API: Upload payment screenshot (<= 5 MB, re-encoded JPEG)
    Studio->>API: Verify receipt & record external payment (deletes proof screenshot)
  end
  opt Manual Release Mode
    Studio->>API: Trigger Release Files
  end

  Client->>API: Request download (60s signed ticket -> /api/assets/[versionId]/download)
  API->>DB: Verify approval, download locks, payment, release & live link
  API-->>Client: Stream or 302 redirect to unwatermarked original
```

State transitions and dashboard/project-header CTAs are derived from a single shared helper: [`src/domain/proofing/project-workflow.ts`](src/domain/proofing/project-workflow.ts).

---

## Real-Time Collaboration Architecture

Live collaboration is split into **durable database writes** (comments, replies, status changes, uploads, reorders, approvals, revocations) and **ephemeral room state** (presence, cursor position, active draft geometry, typing indicator, viewport/zoom/page/video playback follow state).

- **Transport:** Bidirectional HTTP `POST` (ephemeral state updates) + Server-Sent Events `GET` (`text/event-stream` with `Cache-Control: private, no-store, no-transform`, `X-Accel-Buffering: no`, and 10-second `: heartbeat` keepalives).
- **Scoped Room Endpoints:**
  - Studio: `/api/realtime/projects/[projectId]` (requires active `portal` session cookie & workspace membership).
  - Guest: `/api/realtime/review/[token]` (requires live, unexpired, unrevoked, unlocked review token).
- **Identity & Privacy Isolation:** Each connection receives HMAC-derived opaque `peer` (per-tab) and `participant` (per-user or per-browser) IDs. `internal` studio notes, replies, and typing states are stripped before entering guest SSE streams.
- **Normalized Coordinates & Scoped Previews:** Pointers and markup previews use `0..1` normalized artwork coordinates validated by `liveState` (`src/domain/validation/live.ts`). Video peers only render draft overlays on matching timestamps, and PDF/image reviewers see overlays only on matching pages.
- **Follow Mode & Accessibility:** Reviewers can follow another participant's page, zoom, rotation, pan, flow/spread mode, or video seek position, and exit immediately while retaining independent navigation. `LiveRoom` respects reduced-motion preferences and expires stale/disconnected peers automatically.
- **Cross-Instance Relay (`REALTIME_PROVIDER=supabase`):** [`src/adapters/realtime/supabase.ts`](src/adapters/realtime/supabase.ts) wraps the local `memoryBus` and relays HMAC-signed packets across instances on private topics (`proof-<hmac(workspaceId/projectId)>`). Durable writes broadcast only minimal invalidation events (`project.updated` / `studio.updated`), and workers without an active SSE subscriber fall back to Supabase's `/realtime/v1/api/broadcast` REST endpoint.
- **Resilience & Rate Limiting:** Clients auto-reconnect after errors, reconcile on visibility/online events and every 30 seconds, and deduplicate retried pin submissions. Room writes enforce per-IP, per-peer (`16/s`), and per-sender (`100/s`) limits.

> **Important Note:** Multi-session local collaboration (`REALTIME_PROVIDER=memory`) is verified by Playwright specs in this repository. Hosted cross-instance verification against Supabase private Realtime Broadcast across two Node workers has **not** yet been completed (see [Implementation Status & Roadmap](#implementation-status--roadmap)).

---

## Supabase PostgreSQL & Storage Integration

### PostgreSQL Hardening & Dual-Driver Setup
- **Connection Policy (`src/db/client.ts`):** Supports both `pglite://` (embedded local dev/tests) and `postgresql://` (Supabase Session pooler or standard Postgres). Remote connections enforce `sslmode=verify-full` and accept `sslrootcert` for Supabase's CA certificate. Unsupported URL query parameters are rejected.
- **Row-Level Security & Least-Privilege Runtime Role:**
  - Migration [`0008_portal_database_access.sql`](src/db/migrations/0008_portal_database_access.sql) enables RLS on every application table (and `schema_migrations`), sets `search_path = pg_catalog` on `public.default_watermark()`, and revokes table/function privileges from `PUBLIC`, `anon`, `authenticated`, and `service_role`.
  - Migration [`0009_portal_runtime_role.sql`](src/db/migrations/0009_portal_runtime_role.sql) provisions `proof_portal_app` (`NOLOGIN NOINHERIT` in migration history—password is provisioned out-of-band) with explicit per-table `SELECT`/`INSERT`/`UPDATE`/`DELETE` grants and RLS policies restricted strictly to `proof_portal_app`. No browser client queries Supabase tables directly.
- **Schema Overview (21 tables across 10 migrations):**
  - Identity & Multi-tenancy: `users`, `workspaces`, `auth_sessions`, `password_reset_tokens`, `workspace_members`, `workspace_invites`
  - Billing: `subscriptions`, `billing_webhook_events`
  - Proofing & Media: `projects`, `watermark_presets`, `assets`, `asset_versions`, `storage_uploads`, `review_links`, `revision_rounds`, `annotations`, `annotation_replies`
  - Audit, Delivery & Integrations: `notification_events`, `project_events`, `approval_certificates`, `workspace_webhooks`

### Private Supabase Storage Architecture
When `STORAGE_PROVIDER=supabase`, [`src/adapters/storage/supabase.ts`](src/adapters/storage/supabase.ts) uses server-only `SUPABASE_STORAGE_URL` and `SUPABASE_STORAGE_SECRET_KEY` (`sb_secret_...`) over HTTPS with `redirect: "error"` and `cache: "no-store"`.

| Logical Area | Private Bucket | Purpose |
| :--- | :--- | :--- |
| `masters` | `proof-originals` | Original uploaded files and pending payment-proof screenshots |
| `staging` | `proof-originals` | Temporary 4 MB resumable upload chunks (cleaned on completion/expiry) |
| `previews` | `proof-previews` | Watermarked WebP image/PDF-page previews and transcoded MP4 previews |
| `logos` | `proof-previews` | Studio brand logos and watermark logo assets |
| `deliverables` | `proof-deliverables` | SHA-256-verified copies of approved originals streamed on authorized download |

- **Object Size Cap:** Supabase Free caps objects at 50 MB (`SUPABASE_OBJECT_BYTES = 50_000_000`), enforced server-side and client-side in `validateFile()`.
- **Resumable Chunked Pipeline:** `POST` / `PATCH` / `PUT` on `/api/projects/[projectId]/assets/uploads` stages 4 MB chunks tracked in `public.storage_uploads`, verifies chunk integrity and final SHA-256 digest before publishing, and limits each workspace to 3 concurrent active staging sessions.
- **Dual-Backend Key Routing:** Cloud-stored references carry a `supabase.` filename prefix in DB columns (validated by `referencedLocation()`), allowing safe, incremental migration from `.data/storage` without breaking existing local references.
- **Zero-Trust Downloads:** Clients never receive raw bucket paths or Supabase credentials; Supabase originals are copied/verified into `proof-deliverables` and streamed through `/api/assets/[versionId]/download` after re-checking authorization.

---

## Authentication, Authorization & Security

| Control Area | Implementation Details |
| :--- | :--- |
| **Password Hashing** | `node:crypto` `scrypt` with `N=131072, r=8, p=1`, random 16-byte salt, and `timingSafeEqual` comparison (`src/domain/auth/crypto.ts`). |
| **Studio Sessions** | Opaque 32-byte `base64url` session tokens stored SHA-256-hashed in `auth_sessions`; delivered as `HttpOnly; SameSite=Lax; Max-Age=604800` cookies (`Secure` on HTTPS or `NODE_ENV=production`). |
| **Capability Tokens** | HMAC-SHA256-signed (`TOKEN_SIGNING_SECRET`), strict Zod-validated tokens for `review`, `review_unlock` (12 h, bound to passphrase hash digest), `download` (60 s), and `invite`. Review links also store `tokenHash` in PostgreSQL so revocation and expiry take effect immediately—even mid-SSE stream. |
| **Passphrase Protection** | Optional Studio-tier link passphrases hashed with `scrypt`, verified with per-link/IP rate limiting (`8` attempts / `10 min`). Rotating or disabling a passphrase invalidates existing unlock cookies via `passDigest`. |
| **Multi-Tenant Isolation & RBAC** | Every repository query filters by `workspaceId`, reinforced by composite foreign keys (e.g., `(workspace_id, project_id, asset_id)`) in PostgreSQL. Server-side `requireWorkspaceRole()` enforces `owner` / `admin` / `member` permissions. |
| **CSRF & Input Validation** | Mutating API routes validate the `Origin` header against `APP_URL`. Request bodies are validated with strict Zod schemas (`z.strictObject`). |
| **Upload & Media Hardening** | Strict MIME + magic-byte checks (`ftyp` for MP4, `%PDF-` for PDF, `sharp` format verification), pixel limits (`60 MP` images, `16 MP` payment proofs, `8.3 MP` video), encrypted PDF rejection, `pdfjs-dist` with `isEvalSupported: false`, and stripped video metadata. |
| **SSRF & Embed Sandboxing** | Website proofing (`src/lib/ssrf.ts`) permits only public `https://` hosts, resolves DNS to reject private/loopback/link-local/ULA/reserved IPs across up to 3 redirects, strips `<script>`, `<base>`, CSP/refresh metas, and injects `Content-Security-Policy: script-src 'none'; object-src 'none'` plus `frame-ancestors 'self'`. |
| **Webhook Security** | Stripe webhooks verify cryptographic signatures and deduplicate via `billing_webhook_events.provider_event_id`. Outbound workspace webhooks allowlist only `https://hooks.slack.com/services/...` and `https://discord.com/api/webhooks/...` with `redirect: "error"` and masked UI URLs. |
| **Payment Proof Privacy** | Uploaded client payment screenshots are re-encoded to JPEG via `sharp`, stored privately, require matching `proofDigest` on studio verification, and are deleted immediately after payment is recorded (retaining only the SHA-256 fingerprint). |
| **Redacted Logging & Secrets** | `src/lib/logger.ts` redacts sensitive keys (`token`, `password`, `secret`, `cookie`, `email`, `apiKey`, etc.), `/review/*` and `/invite/*` URL segments, emails, and key prefixes (`whsec_`, `sk_`, `re_`). All cloud secrets remain strictly server-only (no `NEXT_PUBLIC_` secret variables). |
| **Rate Limiting** | Sliding/fixed-window in-memory limiter (`src/lib/rate-limit.ts`) covers auth, passphrase unlock, payment-proof upload, cron reminders, and realtime room traffic. *(Note: per-process in memory; replace with a distributed store for multi-worker production.)* |

---

## Project Directory Structure

```text
proof-portal/
├── public/                              # Static fonts (Geist) & landing demo sample media
├── specs/001-client-proofing-portal/    # Product specs, data model, API contracts, verification notes & captures
│   ├── contracts/                       # API, realtime, and webhook contracts
│   ├── screenshots/phase-18/            # Local Playwright desktop & mobile verification captures
│   └── phase-18-verification.md         # Recorded local verification gates & hosted checklist
├── src/
│   ├── adapters/                        # Swappable infrastructure integrations
│   │   ├── billing/                     # Stripe SDK & dev-only HMAC simulator
│   │   ├── email/                       # Resend API & local outbox
│   │   ├── media/                       # image, video (ffmpeg), PDF, website & certificate generators
│   │   ├── realtime/                    # SSE stream, room route, memory bus & Supabase Broadcast relay
│   │   └── storage/                     # local filesystem, S3/R2 & private Supabase Storage
│   ├── app/
│   │   ├── (auth)/                      # login, register, forgot-password, reset-password, invite/[token]
│   │   ├── (marketing)/                 # /, /tools/watermark, /tools/revision-calculator
│   │   ├── (studio)/                    # dashboard, onboarding, tasks, insights, projects/[projectId], settings/*
│   │   ├── review/[token]/              # Zero-login client review room
│   │   └── api/                         # 54 REST, SSE, upload, download, cron & webhook route handlers
│   ├── components/
│   │   ├── marketing/                   # Hero, interactive demo, motion demo, pricing, showcase
│   │   ├── review/                      # LiveRoom, ProofStage, MediaPinCanvas, VideoReviewPlayer, WebsiteProofCanvas
│   │   ├── studio/                      # ProjectWorkspace, AssetUploader, upload-resumable, VersionComparison, LinkManager
│   │   └── ui/                          # Brand, ComparisonSlider, Field, Loading & shared primitives
│   ├── db/
│   │   ├── migrations/                  # 10 ordered SQL migrations (0001–0010)
│   │   ├── schema.ts                    # Drizzle PostgreSQL schema (21 tables + enums + constraints)
│   │   ├── client.ts                    # Dual pg / PGlite connector with TLS verification
│   │   ├── runtime.ts                   # Singleton DB lifecycle wrapper
│   │   ├── migrate.ts                   # Advisory-locked SQL migration runner
│   │   └── migrate-storage.ts           # Local-to-Supabase Storage migration, repair & cleanup CLI
│   ├── domain/                          # Pure business rules & validation
│   │   ├── auth/                        # scrypt hashing, session cookies, HMAC capability tokens
│   │   ├── billing/                     # Plan entitlements & Stripe webhook state sync
│   │   ├── marketing/                   # Demo data & pricing definitions
│   │   ├── notifications/               # Email templates, dispatchers, reminders & Slack/Discord webhooks
│   │   ├── proofing/                    # Approval, revision rounds, review tokens, payment proof, workflow state
│   │   ├── rbac/                        # Workspace role permissions (owner / admin / member)
│   │   └── validation/                  # Zod schemas (assets, live state, review, URLs, watermarks, webhooks)
│   ├── lib/                             # env parsing, HTTP/route wrappers, logger, rate limiter, SSRF guard
│   └── repositories/                    # Workspace-scoped Drizzle data-access modules (14 repositories)
├── tests/
│   ├── unit/                            # 6 unit test files
│   ├── integration/                     # 17 integration test files + fixtures
│   └── e2e/                             # 10 Playwright E2E specs (desktop & mobile) + global setup
├── .env.example                         # Safe environment variable template
├── next.config.ts                       # External native/server package config
├── playwright.config.ts                 # Desktop (1440x900) & Mobile (375x812) browser matrix
├── vitest.config.ts                     # Unit & integration test configuration
└── package.json                         # Scripts and pinned dependencies
```

---

## Local Installation & Development

### Prerequisites
- **Node.js** (v22+ recommended for native `process.loadEnvFile` and `--env-file` support used by CLI scripts)
- **pnpm** (repository ships with `pnpm-lock.yaml` and `pnpm-workspace.yaml`)
- **Optional:** A Supabase project (or PostgreSQL 15+) if running against hosted DB/Storage/Realtime. For zero-setup local development, embedded **PGlite** works out of the box.

### 1. Clone & Install Dependencies

```bash
git clone https://github.com/huzaifayaseen-bit/proof-portal.git
cd proof-portal
pnpm install
```

### 2. Configure `.env.local`

Copy the safe template and generate a unique 32-byte hex signing secret:

```bash
cp .env.example .env.local
node -p "require('node:crypto').randomBytes(32).toString('hex')"
```

For quick local development without external services, set these values in `.env.local`:

```env
TOKEN_SIGNING_SECRET=<paste-64-hex-char-secret>
APP_URL=http://localhost:3000
DATABASE_URL=pglite://.data/pglite
STORAGE_PROVIDER=local
EMAIL_PROVIDER=outbox
BILLING_PROVIDER=simulator
REALTIME_PROVIDER=memory
VIDEO_MAX_SECONDS=120
```

> To connect to **Supabase PostgreSQL** locally instead of PGlite, follow the Session pooler URL format and CA certificate instructions in [Environment Variables](#environment-variables) and [Database & Storage Migrations](#database--storage-migrations).

### 3. Run Database Migrations

```bash
pnpm db:migrate
```

### 4. Start the Development Server

```bash
pnpm dev
```

Open `http://localhost:3000`. In local development with `EMAIL_PROVIDER=outbox`, notification messages are stored locally instead of sent externally. With `BILLING_PROVIDER=simulator`, checkout/portal flows run against the local HMAC simulator (automatically disabled when `NODE_ENV=production`).

### Optional Production Build Preview

```bash
pnpm build
pnpm start
```

> **Note:** `src/lib/env.ts` enforces `BILLING_PROVIDER=stripe` (plus Stripe keys) whenever `NODE_ENV=production`.

---

## Environment Variables

Copy [`.env.example`](.env.example) to `.env.local` and supply real values only in secret storage or local untracked `.env*` files. **Never commit `.env.local` or secret keys.**

### Core (Required)

| Variable | Required | Default | Description / Safe Placeholder |
| :--- | :---: | :--- | :--- |
| `TOKEN_SIGNING_SECRET` | Yes | — | Hex string (≥ 64 hex chars). Generate with `node -p "require('node:crypto').randomBytes(32).toString('hex')"` |
| `DATABASE_URL` | Yes | — | `pglite://.data/pglite` for local dev, or `postgresql://proof_portal_app.PROJECT_REF:APP_PASSWORD@POOLER_HOST:5432/postgres?sslmode=verify-full&sslrootcert=.data/supabase-migration/prod-ca-2021.crt` |
| `DATABASE_POOL_MAX` | No | `3` | PostgreSQL pool size (`1`–`10`) |
| `APP_URL` | No | `http://localhost:3000` | Public origin URL (HTTPS required in production; used for CSRF `Origin` checks, cookies & links) |
| `VIDEO_MAX_SECONDS` | No | `120` | Max allowed H.264 MP4 duration in seconds (`1`–`3600`) |

### Database Migrations (CLI Only)

| Variable | Required | Description |
| :--- | :---: | :--- |
| `DATABASE_MIGRATION_URL` | Recommended for Postgres | Admin/migration PostgreSQL connection string used only when running `pnpm db:migrate`. Store separately from the running app's `proof_portal_app` credentials. |

### Object Storage (`STORAGE_PROVIDER`)

| Variable | When Used | Default / Placeholder |
| :--- | :--- | :--- |
| `STORAGE_PROVIDER` | Always | `local` (`local` \| `supabase` \| `s3`) |
| `SUPABASE_STORAGE_URL` | `supabase` | `https://YOUR_PROJECT_REF.supabase.co` |
| `SUPABASE_STORAGE_SECRET_KEY` | `supabase` | `sb_secret_your_server_only_key` *(server-only; must start with `sb_secret_`)* |
| `S3_BUCKET` | `s3` | `your-private-bucket-name` |
| `S3_REGION` | `s3` | `auto` (for Cloudflare R2) or AWS region |
| `S3_ENDPOINT` | `s3` (optional) | `https://<account_id>.r2.cloudflarestorage.com` |
| `S3_ACCESS_KEY_ID` | `s3` (optional pair) | `<your-access-key-id>` |
| `S3_SECRET_ACCESS_KEY` | `s3` (optional pair) | `<your-secret-access-key>` |

### Realtime (`REALTIME_PROVIDER`)

| Variable | When Used | Default / Placeholder |
| :--- | :--- | :--- |
| `REALTIME_PROVIDER` | Always | `memory` (`memory` \| `supabase`) |
| `SUPABASE_REALTIME_URL` | `supabase` | `https://YOUR_PROJECT_REF.supabase.co` |
| `SUPABASE_REALTIME_SERVICE_ROLE_KEY` | `supabase` | `<server-only-service-role-jwt>` *(never prefix with `NEXT_PUBLIC_`)* |

### Transactional Email & Cron (`EMAIL_PROVIDER`)

| Variable | When Used | Default / Placeholder |
| :--- | :--- | :--- |
| `EMAIL_PROVIDER` | Always | `outbox` (`outbox` \| `resend`) |
| `RESEND_API_KEY` | `resend` | `re_your_api_key` |
| `EMAIL_FROM` | `resend` | `notifications@example.com` |
| `CRON_SECRET` | `/api/cron/reminders` | Random string (≥ 16 chars) passed via `Authorization: Bearer <secret>` or `x-cron-secret` |

### Subscription Billing (`BILLING_PROVIDER`)

| Variable | When Used | Default / Placeholder |
| :--- | :--- | :--- |
| `BILLING_PROVIDER` | Production requires `stripe` | `simulator` (dev/test only) or `stripe` |
| `STRIPE_SECRET_KEY` | `stripe` | `sk_test_...` / `sk_live_...` |
| `STRIPE_WEBHOOK_SECRET` | `stripe` | `whsec_...` (endpoint: `/api/webhooks/stripe`) |
| `STRIPE_PRICE_SOLO_MONTHLY` | `stripe` | `price_...` |
| `STRIPE_PRICE_SOLO_ANNUAL` | `stripe` | `price_...` |
| `STRIPE_PRICE_STUDIO_MONTHLY` | `stripe` | `price_...` |
| `STRIPE_PRICE_STUDIO_ANNUAL` | `stripe` | `price_...` |

### Optional Runtime Switches

| Variable | Description |
| :--- | :--- |
| `CHROMIUM_PATH` | Optional path to a Chromium binary for Playwright E2E tests and website proof screenshots |
| `WEBSITE_CAPTURE_BROWSER` | Set to `0` to skip headless browser screenshot capture for website proofs and use the SVG fallback preview |

---

## Database & Storage Migrations

### SQL Schema Migrations

Migrations live in `src/db/migrations/` (`0001_initial.sql` through `0010_private_storage_uploads.sql`) and are executed in lexicographical order by [`src/db/migrate.ts`](src/db/migrate.ts):

- Uses a PostgreSQL advisory transaction lock (`pg_advisory_xact_lock(403281, 1)`) so concurrent runs are safe.
- Records applied filenames in `public.schema_migrations` so re-running is idempotent.
- Loads `.env.local` automatically if present and prefers `DATABASE_MIGRATION_URL` over `DATABASE_URL`.

```bash
# Using DATABASE_MIGRATION_URL (recommended for Supabase / Postgres)
DATABASE_MIGRATION_URL="postgresql://MIGRATION_USER:PASSWORD@HOST:5432/postgres?sslmode=verify-full&sslrootcert=.data/supabase-migration/prod-ca-2021.crt" pnpm db:migrate
```

**Post-migration step for hosted PostgreSQL / Supabase:** Migration `0009_portal_runtime_role.sql` creates `proof_portal_app` as `NOLOGIN NOINHERIT` so passwords never live in version control. Provision its login capability and unique password separately in the database console/admin session, then configure the running app's `DATABASE_URL` to authenticate as `proof_portal_app`. Percent-encode any special characters in URI passwords, and download the Supabase CA certificate from **Database Settings → SSL Configuration**.

### Local-to-Supabase Storage Migration & Cleanup

Create three **private** Supabase Storage buckets (`proof-originals`, `proof-previews`, `proof-deliverables`), configure `SUPABASE_STORAGE_URL` and `SUPABASE_STORAGE_SECRET_KEY` in `.env.local`, then run:

```bash
# 1. Dry run: validate referenced local files, checksums, and count unreferenced objects
pnpm storage:migrate

# 2. Apply: upload to private Supabase buckets, verify SHA-256, and update DB keys with supabase. prefix
pnpm storage:migrate --apply

# Optional: re-render failed local previews without migrating to Supabase
pnpm storage:migrate --repair-local

# 3. Clean up expired resumable upload staging chunks (also triggered by /api/cron/reminders on Supabase)
pnpm storage:cleanup
```

---

## Testing & Quality Commands

All checks can be run locally from the repository root:

```bash
pnpm typecheck    # TypeScript strict type checking (tsc --noEmit)
pnpm lint         # ESLint 9 across the workspace (eslint .)
pnpm build        # Production webpack build (next build --webpack)
pnpm test         # Vitest unit (6 files) & integration (17 files) suites
pnpm test:e2e     # Playwright E2E suite (10 specs × desktop 1440×900 & mobile 375×812)
```

### Test Suite Coverage
- **Unit (`tests/unit/` — 6 files):** Adapters, billing entitlements, foundation helpers, project workflow derivation, RBAC permissions, and revision state machine.
- **Integration (`tests/integration/` — 17 files):** Schema constraints, multi-tenant isolation, approve/unlock security, revision lock, asset pipeline, PDF & markup, motion/watermarks, commercial workflows, security & certificates, Supabase Storage adapter, billing webhooks, notifications, Filestage-style features, production readiness, and Phase 18 realtime room authorization/SSE.
- **End-to-End (`tests/e2e/` — 10 specs):** Landing demo, comic commission workflow, mixed image/video motion, full SaaS lifecycle, layout checks, commercial features, smoke tests, 3-session collaborative PDF review, and timestamp-scoped video collaboration. `tests/e2e/setup.ts` builds the app and launches Next.js on `http://127.0.0.1:3157` with a fresh embedded PGlite DB, private local storage, outbox email, and memory realtime bus.

---

## Implementation Status & Roadmap

### Implemented in This Codebase
- [x] Marketing landing page with interactive no-login demo, Free/Solo/Studio pricing toggle, browser watermark tool, and revision scope-creep calculator.
- [x] Multi-tenant studio authentication (`scrypt`), session cookies, password reset, onboarding, workspace switching, team invites, and RBAC.
- [x] Project dashboard, state-derived next actions, 3-section project workspace (`Overview` / `Proofs` / `Delivery`), `/tasks`, `/insights`, and activity timeline.
- [x] Media pipeline for images, H.264 MP4 videos, multi-page PDFs (up to 50 pages), and SSRF-guarded website proofs with automated watermarking.
- [x] Resumable 4 MB chunked uploads backed by private Supabase Storage (`proof-originals`, `proof-previews`, `proof-deliverables`), plus local filesystem and S3/R2 adapters.
- [x] Zero-login client review rooms with optional passphrases, normalized `pin`/`rect`/`arrow`/`freehand` markup, threaded & internal notes, and revision-round tracking.
- [x] Exact-set approval validation (`STALE_REVIEW_SET`), A4 SHA-256 Approval Certificate PDF generation, manual/auto release, external payment-proof screenshot review & cleanup, and gated master downloads.
- [x] Local SSE real-time collaboration (`LiveRoom`) with presence, cursors, draft geometry, typing state, and follow mode; Supabase Realtime Broadcast relay adapter implemented.
- [x] Transactional email (`outbox`/`Resend`), cron due-reminder endpoint, Slack/Discord workspace webhooks, Stripe Checkout/Portal/webhooks, and local billing simulator.
- [x] Hardened PostgreSQL schema (21 tables, 10 migrations) with RLS, `proof_portal_app` least-privilege role, and redacted structured logging.

### Pending Verification & Future Roadmap
- [ ] **Hosted Supabase Realtime Multi-Worker Rehearsal:** Pending per [`phase-18-verification.md`](specs/001-client-proofing-portal/phase-18-verification.md)—needs a two-worker staging deployment verifying private `realtime.messages` policies, REST broadcast fallback, cross-worker stream revocation, reconnection, and load/latency characteristics.
- [ ] **Distributed Rate Limiting:** Current rate limiting (`src/lib/rate-limit.ts`) stores buckets in process memory and should be backed by Redis/Upstash or a shared store for multi-worker deployments.
- [ ] **Automated CI/CD & Production Deployment:** No GitHub Actions workflow or hosted production deployment URL is configured yet in this repository.
- [ ] **Expanded Video & Media Formats:** Support beyond H.264 MP4 (e.g., MOV, WebM) and files exceeding the 50 MB Supabase Free object cap (via S3/R2 or higher storage tier).
- [ ] **Background Job Queue for Media Transcoding:** Offload heavy `ffmpeg` / PDF rasterization workloads from request handlers to dedicated worker queues for horizontal scaling.
- [ ] **Full Browser Website Capture in Production:** Headless Chromium screenshots in `website-processor.ts` rely on optional Playwright/Chromium availability and otherwise fall back to an SVG placeholder card; a dedicated sandboxed capture service would improve fidelity.
- [ ] **Verification & Billing Enhancements:** Automated email-address verification flows (schema includes `email_verified_at`), client-facing billing invoice history, and webhook delivery retry logs.

---

## Author

**Huzaifa Yasin**  
GitHub: [@huzaifayaseen-bit](https://github.com/huzaifayaseen-bit) · Repository: [proof-portal](https://github.com/huzaifayaseen-bit/proof-portal)

---

*Note: No license file is currently included in this repository.*
