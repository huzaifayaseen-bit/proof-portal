# Feature Specification: Client Proofing & Revision Portal SaaS

**Feature Branch**: `001-client-proofing-portal`

**Created**: 2026-12-15

**Status**: Draft

## Phase 18 — Multiplayer Collaborative Review Studio

As a studio member or authorized guest I can see who is reviewing my version, point out a detail, draw together, mention a reviewer and follow their view without losing my own ability to navigate.

- Joining a proof requires the same tenant membership or live, unlocked review link as opening the proof. Revocation, expiry and changed passphrases end access. Browser sessions never receive Supabase secrets.
- Cursors use normalized coordinates in the watermarked artwork. Only matching pages and video positions display each other's marks. Presence and follow controls span the version so a follower can change pages.
- A reviewer can preview pins, rectangles, arrows and freehand paths before submitting a comment. Only completed feedback is stored. Internal comments, replies and internal typing stay out of guest rooms.
- Concurrent submissions survive in the authoritative thread list. A retry of the same draft does not allocate another pin. Disconnected sessions reconcile on return.
- A keyboard-accessible roster shows presence and allows follow or immediate exit. Reduced motion removes cursor interpolation. Existing approvals, billing and payment-gated delivery continue through their existing routes.
- Acceptance requires three independent browser sessions and a separate hosted relay check before production sign-off. See [verification](phase-18-verification.md).

**Input**: User description: "Build a complete, end-to-end Client Proofing & Revision Portal SaaS with: (1) A high-converting landing page with an interactive no-login demo and pricing tiers (Solo $19/mo, Studio $49/mo, plus annual plans), (2) Studio authentication, onboarding, and multi-project workspace dashboard with team seats, (3) Asset upload pipeline supporting images and videos with automatic watermarked previews, versioning (v1, v2, v3), and side-by-side comparison, (4) No-login client magic links with pin-to-comment annotations on image coordinates and video timestamps, (5) Automatic revision-round tracker per project (e.g., 2 of 3 revisions used) with clear lock/status states, (6) Approve & Unlock workflow that releases unwatermarked high-res downloads upon client approval, (7) Transactional email notifications for new comments, new versions, and approvals, and (8) Full subscription billing, plan limits enforcement, and webhook sync."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Conversion Landing Page & Interactive Demo (Priority: P1)

Prospective creative studio owners and freelancers visit the public marketing landing page to understand the product value, inspect monthly and annual pricing tiers (Solo at $19/month and Studio at $49/month, plus discounted annual equivalents), and experience the core proofing workflow immediately through an embedded, no-login interactive demo before signing up.

**Why this priority**: Acquisition and conversion depend on visitors immediately grasping the studio-to-client proofing value and testing the review experience with zero friction.

**Independent Test**: Can be fully tested by visiting the public landing page as an unauthenticated visitor, toggling monthly/annual pricing, interacting with the sample proofing demo (dropping a pin comment, switching versions, toggling comparison, viewing the revision-round counter), and clicking through to start signup with the chosen plan preselected.

**Acceptance Scenarios**:

1. **Given** an unauthenticated visitor lands on the homepage, **When** they scroll through the product showcase and pricing section, **Then** they see clear Solo ($19/month) and Studio ($49/month) tiers, can toggle between monthly and annual billing to view annual savings, and can initiate signup with their selected tier.
2. **Given** an unauthenticated visitor opens the interactive demo on the landing page, **When** they click on the sample visual proof to place a pin comment, compare sample versions, or preview the revision-round tracker, **Then** the demo responds immediately with realistic feedback without requiring an account, touching live studio data, or incurring external AI service usage.
3. **Given** a visitor views the landing page and interactive demo on a mobile device, **When** they navigate sections and interact with demo controls, **Then** all layouts, typography, pricing toggles, and demo controls remain readable, touch-friendly, and free of horizontal overflow.

---

### User Story 2 - Studio Authentication, Onboarding & Multi-Project Workspace (Priority: P2)

Creative professionals create an account, sign in securely, complete a guided studio workspace onboarding flow, manage multiple client projects from a centralized dashboard, and invite team members into workspace seats with appropriate roles.

**Why this priority**: Every studio workflow—uploading assets, inviting clients, tracking revisions, and billing—requires an isolated, authenticated multi-tenant workspace.

