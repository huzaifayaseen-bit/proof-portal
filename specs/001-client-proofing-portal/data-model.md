# Phase 1 Data Model: Client Proofing & Revision Portal SaaS

**Feature**: `001-client-proofing-portal` | **Date**: 2026-12-15

All entities map to PostgreSQL tables via Drizzle ORM (`drizzle-orm/pg-core`) with strict multi-tenant `workspaceId` scoping, runtime Zod schemas at boundaries, and explicit state machines.

## Phase 18 — Review sessions

No new tables. Room identity derives from workspace, project and ready version. A participant is a server-derived pseudonym for a session or review link and browser. Each tab holds an independent, sequenced lease. The roster groups leases, preferring active and recently seen tabs. Last activity, status, cursor, preview, typing flag and viewport are transient. Heartbeats run every four seconds. Hidden tabs or 60 seconds without input imply idle. After 12 seconds of silence the lease is disconnected and after 18 seconds it is removed.

Annotations retain the existing UUID key and unique version/pin number. An optional operation UUID binds a retry to the actor, scope and exact validated payload via a derived key. The locked version row protects lookup and allocation. Identical text in two independent drafts still creates two comments. Video marks use the existing timestamp, coordinates and JSON geometry. Mentions are literal display-name text in public or internal threads and do not grant permissions or trigger separate email.

---

## 1. Entity Relationship Overview

```text
User 1──* AuthSession
User 1──* WorkspaceMember *──1 Workspace
Workspace 1──0..1 Subscription
Workspace 1──* BillingWebhookEvent (optional workspaceId after lookup)
Workspace 1──* WorkspaceInvite
Workspace 1──* Project
Project 1──* Asset
Asset 1──* AssetVersion
Project 1──* ReviewLink
Project 1──* RevisionRound
AssetVersion 1──* Annotation
Annotation 1──* AnnotationReply
Project 1──* NotificationEvent
```

---

## 2. Plan & Entitlement Constants (Code-Defined Policy Table)

| Tier | Monthly Price | Annual Price | Max Team Seats | Max Active Projects | Storage Quota | Custom Watermark Label |
|------|---------------|--------------|----------------|---------------------|---------------|------------------------|
| `trial` (onboarding) | $0 (14 days) | — | 1 | 2 | 2 GB (`2_147_483_648` B) | Default only |
| `solo` | $19/mo | $180/yr ($15/mo eq.) | 1 | 5 | 15 GB (`16_106_127_360` B) | Default or studio name |
| `studio` | $49/mo | $468/yr ($39/mo eq.) | 5 | Unlimited (`null`) | 150 GB (`161_061_273_600` B) | Custom text + opacity |

- **Storage accounting**: Calculated dynamically from `SUM(asset_versions.originalSizeBytes)` across non-deleted assets in the workspace.
- **Active project accounting**: Projects with `status IN ('draft', 'in_review', 'changes_requested', 'revision_limit_reached')` count toward active project limits; `approved` and `archived` projects remain readable without blocking new work (except overall storage quota).

---

## 3. Core Entities & Schemas

### `users`
- `id`: `uuid` (PK)
- `email`: `text` (`UNIQUE`, lowercase-normalized, validated)
- `name`: `text` (1–120 chars)
- `passwordHash`: `text` (`scrypt` salt + hash)
- `emailVerifiedAt`: `timestamptz | null`
- `createdAt`, `updatedAt`: `timestamptz`

### `auth_sessions`
- `id`: `uuid` (PK)
- `userId`: `uuid` (FK -> `users.id` ON DELETE CASCADE)
- `tokenHash`: `text` (`UNIQUE`, SHA-256 of opaque cookie token)
- `activeWorkspaceId`: `uuid | null` (FK -> `workspaces.id` ON DELETE SET NULL)
- `expiresAt`: `timestamptz`
- `createdAt`: `timestamptz`

### `password_reset_tokens`
- `id`: `uuid` (PK)
- `userId`: `uuid` (FK -> `users.id` ON DELETE CASCADE)
- `tokenHash`: `text` (`UNIQUE`)
- `expiresAt`: `timestamptz`
- `consumedAt`: `timestamptz | null`
- `createdAt`: `timestamptz`

### `workspaces`
- `id`: `uuid` (PK)
- `name`: `text` (2–100 chars)
- `slug`: `text` (`UNIQUE`, URL-safe)
- `defaultWatermarkText`: `text` (2–60 chars, defaults to workspace name)
- `onboardingCompletedAt`: `timestamptz | null`
- `createdAt`, `updatedAt`: `timestamptz`

