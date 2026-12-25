# Real-Time & Webhook Contracts: Proof Portal

**Feature**: `001-client-proofing-portal` | **Date**: 2026-12-15

---

## 1. Real-Time Server-Sent Events (SSE) Contract

### Endpoints
- **Studio Project Stream**: `GET /api/realtime/projects/[projectId]` (requires authenticated studio session scoped to `project.workspaceId`)
- **Client Review Room Stream**: `GET /api/realtime/review/[token]` (requires valid, non-revoked, non-expired `reviewToken` scoped to `projectId`)

### Event Envelope
Every SSE message uses standard `event: <type>\ndata: <json>\n\n` framing plus periodic `: heartbeat\n\n` comments every 10 seconds.

### Phase 18 live protocol

The versioned stream opens with `self` containing the server display name. Durable event types on this stream carry just `projectId` for invalidation, except for `link.revoked`, which also carries the relevant link ID. The detailed payloads below apply to the original project stream on the publishing worker.

- Append `?version=<uuid>&tab=<uuid>&browser=<uuid>` to either stream for multiplayer. A plain GET continues to receive project events. The optional browser nonce groups tabs. These UUIDs confer no authorization.
- POST to the same versioned URL with JSON matching `src/domain/validation/live.ts`. Send tab, increasing seq, name, status, typing boolean, cursor, preview and view. View carries page, milliseconds, playing, zoom, rotation, relative pan, PDF flow and spread. Preview is null, a normalized pin or existing markup geometry. Draft text is never transmitted. Success returns 204.
- SSE `live` includes server-derived id, participant, version, projectId, studio and display name. Clients retain the newest sequence per tab. Render only the current page and video times less than 350 ms apart. Follow reads viewport data across pages on that version. Studio-only invalidations use `studio.updated`. Cross-instance public writes can arrive as `project.updated`. Reload the authorized projection.
- Client publishes at most ten updates per second plus lifecycle signals. Server limits packets to 24 KiB, 16 per tab per second, 100 per principal/IP per second and 300 per IP per second per worker. GET limit is 60 joins per IP per minute. Invalid input returns 400, unauthorized or locked returns 401, forbidden returns 403, missing or out-of-scope version returns 404 and throttling returns 429.

| Event Name | Payload Shape | Trigger |
|------------|---------------|---------|
| `annotation.created` | `{ projectId, assetVersionId, annotation }` | New pin comment posted by studio or client |
| `annotation.replied` | `{ projectId, annotationId, reply }` | Reply added to an annotation thread |
| `annotation.updated` | `{ projectId, annotationId, status }` | Annotation resolved or reopened |
| `version.published` | `{ projectId, assetId, version }` | New `v1`/`v2`/`v3` asset version ready |
| `pages.reordered` | `{ projectId, assetIds }` | Studio reordered pages |
| `revision.requested` | `{ projectId, status, revisionsUsed, revisionLimit, round }` | Client submitted a revision round |
| `project.updated` | `{ projectId }` | Project brief, settings, payment, or release updated |
| `project.approved` | `{ projectId, status: 'approved', approvedAt, approvedByName }` | Client completed Approve & Unlock |
| `link.revoked` | `{ projectId, reviewLinkId }` | Studio revoked link or locked downloads |

Client rooms immediately refresh locked/unlocked UI state on `project.approved` and display a revoked banner on `link.revoked`.

---

## 2. Billing Webhook Contract

### Endpoint
- `POST /api/webhooks/stripe` (raw request body read intact for signature verification; no session cookie required).

### Security & Idempotency Rules
1. Verify `stripe-signature` header via `stripe.webhooks.constructEvent(rawBody, signature, STRIPE_WEBHOOK_SECRET)` (or signed HMAC test header in local simulator mode when explicitly enabled in non-production). Reject invalid signatures with `400`.
2. Insert `providerEventId` into `billing_webhook_events` (`UNIQUE`). If duplicate key conflict occurs, immediately return `200 { received: true, deduplicated: true }` without mutating subscription state.
3. Process within a DB transaction:
   - `checkout.session.completed`: Resolve `workspaceId` from metadata, upsert `subscriptions` to `active`, store `providerCustomerId`, `providerSubscriptionId`, `planTier`, `billingInterval`, `currentPeriodEnd`.
   - `invoice.paid`: Set status `active`, clear `graceEndsAt`, update `currentPeriodEnd`.
   - `invoice.payment_failed`: Transition status to `past_due`, set `graceEndsAt = now + 7 days` if unset.
   - `customer.subscription.updated`: Sync `planTier`, `billingInterval`, `status`, `cancelAtPeriodEnd`, `currentPeriodEnd`.
   - `customer.subscription.deleted`: Transition status to `canceled`.
4. Never log raw webhook secrets or full customer payment payloads; log `{ providerEventId, eventType, workspaceId, result }`.

---

## 3. Transactional Email Event Contract

All outgoing notifications pass through `EmailAdapter.send(message)` and record an immutable row in `notification_events`:

| `eventType` | Recipients | Required Content | Failure Behavior |
|-------------|------------|------------------|------------------|
| `comment_added` | Studio project members (or client if studio replied & email known) | Project title, version label (`vN`), author name, comment excerpt, direct link | Log sanitized error, mark `status = 'failed'`, never fail caller mutation |
| `revision_requested` | Studio workspace owner/admin/members | Project title, `revisionsUsed / revisionLimit`, client summary note, direct project URL | Same resilient non-blocking behavior |
| `version_published` | Project `clientEmail` (when configured) | Project title, new version (`v2`, `v3`), revision counter, client magic link | Same resilient non-blocking behavior |
| `project_approved` | Studio team + `clientEmail` (if set) | Project title, approved version, timestamp, unlocked download link (for client) | Same resilient non-blocking behavior |
| `workspace_invite` | Invited collaborator email | Studio name, assigned role, inviter name, signed invite acceptance URL | Surfaces actionable error if invite email fails during explicit invite action, or logs retry state |