**Independent Test**: Can be fully tested by registering a new user, completing studio onboarding, creating two distinct projects, inviting a team member to a seat, verifying role permissions across members, and confirming that a second studio workspace cannot see or access the first studio's projects.

**Acceptance Scenarios**:

1. **Given** a new visitor completes registration, **When** they finish the onboarding wizard by entering their studio name, default watermark label, and first project setup, **Then** an isolated studio workspace is created with the user assigned as workspace owner and redirected to their workspace dashboard.
2. **Given** an authenticated workspace owner or admin, **When** they invite a collaborator by email and assign a workspace role (such as Admin or Member), **Then** the invitee receives an invitation, joins the workspace upon acceptance, and occupies an active team seat within plan limits.
3. **Given** an authenticated studio member opens the workspace dashboard, **When** they view, filter, or create projects, **Then** each project displays its current status, revision usage summary, latest asset version, and client review link status, strictly isolated from all other studio workspaces.
4. **Given** an authenticated member with a restricted role attempts a restricted action (such as managing billing or deleting the workspace), **When** the action is submitted, **Then** the system blocks the action and displays a clear permission explanation.

---

### User Story 3 - Asset Upload, Watermarked Previews, Versioning & Side-by-Side Comparison (Priority: P3)

Studio team members upload image and video deliverables into a project, automatically receive watermarked preview renditions while unwatermarked high-resolution originals stay locked in private storage, publish sequential asset versions (`v1`, `v2`, `v3`), and inspect versions side-by-side.

**Why this priority**: Protecting unpaid studio intellectual property via watermarked previews while organizing iterative deliverables (`v1`, `v2`, `v3`) is the core product differentiator.

**Independent Test**: Can be fully tested by uploading an image and a video to a project, verifying watermarked preview generation, uploading `v2` and `v3` of an asset, comparing `v1` vs `v2` side-by-side, and confirming the original unwatermarked high-resolution file cannot be downloaded prior to approval.

**Acceptance Scenarios**:

1. **Given** a studio member opens a project and uploads supported image or video files, **When** upload processing completes, **Then** the system stores the original high-resolution asset securely in private storage and generates a watermarked preview rendition for review.
2. **Given** an asset already has `v1`, **When** a studio member uploads a new iteration of that deliverable, **Then** the system assigns the next sequential version (`v2`, `v3`, etc.), preserves prior versions in history, and updates the active proof version.
3. **Given** an asset has at least two versions (`v1` and `v2`), **When** a studio member or client opens comparison mode, **Then** both versions render side-by-side (or via synchronized comparison slider/playback) with clear version labels so visual changes are immediately apparent.
4. **Given** an upload fails validation (unsupported format, oversized file, or interrupted transfer), **When** the error occurs, **Then** the user sees a specific, actionable recovery message and no partial or corrupted version entry is published.

---

### User Story 4 - No-Login Client Magic Links & Pin-to-Comment Annotations (Priority: P4)

Studios generate and share mobile-responsive client magic links for a project. Clients open the link directly—with zero registration or password—to review watermarked previews, click or tap exact image coordinates or video timestamps to leave pinned annotations, reply to threads, and observe real-time comment updates.

**Why this priority**: Eliminating client login friction while delivering precise coordinate and timestamp feedback drives rapid client adoption and fewer miscommunications.

**Independent Test**: Can be fully tested by generating a magic link for a project, opening it in a fresh unauthenticated browser session (desktop and mobile viewports), clicking an image coordinate to leave a pin comment, scrubbing a video to a timestamp to leave a timestamped comment, and observing updates appear in real time in the studio view.

**Acceptance Scenarios**:

1. **Given** a project has at least one published proof version, **When** a studio member generates or copies a client magic link and an unauthenticated client opens it, **Then** the client enters a mobile-responsive review room displaying only that project's watermarked previews, revision status, and allowed actions—never unwatermarked masters or other studio projects.
2. **Given** a client views an image proof via a valid magic link, **When** they click or tap a point on the image and enter their name (if first comment) and feedback, **Then** a numbered pin annotation is saved at normalized `(x, y)` coordinates on that specific version and remains aligned across screen sizes.
3. **Given** a client views a video proof via a valid magic link, **When** they pause or scrub to a specific playback timestamp and submit feedback, **Then** the annotation records the exact video timestamp (and optional frame coordinate), and clicking the comment jumps playback directly to that moment.
4. **Given** a studio member and client have the same project open simultaneously, **When** either party posts a comment, reply, or status update, **Then** the update synchronizes in real time without requiring a manual page refresh.
5. **Given** a client opens an expired, revoked, or tampered magic link, **When** the review page loads, **Then** access is denied immediately with a clear, non-technical notice instructing the client to request a fresh link from the studio.