### `workspace_members`
- `id`: `uuid` (PK)
- `workspaceId`: `uuid` (FK -> `workspaces.id` ON DELETE CASCADE)
- `userId`: `uuid` (FK -> `users.id` ON DELETE CASCADE)
- `role`: `enum('owner', 'admin', 'member')`
- `createdAt`: `timestamptz`
- **Constraints**: `UNIQUE(workspaceId, userId)`

**RBAC Matrix**:
- `owner`: full access including billing, plan upgrades, workspace deletion, member role changes, projects, assets, links, downloads.
- `admin`: manage projects, assets, magic links, team invites/removals (cannot delete workspace or change owner/billing).
- `member`: upload assets, publish versions, comment/reply, resolve annotations, view projects (cannot manage billing or team seats).

### `workspace_invites`
- `id`: `uuid` (PK)
- `workspaceId`: `uuid` (FK -> `workspaces.id` ON DELETE CASCADE)
- `email`: `text` (lowercase)
- `role`: `enum('admin', 'member')`
- `tokenHash`: `text` (`UNIQUE`)
- `invitedByUserId`: `uuid` (FK -> `users.id`)
- `expiresAt`: `timestamptz`
- `acceptedAt`: `timestamptz | null`
- `createdAt`: `timestamptz`

### `subscriptions`
- `id`: `uuid` (PK)
- `workspaceId`: `uuid` (`UNIQUE`, FK -> `workspaces.id` ON DELETE CASCADE)
- `planTier`: `enum('trial', 'solo', 'studio')`
- `billingInterval`: `enum('monthly', 'annual') | null`
- `status`: `enum('trialing', 'active', 'past_due', 'canceled')`
- `providerCustomerId`: `text | null` (`UNIQUE`)
- `providerSubscriptionId`: `text | null` (`UNIQUE`)
- `currentPeriodEnd`: `timestamptz | null`
- `graceEndsAt`: `timestamptz | null`
- `cancelAtPeriodEnd`: `boolean` (default `false`)
- `updatedAt`: `timestamptz`

### `billing_webhook_events`
- `id`: `uuid` (PK)
- `providerEventId`: `text` (`UNIQUE` — idempotency key)
- `eventType`: `text`
- `workspaceId`: `uuid | null` (FK -> `workspaces.id` ON DELETE SET NULL)
- `payloadSummary`: `jsonb` (redacted metadata)
- `processedAt`: `timestamptz`

### `projects`
- `id`: `uuid` (PK)
- `workspaceId`: `uuid` (FK -> `workspaces.id` ON DELETE CASCADE)
- `title`: `text` (2–140 chars)
- `clientName`: `text` (1–120 chars)
- `clientEmail`: `text | null` (validated email for notifications)
- `brief`: `text | null` (up to 4000 chars — studio project brief)
- `agreedDeliverables`: `text | null` (up to 4000 chars — agreed scope shown in studio Overview & client review room)
- `dueDate`: `timestamptz | null` (optional target due date shown on dashboard & Overview)
- `status`: `enum('draft', 'in_review', 'changes_requested', 'revision_limit_reached', 'approved', 'archived')`
- `revisionLimit`: `integer` (`>= 1`, default `3`)
- `revisionsUsed`: `integer` (`>= 0`, default `0`)
- `watermarkText`: `text | null` (overrides workspace default if allowed)
- `downloadsLocked`: `boolean` (default `false` — post-approval studio override lock)
- `releaseMode`: `enum('auto', 'manual')` (default `'auto'` — automatic unlock on approval vs studio-controlled release)
- `releasedAt`: `timestamptz | null` (when studio explicitly released approved files)
- `releasedByUserId`: `uuid | null` (FK -> `users.id` ON DELETE SET NULL)
- `paymentRequired`: `boolean` (default `false` — requires external payment confirmation before release/download)
- `paymentStatus`: `enum('not_required', 'pending', 'paid')` (default `'not_required'`)
- `paymentRecordedAt`: `timestamptz | null`
- `paymentRecordedByUserId`: `uuid | null` (FK -> `users.id` ON DELETE SET NULL)
- `paymentNote`: `text | null` (up to 500 chars)
- `approvedAt`: `timestamptz | null`
- `approvedByName`: `text | null`
- `createdByUserId`: `uuid` (FK -> `users.id`)
- `createdAt`, `updatedAt`: `timestamptz`
- **Index**: `(workspaceId, status, updatedAt)`

