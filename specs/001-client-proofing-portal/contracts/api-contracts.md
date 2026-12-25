# API Interface Contracts: Proof Portal

## Phase 18 changes

Both annotation creation routes accept an optional UUID `operation`. Reuse it for a network retry with the same validated body. A new annotation returns 201. A replay returns 200 and the existing annotation without repeating notifications. Video shapes require a valid timestamp within the version duration and normalized geometry. Existing pin and timestamp-only requests remain valid.

Both realtime routes accept versioned GET and POST requests as specified in [the transport contract](realtime-and-webhooks.md). No browser endpoint issues Supabase credentials. A display name is descriptive only. The server derives the studio flag from the authenticated route.

**Feature**: `001-client-proofing-portal` | **Date**: 2026-12-15

All API routes run under `/api/**`, validate JSON/multipart inputs with Zod schemas, enforce strict `workspaceId` or verified `reviewToken` context, and return consistent error envelopes:

```json
{
  "error": {
    "code": "STRING_ERROR_CODE",
    "message": "Actionable user-safe description",
    "details": {}
  }
}
```

Standard HTTP error codes: `400` validation error, `401` unauthenticated/invalid token, `403` RBAC/entitlement/download-locked forbidden, `404` resource not found in tenant scope, `409` state conflict (e.g., already approved or revision limit reached), `413` quota/file size exceeded, `500` unexpected internal error (no stack trace leaked).

---

## 1. Studio Auth & Onboarding

| Method | Path | Auth | Request Summary | Response Summary |
|--------|------|------|-----------------|------------------|
| `POST` | `/api/auth/register` | Public | `{ name, email, password, selectedPlan? }` | `201` User + session cookie set; redirects to `/onboarding` |
| `POST` | `/api/auth/login` | Public | `{ email, password }` | `200` User + active workspace summary; sets `HttpOnly` session cookie |
| `POST` | `/api/auth/logout` | Session | `{}` | `200` Invalidates DB session & clears cookie |
| `POST` | `/api/auth/forgot-password` | Public | `{ email }` | `202` Always returns generic confirmation; dispatches reset email if account exists |
| `POST` | `/api/auth/reset-password` | Public | `{ token, newPassword }` | `200` Updates password hash & revokes old sessions |
| `GET` | `/api/auth/me` | Session | — | `200` Current user, workspace memberships, active workspace & entitlements |
| `POST` | `/api/onboarding` | Session | `{ studioName, defaultWatermarkText?, initialProjectTitle?, clientName? }` | `201` Creates workspace, owner membership, trial subscription, optional first project |

---

## 2. Workspace, Team Seats & RBAC

| Method | Path | Role | Request / Query | Response |
|--------|------|------|-----------------|----------|
| `GET` | `/api/workspace` | Any member | — | `200` Workspace profile, usage metrics (seats, projects, storage), subscription |
| `PATCH` | `/api/workspace` | `owner`, `admin` | `{ name?, defaultWatermarkText? }` | `200` Updated workspace (custom watermark gated by plan entitlement) |
| `GET` | `/api/workspace/members` | Any member | — | `200` Active members + pending invites |
| `POST` | `/api/workspace/invites` | `owner`, `admin` | `{ email, role: 'admin' \| 'member' }` | `201` Invite created (blocks `403` if seat quota reached) + invite email dispatched |
| `POST` | `/api/invites/accept` | Session | `{ token }` | `200` Consumes invite, adds `workspace_members` row |
| `PATCH` | `/api/workspace/members/[memberId]` | `owner` | `{ role }` | `200` Updates member role (cannot demote sole owner) |
| `DELETE` | `/api/workspace/members/[memberId]` | `owner`, `admin` | — | `200` Removes member (cannot remove owner unless owner transfers) |

---

## 3. Projects, Assets, Versions & Watermarked Previews

| Method | Path | Role / Auth | Request | Response |
|--------|------|-------------|---------|----------|
| `GET` | `/api/projects` | Workspace member | `?status=&search=` | `200` Scoped list of workspace projects with revision, asset/feedback counts, due date, active link & client open flags, and derived `nextAction` |
| `POST` | `/api/projects` | Workspace member | `{ title, clientName, clientEmail?, brief?, agreedDeliverables?, dueDate?, revisionLimit?, watermarkText?, releaseMode?, paymentRequired? }` | `201` Project created (`403` if active project quota or billing lock reached) |
| `GET` | `/api/projects/[projectId]` | Workspace member | — | `200` Project details, ordered assets + versions (`v1..vN`), annotations, magic links (with copyable active URL for authenticated studio members), revision rounds, activity `events`, and `nextAction` |
| `PATCH` | `/api/projects/[projectId]` | `owner`, `admin`, `member` | `{ title?, clientName?, clientEmail?, brief?, agreedDeliverables?, dueDate?, revisionLimit?, downloadsLocked?, releaseMode?, paymentRequired?, status? }` | `200` Updated project (e.g., granting extra revision round unlocks `revision_limit_reached`) |
| `POST` | `/api/projects/[projectId]/assets` | Workspace member | `multipart/form-data` (`file`, `assetId?` for new version `vN+1`, `title?`, `notifyClient?`) | `201` Stores private master, generates watermarked preview, creates `AssetVersion` with sequential `sortOrder` (`413` if storage quota exceeded; `400` if invalid MIME/size) |
| `PATCH` | `/api/projects/[projectId]/assets/reorder` | Workspace member | `{ assetIds: string[] }` | `200` Persists exact `sortOrder` across all project assets, logs `pages_reordered` event, broadcasts SSE (`400`/`409` on mismatch or locked/approved state) |
| `POST` | `/api/projects/[projectId]/payment` | `owner`, `admin` | `{ note? }` | `200` Records external payment (`paymentStatus = 'paid'`, `paymentRecordedAt`), logs `payment_recorded`, broadcasts SSE (`409` if payment not required) |
| `POST` | `/api/projects/[projectId]/release` | `owner`, `admin` | `{}` | `200` Releases approved originals (`releasedAt`), logs `files_released`, broadcasts SSE (`409` if not approved or payment still pending) |
| `GET` | `/api/assets/[versionId]/preview` | Session OR valid `reviewToken` query/header | `?token=` | `200` Streams watermarked preview bytes (`image/webp` or `video/mp4` with Range support) |
| `GET` | `/api/assets/[versionId]/download` | Session OR valid `reviewToken` query/header | `?token=` | `200` Streams unwatermarked high-res master ONLY if `project.status === 'approved'`, `!downloadsLocked`, payment satisfied (if required), and released (if manual); otherwise `403 DOWNLOAD_LOCKED` |