---

### User Story 5 - Automatic Revision-Round Tracker & Project Lock States (Priority: P5)

Each project enforces a configured revision-round allowance (for example, `2 of 3 revisions used`). The system automatically tracks revision rounds as feedback is submitted and new versions are delivered, clearly displays current project status, and enforces lock states when the allowance is exhausted.

**Why this priority**: Preventing endless unbilled scope creep ("scope drift") is a top business pain point for creative freelancers and studios.

**Independent Test**: Can be fully tested on a project configured with 2 included revisions by submitting revision requests through round 1 and round 2, verifying the counter advances (`1 of 2`, `2 of 2`), verifying that further client revision requests lock once the limit is reached, and verifying the studio can either grant an extra round or receive final approval.

**Acceptance Scenarios**:

1. **Given** a studio configures a project with a maximum revision limit (e.g., 3 rounds), **When** the project enters review, **Then** both the studio dashboard and client review room clearly display the revision counter (e.g., `0 of 3 revisions used`) and current project status.
2. **Given** a client submits a "Request Changes" revision round with pinned feedback on the active version, **When** the submission is confirmed, **Then** the revision counter increments by one (e.g., `1 of 3 revisions used`), the project status transitions to `Changes Requested`, and further comment-only clarifications remain clearly distinguished from starting a new round.
3. **Given** a project has reached its maximum revision allowance (e.g., `3 of 3 revisions used`) and the latest version is under review, **When** the client views the review room, **Then** the "Request Changes" action is locked with a clear message explaining that all included revisions are used, leaving "Approve & Unlock" available (or prompting the client to contact the studio for additional rounds).
4. **Given** a project is in the revision-limit-locked state, **When** an authorized studio member explicitly grants an additional revision round (e.g., increasing the cap from 3 to 4), **Then** the lock lifts immediately and the client can submit feedback for the newly granted round.

---

### User Story 6 - Approve & Unlock High-Resolution Downloads (Priority: P6)

When the client is satisfied with a proof version, they complete the "Approve & Unlock" action from their magic link. Approval transitions the project to an immutable `Approved` state and unlocks unwatermarked high-resolution master downloads exclusively after server-verified approval.

**Why this priority**: Tying final asset delivery directly to formal client approval closes the proofing loop and ensures unwatermarked masters are never released prematurely.

**Independent Test**: Can be fully tested by attempting to download an unwatermarked asset before approval (denied), triggering "Approve & Unlock" as the client with confirmation, verifying project status changes to `Approved`, and downloading the unwatermarked original file via the newly unlocked download link.

**Acceptance Scenarios**:

1. **Given** a project is in review and not yet approved, **When** any client or unauthorized actor attempts to access the unwatermarked high-resolution master asset, **Then** the system strictly blocks access and serves only watermarked previews.
2. **Given** a client clicks "Approve & Unlock" in the review room and confirms final approval, **When** the approval is recorded, **Then** the project and approved version enter a locked `Approved` state (preventing further revision requests), and the unwatermarked high-resolution download action unlocks for the approved deliverables.
3. **Given** a project is `Approved` and unlocked, **When** the client clicks download on an approved deliverable, **Then** the system verifies approval status and token validity before issuing a time-limited download for the original unwatermarked high-resolution file.
4. **Given** a studio needs to lock downloads again (for instance, revoking a compromised magic link or toggling manual download lock prior to final invoice settlement), **When** an authorized studio member revokes the link or locks downloads, **Then** subsequent unwatermarked download attempts are immediately denied.

---

### User Story 7 - Transactional Email Notifications (Priority: P7)

The system automatically dispatches reliable, cleanly formatted transactional emails for key proofing events—new client comments or revision requests, newly uploaded versions (`v2`, `v3`), and final proof approvals—so neither studios nor clients miss time-sensitive updates.

**Why this priority**: Asynchronous creative reviews rely on prompt notifications to keep turnaround times short without forcing users to poll the dashboard.