### `assets`
- `id`: `uuid` (PK)
- `workspaceId`: `uuid` (FK -> `workspaces.id` ON DELETE CASCADE)
- `projectId`: `uuid` (FK -> `projects.id` ON DELETE CASCADE)
- `title`: `text` (1–160 chars)
- `mediaType`: `enum('image', 'video')`
- `sortOrder`: `integer` (`>= 1`, deterministic page ordering within project)
- `latestVersionNumber`: `integer` (`>= 1`, default `1`)
- `approvedVersionId`: `uuid | null`
- `createdAt`, `updatedAt`: `timestamptz`
- **Index**: `(workspaceId, projectId, sortOrder, createdAt)`

### `asset_versions`
- `id`: `uuid` (PK)
- `workspaceId`: `uuid` (FK -> `workspaces.id` ON DELETE CASCADE)
- `projectId`: `uuid` (FK -> `projects.id` ON DELETE CASCADE)
- `assetId`: `uuid` (FK -> `assets.id` ON DELETE CASCADE)
- `versionNumber`: `integer` (`>= 1` — renders as `v1`, `v2`, `v3`)
- `originalStorageKey`: `text` (private `masters/{workspaceId}/{projectId}/...`)
- `previewStorageKey`: `text` (watermarked `previews/{workspaceId}/{projectId}/...`)
- `originalFileName`: `text`
- `originalMimeType`: `text`
- `originalSizeBytes`: `bigint`
- `previewMimeType`: `text`
- `width`: `integer | null`
- `height`: `integer | null`
- `durationMs`: `integer | null` (videos only)
- `processingStatus`: `enum('processing', 'ready', 'failed')`
- `processingError`: `text | null`
- `uploadedByUserId`: `uuid` (FK -> `users.id`)
- `createdAt`: `timestamptz`
- **Constraints**: `UNIQUE(assetId, versionNumber)`

### `review_links`
- `id`: `uuid` (PK)
- `workspaceId`: `uuid` (FK -> `workspaces.id` ON DELETE CASCADE)
- `projectId`: `uuid` (FK -> `projects.id` ON DELETE CASCADE)
- `label`: `text` (e.g., "Primary Client Link")
- `tokenHash`: `text` (`UNIQUE` — SHA-256 of signed magic token)
- `tokenPreview`: `text` (last 6 chars for studio identification; full secret never stored/logged)
- `expiresAt`: `timestamptz`
- `revokedAt`: `timestamptz | null`
- `downloadsLocked`: `boolean` (default `false`)
- `firstAccessedAt`: `timestamptz | null` (first time client opened the review room)
- `lastAccessedAt`: `timestamptz | null`
- `createdByUserId`: `uuid` (FK -> `users.id`)
- `createdAt`: `timestamptz`

### `project_events`
- `id`: `uuid` (PK)
- `workspaceId`: `uuid` (FK -> `workspaces.id` ON DELETE CASCADE)
- `projectId`: `uuid` (FK -> `projects.id` ON DELETE CASCADE)
- `eventType`: `enum('project_created', 'version_published', 'pages_reordered', 'review_link_created', 'review_link_opened', 'comment_added', 'revision_requested', 'project_approved', 'payment_recorded', 'files_released', 'downloads_lock_changed')`
- `actorType`: `enum('studio', 'client', 'system')`
- `actorName`: `text`
- `summary`: `text`
- `metadata`: `jsonb | null`
- `createdAt`: `timestamptz`
- **Index**: `(workspaceId, projectId, createdAt DESC)`

### `revision_rounds`
- `id`: `uuid` (PK)
- `workspaceId`: `uuid` (FK -> `workspaces.id` ON DELETE CASCADE)
- `projectId`: `uuid` (FK -> `projects.id` ON DELETE CASCADE)
- `roundNumber`: `integer` (`>= 1`)
- `submittedByName`: `text`
- `summaryNote`: `text | null`
- `reviewLinkId`: `uuid | null` (FK -> `review_links.id` ON DELETE SET NULL)
- `createdAt`: `timestamptz`
- **Constraints**: `UNIQUE(projectId, roundNumber)`

