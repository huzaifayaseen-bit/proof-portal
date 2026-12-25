# Tasks: Client Proofing & Revision Portal SaaS

**Input**: Design documents from `/specs/001-client-proofing-portal/`
**Prerequisites**: [plan.md](file:///D:/proof-portal/specs/001-client-proofing-portal/plan.md), [spec.md](file:///D:/proof-portal/specs/001-client-proofing-portal/spec.md), [research.md](file:///D:/proof-portal/specs/001-client-proofing-portal/research.md), [data-model.md](file:///D:/proof-portal/specs/001-client-proofing-portal/data-model.md), [api-contracts.md](file:///D:/proof-portal/specs/001-client-proofing-portal/contracts/api-contracts.md), [realtime-and-webhooks.md](file:///D:/proof-portal/specs/001-client-proofing-portal/contracts/realtime-and-webhooks.md)

**Tests**: Automated Vitest unit/integration tests and Playwright E2E checks are included per the [constitution.md](file:///D:/proof-portal/.specify/memory/constitution.md) Quality Gates (Type & Schema Gate, Security & Isolation Gate, Flow & UX Verification Gate).

**Organization**: Tasks are grouped by user story (`US1`–`US9`) to enable independent implementation and verification of each slice.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: Maps to user stories (`US1`–`US9`) in [spec.md](file:///D:/proof-portal/specs/001-client-proofing-portal/spec.md)
- Field constraints are cited directly to [data-model.md](file:///D:/proof-portal/specs/001-client-proofing-portal/data-model.md) (`Entity.field`) without duplicating canonical definitions.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Initialize strict TypeScript Next.js project, styling primitives, and test runners per [plan.md](file:///D:/proof-portal/specs/001-client-proofing-portal/plan.md)

- [X] T001 Initialize Next.js App Router project structure and scripts (`dev`, `build`, `typecheck`, `lint`, `db:migrate`, `test`, `test:e2e`) in `package.json`
- [X] T002 Configure strict TypeScript compiler options (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`) and path aliases in `tsconfig.json`
- [X] T003 [P] Install core runtime and media/billing/testing dependencies (`next`, `react`, `zod`, `drizzle-orm`, `pg`, `@electric-sql/pglite`, `sharp`, `ffmpeg-static`, `@aws-sdk/client-s3`, `stripe`, `lucide-react`, `vitest`, `@playwright/test`) in `package.json`
- [X] T004 [P] Configure Tailwind CSS v4, global design tokens, and responsive base styles in `src/app/globals.css` and `src/app/layout.tsx`
- [X] T005 [P] Configure ESLint, Vitest (`vitest.config.ts`), and Playwright (`playwright.config.ts`) for desktop and mobile viewports

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core database schema, error/logging infrastructure, security primitives, and adapter ports required before all user stories

**⚠️ CRITICAL**: No user story work can begin until this phase completes

- [X] T006 Implement Zod-validated environment configuration in `src/lib/env.ts`
- [X] T007 [P] Implement structured JSON logger with automatic redaction of tokens, passwords, and webhook secrets in `src/lib/logger.ts`
- [X] T008 [P] Implement typed `AppError` hierarchy and standardized HTTP error JSON mapper (`400/401/403/404/409/413/500`) in `src/domain/errors.ts` and `src/lib/http.ts`
- [X] T009 Implement Drizzle PostgreSQL schema covering all entities and constraints in `src/db/schema.ts`, citing [data-model.md](file:///D:/proof-portal/specs/001-client-proofing-portal/data-model.md) (`users.email`, `users.name`, `users.passwordHash`, `users.emailVerifiedAt`, `auth_sessions.tokenHash`, `auth_sessions.expiresAt`, `password_reset_tokens.tokenHash`, `password_reset_tokens.expiresAt`, `password_reset_tokens.consumedAt`, `workspaces.name`, `workspaces.slug`, `workspaces.defaultWatermarkText`, `workspaces.onboardingCompletedAt`, `workspace_members.role`, `workspace_invites.email`, `workspace_invites.role`, `workspace_invites.tokenHash`, `workspace_invites.expiresAt`, `workspace_invites.acceptedAt`, `subscriptions.planTier`, `subscriptions.billingInterval`, `subscriptions.status`, `subscriptions.providerCustomerId`, `subscriptions.providerSubscriptionId`, `subscriptions.currentPeriodEnd`, `subscriptions.graceEndsAt`, `subscriptions.cancelAtPeriodEnd`, `billing_webhook_events.providerEventId`, `billing_webhook_events.payloadSummary`, `projects.title`, `projects.clientName`, `projects.clientEmail`, `projects.status`, `projects.revisionLimit`, `projects.revisionsUsed`, `projects.watermarkText`, `projects.downloadsLocked`, `projects.approvedAt`, `projects.approvedByName`, `assets.title`, `assets.mediaType`, `assets.latestVersionNumber`, `assets.approvedVersionId`, `asset_versions.versionNumber`, `asset_versions.originalStorageKey`, `asset_versions.previewStorageKey`, `asset_versions.originalSizeBytes`, `asset_versions.processingStatus`, `review_links.tokenHash`, `review_links.tokenPreview`, `review_links.expiresAt`, `review_links.revokedAt`, `review_links.downloadsLocked`, `revision_rounds.roundNumber`, `revision_rounds.submittedByName`, `annotations.authorType`, `annotations.authorName`, `annotations.pinNumber`, `annotations.xPercent`, `annotations.yPercent`, `annotations.timestampMs`, `annotations.body`, `annotations.status`, `annotation_replies.authorType`, `annotation_replies.body`, `notification_events.eventType`, `notification_events.status`)
- [X] T010 Implement Drizzle client supporting `pg` and in-process `@electric-sql/pglite` plus SQL migration runner in `src/db/index.ts` and `src/db/migrate.ts`
- [X] T011 [P] Implement password hashing (`crypto.scrypt`), opaque session token hashing, and HMAC-SHA256 review/invite token signing & verification helpers in `src/domain/auth/crypto.ts`
- [X] T012 [P] Define `StorageAdapter` interface and implement S3-compatible + private local disk (`.data/storage/masters` and `.data/storage/previews`) adapters in `src/adapters/storage/index.ts`, `src/adapters/storage/s3.ts`, and `src/adapters/storage/local.ts`
- [X] T013 [P] Define `RealtimeBus` interface and implement in-process `EventEmitter` pub/sub adapter in `src/adapters/realtime/index.ts`
- [X] T014 [P] Define `EmailAdapter` interface and implement Resend HTTP + local outbox adapters in `src/adapters/email/index.ts`, `src/adapters/email/resend.ts`, and `src/adapters/email/outbox.ts`
- [X] T015 [P] Define `BillingAdapter` interface and implement Stripe SDK + local test simulator adapters in `src/adapters/billing/index.ts`, `src/adapters/billing/stripe.ts`, and `src/adapters/billing/simulator.ts`
- [X] T016 [P] Build reusable accessible UI primitives (Button, Card, Dialog, Badge, Tabs, Toast, ErrorBoundary) in `src/components/ui/`

**Checkpoint**: Foundation ready — user story slices can now be built and verified independently.

---

## Phase 3: User Story 1 - Conversion Landing Page & Interactive Demo (Priority: P1) 🎯 MVP

**Goal**: Deliver a high-converting public marketing landing page with Solo ($19/mo) and Studio ($49/mo) monthly/annual pricing and a zero-login, zero-AI interactive proofing demo.

**Independent Test**: Load `/` unauthenticated on desktop & mobile, toggle monthly/annual pricing, interact with the sample demo (place a sample pin comment, compare sample versions, see revision counter), and click signup CTA with preselected plan.

- [X] T017 [P] [US1] Define static sample demo fixtures (watermarked sample images, sample versions `v1`/`v2`, initial pins, `1 of 3` revision counter) and pricing plan display metadata in `src/domain/marketing/demo-data.ts`
- [X] T018 [P] [US1] Build conversion hero, workflow showcase, and trust sections in `src/components/marketing/HeroSection.tsx` and `src/components/marketing/WorkflowShowcase.tsx`
- [X] T019 [P] [US1] Build monthly/annual pricing toggle and Solo ($19/mo) / Studio ($49/mo) cards linking to `/register?plan=...&interval=...` in `src/components/marketing/PricingSection.tsx`
- [X] T020 [US1] Build self-contained client-only interactive proofing demo (coordinate pin placement, version comparison slider, simulated revision counter, zero AI/API calls) in `src/components/marketing/InteractiveDemo.tsx`
- [X] T021 [US1] Assemble server-rendered marketing landing page with SEO metadata and fast initial render in `src/app/(marketing)/page.tsx` and `src/app/(marketing)/layout.tsx`
- [X] T022 [US1] Write Playwright E2E test verifying landing load performance, pricing toggle, interactive demo flows, and mobile responsiveness in `tests/e2e/landing-demo.spec.ts`

**Checkpoint**: User Story 1 is independently deployable and testable as the marketing + interactive demo MVP.

---

## Phase 4: User Story 2 - Studio Authentication, Onboarding & Multi-Project Workspace (Priority: P2)

**Goal**: Enable studio registration, login, password reset, guided workspace onboarding, multi-project workspace dashboard, and seat-based RBAC team management.

**Independent Test**: Register two independent studios, complete onboarding, verify strict cross-workspace isolation (`403`/`404`), create projects, invite a team member, and verify RBAC restrictions across `owner`, `admin`, and `member`.

- [X] T023 [P] [US2] Create Zod boundary schemas for auth, onboarding, workspace updates, invites, and project creation in `src/domain/validation/workspace.ts`, citing [data-model.md](file:///D:/proof-portal/specs/001-client-proofing-portal/data-model.md) (`users.email`, `users.name`, `workspaces.name`, `workspaces.slug`, `workspaces.defaultWatermarkText`, `workspace_members.role`, `workspace_invites.email`, `workspace_invites.role`, `projects.title`, `projects.clientName`, `projects.clientEmail`, `projects.revisionLimit`, `projects.watermarkText`)
- [X] T024 [P] [US2] Implement RBAC policy matrix and server-side workspace permission guard (`requireWorkspaceRole`) in `src/domain/rbac/permissions.ts`, citing [data-model.md](file:///D:/proof-portal/specs/001-client-proofing-portal/data-model.md) (`workspace_members.role`)
- [X] T025 [US2] Implement tenant-scoped auth, workspace, membership, invite, and project repositories in `src/repositories/auth-repo.ts`, `src/repositories/workspace-repo.ts`, and `src/repositories/project-repo.ts`, citing [data-model.md](file:///D:/proof-portal/specs/001-client-proofing-portal/data-model.md) (`auth_sessions.activeWorkspaceId`, `auth_sessions.expiresAt`, `password_reset_tokens.consumedAt`, `workspaces.onboardingCompletedAt`, `workspace_invites.acceptedAt`, `projects.workspaceId`, `projects.status`)
- [X] T026 [US2] Implement auth session cookie helper (`getCurrentSession`) and auth endpoints (`/api/auth/register`, `/login`, `/logout`, `/me`, `/forgot-password`, `/reset-password`) in `src/domain/auth/session.ts` and `src/app/api/auth/`
- [X] T027 [US2] Implement onboarding and workspace/team API endpoints (`/api/onboarding`, `/api/workspace`, `/api/workspace/members`, `/api/workspace/invites`, `/api/invites/accept`) in `src/app/api/onboarding/route.ts`, `src/app/api/workspace/`, and `src/app/api/invites/accept/route.ts`
- [X] T028 [US2] Implement scoped project list/create/detail/update API endpoints (`GET/POST /api/projects`, `GET/PATCH /api/projects/[projectId]`) in `src/app/api/projects/route.ts` and `src/app/api/projects/[projectId]/route.ts`
- [X] T029 [P] [US2] Build auth pages (`/login`, `/register`, `/forgot-password`, `/reset-password`, `/invite/[token]`) with inline validation and error states in `src/app/(auth)/`
- [X] T030 [US2] Build guided onboarding wizard, studio shell navigation, multi-project dashboard, and team RBAC settings pages in `src/app/(studio)/onboarding/page.tsx`, `src/app/(studio)/dashboard/page.tsx`, and `src/app/(studio)/settings/team/page.tsx`
- [X] T031 [US2] Write Vitest unit and integration tests for RBAC guards, session security, and cross-tenant workspace isolation in `tests/unit/rbac.test.ts` and `tests/integration/tenant-isolation.test.ts`

**Checkpoint**: Studios can register, onboard, manage isolated multi-project workspaces, and enforce seat RBAC.

---

## Phase 5: User Story 3 - Asset Upload, Watermarked Previews, Versioning & Side-by-Side Comparison (Priority: P3)

**Goal**: Support image and video uploads with private master storage, automatic deterministic watermarked previews (`sharp` + `ffmpeg-static`), sequential versioning (`v1`, `v2`, `v3`), and side-by-side comparison.

**Independent Test**: Upload an image and video, confirm watermarked preview streams properly while pre-approval high-res download returns `403`, upload `v2`/`v3`, and compare versions side-by-side.

- [X] T032 [P] [US3] Implement deterministic image (`sharp` SVG overlay) and video (`ffmpeg-static` watermark overlay) `MediaProcessor` in `src/adapters/media/index.ts`, `src/adapters/media/image-processor.ts`, and `src/adapters/media/video-processor.ts`
- [X] T033 [P] [US3] Create upload validation schemas (allowed MIME types, byte limits, `assetId`, `title`) and `asset_repo` in `src/domain/validation/asset.ts` and `src/repositories/asset-repo.ts`, citing [data-model.md](file:///D:/proof-portal/specs/001-client-proofing-portal/data-model.md) (`assets.title`, `assets.mediaType`, `assets.latestVersionNumber`, `asset_versions.versionNumber`, `asset_versions.originalStorageKey`, `asset_versions.previewStorageKey`, `asset_versions.originalFileName`, `asset_versions.originalMimeType`, `asset_versions.originalSizeBytes`, `asset_versions.previewMimeType`, `asset_versions.width`, `asset_versions.height`, `asset_versions.durationMs`, `asset_versions.processingStatus`, `asset_versions.processingError`)
- [X] T034 [US3] Implement multipart asset upload & sequential versioning endpoint (`POST /api/projects/[projectId]/assets`) storing masters privately and generating previews in `src/app/api/projects/[projectId]/assets/route.ts`
- [X] T035 [US3] Implement watermarked preview stream route with HTTP Range support (`GET /api/assets/[versionId]/preview`) and strict pre-approval download guard (`GET /api/assets/[versionId]/download`) in `src/app/api/assets/[versionId]/preview/route.ts` and `src/app/api/assets/[versionId]/download/route.ts`
- [X] T036 [P] [US3] Build studio drag-and-drop asset/version uploader and version history selector in `src/components/studio/AssetUploader.tsx` and `src/components/studio/VersionTimeline.tsx`
- [X] T037 [US3] Build side-by-side image split/swipe and synchronized dual video comparison viewer in `src/components/studio/VersionComparison.tsx` and wire into `src/app/(studio)/projects/[projectId]/page.tsx`
- [X] T038 [US3] Write integration tests verifying deterministic watermarking, `v1/v2/v3` numbering, storage key separation, and `403` pre-approval download rejection in `tests/integration/asset-pipeline.test.ts`

**Checkpoint**: Studios can upload image/video deliverables, generate watermarked previews, publish versions, and compare side-by-side with masters locked.

---

## Phase 6: User Story 4 - No-Login Client Magic Links & Pin-to-Comment Annotations (Priority: P4)

**Goal**: Enable signed, revocable no-login client review links with mobile-responsive pin-to-comment annotations on normalized image coordinates and video timestamps plus live SSE updates.

**Independent Test**: Generate a magic link, open `/review/[token]` unauthenticated on desktop & mobile, place image coordinate pins and video timestamp comments, and observe real-time sync in studio view without refresh.

- [X] T039 [P] [US4] Create Zod validation schemas for review links, pin coordinates, video timestamps, and replies in `src/domain/validation/review.ts`, citing [data-model.md](file:///D:/proof-portal/specs/001-client-proofing-portal/data-model.md) (`review_links.label`, `annotations.authorName`, `annotations.authorEmail`, `annotations.xPercent`, `annotations.yPercent`, `annotations.timestampMs`, `annotations.body`, `annotations.status`, `annotation_replies.authorName`, `annotation_replies.body`)
- [X] T040 [US4] Implement `review-link-repo` and `annotation-repo` with transactional pin numbering and live token validation in `src/repositories/review-link-repo.ts` and `src/repositories/annotation-repo.ts`, citing [data-model.md](file:///D:/proof-portal/specs/001-client-proofing-portal/data-model.md) (`review_links.tokenHash`, `review_links.tokenPreview`, `review_links.expiresAt`, `review_links.revokedAt`, `review_links.downloadsLocked`, `review_links.lastAccessedAt`, `annotations.pinNumber`, `annotations.authorType`, `annotation_replies.authorType`)
- [X] T041 [US4] Implement magic-link token verification guard (`verifyClientReviewToken`) and studio link management routes (`POST /api/projects/[projectId]/review-links`, `PATCH /api/projects/[projectId]/review-links/[linkId]`) in `src/domain/proofing/review-token.ts` and `src/app/api/projects/[projectId]/review-links/`
- [X] T042 [US4] Implement client review fetch, client annotation/reply routes, and studio annotation/resolve routes (`/api/review/[token]`, `/api/review/[token]/annotations/**`, `/api/projects/[projectId]/annotations/**`) emitting `RealtimeBus` events in `src/app/api/review/[token]/` and `src/app/api/projects/[projectId]/annotations/`
- [X] T043 [US4] Implement SSE realtime streaming endpoints (`GET /api/realtime/projects/[projectId]`, `GET /api/realtime/review/[token]`) with heartbeats and typed events per [realtime-and-webhooks.md](file:///D:/proof-portal/specs/001-client-proofing-portal/contracts/realtime-and-webhooks.md) in `src/app/api/realtime/`
- [X] T044 [P] [US4] Build interactive image coordinate pin canvas and video timestamp annotation player (normalized `0..1` pins, touch-friendly mobile controls) in `src/components/review/MediaPinCanvas.tsx` and `src/components/review/VideoReviewPlayer.tsx`
- [X] T045 [US4] Build mobile-responsive no-login client review room (`/review/[token]`), comment sidebar/drawer, invalid/revoked error state, and live `EventSource` hook in `src/app/review/[token]/page.tsx`, `src/components/review/ReviewRoom.tsx`, and `src/components/review/useRealtimeReview.ts`
- [X] T046 [US4] Integrate live annotation pin canvas, resolve controls, and magic-link manager into `src/app/(studio)/projects/[projectId]/page.tsx`
- [X] T047 [US4] Write integration tests for tampered/expired/revoked magic links, coordinate bounds validation, and SSE event emission in `tests/integration/review-links-annotations.test.ts`

**Checkpoint**: Clients can open zero-login magic links on desktop/mobile, drop pinned comments, and collaborate with studios in real time.

---

## Phase 7: User Story 5 - Automatic Revision-Round Tracker & Project Lock States (Priority: P5)

**Goal**: Automatically track project revision rounds (`X of Y revisions used`), transition project status cleanly, and lock client revision requests once the limit is reached until extended or approved.

**Independent Test**: Run a project with `revisionLimit = 2` through rounds 1 and 2, verify counter increments and lock enforcement on round 3, and verify studio round-limit extension lifts the lock.

- [X] T048 [US5] Implement `RevisionService` and `revision-repo` enforcing transactional round increments, status transitions, and lock guards in `src/domain/proofing/revision-service.ts` and `src/repositories/revision-repo.ts`, citing [data-model.md](file:///D:/proof-portal/specs/001-client-proofing-portal/data-model.md) (`projects.status`, `projects.revisionLimit`, `projects.revisionsUsed`, `revision_rounds.roundNumber`, `revision_rounds.submittedByName`, `revision_rounds.summaryNote`, `revision_rounds.reviewLinkId`)
- [X] T049 [US5] Implement `POST /api/review/[token]/request-revisions` and extend `PATCH /api/projects/[projectId]` to support studio revision-limit adjustments in `src/app/api/review/[token]/request-revisions/route.ts` and `src/app/api/projects/[projectId]/route.ts`
- [X] T050 [US5] Build revision-round counter badge (`X of Y revisions used`), "Request Changes" submission modal, lock-state banner, and studio extra-round control in `src/components/review/RevisionTrackerBar.tsx` and `src/components/studio/RevisionControls.tsx`
- [X] T051 [US5] Write unit and integration tests covering revision state transitions, concurrent submission locks, and post-approval revision rejection in `tests/unit/revision-state-machine.test.ts` and `tests/integration/revision-lock.test.ts`

**Checkpoint**: Revision allowances are automatically enforced and clearly surfaced in both studio and client views.

---

## Phase 8: User Story 6 - Approve & Unlock High-Resolution Downloads (Priority: P6)

**Goal**: Enable clients to formally Approve & Unlock a deliverable, locking the project as `Approved` and unlocking unwatermarked high-resolution downloads exclusively after server-verified approval.

**Independent Test**: Verify unwatermarked high-res download fails before approval, execute Approve & Unlock as client, download unwatermarked original successfully, and verify studio download-lock override re-locks access.

- [X] T052 [US6] Implement `ApprovalService` enforcing atomic `approved` state transition, approved version recording, and server-side download authorization (`canDownloadMaster`) in `src/domain/proofing/approval-service.ts`, citing [data-model.md](file:///D:/proof-portal/specs/001-client-proofing-portal/data-model.md) (`projects.status`, `projects.approvedAt`, `projects.approvedByName`, `projects.downloadsLocked`, `assets.approvedVersionId`, `review_links.downloadsLocked`, `review_links.revokedAt`, `review_links.expiresAt`)
- [X] T053 [US6] Implement `POST /api/review/[token]/approve` and wire strict `canDownloadMaster` authorization into `GET /api/assets/[versionId]/download` in `src/app/api/review/[token]/approve/route.ts` and `src/app/api/assets/[versionId]/download/route.ts`
- [X] T054 [US6] Build Approve & Unlock confirmation dialog, unlocked high-res download panel in `src/components/review/ApproveUnlockDialog.tsx`, and studio download-lock toggle in `src/components/studio/ProjectSecurityControls.tsx`
- [X] T055 [US6] Write security integration tests proving unwatermarked masters remain unreachable until approval and respect link revocation/download-lock overrides in `tests/integration/approve-unlock-security.test.ts`

**Checkpoint**: High-res originals stay strictly protected until formal approval and respect immediate revocation or lock overrides.

---

## Phase 9: User Story 7 - Transactional Email Notifications (Priority: P7)

**Goal**: Automatically send clean transactional email notifications for new comments, revision requests, new versions, approvals, and team invites with auditable logging and non-blocking error handling.

**Independent Test**: Trigger comment, revision request, `v2` publish, and approval events; verify `notification_events` records accurate recipients/links and verify primary flows succeed even when the email adapter throws a simulated failure.

- [X] T056 [P] [US7] Implement `notification-repo` and HTML/text email template builders (`comment_added`, `revision_requested`, `version_published`, `project_approved`, `workspace_invite`) in `src/repositories/notification-repo.ts` and `src/domain/notifications/templates.ts`, citing [data-model.md](file:///D:/proof-portal/specs/001-client-proofing-portal/data-model.md) (`notification_events.eventType`, `notification_events.recipientEmail`, `notification_events.subject`, `notification_events.status`, `notification_events.providerMessageId`, `notification_events.errorMessage`, `notification_events.sentAt`)
- [X] T057 [US7] Implement resilient `NotificationService` wrapping `EmailAdapter.send` in non-blocking error-safe dispatch + redacted audit logging in `src/domain/notifications/notification-service.ts`
- [X] T058 [US7] Wire `NotificationService` triggers into annotation/reply, revision request, new version publish, approval, and workspace invite routes plus `GET /api/notifications` audit endpoint in `src/app/api/notifications/route.ts`
- [X] T059 [US7] Write integration tests verifying all 5 notification event templates and non-blocking fault tolerance on provider failure in `tests/integration/notifications.test.ts`

**Checkpoint**: Studio and client email notifications are automated, auditable, and resilient to provider outages.

---

## Phase 10: User Story 8 - Subscription Billing, Plan Limits Enforcement & Webhook Sync (Priority: P8)

**Goal**: Support Solo ($19/mo, $180/yr) and Studio ($49/mo, $468/yr) subscription checkout, server-enforced plan quotas, and signature-verified idempotent billing webhook synchronization.

**Independent Test**: Enforce Solo limits (`1` seat, `5` projects, `15 GB`), trigger signed checkout/payment-failed/duplicate webhook events to `/api/webhooks/stripe`, confirm idempotent plan upgrade to Studio unlocks `5` seats and `150 GB`, and verify expired `past_due`/`canceled` state blocks new writes.

- [X] T060 [P] [US8] Define plan entitlement constants (`trial`, `solo`, `studio`) and server-side quota enforcement helpers (`assertCanInviteSeat`, `assertCanCreateProject`, `assertWithinStorageQuota`, `assertWorkspaceWriteActive`) in `src/domain/billing/entitlements.ts`, citing [data-model.md](file:///D:/proof-portal/specs/001-client-proofing-portal/data-model.md) (`subscriptions.planTier`, `subscriptions.billingInterval`, `subscriptions.status`, `subscriptions.graceEndsAt`, `subscriptions.cancelAtPeriodEnd`, `asset_versions.originalSizeBytes`)
- [X] T061 [US8] Implement `subscription-repo` and `BillingWebhookService` with signature verification and `providerEventId` idempotency in `src/repositories/subscription-repo.ts` and `src/domain/billing/webhook-service.ts`, citing [data-model.md](file:///D:/proof-portal/specs/001-client-proofing-portal/data-model.md) (`subscriptions.providerCustomerId`, `subscriptions.providerSubscriptionId`, `subscriptions.currentPeriodEnd`, `billing_webhook_events.providerEventId`, `billing_webhook_events.eventType`, `billing_webhook_events.payloadSummary`, `billing_webhook_events.processedAt`)
- [X] T062 [US8] Implement billing routes (`GET /api/billing/subscription`, `POST /api/billing/checkout`, `POST /api/billing/portal`) and raw-body signed webhook endpoint (`POST /api/webhooks/stripe`) in `src/app/api/billing/` and `src/app/api/webhooks/stripe/route.ts`
- [X] T063 [US8] Enforce billing entitlements and active subscription guards across team invite, project creation, asset upload, custom watermark, and magic-link generation routes
- [X] T064 [US8] Build billing settings page (plan cards, monthly/annual selector, usage bars, Checkout/Portal triggers, local simulator controls for dev, past-due banner) and upgrade prompts in `src/app/(studio)/settings/billing/page.tsx` and `src/components/studio/UpgradePrompt.tsx`
- [X] T065 [US8] Write unit and integration tests for quota enforcement, Stripe signature rejection, duplicate webhook idempotency, and `past_due`/`canceled` write blocking in `tests/unit/entitlements.test.ts` and `tests/integration/billing-webhooks.test.ts`

**Checkpoint**: Subscription lifecycle, plan limits, and idempotent webhook sync operate end-to-end.

---

## Phase 11: Polish & Cross-Cutting Concerns

**Purpose**: End-to-end verification across desktop/mobile, performance polish, and constitution gate validation

- [X] T066 [P] Write full end-to-end Playwright suite covering onboarding, upload/versioning, magic-link pin comments, revision lock, Approve & Unlock download, and billing upgrade across desktop & mobile viewports in `tests/e2e/full-saas-lifecycle.spec.ts`
- [X] T067 [P] Audit loading states, skeleton placeholders, image/video progressive rendering, and React Error Boundaries across `(marketing)`, `(studio)`, and `review` routes
- [X] T068 Verify zero runtime AI dependencies, strict TypeScript (`pnpm typecheck`), lint (`pnpm lint`), full Vitest suite (`pnpm test`), Playwright E2E (`pnpm test:e2e`), and `quickstart.md` validation scenarios

---

## Phase 12: User Story 9 - Studio Workspace & Client Proofing Workflow (Priority: P9)

**Goal**: Make Proof Portal usable end-to-end for a real multi-page commission (e.g., six-page comic scene): actionable dashboard, unified Overview / Proofs / Delivery project workspace, ordered multi-page uploads with per-file progress and retry, redesigned multi-page desktop & mobile client review room, batch revision rounds, atomic stale-set approval validation, studio-controlled & payment-gated delivery release, and unified project activity timeline.

**Independent Test**: Run a persisted six-page comic scene commission with two included revision rounds across desktop and mobile: create project with brief/scope/due date, upload and reorder pages, share one link, pin page 3 and submit one revision round, upload page 3 v2 while pages 1–2 and 4–6 remain on v1, verify stale approval rejection, approve latest set, record payment & release if configured, and download approved originals.

- [X] T069 [US9] Audit the current app (`AGENTS.md`, constitution, specs, live browser walkthrough of dashboard, project detail, and review room tracing upload -> review link -> feedback -> revision -> approval -> download) and fix workflow/UI blockers
- [X] T070 [US9] Upgrade studio dashboard (`src/app/(studio)/dashboard/page.tsx`) with clear New Project workflow, client name, optional due date, status badges, shared next-action labels, consistent studio styling/typography/selects, and desktop/mobile responsiveness
- [X] T071 [US9] Reorganize `src/app/(studio)/projects/[projectId]/page.tsx` into a unified three-section Studio Workspace (Overview, Proofs, Delivery) with one prominent state-driven header next action, editable brief/agreed deliverables/due date, and client-visible scope
- [X] T072 [US9] Build ordered multi-page uploads (`assets.sortOrder` additive migration `src/db/migrations/0003_studio_workspace_and_delivery.sql`, multi-file selection, per-file upload progress, retry failed without duplicating successes, accessible page reorder controls + `PATCH /api/projects/[projectId]/assets/reorder`, per-page new version upload)
- [X] T073 [US9] Redesign client review room (`src/components/review/ReviewRoom.tsx`) for ordered multi-page sets: artwork-focused desktop layout (page navigation rail, selected proof, feedback) and mobile layout (thumbnail strip, large preview, comments drawer), easy pin placement/page navigation, version-scoped pins, and client scope display
- [X] T074 [US9] Support batch feedback & revisions across multi-page sets (one revision round per batch submission, pages-with-feedback navigator in studio, preserving other pages and keeping comments on prior versions such as page 3 v1 when page 3 v2 uploads)
- [X] T075 [US9] Enforce exact ordered-set approval validation (`src/domain/proofing/approval-service.ts` + `ApproveUnlockDialog.tsx`) detecting added, reordered, or revised pages with refresh-and-confirm recovery while preserving single-asset and video review flows
- [X] T076 [US9] Complete final delivery (`Delivery` section + `canDownloadMaster` + `POST /api/projects/[projectId]/payment` + `POST /api/projects/[projectId]/release`): automatic unlock flow, optional studio-controlled release mode, external payment recording before release, and server-side enforcement respecting link revocation and download locks
- [X] T077 [US9] Make project status and activity actionable (`project_events` table + `src/domain/proofing/project-workflow.ts`): record and display link created vs client opened, feedback submitted, new version, approval, payment, and release; drive dashboard and project header from the same state
- [X] T078 [US9] Verify full 6-page comic commission workflow in browser (desktop & mobile) and add focused regression coverage for stale approval, cross-project access, failed upload retries, and pre-approval/pre-release download protection
- [X] T079 [US9] Validate and close Phase 12 (`pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm test:e2e`, `pnpm build`, update spec/data-model/contracts/tasks checklist)

---

## Phase 13 — Proof Portal UI/UX Redesign

- [X] T080 Audit the running Projects dashboard, New project form, studio Proofs workspace and no-login review room for navigation, feedback and action visibility.
- [X] T081 Build shared styles, collapsible studio navigation, breadcrumbs, mobile drawer, aligned Projects list with search and filters, and grouped New project dialog with fixed submit footer.
- [X] T082 Keep Overview, Proofs and Delivery together with a compact action header, thumbnail rail, dark canvas, feedback, file details, sharing, comparison, reordering, Add pages and per-page versions.
- [X] T083 Redesign client review with desktop panes, mobile thumbnails and comments drawer, expandable scope, reachable decisions, accurate delivery and downloads. Verify responsive, version-scoped pins.
- [X] T084 Refresh the landing page and sign-in using shared controls and typography, featuring the interactive demo.
- [X] T085 Verify a six-page commission through page 3 feedback, v2, approval and original downloads at 1440, 1024 and 390px. Check keyboard, focus, filenames, overflow, web design guidelines, typecheck, lint, tests, E2E and build.
- [X] T086 Record verified results, remaining gaps and screenshots of desktop Projects, desktop Proofs and mobile client feedback.

### Audit and verification

- Before the redesign the empty dashboard had duplicate creation controls and the rows mixed client, deadline and activity in a single line. The form submit scrolled out of view. A completed six-file queue filled the studio viewport. The desktop review room repeated the page navigator and split the two decisions across different sections.
- Focused web-design-guidelines review covered keyboard operation, visible focus, labels, mobile dialogs, long strings and responsive artwork.
  - `src/app/portal.css:718` — reserved space for focus above the sticky form footer. Verified by tabbing through the form at each width.
  - `src/components/studio/ProjectWorkspace.tsx:112` — workspace tabs now update the URL and support arrow keys, Home and End.
  - `src/components/studio/AssetUploader.tsx:190` — labeled the file inputs for new pages and per-page versions.
  - `src/components/review/FeedbackPane.tsx:27` — the mobile drawer uses native modal focus handling and Escape. The desktop feedback panel remains in the page.
  - `src/components/review/MediaPinCanvas.tsx:47` — prioritized the selected proof. Measured two off-center pins at 1440, 1024 and 390px within one pixel of the saved normalized positions.
- Tested search, status and Needs attention on a seven-project sample studio, toggled the sidebar and checked keyboard focus restoration from the navigation drawer, creation form and file details. Checked the sign-in flow with a fresh local account.
- Ran the six-page commission in Chromium at 1440×900, 1024×768 and 390×844. Created a project, recovered from an interrupted batch, reordered pages, checked a long filename, requested changes on pages 1 and 3, and published page 3 v2. Verified the v1 pin stayed on v1. Approved the batch, confirmed the payment hold, recorded payment, released files and compared all six downloads byte for byte with the approved originals. No document-level horizontal overflow at the checked widths.
- All five checks passed. `pnpm typecheck` and `pnpm lint` exited cleanly, `pnpm test` passed 24 tests across 15 files, `pnpm test:e2e` passed all 6 desktop and mobile cases, and `pnpm build` completed. The 1024px and 390px runs supplemented the configured 1440px and 375px Playwright projects. Browser checks used isolated local data, emulated viewports and offline billing. No requested check remains outstanding.
- [Projects at 1440px](screenshots/projects.png) · [Proofs at 1440px](screenshots/proofs.png) · [Client feedback at 390px](screenshots/client-feedback.png)

---

## Phase 14 — Video & Animation Proofing and Watermark Presets

- [X] T087 Trace MP4 selection through processing, review, versions, approval and protected delivery. Record gaps.
- [X] T088 Persist named workspace presets, defaults, project overrides, private logos and immutable render settings with server-side entitlements.
- [X] T089 Render centered text, diagonal tiles and corner logos on images and MP4s. Validate media metadata and preserve audio.
- [X] T090 Connect upload progress, processing failures and stored-original retry with consistent quota, order and versioning.
- [X] T091 Add Watermarks settings, live sample, project selector and media-specific studio controls.
- [X] T092 Connect timestamp capture, timeline markers, version-aware seeking and comparison across desktop and mobile.
- [X] T093 Verify a real mixed commission including stale approval, revision, release and original bytes in both viewports. Cover retries, fallback and rendering.
- [X] T094 Publish verified Video & Animation Review capabilities and demo instructions. Keep PDF and hosted launch deferred.
- [X] T095 Run quality gates, review screenshots and record evidence and remaining limits.

### T087 audit on main

The existing picker advertised MP4, MOV and WebM. Validation trusted MIME and a container signature. FFmpeg decoded to H.264/AAC with a fixed tiled label before either object was persisted, so retry uploaded everything again. Only ready rows were returned. The signed review route already appends the token to each preview and serves byte ranges. Notes store bounded milliseconds per version, but only the mounted cut could seek. Comparison already mirrored playback. Ordered approval allowed omitted IDs. Download tickets already recheck approved version, release, payment, locks and link validity. Preserve the in-progress Phase 12–13 tree and reuse those paths.

### Phase 14 verification · 2026-12-16

- T088–T091. Applied migration 0004 locally. Verified workspace and project precedence, old image-only history with null settings, existing project text, Studio gating and tenant isolation. Integration tests rendered portrait and landscape logos and checked pixels in an MP4 frame. A simulated preview write failure retried the saved original after editing its preset. The same ID, v1, position, settings and quota were preserved. Existing browser coverage also retries an interrupted upload.
- T092–T093. Chromium at 1440×900 and touch emulation at 390×844 used the real dashboard and anonymous review room with isolated local PGlite, storage, a signed offline billing event and FFmpeg. Verified image pin, visible centered override, long filename, MP4/H.264 with AAC decoding, authorized 206 seek, comment capture at 18,000 ms despite moving the playhead, marker jump, v1 feedback from v2, synchronized comparison, stale 409 and approval of image v1 plus video v2. Both downloads matched their source bytes and the superseded cut stayed locked. The separate comic workflow covers manual release and payment.
- T094. The public Video & Animation Review section seeks both sample cuts to 00:18. See [local demo](quickstart.md#phase-14-local-mixed-media-demo). Only MP4/H.264 is offered for video. The 250 MiB validator boundary was tested with file metadata. The browser used 24-second clips. Maximum-size transfer was not exercised. The default duration is 120 seconds. A 12-second configuration rejected the longer clip and freed its reservation.
- T095. pnpm typecheck and pnpm lint passed. pnpm test passed 28 tests in 16 files. pnpm test:e2e passed all 8 cases. pnpm build generated 32 static pages. Repeated both landing and mixed-media tests against the final production build after adding the public demo and explicit marker checks, 4/4 passed. Physical devices, other browsers, remote storage and hosted deployment were outside this local verification.

[Preset controls](screenshots/watermarks.png) · [Image proof](screenshots/motion-cover.png) · [Video feedback](screenshots/motion-review.png) · [Mobile player](screenshots/motion-mobile.png) · [Mobile feedback](screenshots/motion-feedback.png)

## Phase 15 — Product Design System

- [X] T096 Audit the project guidance, routes, CSS, primitives and UI states. Capture a working baseline and exercise the core workflows.
- [X] T097 Consolidate typography, palette, semantic statuses, spacing, radii, focus and media contrast into the existing styles.
- [X] T098 Restyle shared primitives and the shell. Verify navigation, dialogs and controls on keyboard and mobile.
- [X] T099 Restyle marketing, the image and motion demos, pricing, authentication and onboarding.
- [X] T100 Restyle the dashboard, filters, real summary counts, empty states and new-project dialog.
- [X] T101 Restyle the studio Overview, Proofs and Delivery tabs while preserving media geometry and workflows.
- [X] T102 Restyle signed-link review, feedback, revisions, approval and delivery on desktop and phone.
- [X] T103 Restyle watermarks, team, workspace, billing, quotas and upgrade prompts.
- [X] T104 Verify interaction and accessibility, including focus, keyboard, reduced motion, responsive content and failure states.
- [X] T105 Run the regression matrix and quality gates, capture screenshots and record outcomes and limitations.

### Phase 15 evidence

- **T096.** Reviewed AGENTS.md, the constitution, the existing feature specifications and contracts, the installed Next.js App Router guidance, and the live production build. All 8 existing browser workflows passed before the redesign. The [baseline captures](screenshots/phase-15/before/) show the original marketing, account, project, review, billing, team and invalid-link surfaces across four widths. The baseline used isolated local PGlite, private local storage and an offline billing fixture.
- **T097–T100.** The shared styles use local Geist, the existing technical monospace, and Georgia italic for the marketing emphasis, and define the spec's `.pp-panel`, `.pp-media-stage`, `.pp-hero-wash`, `.pp-metric-review`, `.pp-metric-attention`, `.pp-metric-completed`, and `.pp-motion` utilities in `src/app/globals.css`. Shared primitives in `src/components/ui/index.tsx` and `src/components/ui/Loading.tsx` support button variants, semantic badge tones, and `Skeleton` exports. Project counts on `/dashboard` use the authorized list already loaded by the dashboard across 4 cards (`Total projects`, `In review`, `Needs attention`, and `Approved` with `.pp-metric-completed`). Studio navigation uses a drawer at widths up to 1100px so the artwork has room at the 1024px target. The public product menu keeps the existing anchor destinations. The new-project dialog keeps its submit footer within reach on phone screens.
- **T101–T103.** Studio and guest share the page rail, dark artwork stage and mobile feedback drawer. The existing preview assets, normalized coordinates, timestamps, release states and role-dependent controls drive the presentation. Watermarks retain the authorized preview. Studio billing uses the existing usage and entitlement data.
- **T104.** Chromium at 1440×900, 1024×768, 390×844 and 375×812 verified document width, long client and file names, dashboard filters, keyboard dismissal and focus return, the full-width phone creation dialog, reduced-motion rendering, an invalid review link, and image pin alignment within 1 CSS pixel after resizing. The responsive test recorded no unhandled page errors. The mobile lifecycle test now opens the feedback drawer before posting and retains the three-second live-sync assertion. The marketing test opens the phone product menu before following the existing video anchor. Mixed-media verification added video checks at 1024px and 375px alongside the existing desktop and 390px workflows.
- **Contrast and authentication spot checks.** Muted text on the surface measured 5.45:1, the field outline on white measured 4.24:1, focus on the paper shell measured 5.13:1, and focus on the media toolbar measured 11.77:1. Review, attention, approved and error text on their semantic fills measured 6.09:1 to 6.63:1. Chromium rendered the forgot-password, reset and invitation screens at all four target widths and a supplementary 320×720. An invalid reset token produced an inline error at each width. A separate browser run verified sign-out, sign-in, offline reset email, token redemption and sign-in with the new password. Invitation recipient enforcement, acceptance and single use are covered by the integration suite.

### Phase 15 regression and handoff · 2026-12-18

| Gate | Observed result |
|---|---|
| `pnpm typecheck` | Passed (`tsc --noEmit`) |
| `pnpm lint` | Passed (`eslint .`) |
| `pnpm test` | 29 passed across 16 files (`vitest run`) |
| `pnpm test:e2e` | 10 passed across `desktop` (1440px/1024px) and `mobile` (375px/390px) projects against the production build |
| `pnpm build` | Passed with 33 routes/pages generated (`next build --webpack`) |

- The browser suite exercised the public demos and pricing, online feedback and revision batching, six-page reorder and upload retry, image and synchronized video comparison, MP4 seeking and AAC, version-scoped comments, exact-set approval and stale rejection, external payment and manual release, and byte-for-byte downloads. The unit and integration suite covered tenant and token guards, billing quotas and signed webhook idempotency, notification failures, private masters and logos, and immutable watermark settings on stored-original retries.
- [Before screenshots](screenshots/phase-15/before/) and [after screenshots](screenshots/phase-15/after/) use sample artwork and synthetic accounts. The after set includes [Projects](screenshots/phase-15/after/1440/projects.png), [New project](screenshots/phase-15/after/375/new-project.png), [studio Proofs](screenshots/phase-15/after/1440/proofs.png), [phone review and feedback](screenshots/phase-15/after/390/client-feedback.png), [video markers](screenshots/phase-15/after/390/motion-mobile.png), [watermarks](screenshots/phase-15/after/1440/watermarks.png), [released delivery](screenshots/phase-15/after/1440/delivery-released.png), [billing](screenshots/phase-15/after/1440/billing.png) and [marketing](screenshots/phase-15/after/1440/marketing.png).
- Coverage used local Chromium with emulated viewports, local storage and offline billing. Physical devices, other browsers, screen-reader walkthroughs, hosted services, maximum-size transfers and formal performance benchmarking remain outside this run. The browser video fixtures used short clips; size and duration boundaries have separate validator coverage.

---

## Phase 16: 7 High-Impact Commercial Features (`T106–T115`)

**Goal**: Deliver the seven commercial workflows specified in `proof_portal_lean_48_hour_launch_roadmap.md` and §8 of `proof_portal_design_system_ui_specification.md` as additive migrations, validated tenant-scoped services/endpoints, UI components, and tests while keeping project approval, external payment confirmation, and server-side master release strictly separated.

- [X] **T106 — PDF Proofing Pipeline**: Added additive migration `src/db/migrations/0005_phase16_commercial_features.sql` and schema support in `src/db/schema.ts`; built `src/adapters/media/pdf-processor.ts` using `pdf-lib`, `pdfjs-dist`, and `@napi-rs/canvas` to validate unencrypted PDFs (<= 50 MiB, <= 50 pages), record SHA-256 master checksums, render paginated watermarked WebP previews, stream pages via `/api/assets/[versionId]/preview?page=N`, and wire page navigation/comparison in `ProjectWorkspace.tsx`, `ReviewRoom.tsx`, and `ProofStage.tsx`.
- [X] **T107 — Vector Drawing Markup (Rectangle, Arrow, Freehand)**: Extended `annotations` with `markupKind`, normalized `markupData`, and `pageNumber` in `src/domain/validation/review.ts` and `src/repositories/annotation-repo.ts`; added interactive SVG vector drawing and overlay rendering (`Pin`, `Rectangle`, `Arrow`, `Freehand`, plus `Undo/Cancel`) in `src/components/review/MediaPinCanvas.tsx` and `src/components/review/ProofStage.tsx`.
- [X] **T108 — Approval Certificate Generator**: Persist immutable `approval_certificates` snapshots during `approve()` in `src/domain/proofing/approval-service.ts` (including approved filenames, versions, SHA-256 checksums, agreed scope, and IP/UA hashes); built `src/adapters/media/certificate-pdf.ts` and GET endpoints `/api/projects/[projectId]/approval-certificate` and `/api/review/[token]/approval-certificate`.
- [X] **T109 — Internal Studio-Only Comments**: Added `visibility` (`"public"` | `"internal"`) to annotations, added the **"Internal note"** composer toggle in `ProjectWorkspace.tsx`, enforced server-side `"public"`-only filtering in `annotation-repo.ts`, `review/[token]` routes, SSE streams, and email/webhook dispatch in `src/lib/review.ts`.
- [X] **T110 — Passphrase / PIN Protection for Review Links**: Added `passphraseHash` to `review_links`, scrypt hashing in `review-link-repo.ts`, `POST /api/review/[token]/unlock` with rate limiting (`src/lib/rate-limit.ts`) and scoped `HttpOnly` verification cookies (`src/domain/auth/crypto.ts`), server enforcement across `/api/review/[token]/*`, SSE, downloads, and certificate endpoints, plus unlock gate UI in `ReviewRoom.tsx` and passphrase field in `LinkManager.tsx`.
- [X] **T111 — Automated Client "Nudge" Reminders**: Added project reminder fields (`reminderEnabled`, `reminderIntervalDays`, `reminderMaxCount`, `reminderRecipientEmail`, `lastRemindedAt`, `remindersSentCount`), idempotent scheduled dispatch in `src/domain/notifications/reminder-service.ts`, cron route `POST /api/cron/reminders` (protected by `CRON_SECRET`), automatic stop conditions (approved / inactive link / revision or comment activity), and Delivery tab controls in `ProjectWorkspace.tsx`.
- [X] **T112 — External "Pay-to-Unlock" Payment Link**: Added SSRF-checked HTTPS `paymentUrl` (`src/domain/validation/url.ts`), `paymentAmountLabel`, and `paymentInstructions` on projects; added configuration in `ProjectWorkspace.tsx` and the **"Approved · Payment required"** Pay-to-Unlock callout in `ApproveUnlockDialog.tsx` while keeping master downloads locked until payment confirmation & release.
- [X] **T113 — White-Label Guest Branding (Studio Plan Entitlement)**: Added `whiteLabel` entitlement in `src/domain/billing/entitlements.ts`, workspace logo upload/serving (`/api/workspace/logo`, `/api/review/[token]/brand-logo`), brand accent color and `hidePoweredByBadge` settings in `src/app/(studio)/settings/workspace/page.tsx`, and conditional guest branding + UTM footer in `ReviewRoom.tsx`.
- [X] **T114 — Workspace Webhook Settings (Slack & Discord)**: Added `workspace_webhooks`, SSRF-safe Slack/Discord URL validation (`src/domain/validation/webhook.ts`, `url.ts`), masked-URL settings API & test trigger (`/api/workspace/webhooks`, `/api/workspace/webhooks/test`), failure-isolated async dispatcher (`src/domain/notifications/webhook-service.ts`), and `src/app/(studio)/settings/webhooks/page.tsx`.
- [X] **T115 — 2 Public Marketing Mini-Tools (`/tools/*`)**: Built 100% client-side `src/app/(marketing)/tools/watermark/page.tsx` (HTML5 Canvas batch/tiled watermarker + download) and `src/app/(marketing)/tools/revision-calculator/page.tsx` (scope-creep lost revenue calculator + revision clause generator) linked from `src/app/(marketing)/layout.tsx`.

### Phase 16 verification · 2026-12-18

| Gate | Observed result |
|---|---|
| `pnpm typecheck` | Passed (`tsc --noEmit`) |
| `pnpm lint` | Passed (`eslint .`) |
| `pnpm test` | 32 passed across 19 files (`vitest run`), including `tests/integration/pdf-and-markup.test.ts`, `tests/integration/phase16-security-certificates.test.ts`, and `tests/integration/phase16-commercial-workflows.test.ts` |
| `pnpm test:e2e` | 12 passed across `desktop` and `mobile` projects (`playwright test`), including `tests/e2e/phase-16-features.spec.ts` |
| `pnpm build` | Passed (`next build --webpack`, 40 static pages + dynamic/API routes built cleanly) |

- All Phase 16 features adhere to strict separation between project approval, external payment confirmation, and server-side master release (`canDownloadMaster`), and block private/loopback/link-local SSRF targets on external URLs. Phase 17 (`T116–T120`) remains unstarted pending user review.

---

## Phase 17: Commercialization, Free Tier & Production Readiness (`T116–T120`)

**Goal**: Add the permanent Free tier (`free`), preserve Solo ($19/mo, $180/yr) and Studio ($49/mo, $468/yr) entitlements, enforce the guest review footer across Free/Solo/Trial vs Studio white-labeling, harden Cloudflare R2 / S3 storage and rate limiting, and verify end-to-end production readiness.

- [X] **T116 — Permanent Free Plan Tier**: Added `'free'` to `subscriptions_plan_tier` via `src/db/migrations/0006_phase17_free_tier.sql` and `src/db/schema.ts`; added `plans.free` (`1` seat, `2` active projects, `2 GB` storage, standard watermark, `"Proofed with Proof Portal"` footer, no custom branding/passphrases/internal notes) in `src/domain/billing/entitlements.ts`; enforced `assertInternalNotes` and `assertPassphraseLinks` in `annotation-repo.ts` and `review-link-repo.ts` plus Studio hints in `ProjectWorkspace.tsx` and `LinkManager.tsx`; wired `/register?plan=free` -> `/onboarding?plan=free` (`workspace-repo.ts`); updated 3-column pricing in `PricingSection.tsx` and `src/app/(studio)/settings/billing/page.tsx` and guest footer `"Proofed with Proof Portal"` in `ReviewRoom.tsx`.
- [X] **T117 — Storage & Egress Cost Protection**: Added `@aws-sdk/s3-request-presigner`, `S3_ACCESS_KEY_ID`/`S3_SECRET_ACCESS_KEY` support (`src/lib/env.ts`, `src/adapters/storage/provider.ts`, `.env.example`), `presignPut` (enforcing `MAX_STORAGE_OBJECT_BYTES = 250 MiB`) and short-lived `presignGet` on `src/adapters/storage/s3.ts`, plus authorized 302 presigned redirect on `STORAGE_PROVIDER="s3"` in `src/app/api/assets/[versionId]/download/route.ts` while preserving `local` byte streaming.
- [X] **T118 — Live Billing & Adapter Verification**: Verified `stripe.ts`, `simulator.ts`, `webhook-service.ts`, `outbox.ts`, and `resend.ts` in `tests/unit/adapters.test.ts` and `tests/integration/billing-webhooks.test.ts`, preserving Solo/Studio pricing, webhook signature verification, idempotent sync, and `past_due`/`canceled` guards.
- [X] **T119 — Security & Abuse Checklist**: Added sliding-window eviction and `checkRateLimit` in `src/lib/rate-limit.ts`, and wired rate limits across `/api/auth/login`, `/api/auth/register`, `/api/auth/forgot-password`, `/api/auth/reset-password`, `/api/cron/reminders`, `/api/review/[token]` GET, `approve`, `request-revisions`, and guest feedback (`src/lib/review.ts`); verified cross-tenant isolation, 409 stale approval checks, revoked links, pre-approval master download blocks, and SSRF URL blocks in `tests/integration/phase17-production-readiness.test.ts`.
- [X] **T120 — Full Quality Gates & Production Smoke Test**: Added `tests/e2e/phase-17-smoke.spec.ts` covering 3-column landing pricing, Free signup, PDF + MP4 proofing, Studio footer removal & internal note isolation, v2 upload, approval + Approval Certificate PDF download, external payment record, and byte-for-byte master download across desktop and mobile.

### Phase 17 verification · 2026-12-18

| Gate | Observed result |
|---|---|
| `pnpm typecheck` | Passed (`tsc --noEmit`) |
| `pnpm lint` | Passed (`eslint .`) |
| `pnpm test` | 36 passed across 20 files (`vitest run`), including `tests/unit/entitlements.test.ts`, `tests/unit/adapters.test.ts`, and `tests/integration/phase17-production-readiness.test.ts` |
| `pnpm test:e2e` | 14 passed across `desktop` and `mobile` projects (`playwright test`), including `tests/e2e/phase-17-smoke.spec.ts` |
| `pnpm build` | Passed (`next build --webpack`, 40 static pages + dynamic/API routes built cleanly) |

## Phase 18 — Multiplayer Collaborative Review Studio

- [X] T121 Audit project SSE and add private Supabase Broadcast with local EventEmitter compatibility.
- [X] T122 Secure membership, passphrase, revocation, tenant and version checks in room routes.
- [X] T123 Render normalized, throttled cursors with participant labels and reduced-motion support.
- [X] T124 Track independent tab leases, active, idle and disconnected presence.
- [X] T125 Share live geometry and persist completed media marks through the annotation repository.
- [X] T126 Support typing, participant mentions, replies, resolution and reopening with internal filtering.
- [X] T127 Follow zoom, page, relative pan and video position with keyboard and button exit.
- [X] T128 Deduplicate events and draft retries, optimistically update resolution and reconcile on reconnect.
- [X] T129 Integrate the roster, connection state and controls in both Phase 15 proof surfaces.
- [X] T130 Verified three independent browser contexts, link expiry and revocation, tenant separation, and all five local gates. [Evidence and pending hosted checks](phase-18-verification.md).

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)** → **Phase 2 (Foundational)**: Blocks all user stories (`US1`–`US8`).
- **Phase 3 (`US1` Landing + Demo)**: Depends only on Phase 2 (`T004`, `T016`) — fastest MVP slice.
- **Phase 4 (`US2` Auth, Onboarding & Workspace)**: Depends on Phase 2 (`T006`–`T011`, `T016`).
- **Phase 5 (`US3` Assets, Watermarking & Versions)**: Depends on `US2` (`workspace-repo`, `project-repo`, `session`).
- **Phase 6 (`US4` Client Magic Links, Pins & SSE)**: Depends on `US3` (`asset_versions`, `preview` route).
- **Phase 7 (`US5` Revision Tracker & Locks)**: Depends on `US4` (`review-link-repo`, `annotation-repo`).
- **Phase 8 (`US6` Approve & Unlock)**: Depends on `US3` (`download` route) + `US4` (`review_links`) + `US5` (`projects.status`).
- **Phase 9 (`US7` Transactional Emails)**: Integrates across `US2`, `US3`, `US4`, `US5`, `US6`; core `NotificationService` (`T056`–`T057`) can be built in parallel after Phase 2.
- **Phase 10 (`US8` Subscription Billing & Quotas)**: Core entitlements & webhook sync (`T060`–`T062`) can start immediately after `US2`; `T063` wires quota enforcement into `US2`/`US3`/`US4`.
- **Phase 11 (Polish)**: Runs after all user stories are complete.

### Parallel Opportunities

- **Within Phase 2**: `T007`, `T008`, `T011`, `T012`, `T013`, `T014`, `T015`, `T016` can run concurrently once `T006` and `T009` are set.
- **Across Stories after `US2`**: `US1` (Landing/Demo), `US3` (Media Pipeline), `US7` (`NotificationService` & templates), and `US8` (`entitlements` & webhook handler) can progress in parallel.

---

## Parallel Example: User Story 4 (Magic Links & Pin Annotations)

```text
# Parallel schema + UI canvas work while repo/API is built:
T039 [P] [US4] Create review/annotation Zod schemas in src/domain/validation/review.ts
T044 [P] [US4] Build MediaPinCanvas & VideoReviewPlayer in src/components/review/
```

---

## Implementation Strategy

### MVP First (Incremental Milestones)

1. **Milestone 1 (Marketing MVP)**: Complete Phase 1 + Phase 2 + `US1` → validates public landing page, pricing cards, and zero-AI interactive demo.
2. **Milestone 2 (Core Studio & Proofing Loop)**: Add `US2` + `US3` + `US4` → studios upload watermarked versions and clients pin-comment via no-login magic links in real time.
3. **Milestone 3 (Commercial SaaS Completion)**: Add `US5` + `US6` + `US7` + `US8` + Phase 11 → enforces revision limits, unlocks high-res downloads upon approval, sends transactional emails, and enforces Stripe-synced subscriptions.