**Independent Test**: Can be fully tested by triggering a client comment, publishing a new asset version, and completing a proof approval while inspecting dispatched email records/deliveries to confirm accurate recipients, content, direct links, and clean handling if an email provider error occurs.

**Acceptance Scenarios**:

1. **Given** a client posts new pinned comments or submits a revision request via a magic link, **When** the event is saved, **Then** relevant studio project members receive a transactional email summarizing the project, version, comment excerpt/count, and a direct link to the project.
2. **Given** a studio member publishes a new asset version (`v2`, `v3`, etc.) and notifies the client, **When** the version goes live, **Then** designated client recipient(s) receive a transactional email containing the updated version info, current revision-round count, and their magic review link.
3. **Given** a client completes "Approve & Unlock", **When** approval is recorded, **Then** the studio team receives an approval confirmation email and the client receives a confirmation email with their unlocked download link.
4. **Given** a transactional email delivery temporarily fails, **When** the dispatch fails, **Then** the core user action (saving comment, publishing version, or recording approval) still succeeds cleanly, the failure is logged without exposing sensitive tokens, and retry logic handles transient outages.

---

### User Story 8 - Subscription Billing, Plan Limits Enforcement & Webhook Sync (Priority: P8)

Studio workspace owners select and manage paid subscriptions (Solo $19/month, Studio $49/month, or annual equivalents), stay governed by server-enforced plan entitlements (team seats, active projects, storage capacity, branding options), and have subscription lifecycle transitions automatically synchronized from payment-provider events.

**Why this priority**: Sustainable SaaS monetization requires accurate entitlement gating and hands-free synchronization of upgrades, renewals, failed payments, and cancellations.

**Independent Test**: Can be fully tested by starting checkout for Solo or Studio (monthly or annual), simulating payment-provider subscription events (checkout completed, invoice paid, payment failed, subscription updated, subscription canceled), verifying workspace entitlements update automatically, and verifying actions exceeding plan limits are blocked with clear upgrade prompts.

**Acceptance Scenarios**:

1. **Given** a workspace owner visits billing settings, **When** they choose Solo ($19/month), Studio ($49/month), or an annual billing cycle and complete checkout, **Then** their workspace plan activates automatically upon payment confirmation and unlocks the corresponding entitlements.
2. **Given** a workspace is on the Solo plan (e.g., 1 team seat) and tries to invite an additional team member or exceed active project or storage quotas, **When** the action is requested, **Then** the system blocks the action server-side and presents a clear upgrade prompt to the Studio plan.
3. **Given** a workspace owner upgrades, downgrades, or cancels via the billing portal, **When** the payment provider sends signed billing lifecycle events, **Then** the system verifies authenticity, processes duplicate events idempotently, and updates workspace status (`Active`, `Past Due / Grace`, `Canceled / Locked`) accordingly.
4. **Given** a workspace enters a `Past Due` or `Canceled` subscription state beyond any grace window, **When** studio members attempt to create new projects, upload assets, or issue new magic links, **Then** write/publishing actions are blocked with a billing recovery banner while existing approved assets and billing settings remain accessible to resolve payment.

---

### User Story 9 - Studio Workspace & Client Proofing Workflow (Priority: P9)

Studios run complete multi-page creative commissions (such as a six-page comic scene) from a structured workspace: an actionable studio dashboard showing client, due date, status, and next action; a three-section project workspace (`Overview`, `Proofs`, `Delivery`) with editable brief and agreed deliverables; ordered multi-page uploads with per-file progress, retries, accessible page reordering, and per-page versioning; a redesigned no-login client review room optimized for desktop and mobile multi-page sets; batch revision rounds across pinned pages; server-verified exact-set approval; optional studio-controlled release and external payment gating; and an actionable activity feed distinguishing review link creation from client access.

**Why this priority**: Real commissions involve multi-page ordered sets, clear studio next actions, resilient batch uploads, and controlled release/payment handoff.

**Independent Test**: Run a six-page commission with two included revision rounds across desktop and mobile: upload and reorder pages, share one link, pin page 3 and submit one revision batch, upload page 3 `v2` while other pages remain on `v1`, verify stale approval rejection if the set changed, approve the latest set, record payment/release when enabled, and download approved originals.