### `annotations`
- `id`: `uuid` (PK)
- `workspaceId`: `uuid` (FK -> `workspaces.id` ON DELETE CASCADE)
- `projectId`: `uuid` (FK -> `projects.id` ON DELETE CASCADE)
- `assetVersionId`: `uuid` (FK -> `asset_versions.id` ON DELETE CASCADE)
- `revisionRoundId`: `uuid | null` (FK -> `revision_rounds.id` ON DELETE SET NULL)
- `authorType`: `enum('studio', 'client')`
- `authorUserId`: `uuid | null` (FK -> `users.id` ON DELETE SET NULL)
- `authorName`: `text` (1–80 chars)
- `authorEmail`: `text | null`
- `pinNumber`: `integer` (`>= 1`, per `assetVersionId`)
- `xPercent`: `real | null` (`0.0 <= x <= 1.0`)
- `yPercent`: `real | null` (`0.0 <= y <= 1.0`)
- `timestampMs`: `integer | null` (`>= 0`, for video annotations)
- `body`: `text` (1–2000 chars)
- `status`: `enum('open', 'resolved')` (default `'open'`)
- `createdAt`, `updatedAt`: `timestamptz`
- **Index**: `(assetVersionId, createdAt)`

### `annotation_replies`
- `id`: `uuid` (PK)
- `workspaceId`: `uuid` (FK -> `workspaces.id` ON DELETE CASCADE)
- `annotationId`: `uuid` (FK -> `annotations.id` ON DELETE CASCADE)
- `authorType`: `enum('studio', 'client')`
- `authorUserId`: `uuid | null`
- `authorName`: `text`
- `body`: `text` (1–2000 chars)
- `createdAt`: `timestamptz`

### `notification_events`
- `id`: `uuid` (PK)
- `workspaceId`: `uuid` (FK -> `workspaces.id` ON DELETE CASCADE)
- `projectId`: `uuid | null` (FK -> `projects.id` ON DELETE SET NULL)
- `eventType`: `enum('comment_added', 'revision_requested', 'version_published', 'project_approved', 'workspace_invite')`
- `recipientEmail`: `text`
- `subject`: `text`
- `status`: `enum('queued', 'sent', 'failed')`
- `providerMessageId`: `text | null`
- `errorMessage`: `text | null` (sanitized, no tokens/secrets)
- `createdAt`, `sentAt`: `timestamptz | null`

---

## 4. Critical State Machines

### Project Lifecycle State Machine

```text
draft ──(publish version / generate active link)──> in_review
in_review ──(client submits Request Changes & revisionsUsed + 1 < revisionLimit)──> changes_requested
in_review ──(client submits Request Changes & revisionsUsed + 1 == revisionLimit)──> revision_limit_reached
changes_requested ──(studio publishes new version vN+1)──> in_review
revision_limit_reached ──(studio increases revisionLimit)──> in_review (or changes_requested)
in_review | changes_requested | revision_limit_reached ──(client Approve & Unlock)──> approved
any non-archived ──(studio archives)──> archived
```

**Invariants**:
- Once `project.status === 'approved'`, client revision requests and new revision round increments MUST be rejected.
- `revisionsUsed` MUST never exceed `revisionLimit` during a client revision submission (checked inside a DB transaction with row lock).
- High-resolution master download is permitted ONLY when `project.status === 'approved'` AND `!project.downloadsLocked` AND (`!project.paymentRequired || project.paymentStatus === 'paid'`) AND (`project.releaseMode === 'auto' || project.releasedAt !== null`) (and for client links, `!reviewLink.revokedAt && !reviewLink.downloadsLocked && reviewLink.expiresAt > now()`).

### Subscription State Machine

```text
trialing ──(checkout.session.completed)──> active
active ──(invoice.payment_failed)──> past_due (with 7-day graceEndsAt)
past_due ──(invoice.paid)──> active
past_due ──(graceEndsAt elapsed / subscription.deleted)──> canceled
active ──(customer.subscription.deleted)──> canceled
canceled ──(new checkout.session.completed)──> active
```

**Enforcement**:
- `past_due` within `graceEndsAt` warns studio owners; `past_due` past `graceEndsAt` or `canceled` blocks mutating studio write operations (creating projects, uploading assets, issuing new review links) while keeping billing settings and previously approved deliverables accessible.

## Phase 14 storage

Migration 0004 adds workspace-scoped watermark_presets with a unique name and JSON settings. Composite foreign keys scope workspaces.default_preset_id and projects.watermark_preset_id. Settings contain style, size and opacity with text or a corner and immutable private PNG ID. Replacing a logo allocates a new object under logos/{workspaceId}/{logoId}/logo.png.

asset_versions.render_settings holds a validated snapshot. Null identifies earlier versions whose stored preview remains authoritative. upload_id is unique per workspace and project. processing_started_at identifies the active attempt. The original reserves quota once during processing. Failed rows retain the original and version number. Retry claims the same row under lock. Discarding a failed latest cut removes that reservation. A ready preview has its own key and cannot be retried or discarded. Client DTOs exclude object keys and settings.