---

## 4. Client Magic Links, Annotations & Revision / Approval Flows

| Method | Path | Auth | Request | Response |
|--------|------|------|---------|----------|
| `POST` | `/api/projects/[projectId]/review-links` | Workspace member | `{ label?, expiresInDays? }` | `201` Returns newly generated signed magic link URL (raw token shown once) + link metadata |
| `PATCH` | `/api/projects/[projectId]/review-links/[linkId]` | `owner`, `admin`, `member` | `{ revoked?: boolean, downloadsLocked?: boolean }` | `200` Immediately revokes link or toggles download lock |
| `GET` | `/api/review/[token]` | Signed + DB-verified token | — | `200` Project proof view (agreed deliverables, ordered assets, watermarked preview URLs, versions, annotations, revision counter & history, approval/release/payment/unlock flags); marks `review_link_opened` on first/fresh client view |
| `POST` | `/api/review/[token]/annotations` | Valid review token | `{ assetVersionId, xPercent?, yPercent?, timestampMs?, authorName, authorEmail?, body }` | `201` Creates pinned annotation, broadcasts SSE event, triggers notification email |
| `POST` | `/api/review/[token]/annotations/[annotationId]/replies` | Valid review token | `{ authorName, body }` | `201` Adds reply, broadcasts SSE event |
| `POST` | `/api/projects/[projectId]/annotations` | Workspace member | `{ assetVersionId, xPercent?, yPercent?, timestampMs?, body }` | `201` Studio annotation |
| `PATCH` | `/api/projects/[projectId]/annotations/[annotationId]` | Workspace member | `{ status: 'open' \| 'resolved' }` | `200` Updates resolution status, broadcasts SSE event |
| `POST` | `/api/review/[token]/request-revisions` | Valid review token | `{ submittedByName, summaryNote? }` | `200` Atomically increments `revisionsUsed`, records `RevisionRound`, transitions status to `changes_requested` or `revision_limit_reached` (`409` if locked or already approved) |
| `POST` | `/api/review/[token]/approve` | Valid review token | `{ approvedByName, confirm: true, versionIds: string[] }` | `200` Atomically validates exact ordered latest `versionIds` (rejecting `409 STALE_REVIEW_SET` if pages were added, reordered, or revised), marks project `approved`, unlocks downloads if auto-release & payment satisfied, dispatches approval emails, broadcasts SSE event |

---

## 5. Subscription Billing & Notifications

| Method | Path | Auth | Request | Response |
|--------|------|------|---------|----------|
| `GET` | `/api/billing/subscription` | `owner`, `admin` | — | `200` Current plan tier, interval, status, usage vs. limits |
| `POST` | `/api/billing/checkout` | `owner` | `{ planTier: 'solo' \| 'studio', billingInterval: 'monthly' \| 'annual' }` | `200` `{ checkoutUrl }` (Stripe Checkout or local test checkout confirmation URL) |
| `POST` | `/api/billing/portal` | `owner` | `{}` | `200` `{ portalUrl }` (Stripe Billing Portal or local subscription management view) |
| `GET` | `/api/notifications` | Workspace member | `?projectId=` | `200` Recent `notification_events` audit entries for workspace |

## Phase 14

- GET /api/workspace/watermarks returns accessible presets, defaultId, label and permissions. POST accepts multipart preset JSON (optional id, name, settings) and an optional PNG logo. Set sample=true to render a base64 PNG overlay without saving. PATCH accepts { presetId, projectId? }. A null preset clears a selection. Mutations require an active Studio subscription and owner/admin role.
- GET /api/projects/[projectId] also returns watermarks, videoSeconds and pending previews. POST to its /assets route accepts uploadId for idempotence or retry with a failed version UUID instead of a file. DELETE /assets?discard=UUID removes an unpublished failed latest version. Stored failures return PREVIEW_FAILED. GET /api/assets/[versionId]/preview accepts a single byte range and checks session or link authorization for every request.
- Video comments require integer timestampMs in [0,durationMs] on the specified assetVersionId. Approval requires the ordered versionIds array. A stale set returns 409.