**Acceptance Scenarios**:

1. **Given** a studio member views the dashboard, **When** projects are in different lifecycle states, **Then** each row displays client name, due date (when set), status badge, and a state-derived next action (`Upload Drafts`, `Share Review Link`, `Review Feedback`, `Record Payment`, `Release Files`, etc.) matching the project detail header.
2. **Given** a studio opens a project workspace, **When** they upload multiple image pages, **Then** per-file progress is shown, failed files can be retried without duplicating successful uploads, pages can be reordered persistently via accessible controls, and a new version can be uploaded directly from a page's controls.
3. **Given** an unauthenticated client opens a review link for an ordered multi-page project, **When** they review on desktop or mobile, **Then** desktop shows ordered page navigation, the selected proof, and feedback together, while mobile shows a thumbnail strip, large preview, and comments drawer; the client sees the agreed scope, places version-scoped pins, and submits one revision round for the entire pinned batch.
4. **Given** the client clicks `Approve & Unlock` (or `Approve proofs` when downloads remain locked until release or payment), **When** a page was added, reordered, or revised since the client loaded the review room, **Then** the server rejects the stale approval with `409 STALE_REVIEW_SET` and prompts the client to refresh and confirm the current ordered set.
5. **Given** a project is configured with manual release mode and/or payment-before-release, **When** the client approves, **Then** the UI displays the current locked delivery state (`Awaiting studio release` or `Awaiting payment confirmation`) and originals remain protected server-side until an authorized studio user records external payment (if required) and triggers release (if manual), transitioning delivery status to `Ready to download` while honoring link revocation and download locks.

### Edge Cases

