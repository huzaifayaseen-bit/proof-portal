# Implementation Plan: Client Proofing & Revision Portal SaaS

**Branch**: `001-client-proofing-portal` | **Date**: 2026-12-15 | **Spec**: [spec.md](file:///D:/proof-portal/specs/001-client-proofing-portal/spec.md)

**Input**: Feature specification from `/specs/001-client-proofing-portal/spec.md`

## Summary

Proof Portal is an end-to-end, multi-tenant Client Proofing & Revision Portal SaaS built with **Next.js (App Router) + strict TypeScript**, **Drizzle ORM (PostgreSQL / PGlite)**, deterministic **Sharp + FFmpeg** watermarking/versioning pipelines (zero runtime AI costs), **HMAC-SHA256 + DB-revocable** no-login client magic links, **Server-Sent Events (SSE)** for real-time pin-to-comment and revision tracking, **Resend / Outbox** transactional emails, and **Stripe** subscription billing with idempotent webhook synchronization.

## Technical Context

### Phase 18 implementation

1. Audit found one in-process EventEmitter per runtime, project SSE with 20-second rechecks and a browser hook that reloaded on every event. Keep the existing repository notifications and authenticated SSE boundary. Use a separate typed live packet so pointer activity never triggers project reads in the browser.
2. Select memory or private Supabase Broadcast at server startup. Share a subscription per workspace/project on each worker and sign relay envelopes. Forward project invalidations across workers, keeping private comment data in the database. A publisher without a local subscriber can send via the Realtime REST endpoint.
3. Validate each join and publish using the existing studio session or review token, unlock cookie and ready version. Recheck authorization on delivery, expire streams and filter internal events. Share transient state within one version and render only matching media positions.
4. Place the roster inside the existing media stage and share its context with the feedback drawer. Use the existing media transform and SVG renderer for all drawing previews. Follow the selected reviewer until stopped, including page, display settings, relative scroll and video time.
5. Serialize pin allocation on the version row. Reconcile optimistic status changes and live drafts against repository reads after mutations and reconnects. Test with PGlite, Chromium and a separate hosted environment. Roll back the relay by switching all workers to memory on a single instance. No schema rollback is needed.

**Language/Version**: TypeScript 5.x (`strict: true`, `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes: true`) on Node.js `v24.19.0`

**Primary Dependencies**: Next.js (App Router, React 19), Tailwind CSS v4, Radix UI + Lucide Icons, Zod (boundary validation), Drizzle ORM (`drizzle-orm/pg-core`), `sharp` (image watermarking), `ffmpeg-static` (video preview/watermarking), `@aws-sdk/client-s3` (S3-compatible storage adapter), `stripe` (billing + webhook signature verification)

**Storage**: PostgreSQL (`pg` in production, `@electric-sql/pglite` in-process Postgres for zero-dependency local dev/CI) + Private Object Storage (`S3/R2` adapter in production, isolated `.data/storage/{masters,previews}` on local disk)

**Testing**: Vitest (unit + multi-tenant/security/webhook integration tests) + Playwright (desktop & mobile end-to-end flows)

**Target Platform**: Linux container / Node.js server runtime + modern desktop & mobile browsers

**Project Type**: Full-stack multi-tenant SaaS web application

**Performance Goals**: Landing page & interactive demo initial load `< 2s`; real-time SSE annotation/revision propagation `< 3s`; progressive media loading with zero layout shift

**Constraints**: Zero runtime AI API calls or external LLM dependencies; strict server-side separation of watermarked previews vs. locked high-res masters; all secrets/tokens redacted from logs

**Scale/Scope**: Multi-tenant studio workspaces (Solo 1 seat / Studio 5+ seats), sequential asset versioning (`v1..vN`), coordinate & video-timestamp annotations, automated revision-round locking, transactional email audit log, and idempotent Stripe webhook sync

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Compliance Check | Status |
|-----------|------------------|--------|
| **I. Strict TypeScript & End-to-End Type Safety** | `tsconfig.json` enforces `strict: true`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`; Zod validates all Route Handler payloads, params, token claims, webhook payloads, and env config; Drizzle infers typed DB rows. | PASS |
| **II. Modular, Scalable Architecture** | Layered structure separates `src/domain/` (pure business rules & state machines), `src/repositories/` (mandatory `workspaceId` scoping), `src/adapters/` (storage, media, email, billing, realtime), and `src/app/` (UI & API transport). Server-side RBAC guard runs on every workspace action. | PASS |
| **III. Zero Runtime AI API Costs** | Zero AI/LLM SDKs or external inference calls. Image watermarking uses `sharp` SVG composition; video previews use deterministic `ffmpeg` overlay filters; landing interactive demo runs via deterministic client state. | PASS |
| **IV. Enterprise-Grade Security & Asset Isolation (NON-NEGOTIABLE)** | `masters/` prefix/directory is strictly private and never exposed statically. Preview endpoint streams watermarked renditions only. Download endpoint verifies `project.status === 'approved'` and `!downloadsLocked` and `!link.revokedAt` server-side. Magic links combine HMAC-SHA256 signature with DB revocation/expiry checks. Billing webhooks verify signatures + `billing_webhook_events` idempotency. | PASS |
| **V. High-Craft UI/UX, Responsiveness & Performance** | Server-rendered landing page with fast initial paint, responsive Tailwind/Radix design system, touch-friendly normalized `(x, y)` image pinning and video timeline markers on mobile & desktop, and instant SSE updates. | PASS |
| **VI. Clean Error Handling & Deterministic Observability** | Typed `AppError` hierarchy maps cleanly to standardized error JSON (`400/401/403/404/409/413/500`), React Error Boundaries + inline recovery states handle UI failures, email dispatch never breaks core mutations, and structured JSON logs redact secrets/tokens. | PASS |

*Post-Phase 1 Re-Check*: All Phase 1 artifacts (`data-model.md`, `contracts/*`, `quickstart.md`) preserve strict tenant scoping, server-side preview/master separation, idempotent webhook processing, and zero runtime AI usage. No constitution violations exist.

## Project Structure

### Documentation (this feature)

```text
specs/001-client-proofing-portal/
├── plan.md                                  # This file (/speckit-plan command output)
├── research.md                              # Phase 0 architecture & dependency decisions
├── data-model.md                            # Phase 1 PostgreSQL/Drizzle entities & state machines
├── quickstart.md                            # Phase 1 end-to-end validation guide
├── contracts/
│   ├── api-contracts.md                     # Phase 1 REST endpoint contracts & error schema
│   └── realtime-and-webhooks.md             # Phase 1 SSE, Stripe webhook & email contracts
└── tasks.md                                 # Phase 2 output (/speckit-tasks command)
```

### Source Code (repository root)

```text
src/
├── app/
│   ├── (marketing)/
│   │   ├── page.tsx                         # Conversion landing page + interactive demo + pricing
│   │   └── layout.tsx
│   ├── (auth)/
│   │   ├── login/page.tsx
│   │   ├── register/page.tsx
│   │   ├── forgot-password/page.tsx
│   │   ├── reset-password/page.tsx
│   │   └── invite/[token]/page.tsx
│   ├── (studio)/
│   │   ├── onboarding/page.tsx
│   │   ├── dashboard/page.tsx               # Multi-project studio workspace dashboard
│   │   ├── projects/[projectId]/page.tsx    # Studio proofing, upload, versions, links, revisions
│   │   └── settings/
│   │       ├── team/page.tsx                # Team seats & RBAC management
│   │       └── billing/page.tsx             # Plan tiers, usage quotas, Checkout & Portal
│   ├── review/[token]/page.tsx              # Mobile-responsive no-login client review room
│   └── api/
│       ├── auth/**                          # register, login, logout, me, password reset
│       ├── onboarding/route.ts
│       ├── workspace/**                     # workspace profile, members, invites
│       ├── projects/**                      # CRUD, assets upload, annotations, review-links
│       ├── assets/[versionId]/
│       │   ├── preview/route.ts             # Watermarked preview stream (Range supported)
│       │   └── download/route.ts            # Locked high-res master stream (approval gated)
│       ├── review/[token]/                  # review fetch, annotations, replies, revisions, approve
│       ├── realtime/
│       │   ├── projects/[projectId]/route.ts
│       │   └── review/[token]/route.ts
│       ├── billing/**                       # subscription, checkout, portal
│       ├── notifications/route.ts
│       └── webhooks/stripe/route.ts         # Signature-verified, idempotent webhook handler
├── domain/
│   ├── errors.ts                            # Typed AppError classes & HTTP mapping
│   ├── validation/                          # Shared Zod schemas for all boundaries
│   ├── auth/                                # Password hashing, session & magic-link token crypto
│   ├── rbac/                                # Role permissions & workspace guards
│   ├── billing/                             # Plan entitlements, quota checks, webhook reducer
│   ├── proofing/                            # Revision round state machine, approval & unlock rules
│   └── notifications/                       # Email template builders & dispatch policies
├── db/
│   ├── index.ts                             # Drizzle client (pg or PGlite fallback)
│   ├── schema.ts                            # PostgreSQL Drizzle schema
│   └── migrations/
├── repositories/                            # Tenant-scoped data access modules
├── adapters/
│   ├── storage/                             # StorageAdapter (S3/R2 + private local disk)
│   ├── media/                               # MediaProcessor (Sharp image + FFmpeg video watermark)
│   ├── email/                               # EmailAdapter (Resend HTTP + local outbox)
│   ├── billing/                             # BillingAdapter (Stripe SDK + local test simulator)
│   └── realtime/                            # RealtimeBus (in-process EventEmitter + optional PG)
├── components/
│   ├── ui/                                  # Accessible Radix/Tailwind primitives
│   ├── marketing/                           # Hero, interactive no-login demo, pricing toggle
│   ├── studio/                              # Workspace shell, uploader, version comparison, team/billing
│   └── review/                              # Mobile-responsive canvas pins, video scrubber, approve modal
└── lib/
    ├── env.ts                               # Zod-validated environment configuration
    └── logger.ts                            # Structured JSON logger with secret/token redaction

tests/
├── unit/                                    # Domain state machines, token crypto, RBAC, entitlements
├── integration/                             # Repositories, asset isolation, webhooks, emails, API routes
└── e2e/                                     # Playwright desktop & mobile user journeys
```

**Structure Decision**: A single cohesive Next.js App Router TypeScript repository enforces clean vertical & hexagonal boundaries (`app` -> `domain` -> `repositories` / `adapters`) so multi-tenant security rules, plan quotas, and media isolation are tested directly at unit, integration, and browser E2E layers without cross-repo drift.

## Complexity Tracking

> No Constitution violations; no extra justification rows required.

## Phase 14 implementation notes

Continue using Next route handlers, the existing project lock, Drizzle, private adapters, Sharp and ffmpeg-static. No new runtime dependency or hosted worker. The uploader posts an idempotency UUID per file. Store the original and reserve an asset version under subscription and project locks. Process outside the transaction. A conditional update on the active attempt publishes the preview and project event once. A failed attempt can be retried with the same snapshot. Interrupted attempts become recoverable after twelve minutes. Only ready previews are returned in client history.

Use the same transparent PNG overlay for the settings sample, image composition and video filter. FFmpeg checks the MP4 stream and duration, renders H.264 with optional AAC audio and moves the movie header forward for seeking. The player captures milliseconds when the draft opens and seeks after metadata when changing versions. Approval locks the project and compares every ordered latest ID. Verify on local PGlite and storage. PDF and hosted launch remain future milestones.