- **Concurrent Revision & Approval Submission**: What happens if a client clicks "Approve & Unlock" at the exact moment a studio member uploads a new version or revokes the magic link? The system validates current version/link state atomically and returns a clear conflict notice rather than unlocking stale or revoked assets.
- **Large Video Upload Interruption**: What happens when a client or studio user loses connectivity mid-upload of a large video file? Incomplete uploads never create half-populated asset versions and display a clear retry option.
- **Coordinate Precision Across Viewports**: How do pinned image annotations behave when a desktop studio user reviews a 4K image uploaded on desktop and a client views it on a 375px-wide mobile screen? Coordinates are stored as normalized percentages (`0..1`) relative to the media dimensions so pins render accurately at every viewport size.
- **Duplicate Webhook Delivery**: What happens if the payment provider delivers the same subscription renewal or cancellation event multiple times or out of order? Idempotent event deduplication and timestamp/sequence checks ensure workspace entitlements never regress or apply twice.
- **Client Email Unknown on Magic Link**: What happens if a studio shares a generic magic link without pre-assigning a client email? The client can still review and comment by entering a display name (and optional email for updates), while project-level client notification recipients receive summaries.
- **Storage Quota Near Limit During Multi-File Upload**: What happens if a studio uploads a batch of files that collectively exceed remaining plan storage? The system validates remaining quota before committing files and informs the user which files exceed capacity rather than silently truncating assets.
- **Revoked or Expired Link During Active Review Tab**: What happens if a client leaves a review tab open after the studio revokes the magic link and then tries to comment or download? Every mutation and download checks live token validity server-side and immediately presents a link-expired notice.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST provide a public, conversion-focused marketing landing page presenting Solo ($19/month), Studio ($49/month), and discounted annual pricing tiers with a monthly/annual toggle.
- **FR-002**: System MUST include an embedded, no-login interactive proofing demo on the landing page allowing visitors to inspect sample media, place sample pin comments, compare sample versions, and observe revision tracking without creating an account or accessing live tenant data.
- **FR-003**: System MUST support studio user registration, sign-in, sign-out, password reset, and a guided workspace onboarding flow creating an isolated studio workspace.
- **FR-004**: System MUST enforce strict multi-tenant workspace isolation so authenticated users and client tokens can only view or modify data belonging to their authorized workspace or scoped project.
- **FR-005**: System MUST support studio team seats and role-based access control (Workspace Owner, Admin, Member) enforced server-side across all project, asset, team, and billing actions.
- **FR-006**: System MUST allow studio members to create and manage multiple projects per workspace, each with configurable client name, revision-round limit, watermark settings, and download-lock preferences.
- **FR-007**: System MUST accept supported image and video uploads, store original high-resolution files privately, and automatically generate watermarked preview renditions without invoking paid or external AI inference services.
- **FR-008**: System MUST support sequential asset versioning (`v1`, `v2`, `v3`, etc.), retain version history, and provide a side-by-side (or synchronized) visual comparison view between versions.
- **FR-009**: System MUST generate cryptographically signed, project-scoped, expirable, and revocable client magic links enabling mobile-responsive, zero-login client review rooms.
- **FR-010**: System MUST verify magic-link token authenticity, expiration, and revocation status on every review page load, comment submission, approval action, and download request.
- **FR-011**: System MUST allow clients and studio members to create, reply to, and resolve pinned annotations tied to normalized image coordinates `(x, y)` and video playback timestamps.
- **FR-012**: System MUST synchronize new comments, replies, version publishes, revision-count changes, and approval states in real time across open studio and client sessions.
- **FR-013**: System MUST automatically track revision rounds per project (displaying `X of Y revisions used`), transition project status cleanly (`Draft`, `In Review`, `Changes Requested`, `Revision Limit Reached`, `Approved`), and lock further client revision submissions once the configured limit is reached unless the studio grants additional rounds.
- **FR-014**: System MUST enforce strict server-side separation between watermarked previews and unwatermarked high-resolution originals, blocking all unwatermarked high-resolution access prior to verified approval (and respecting studio download-lock overrides).
- **FR-015**: System MUST provide an "Approve & Unlock" client action (labeled "Approve proofs" when configured studio release, payment gating, or download locks leave originals locked after approval) that records immutable approval metadata (timestamp, version, reviewer identifier), locks the proof against further revisions, displays the resulting delivery state (`Ready to download` once available or the remaining lock reason), and unlocks short-lived signed downloads once authorized.
- **FR-016**: System MUST dispatch transactional email notifications for new client comments/revision requests, newly published asset versions, and proof approvals, without failing primary user flows if email delivery errors occur.
- **FR-017**: System MUST integrate automated subscription billing for Solo ($19/month), Studio ($49/month), and annual plans, enforcing server-side plan limits (team seats, active projects, storage capacity, custom branding/watermark controls).
- **FR-018**: System MUST consume signed payment-provider lifecycle notifications idempotently to keep workspace subscription state (`Trialing`, `Active`, `Past Due`, `Canceled`) and entitlements synchronized automatically.
- **FR-019**: System MUST handle errors across all user flows cleanly, returning actionable user-facing messages and structured diagnostic logs free of sensitive tokens, credentials, or raw stack traces.
- **FR-020**: System MUST support ordered multi-page deliverables (`assets.sortOrder`), accessible page reordering, multi-file upload queues with per-file progress and idempotent retry of failed items, and per-page new version uploads.
- **FR-021**: System MUST validate the exact ordered set of asset version IDs during client approval (`STALE_REVIEW_SET` conflict on added, reordered, or revised pages) and enforce configured approval, studio release (`auto` vs `manual`), and external payment requirements server-side before authorizing master downloads.
- **FR-022**: System MUST track and display project activity events (including distinguishing review-link creation from client opening) and derive dashboard and project-header next actions from a shared workflow state helper.

### Key Entities

- **Workspace (Studio)**: Multi-tenant organization unit owning projects, team seats, watermark defaults, subscription status, and plan entitlements.
- **User & Workspace Membership**: Authenticated studio account linked to one or more workspaces with an assigned RBAC role (`Owner`, `Admin`, `Member`).
- **Subscription & Plan Entitlement**: Billing record linking a workspace to its active tier (`Solo` or `Studio`), billing interval (`Monthly` or `Annual`), payment status, and enforced quotas (seats, active projects, storage).
- **Project**: Client-facing deliverable container within a workspace holding assets, revision-round limit and count used, current lifecycle status, approval state, and magic review links.
- **Asset & Asset Version**: Logical deliverable (image or video) within a project containing ordered versions (`v1`, `v2`, `v3`), each linking a private high-resolution original and a watermarked preview rendition.
- **Review Link (Magic Link)**: Signed, scoped, expirable, and revocable access token granting no-login client review access (and post-approval download access) to a specific project.
- **Annotation & Comment Thread**: Pinned feedback item anchored to an asset version's normalized `(x, y)` coordinates and/or video timestamp, including author display identity, thread replies, resolution state, and optional association with a revision round.
- **Revision Round**: Tracked iteration cycle incrementing the project's revision counter when a client submits requested changes against a proof version.
- **Notification Event**: Auditable record of transactional email triggers (comment, new version, approval) and delivery outcomes.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Unauthenticated visitors can load the marketing landing page, explore pricing, and interact with the no-login proofing demo in under 2 seconds on standard broadband connections, with zero paid external AI service usage.
- **SC-002**: New studio owners can complete signup, workspace onboarding, first project creation, and asset upload in under 5 minutes.
- **SC-003**: Clients opening a valid magic link on desktop or mobile can view watermarked previews and submit their first pinned coordinate or video-timestamp comment in under 60 seconds with zero account creation.
- **SC-004**: 100% of pre-approval asset requests return only watermarked previews, and 0% of unauthenticated or unauthorized requests can retrieve unwatermarked high-resolution originals.
- **SC-005**: Real-time comments, version updates, and approval status changes propagate to connected studio and client review sessions within 3 seconds without manual page reload.
- **SC-006**: Revision-round counters and lock states accurately enforce configured round limits across 100% of tested submission flows, preventing extra client revision requests once the limit is reached.
- **SC-007**: Transactional emails for new comments, new versions, and approvals are queued and dispatched within 30 seconds of the triggering event, with 0 primary workflow failures caused by email delivery errors.
- **SC-008**: Subscription checkout, plan-limit enforcement, and payment-provider lifecycle updates synchronize workspace entitlements within 10 seconds of event receipt with 100% idempotency on duplicate events.

## Assumptions

- **Annual Pricing Structure**: Annual Solo and Studio plans offer a standard ~20% annual discount (equivalent to 2 months free: Solo at $180/year [$15/mo equivalent] and Studio at $468/year [$39/mo equivalent]), configurable in billing configuration.
- **Default Plan Entitlements**: Unless customized during implementation, Solo ($19/mo) includes 1 team seat, up to 5 active projects, and 15 GB storage with standard platform watermarking; Studio ($49/mo) includes up to 5 team seats, unlimited active projects, 150 GB storage, and custom studio watermark/branding options.
- **Onboarding & Trial Access**: Newly registered workspaces receive either a time-limited trial (e.g., 14 days) or guided free preview state to upload a test project before subscribing, after which paid plan limits govern ongoing publishing.
- **Supported Media Formats**: Standard web-ready image formats (PNG, JPEG, WebP) and short H.264 MP4 video (optional AAC audio) are supported for preview watermarking and browser playback, with clear maximum file-size limits per upload.
- **Zero Runtime AI**: Watermarking, video/image preview generation, side-by-side comparison, pin anchoring, revision counting, and interactive demo flows operate entirely deterministically without external generative AI or inference services.
- **Email & Billing Providers**: Standard transactional email and subscription payment providers with signed webhook notifications are available via environment configuration in production and deterministic test doubles in automated verification.

## Phase 14 — Mixed commissions

- **FR-023**. Review images and short H.264 MP4 cuts under the same revocable link. Default video limits are 250 MiB, 8,294,400 pixels and 120 seconds. Show the configured duration before selection. MOV, WebM, PDF and a hosted launch are outside verified scope.
- **FR-024**. Capture time when adding a comment. Reject milliseconds outside the stored duration. Feedback opens the referenced cut, waits for metadata and seeks, even from another version. Compare cuts using the current cut as playback leader.
- **FR-025**. Studio owners and admins on the Studio plan can save named text or logo presets, choose a default and select a project override. Image and video previews use a frozen per-version configuration. Previously generated files stay available.
- **FR-026**. Retry stored media without allocating another version or charging quota twice. Keep pending proofs out of client playback. Approval always requires exact ordered ready IDs. Existing release, payment, token and download checks remain in force.

## Phase 15 — Product design system

The [design system](../../design-system.md) defines the presentation for marketing, account setup, studio projects, client review and settings. The studio and guest use a dark proof stage and the same page, version and feedback controls. The studio navigation and feedback panels become drawers on phone layouts. The project summary uses the existing workspace project list. Approval, payment and release continue to display their own states.

Phase 15 regression results and before/after captures are indexed in the [task checklist](tasks.md#phase-15--product-design-system).
