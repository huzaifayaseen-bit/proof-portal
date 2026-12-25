# Proof Portal — Product Design System & Frontend Implementation Specification

**Target:** Phase 15 — UI visual modernization of the existing Client Proofing & Revision Portal SaaS  
**Baseline:** `tasks.md`, completed T001–T095 (Phases 1–14, including the 2026-12-16 video and watermark verification)  
**Stack:** Next.js App Router, React, strict TypeScript, Tailwind CSS v4, lucide-react  
**Visual reference:** [Atrium Agent — AI Executive Office](https://www.behance.net/gallery/258997273/Atrium-Agent-AI-Executive-Office-SaaS-Dashboard), Nexux Lab  
**Status:** Implementation specification. Repository-specific names and behaviors are drawn from the completed task list. Proposed visual measurements, styling and layouts are design decisions. The current running application and codebase have not been inspected for this revision.

## 0. Instructions for the coding agent

Implement this document in the **existing Proof Portal repository**. The objective is a cohesive, premium visual system for a creative proofing product, inspired by Atrium's restrained palette, soft panels, editorial typography, and focused interaction hierarchy. Preserve Proof Portal's own identity, distinctive artwork-centered workspace, navigation, and application logic. Do not recreate the reference's logo, proprietary screen compositions, graphics, copy or AI workflows.

Before editing:

1. Read the repository's `AGENTS.md`, `.specify/memory/constitution.md`, existing `specs/001-client-proofing-portal/` documents and `tasks.md`. Inspect the live app and actual component props, routes, CSS variables, layout groups and existing tests.
2. Locate the current shared primitives in `src/components/ui/`, styles in `src/app/globals.css` and `src/app/portal.css`, and font setup in `src/app/layout.tsx`. Confirm whether additional style files exist. Map current selectors and variables to the semantic roles below.
3. Create a baseline record using actual screenshots of project list, project workspace, review room, marketing, settings and error states. Use isolated local data and offline billing. Protect signed links and client data in screenshots.
4. Adapt the UI in place, preserve API interfaces, keep component handlers and accessible names compatible with functional tests, and run relevant checks after each slice.
5. Append the proposed Phase 15 tasks in §9 to the existing task checklist after checking the next available task IDs. Keep T001–T095 completed. Mark new tasks complete only with implementation and verification evidence.

### 0.1 Functional invariants

| Area | Preserve without change in behavior |
|---|---|
| Product scope | Existing zero-AI, creative client proofing product. Preserve supported features and real copy. Do not add voice, AI assistants, fabricated analytics, unsupported media types or unrelated modules. PDF and hosted deployment remain deferred. |
| Architecture | Existing App Router route groups, strict TS, server/client boundaries, API contracts, Zod validation, repositories, Drizzle schema/migrations, storage, email, realtime and billing adapters. A visual update requires no schema migration. |
| Access | Tenant-scoped sessions and RBAC (owner/admin/member), invitation lifecycle, anonymous signed review links, expiry/revocation, and 403/404 isolation. UI visibility follows authorization; server guards remain authoritative. |
| Proofing | Ordered multi-page sets, per-file upload progress and retry, private master storage, immutable preview render settings, sequential versions, compare, version-scoped comments, normalized pin positions, timestamp capture and SSE updates. |
| Revisions | One revision round per submitted batch, current quota and lock states, authorized limit extension, preserved old version feedback. Adding a reply, pin or switching versions must not alter revision count. |
| Approval | Atomic verification of the exact latest ordered version set; preserve stale-set 409 recovery. Approval and download/release are distinct conditions. Do not hide or bypass the confirmation dialog. |
| Delivery | Automatic and studio-controlled release modes, optional recorded external payment prerequisite, approved originals only, server authorization per download (preserve `canDownloadMaster` and signed token checks), link validity, download locks and revocation. |
| Media | Current image support and Phase 14 MP4/H.264 video capability, AAC audio preservation, HTTP Range/206 preview seeking, synchronized comparison, per-version timestamp markers and stored-original retry. Preserve configured validator limits (documented defaults 250 MiB and 120 seconds for video; use actual config). |
| Watermarks | Workspace presets, default and project overrides, centered text, diagonal tiling, private logo, entitlement gating, persisted immutable rendering snapshots. Use the actual rendered preview. |
| Pricing | Solo $19/month or $180/year; Studio $49/month or $468/year. Preserve plan metadata, trial, actual entitlements, invite/storage/project limits, checkout links and Stripe webhook synchronization. Documented Solo limits are 1 seat, 5 projects, 15 GB; documented Studio limits are 5 seats and 150 GB. Read canonical entitlements for remaining values. |
| Notifications | Existing comment, revision, version, approval and invitation emails; failure isolation and audit. Keep notification UI confined to currently supported surfaces. |
| Verification | Existing tests remain meaningful. Do not weaken assertions, skip security cases or change contracts to satisfy the redesign. |

Visual labels in this document are examples of presentation. Map them to the existing enum values, permissions and state helpers. Source of truth for behavior is the project's specification and implementation.

## 1. Overall aesthetic and visual direction

### 1.1 Design language

Soft minimalist SaaS, editorial marketing typography, rounded neutral surfaces, restrained color and an intentional dark media stage. The product should feel like a high-end creative studio workspace, approachable to a client opening one link on a phone and efficient for a studio managing many commissions.

- Use paper grey as the ambient application background, near-black for headlines and decisive actions, white for functional content, and rare accents to signal meaning.
- Borrow the reference's material and typographic vocabulary. Retain distinct Proof Portal branding, layout and artwork. Use actual proof imagery in product contexts, with licensed or original sample artwork where fixtures are needed.
- Lower visual density on the dashboard and setup screens. Preserve compact operational density in the project list, feedback and proofing controls.
- Make the creative proof the largest visual element in a review. Surround it with a quiet interface. Avoid decorative gradients, blur, and overlays across the actual proof.
- Use a single prominent state-driven primary action at the project level. Keep navigation, contextual actions, and destructive actions visually quieter.
- Show clear provenance: client vs studio, page number, version, timestamp, current scope and approval/release status. Use real values and plain language.

### 1.2 Product identity

Retain the Proof Portal name and existing brand assets. Where no approved brand mark exists, use a simple typeset wordmark with the existing appropriate icon, consistent with the product's proof/review concept. Do not adopt the Atrium logomark, orange AI orb, agent department icons, or featured AI-specific UI.

Use lucide-react (already installed). The reference uses Hugeicons Solid Rounded, but the Proof Portal icon treatment is rounded 1.75–2 px outlines with consistent optical sizing. Keep 16 px in compact actions, 18–20 px in standard controls and 22–24 px in navigation. Icon buttons have accessible names and tooltips where meaning is unclear.

## 2. Color system

### 2.1 Reference palette adapted to Proof Portal

These six hex values are from the previously analyzed visual reference. Roles here are specific to Proof Portal.

| Token | Color | Hex | Application |
|---|---|---|---|
| ink | Midnight Ink | #0F1115 | Main text, logo, primary button, active tab, featured Studio plan |
| paper | Paper Grey | #E9E9EB | Shell and ambient canvas |
| ember | Ember Orange | #F26B1D | Editorial emphasis, small brand details, visible attention accent |
| signal | Signal Lime | #D7F45B | Featured benefit, meaningful highlights, accent counter card |
| blue | Focus Blue | #3B82F6 | Active selection, in-progress work, upload/processing |
| violet | Decision Violet | #8B5CF6 | Review/approval-awaiting count and badge |

Aim for approximately 60% light neutral surfaces, 30% dark structure and 10% accent use as a visual principle. No need to measure pixel ratios. Keep the proof image/video's colors unchanged. Do not apply tints, opacity, filters or decorative effects to customer artwork.

### 2.2 Surface and text tokens

| Role | Value | Usage |
|---|---|---|
| bg | #E9E9EB | App canvas |
| surface | #F7F7F8 | Shell panels, sidebar background, large cards |
| raised | #FFFFFF | Inputs, project list, comment rows, dialogs |
| subtle | #F0F1F3 | Secondary control hover, quiet fills |
| text | #0F1115 | Primary |
| text-secondary | #33363D | Body |
| muted | #62656D | Meaningful captions and metadata |
| decorative | #92949C | Nonessential low-contrast decoration only |
| border | #DCDDE1 | Dividers, inactive card edges |
| control-border | #777B84 | Distinct input or target outline when required |
| selected | #EAF2FF | Selection background, paired with a blue edge |
| primary-hover | #292D32 | Ink button hover |
| primary-pressed | #000000 | Active button |
| disabled | #E3E4E7 | Disabled fill; maintain discernible label |
| media | #17191E | Proof stage |
| media-control | #262930 | Stage controls and toolbars |
| media-text | #F5F5F6 | Media controls, timestamps and labels |
| media-muted | #B8BBC4 | Stage secondary copy |
| focus-ring | #A83F08 | Strong orange-brown focus outline with offset; ember used decoratively |
| backdrop | rgba(15,17,21,.40) | Modal backdrop |

The contrast of ink on paper is approximately 15.6:1 and white on ink 18.9:1. White on ember is only about 3.05:1 and white on Focus Blue about 3.68:1. Use dark ink or darker semantic label colors for small copy. A white sparkle, white wordmark, or outline may be decorative, but every essential control and focus indication must be perceivable.

### 2.3 Semantic status mapping

These are **presentation aliases**, not proposed database enum names. Verify the real domain statuses and derive next actions from the existing workflow helper. Keep project, payment, file processing, release and comment statuses separate.

| Label or existing equivalent | Dot/icon | Background | Text | Meaning |
|---|---|---|---|---|
| Draft / Not sent | #8A8D95 | #F0F1F3 | #545861 | Initial work; no open client decision |
| In progress / Uploading / Processing | #3B82F6 | #EAF2FF | #174EAA | Work in progress |
| Awaiting review / Approval required | #8B5CF6 | #F1EBFF | #6336B5 | Client decision pending |
| Changes requested / Needs attention | #E9A11A | #FFF4DD | #865000 | Studio action required |
| Approved / Resolved / Ready | #22B66B | #E4F8EC | #12663F | Specific action completed |
| Awaiting payment / Release on hold | #E9A11A | #FFF4DD | #865000 | Hold with reason |
| Released / Download available | #22B66B | #E4F8EC | #12663F | Current delivery is available per server |
| Locked / Revoked / Expired | #8A8D95 | #F0F1F3 | #545861 | Intentional restriction; use lock icon |
| Failed / Error | #E44748 | #FDECEC | #A62329 | Failure with recovery path |

Never rely on color alone. All badges carry visible text. Use an accompanying check, clock, lock or alert where useful. A project may be approved while payment or release is pending. Reflect each independently. Avoid a green "download ready" label if the server reports a hold.

### 2.4 Signature gradients

Use one or two accent surfaces per dashboard and a soft atmospheric marketing hero backdrop. A possible implementation is below. These gradients are proposed and should be adapted to the actual layout.

```css
.pp-hero-wash {
  background:
    radial-gradient(ellipse at 12% 95%, #FBE0CA 0%, transparent 55%),
    radial-gradient(ellipse at 92% 18%, #E9F5B1 0%, transparent 45%),
    linear-gradient(130deg, #FFFFFF, #F4F4F5 75%);
}
.pp-metric-review {
  background: linear-gradient(145deg, #F4EEFF, #E4DAFA);
  color: #0F1115;
}
.pp-metric-attention {
  background: radial-gradient(ellipse at top left, #FFF4D7, transparent 65%),
              linear-gradient(140deg, #FFE8D3, #FBC897);
  color: #0F1115;
}
.pp-metric-completed {
  background: radial-gradient(ellipse at top right, #F1FFCA, transparent 70%),
              linear-gradient(140deg, #EAF7B2, #D7F45B);
  color: #0F1115;
}
```

Use decorative glass effects only on isolated overlays or marketing preview frames. App panels should remain opaque or near-opaque where text, status or media needs predictable contrast. Avoid blurred cards on top of cards.

## 3. Typography

### 3.1 Font families

| Role | Family | Notes |
|---|---|---|
| UI, headings, body | Geist | Variable normal, 400/500/600. Original reference's primary font. |
| Marketing emphasis | Instrument Serif Italic | 400 italic; selective single phrase in large marketing headlines. Keep UI labels upright. |
| Dashboard metrics | Doto | 700–800; optional featured counts. Always include visible ordinary units and accessible text. |
| Technical metadata | Geist Mono or existing monospace fallback | Timelines, versions, file sizes and optional keyboard hints only. |

Use the current root font loader. When integrating new fonts, prefer bundled/local assets or the existing Next font loading workflow with a robust fallback. Do not introduce runtime third-party font requests or a build dependency that breaks offline testing. If a display font is unavailable, fall back to Geist or the closest serif italic.

### 3.2 Type scale (CSS px)

| Role | Desktop | Tablet | Phone | Weight | Tracking |
|---|---|---|---|---|---|
| Marketing hero | 64/68 | 52/56 | 38/42 | 400 | -0.050em |
| Marketing section | 44/49 | 38/44 | 30/36 | 400 | -0.040em |
| App page title | 36/42 | 32/38 | 26/32 | 500 | -0.035em |
| Project header | 28/34 | 26/32 | 22/28 | 500 | -0.025em |
| Section heading | 22/28 | 20/26 | 18/24 | 500 | -0.020em |
| Card title / list name | 16/22 | 16/22 | 16/22 | 600 or 500 | -0.012em |
| Body | 15/24 | 15/24 | 15/23 | 400 | 0 |
| Button / input | 14/20 | 14/20 | 16/22 input, 14/20 button | 500 | 0 |
| Labels and captions | 13/18 | 13/18 | 13/18 | 400–500 | 0 |
| Featured stat | 48/52 | 40/46 | 32/36 | 700 | -0.035em |
| Price | 44/48 | 40/44 | 34/40 | 500 | -0.035em |

Use line breaks based on available width, not manually inserted desktop breaks on phone. Long file names wrap or elide only with a way to access the full name. Use tabular numerals for timecodes, counters, quota bars, prices and version lists. Avoid tiny 10–11 px operational text. Prefer sentence case, short verbs in buttons, and direct language.

## 4. Layout, spacing and styling tokens

### 4.1 Geometry and responsive layouts

The reference uses a 2160 × 1536 design canvas, twelve 144 px columns, 24 px gutters, a 72 px rail, and an 8-point spacing rhythm. Proof Portal will use its own responsive grid for real-world 1440, 1024, 390 and 375 px viewports. These values are targets, adjustable after inspecting existing component dimensions.

| Element | Large desktop (>=1280) | Tablet / small desktop (768–1279) | Mobile (<768) |
|---|---|---|---|
| Outer page padding | 24–32px | 16–24px | 16px |
| Expanded studio nav | 232–248px | Collapsed rail or drawer as space requires | Drawer |
| Collapsed studio nav | 64–72px | 64px | Hidden |
| App grid gap | 20–24px | 16px | 12–16px |
| Marketing max width | 1200–1280px | Fluid | Fluid |
| Dashboard max width | 1600px | Fluid | Fluid |
| Settings content max width | 1000–1120px | Fluid | Fluid |
| Review room | page rail 120–144px + flexible media + feedback 320–376px | thumbnail strip or narrow rail + media; feedback drawer when needed | horizontal thumbnails, full preview, comments drawer |
| App shell header | 64px minimum | 64px minimum | 56–64px minimum |
| Section padding | 24px | 20px | 16px |

A review room is not constrained by the dashboard max width. It uses available viewport width and gives the media pane the largest available area. Use CSS grid with `minmax(0, 1fr)` and `min-width: 0` on flexible children. Use local overflow only for lists, timelines, media stage and intentional scroll regions. No document-level horizontal scroll at tested viewport sizes. Do not require every screen to fit above the fold. In the media workspace, prefer a stable header, locally scrollable feedback and centered proof.

### 4.2 Spacing and shape

| Token | Value | Typical usage |
|---|---|---|
| space-1 | 4px | Icon details, small gap |
| space-2 | 8px | Short inline pair |
| space-3 | 12px | Chip groups, compact inset |
| space-4 | 16px | Mobile card padding, common content gap |
| space-5 | 20px | Standard card padding |
| space-6 | 24px | Desktop panel padding and gap |
| space-8 | 32px | Section separation |
| space-12 | 48px | Large content separation |
| space-16 | 64px | Marketing band |
| radius-sm | 8px | Small utility controls, thumbnail inner edges |
| radius-control | 12px | Inputs, icon tiles |
| radius-card | 16px | Project rows and nested cards |
| radius-panel | 24px | Main panels and dialogs |
| radius-feature | 32px | Marketing preview and feature tiles |
| radius-pill | 9999px | Buttons, tabs, badges |
| shadow-panel | 0 4px 18px rgb(15 17 21 / 4%) | Subtle depth |
| shadow-float | 0 12px 40px rgb(15 17 21 / 14%) | Dialogs, menus, feedback drawers |

Border widths are typically 1px, with an explicit 2px focus outline and at least 2px selected-thumbnail indicator when needed. Controls should have a 44×44px touch target wherever practicable. Very compact badges are noninteractive or have a larger enclosing hit area. Preserve image dimensions, object-fit and coordinate calculations when changing visual framing.

### 4.3 Tailwind v4 integration

Merge this starter into the current `globals.css` and connect the existing color variables to these roles. Do not create parallel token systems or blindly override selectors. If the repository uses shadcn-style or project-specific aliases, remap them. Match the root font loader variable names verified in `layout.tsx`.

```css
@import "tailwindcss";

:root {
  --pp-bg: #e9e9eb;
  --pp-surface: #f7f7f8;
  --pp-raised: #ffffff;
  --pp-subtle: #f0f1f3;
  --pp-ink: #0f1115;
  --pp-muted: #62656d;
  --pp-border: #dcdde1;
  --pp-control-border: #777b84;
  --pp-ember: #f26b1d;
  --pp-signal: #d7f45b;
  --pp-blue: #3b82f6;
  --pp-violet: #8b5cf6;
  --pp-focus: #a83f08;
  --pp-media: #17191e;
  --pp-media-control: #262930;
  --pp-media-text: #f5f5f6;
  --pp-media-muted: #b8bbc4;
  --pp-nav: 240px;
  --pp-radius-control: 12px;
  --pp-radius-card: 16px;
  --pp-radius-panel: 24px;
  --pp-shadow-panel: 0 4px 18px rgb(15 17 21 / 4%);
  --pp-shadow-float: 0 12px 40px rgb(15 17 21 / 14%);
}

@theme inline {
  --color-paper: var(--pp-bg);
  --color-surface: var(--pp-surface);
  --color-raised: var(--pp-raised);
  --color-ink: var(--pp-ink);
  --color-muted: var(--pp-muted);
  --color-rule: var(--pp-border);
  --color-ember: var(--pp-ember);
  --color-signal: var(--pp-signal);
  --color-focus-blue: var(--pp-blue);
  --color-decision-violet: var(--pp-violet);
  --color-media: var(--pp-media);
  --radius-control: var(--pp-radius-control);
  --radius-card: var(--pp-radius-card);
  --radius-panel: var(--pp-radius-panel);
  --shadow-panel: var(--pp-shadow-panel);
  --shadow-float: var(--pp-shadow-float);
  --font-sans: var(--font-geist, Arial), sans-serif;
  --font-editorial: var(--font-instrument, Georgia), serif;
  --font-stat: var(--font-doto, Arial), sans-serif;
}

body { color: var(--pp-ink); background: var(--pp-bg); }
:focus-visible { outline: 2px solid var(--pp-focus); outline-offset: 3px; }
.pp-panel {
  background: var(--pp-surface);
  border: 1px solid rgb(255 255 255 / 90%);
  border-radius: var(--pp-radius-panel);
  box-shadow: var(--pp-shadow-panel);
  min-width: 0;
}
.pp-media-stage {
  background: var(--pp-media);
  color: var(--pp-media-text);
  min-width: 0;
  min-height: 0;
}
.pp-media-stage :focus-visible {
  outline-color: var(--pp-signal);
}
@media (prefers-reduced-motion: reduce) {
  .pp-motion { transition: none; animation: none; }
}
```

Keep focus visible even at sticky boundaries. Avoid global animation disabling that could disrupt event-driven code. Forms, dialogs and drawer focus logic must work with reduced motion. Use subcomponent-scoped classes in `portal.css` where precise media layout is required. Consolidate duplicate styling only after testing each affected route.

## 5. Screen-by-screen implementation

The following maps the existing experience from marketing through delivery. File paths are from the task list or described component group. Inspect actual file structure and adapt without inventing missing routes or duplicate components.

### 5.1 Public marketing site — `/`

Files: `src/app/(marketing)/page.tsx`, `src/app/(marketing)/layout.tsx`, `src/components/marketing/HeroSection.tsx`, `WorkflowShowcase.tsx`, `InteractiveDemo.tsx`, `PricingSection.tsx`, `src/domain/marketing/demo-data.ts`.

Use the existing copy and real supported features. Suggested page arrangement, keeping the current actual sections and anchor links:

| Section | Design treatment |
|---|---|
| Header | Centered max-width nav, Proof Portal wordmark, actual feature/demo/pricing anchors, Sign in and primary signup. Light translucent header only if it maintains contrast. Mobile opens accessible existing menu. |
| Hero | Distinct left-aligned or split editorial composition. Large Geist headline with one optional Instrument Serif emphasis. Brief value proposition, dark signup pill, secondary demo action. Real proof UI or original artwork preview on opposite side; quiet peach/lime corner wash. On mobile stack copy before preview. |
| Interactive proof demo | Featured white rounded framed demo with a dark canvas, current sample assets, clickable pins, visible compare slider and real sample revision count. Keep no-login and zero-AI client-only behavior. Preserve keyboard/touch interactions. |
| Workflow and trust | Existing workflow: upload, collect feedback, revise and approve/deliver. Use 2–3 column cards and sparse outline icons. Demonstrate actual workflow through small UI samples. Use verified trust content only, without fabricated logos, statistics or reviews. |
| Video & animation | Keep existing real 00:18 sample comparison and timestamp demo. Show visible player, version selector and marker cue; label MP4/H.264 support accurately. |
| Pricing | Existing monthly/annual switch above two equal-width cards. Solo white surface; Studio ink surface with lime accent. Keep all existing benefits/entitlements and preselected plan links. |
| Footer | Existing links/legal/support destinations, grouped simply. Preserve current content and valid navigation. |

Pricing must show actual amounts from plan data. Monthly Solo $19 and Studio $49; annual Solo $180 and Studio $468 billed annually. If using monthly equivalents, show the billed amount and interval clearly. Retain signup query parameters and all CTA destinations.

### 5.2 Authentication and onboarding

Files: `src/app/(auth)/`, `src/app/(studio)/onboarding/page.tsx`.

- Login and register: desktop split layout if feasible (form about 55%, muted brand panel with existing sample proof montage 45%). Form max 420px, visible labels, 44–48px high fields and ink primary action. Keep only actual auth methods; no invented social sign-in.
- Forgot/reset and invite: use same shell with context-specific heading, email and token status, submit and return links. On narrow viewports show form first and hide or move nonessential visual material below.
- Onboarding: top progress tied to actual existing steps, single column form inside a rounded white panel, optional real preview/context panel. Keep Back/Continue/Finish behavior, validation, entries and membership rules. Use labels that reflect the actual workspace configuration.
- Preserve error, disabled, loading, invalid/expired token and success states. For form errors, attach field-specific messages to inputs and keep submission reachable after validation. Do not expose sensitive internal details.

### 5.3 Studio navigation and Projects dashboard — `/dashboard`

Files: `src/app/(studio)/dashboard/page.tsx`, studio layout/shell, current new-project dialog.

**Desktop hierarchy (proposed):**

1. Collapsible existing left navigation with wordmark, workspace context, route icons and visible labels. The expanded shell should be easy to scan; active destination uses subtle white fill and ink text or blue edge. Keep all currently supported nav entries and logout/workspace switching behavior. Profile/settings anchor at the bottom only where already meaningful.
2. Breadcrumb where applicable, title "Projects", optional workspace subtitle and one primary New project action. Avoid duplicate creation controls.
3. Compact summary strip, only if counts can be calculated from the existing authorized project dataset without new endpoints. Suggested cards are total, awaiting client feedback, needs attention or approved. Use real scope-consistent counts, e.g. label shown results if data is paginated. Omit unavailable metrics entirely. Optional Doto for no more than one or two large numbers, with normal text label.
4. Main project list in a large surface panel. Search, existing status filter and Needs attention control sit together in the toolbar; active filter is recognizable. Desktop columns preserve project name, client, due date, state and actual next action. Add file/asset thumbnail only if an already-authorized preview is supplied. Never fetch master files for decoration.
5. Project rows are easy to scan. Title and client are separate, metadata aligned; optional activity timestamp secondary. Status badge plus a clear actionable link. Preserve actual sorting/filtering behavior and row navigation; avoid nested interactive elements.
6. Empty state uses short copy and one existing New project CTA. Distinguish no results for search/filter from no projects yet. Loading uses row skeletons respecting table geometry.

Mobile: existing drawer opens from header. Stack summary cards or use two columns when space permits. Transform list into readable project cards, keeping title/client, status, due and next action; never hide essential actions behind horizontal overflow. At 1024 preserve workable columns or stack metadata into row groups. Design around 7+ populated projects and long client/file names.

**New project dialog:** grouped existing details, client, due date, scope/brief, revision and watermark fields as available. Use `Dialog` within max-width 600–680px, vertically scrollable body, sticky footer with cancel/create. Keep create once, validation, error and pending state. At phone widths use accessible full-height dialog with safe area and footer; ensure focus ring isn't clipped by footer.

### 5.4 Studio Project Workspace — `/projects/[projectId]`

Files: `src/app/(studio)/projects/[projectId]/page.tsx`, `src/components/studio/ProjectWorkspace.tsx`, `src/domain/proofing/project-workflow.ts`.

Keep unified **Overview / Proofs / Delivery** tabs and URL synchronization. Retain tab keyboard controls, deep links, project data and unsaved form behavior. Compact shared header contains breadcrumb, title, client metadata, state badge and the single correct next action from the existing workflow helper. Secondary actions and overflow retain original handlers, availability and permissions.

#### Overview

Use a flexible two-column layout on large screens and one stack on mobile.

- Main section: existing brief, editable agreed deliverables, client-visible scope, due date, revision meter, upload/asset summary, project controls.
- Supporting section: actual actionable review/link status, most recent activity, next action and project settings such as watermark/version details where already available.
- Present activity as a chronological quiet list with timestamp, actor and event icon. Distinguish link created from client opened, feedback submitted, new version, approval, payment and release.
- Do not fabricate activity, AI recommendations, statistics, calendar data or additional tasks. State conditions and count are determined by actual project data. Preserve editing, save, cancellation and error behavior.

#### Proofs — primary workstation

Distinctive artwork-first layout. This is the core design target.

| Left pane (120–144px) | Center pane (flexible) | Right pane (320–376px) |
|---|---|---|
| Page thumbnails, add/reorder | Dark proof canvas, current image/video, pins, timeline controls | Feedback for current asset, threads, file details |

The project header and three tabs span all three panes. Across the media pane, the toolbar holds selection, version, comparison and relevant existing actions.

- Keep a single page navigator with ordered thumbnails, page name/index, latest version, state and page feedback count. Add page(s), reorder and per-page version upload remain reachable. Keep keyboard-accessible reorder alternatives. Selected thumbnail uses blue edge, check or labeled state.
- Stage background is media dark. Image centered within measured display bounds and original aspect ratio; use contain behavior where current viewer uses contain. Do not clip artwork at card corner or cover watermark. Existing pin canvas and player retain coordinate and timestamp logic. Style stage wrapper, not the media transform.
- Tool controls use compact dark or white pill buttons around the canvas according to context. Show current asset and version, existing compare, view/seek controls, file details and per-version history. Responsive compare remains synchronized and preserves range requests and playback logic.
- Feedback uses the existing pane, thread/reply composer, resolved state, page/version filter and current selection. Keep existing studio resolve behavior, SSE events, authors, timestamps and comment text. For an annotation from an older version, expose current version association clearly and preserve correct seeking/navigation.
- File details, upload progress and sharing live in existing controls. Do not add clutter to the canvas. Keep expandable queue or compact summary after completed uploads. Ensure failed files can retry without duplicating successes.
- At 1024, preserve sufficiently large canvas by reducing rail width or using existing drawer behavior for feedback. On phones, horizontal thumbnail strip above canvas, version tools wrap into reachable controls, feedback drawer below/on demand with accessible open/close. No nested document overflow; keep player and keyboard/close affordances available.
- Preserve current photo/video viewer fit and transform math. Verify annotation pin alignment against actual rendered media content, factoring in letterboxing, resize, responsive layout, and any zoom behavior already supported.

#### Delivery

Use a clear state summary and actual approved file list. Distinguish approval from payment/release on separate rows or cards.

| Actual condition | Design treatment |
|---|---|
| Unapproved | Quiet lock icon, current reason, review status; no active master download |
| Approved, manual release pending | Approval success badge, release pending indicator and authorized studio action |
| Payment required | Amber hold panel, actual payment requirement, authorized recording control in studio |
| Release ready | Existing actionable release CTA for permitted role. Confirm according to current workflow. |
| Download available | Green availability and original filename, file type/size where known, authorized action |
| Locked/revoked/expired | Neutral lock or error panel with current reason and existing recovery path |

Keep automated unlock mode and manual release intact. Preserve studio override, lock/revoke controls, link management and payment recording; style destructive actions as warnings with confirmation where currently implemented. Never show download-ready text purely from a project status or enable downloads through client-side state. Server remains authoritative.

### 5.5 Anonymous client review — `/review/[token]`

Files: `src/app/review/[token]/page.tsx`, `src/components/review/ReviewRoom.tsx`, `FeedbackPane.tsx`, `MediaPinCanvas.tsx`, `VideoReviewPlayer.tsx`, `RevisionTrackerBar.tsx`, `ApproveUnlockDialog.tsx`, `useRealtimeReview.ts`.

This is an independent guest surface. No studio admin nav, billing controls, or mandatory login. Token-aware data, preview, annotation, and SSE paths stay as they are.

- Header: existing workspace/project identity, status, current set context, expandable client scope and revision allowance. Show the actual progress and relevant decision. At phone size keep header readable and actions reachable.
- Desktop: page navigator + centered dark artwork stage + white feedback pane. Respect the existing ordered set. Use the same thumbnail visual system as studio with guest-appropriate actions.
- Comments: clicked pin selects the associated thread; opening feedback highlights the corresponding pin/version. Provide numbered marker, author, version metadata, timestamp (video) and plain reply composer.
- Phone: horizontal thumbnail strip, responsive selected proof, clearly labeled feedback trigger and accessible comments drawer using existing modal focus behavior. Keep media visible enough for selecting pins and seeking. Drawer closes with Escape and restores focus. Avoid duplicate page navigation elsewhere.
- Decisions: reachable Request changes and Approve actions, styled secondary and primary respectively according to existing state. Display revision allowance nearby. When locked, explain why and preserve valid available alternatives. Do not alter how batch submission increments revisions.
- Confirmation: show existing exact latest ordered set, scope and actual delivery terms. Require the same explicit confirmation. On stale 409, show change explanation and existing refresh/reconfirm recovery. Do not silently approve the new set.
- After approval: show accurate success, approved versions, delivery status and downloads for authorized, currently approved originals. Pending payment/manual release remains a hold. A revoked or expired link must display the actual error state without exposing private proof data.

### 5.6 Media, upload and watermark details

Files: `src/components/studio/AssetUploader.tsx`, `VersionTimeline.tsx`, `VersionComparison.tsx`, `MediaPinCanvas.tsx`, `VideoReviewPlayer.tsx`, watermark settings and project selectors in the actual repository.

| Component | Design treatment and invariants |
|---|---|
| Drop zone | White panel, fine dashed edge, Upload icon, clear supported types and actual limit. Drag-over blue tint; keyboard file chooser. No invented PDF, MOV, WebM support. |
| File upload row | Type icon/authorized thumbnail, long filename, progress, state, actual error and retry. Separate upload, processing and ready. Stored-original retry retains identity, version, order, settings and quota. |
| Ordered thumbnails | Consistent aspect container, object-fit per current viewer, page no., version and feedback indicators. Reorder using existing keyboard controls and handles. |
| Versions | Compact vertical or horizontal series with version label, date and existing status. Selected and approved indicators are distinct. Keep feedback attached to original version. |
| Image compare | Existing split/swipe or side-by-side behavior, clear A/B version labels, shared sizing, accessible divider affordance. Avoid animation that shifts pin origin. |
| Video player | Dark stage, coherent native/custom controls, play/pause, elapsed/duration, seek track, volume and supported fullscreen if present. Timestamp pins above/below seek track. Do not override playback/seek request mechanics. |
| Video compare | Side-by-side synchronized cuts, A/B labels and shared current time, wrap/stack if required without desynchronizing. Preserve audio behavior. |
| Annotation pin | 24–28px visible numbered circle with larger hit target where possible, high-contrast edge, active ring. Anchor relative to displayed media rect; don't change saved normalized coordinates. |
| Timestamp marker | Labeled dot/marker on actual seek range, active highlight, tooltip and equivalent list selection. Use the comment's saved timestamp and associated version. |
| Watermark settings | Preset list with default and plan restrictions; form for existing preset fields; live authorized sample. Layout split controls and preview on desktop; stack on phone. |
| Watermark style controls | Centered text, diagonal pattern and corner logo choices with actual options. Preserve opacity/size, private logo storage and access, existing defaults/project override precedence. Past versions preserve immutable rendered snapshots. |
| Project watermark selector | Existing preset/default override, clear indication about new renders vs previously rendered versions, existing entitlement restrictions. Avoid CSS-only simulation as proof content. |

### 5.7 Settings, team, billing and notifications

- Team at `src/app/(studio)/settings/team/page.tsx`: settings navigation and content panel, actual seat usage, member rows (avatar initials, name/email, role, existing actions), pending invitations and invite dialog. Keep role controls authorized, including owner/admin/member restrictions and seat quota messaging.
- Workspace/profile settings: appropriate existing fields, section cards, explicit Save and inline feedback. Preserve workspace selection, slug and defaults as implemented. No additional settings routes.
- Billing at `src/app/(studio)/settings/billing/page.tsx`: current plan, billing interval/status, actual usage meters, two plan cards, upgrade and billing portal actions, actual limitations banners. Featured Studio plan uses ink surface and lime check accents. Keep local simulator controls scoped to existing development behavior. Keep server quotas and webhooks intact.
- UpgradePrompt: neutral explanatory panel with relevant current limit and available plan CTA. No misleading urgency or entitlements. Preserve trial and past-due/canceled write behavior.
- Existing notification audit or event history: quiet timestamped rows, event type, result, actor/recipient as currently permitted, with error state. Avoid exposing private delivery/debug payloads. No new notification center required.

## 6. Component inventory and interaction variants

Reuse existing primitives first. Names below describe component responsibilities, with confirmed filenames marked in §5. Introduce a shared abstraction only when useful across actual screens. Keep existing props, handlers and semantics where possible.

| Primitive | Anatomy / variants | States |
|---|---|---|
| Button | Pill text with optional leading icon. Ink primary, quiet grey secondary, white inverse, ghost and red destructive text or fill. 44px default minimum. | Idle, hover (#292D32 primary), pressed, focus, loading, disabled. Preserve width during loading and prevent duplicate submissions. |
| IconButton | Circle or soft square; 18–20px icon, adequate touch area | Hover tint, selected fill, accessible name, tooltip on focus/hover when needed. |
| Card / Panel | White or surface container, optional header and footer, 16–24px radius | Static, selectable or clickable. Only interactive card receives affordance. |
| StatusBadge | Dot or icon plus short label using §2.3; small count badge separately | Static or filter button when appropriate; never color-only. |
| Tabs / SegmentedControl | Pill or inset row, clear active selection, keyboard and ARIA semantics | Default, hover, selected, focus, disabled. Retain project tab URL. |
| TextInput / Textarea | Clearly labeled, 12px radius, white surface, visible control boundary, hint/error adjacent | Hover, focus, filled, required, invalid, read-only, disabled. Retain validation. |
| Select / Dropdown | Label, selected value, chevron, menu with checked item | Open, selected, disabled, keyboard, Escape and focus restoration. Use native where already used. |
| Checkbox / Switch | Check or thumb with matching labels and helper copy | On, off, indeterminate where existing, disabled. Keyboard and semantics. |
| Dialog | Header, supporting text, content scroll and sticky footer, accessible backdrop | Open/close, pending, success and error. Focus trap, Escape and restore focus using existing implementation. |
| Drawer | Mobile navigation or feedback with heading, close, contents and optional footer | Open, closing, responsive, keyboard focus. Do not hide vital actions under keyboard/bottom inset. |
| Toast / Alert | Status glyph, title, short description, optional existing action or close | Success, warning, error and info. Announce meaningful changes without stealing focus. |
| Skeleton | Neutral card/row/asset placeholders, matching real geometry | Loading only; mark busy appropriately and do not announce each shape. |
| ErrorBoundary / EmptyState | Short reason and actual retry/recovery action | First project, no results, unavailable proof, network failure and permission states. |
| Tooltip | Compact dark or white popover, accessible keyboard trigger | Show with hover or focus; never sole place for important information. |
| Progress | Text value, track and colored fill | Determinate actual progress, indeterminate processing, complete, failure. No invented percentages. |
| Avatar | Photo or initials in circle with visible name nearby | Fallback initials, preserve identity and roles. |

| Product component | Variants and behavior |
|---|---|
| StudioShell / Sidebar | Expanded, collapsed, mobile drawer; existing nav and account actions; active route and keyboard focus. |
| PageHeader / Breadcrumb | Title, relevant metadata/state, one next action and secondary menu. Wrap at phone width. |
| MetricCard | Optional real aggregate counts only; neutral, review, accent or approved treatment; meaningful click only if supported. |
| ProjectList / ProjectRow | Search/filter toolbar, aligned columns on desktop, card rows on phone; existing navigation and status helper. |
| NewProjectDialog | Real fields and submit, sticky footer, validation, errors, cancellation. |
| ProjectWorkspace | Overview/Proofs/Delivery, route URL and keyboard tab semantics. |
| ScopePanel | Read-only guest, editable studio with save/cancel and existing permissions. |
| AssetUploader / UploadQueue | Batch add, per-file progress, retry, completed summary, new version. |
| AssetNavigator / Thumbnail | Ordered page, preview, version, feedback count, active state and accessible reorder. |
| VersionTimeline | Existing version IDs, chronological labels, selected, approved version, legacy history. |
| MediaPinCanvas / Pin | Real image, normalized coordinates, selected annotation, keyboard equivalent. |
| VideoReviewPlayer / Marker | Actual playback state, timecode, saved marker, correct version and seek; preserve native behavior. |
| VersionComparison | Image split/swipe and video synchronized; version labels, accessible control and stable geometry. |
| FeedbackPane / Thread | Current page/version, author, comment, replies, resolve action in studio and accessible phone drawer. |
| RevisionTrackerBar / RevisionControls | Real used/allowed count, lock explanation, permitted extension. |
| Review link manager | Created/opened/expired/revoked state, share/copy and permission/lock controls. Preserve token and route logic. |
| ApproveUnlockDialog | Exact version set, required confirmation, pending, 409 refresh/reconfirm, success/failure. |
| DeliveryPanel / DownloadRow | Actual approved assets and payment/release/lock reason; authorized download action. |
| ProjectSecurityControls | Lock/revocation and current permissions, server confirmation, error recovery. |
| Timeline / ActivityRow | Actual events and actors, dates, grouped history, no fictional analytics. |
| WatermarkPreset / Preview | Real options, selected/default/override and gated states, validated logo, immutable previous render settings. |
| PricingSection / PlanCard | Monthly/annual, Solo/Studio variants, existing data and route query; highlighted Studio treatment. |
| UpgradePrompt / UsageBar | Actual entitlements and usage, clear limits and existing plan/billing links. |
| MemberRow / InviteForm | Existing role and invitation states, validation, authorized role operations. |
| MarketingHero / Demo / FeatureCard | Real messaging and interactive demo, no live client data or new feature claims. |

### Component placement guidance

- Shared stateful primitives in `src/components/ui/`. Reuse the existing Button, Card, Dialog, Badge, Tabs, Toast and ErrorBoundary documented in T016.
- Keep domain-specific rendering in existing marketing/studio/review directories and routes. Add visual wrappers only where they reduce repetition.
- Present new token aliases through the existing CSS integration. Do not introduce another framework, unrelated component library, or separate app shell.
- Never move an authorization check into a presentational component. Keep validation/guard code in its established server/domain layer. Keep client/server rendering boundaries stable and avoid converting entire server-rendered pages into client components solely for styling.

## 7. Animations, accessibility and state design

### 7.1 Motion

| Interaction | Proposed motion |
|---|---|
| Button / chip | 120ms color and shadow transition; optional slight pressed scale on isolated buttons |
| Navigation / tab | 140ms color/fill transition; selected DOM state updates immediately |
| Clickable cards | 160ms subtle shadow change, optional 1–2px hover lift. Static cards stay still. |
| Menu/dialog | 160–220ms fade and small translation; focus moved/restored by actual dialog behavior |
| Mobile drawer | 200–240ms slide/fade; preserve scroll position and native focus |
| Upload progress | 150–220ms width transition for real progress only |
| New feedback | Minimal highlight, preserve user scroll position and current thread |
| Status change | Brief 160ms fade using server-confirmed state |
| Skeleton | 1.4s low-contrast opacity pulse, reduced motion static |
| Marketing | Optional once-only gentle reveal of independent preview; keep content initially visible |

No motion on the media coordinate container, timestamps or proof transforms merely for decoration. Preserve functional slider and seek transitions and real progress updates. With prefers-reduced-motion disable optional lifts, slides, pulses and auto-animation; keep actual functional feedback.

### 7.2 Accessible design

- Meet WCAG AA contrast for meaningful text and control boundaries. Test focus against both light shell and dark stage.
- Preserve accessible labels, title hierarchy, control roles and form errors. Use visible field labels, focus indicator, predictable tab order, and labeled icon-only controls.
- Keep keyboard and touch alternatives for pin placement, reordering, moving through versions, compare, timeline selection and modal decisions as currently supported. Where existing keyboard access needs a presentation-level improvement, retain the underlying handler and add accessible control support.
- Do not cause accidental approvals through focus change, drag, dismissal or page selection. Confirmation remains explicit and stale validation remains enforced.
- Ensure status and progress convey meaning through text, icon and visible value. Announce loading/error once where appropriate; SSE updates should not continuously interrupt screen reader use.
- Drawers and dialogs must keep focus inside while open and restore focus to the trigger on close. Ensure sticky headers/footers do not cover focused fields. For mobile, account for safe areas and viewport changes caused by keyboard.
- At increasing text zoom, allow wrapping, natural scroll and readable controls. Test 320px where possible as a supplementary viewport; minimum regression targets remain 375, 390, 1024 and 1440.

### 7.3 Loading and failure details

| Case | Expected UI |
|---|---|
| No projects | Clear starter empty state with existing New project action |
| Search empty | Explain no matching results and existing clear filters action |
| No feedback | Context-specific prompt for pin/comment, no fake threads |
| Revision limit reached | Accurate counter, lock reason and permissible next action |
| Upload in progress | Per-file determinate progress if known; processing state is separate |
| Upload/processing failure | File-specific error and existing correct retry path |
| Video preview unavailable | Visible error/fallback, retry when supported, no original URL leak |
| Invalid/revoked/expired review link | Guest-appropriate error page, no protected data |
| Approval stale set | Explain change and offer refresh/reconfirm via existing 409 recovery |
| Payment/release/download hold | Clear actual lock reason and valid permission-scoped action |
| Subscription/write restriction | Current plan or past-due explanation with existing upgrade/billing recovery |
| SSE reconnect/error | Preserve current review content, accurately communicate stale/live state when supported; no fabricated event results |

## 8. Verification and acceptance criteria

Use actual data, isolated local test accounts, permitted test fixtures and current scripts. Preserve the existing project's test configuration and security assertions. The task file reports previous Chromium verification at 1440×900, 1024×768 and 390×844 with additional configured 375px runs. Re-run coverage on the new UI; previous pass results are the baseline, not evidence of the new redesign's correctness.

### 8.1 Visual review matrix

| Surface | 1440 | 1024 | 390 / 375 |
|---|---|---|---|
| Landing, demo, pricing and video sample | Full hierarchy, original artwork, CTA | Readable responsive grids | No horizontal overflow; demo usable |
| Authentication/onboarding | Clear form and actual state | Forms visible | Input/validation/footer reachable |
| Projects + new dialog | Aligned data, filters, one CTA | Responsive without clipping | Cards, search, drawer and sticky submit keyboard-safe |
| Overview/Proofs/Delivery | Full pane workspace, actual actions | Adequate media size | Thumbnail rail, reachable decisions, comments drawer |
| Image proof, version compare | Pins and labels correctly anchored | Letterbox and resize checked | Touch pin placement and compare usable |
| Video proof | Timecodes, seeking, sync | Same controls | Mobile seek, saved marker, audio and drawer verified |
| Guest approvals/delivery | Actual ordered set and hold reason | Actions reachable | Confirm/dialog and permitted downloads reachable |
| Settings/billing/watermarks | Correct controls, labels and preview | Forms adapt | All inputs, quota, preview and actions accessible |

### 8.2 Functional regression scenarios (must pass)

1. Fresh registration/login, onboarding, password reset, team invite and allowed/denied role operations. Cross-tenant access and invalid/revoked/expired token checks still fail as specified.
2. Existing public demo works without login/API/AI; pricing switch updates amounts and signup query parameters. Video demo retains actual timestamp and compare behavior.
3. Create a six-page commission, add brief/scope/due date and two included rounds, batch upload, reorder, retry an interrupted file, share one signed link, client opens it, place feedback on pages 1 and 3. Confirm SSE sync. Submit a single revision round per batch.
4. Upload page 3 v2. Other pages remain v1 and old feedback remains on page 3 v1. Confirm version comparison, pin position (previous tests ±1px) at specified widths, keyboard navigation and long file names. Verify stale 409 and refresh/reconfirmation of correct latest ordered set.
5. Approve the correct set. Verify all preapproval/prerelease download guards, parent/project/review lock and token checks. For configured payment/release, remain held until server-verified release; compare downloaded approved originals byte-for-byte; superseded versions stay protected.
6. Mixed image and video commission: valid MP4 with audio, real 206 seek; timestamp comment captured at selected time even if playhead moves; marker seeks correct version; synchronized compare; stale approval rejection and correct version set. Verify approved image and MP4 downloads and denied obsolete cuts.
7. Watermark precedence and stored-original retry: defaults/project overrides, centered/diagonal/logo rendering, preserve immutable previous settings, private logos and exact retry identity/version/order/quota. Validate entitlement gating and actual file type/duration restrictions.
8. Solo/Studio usage, seat, project, storage, subscription and billing restrictions; current prices, plan preselection, checkout/portal, webhook verification/idempotency and past-due/canceled guards. Use test simulator or offline fixtures.
9. Notification dispatch and provider failure isolation; no lost audit behavior. Loading/empty/error and invalid links visibly recover where existing functionality allows.
10. Accessibility and performance: keyboard walkthrough, focus at sticky edges, labels, contrast, reduced motion, long file names, responsive overflow, no hydration/console errors, no regressions in SSR, upload/video, or preview performance.

### 8.3 Quality gates and evidence

Run from the actual project root:

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm test:e2e
pnpm build
```

If a current test requires adjustment for changed presentation, preserve its behavioral and security assertions and explain why the locator/expected visual label changed. Add focused coverage for any new presentational behavior with regression risk. Re-run relevant E2E checks against the final build according to the existing project approach. Verify the visual matrix at actual responsive sizes and capture after screenshots of Projects, New project, desktop Proofs, desktop client review, mobile review/feedback, video player/timeline, watermarks, delivery, billing and marketing.

Record actual outcomes in the existing spec/task verification location. Any gaps (device/browser coverage, hosted deployment, transfer limits, environment or failed tests) must be explicit. Never claim verification without observed results.

## 9. Proposed Phase 15 tasks (append to tasks.md after repository audit)

**Purpose:** Modernize the design of the existing product independently of its complete functionality. All earlier tasks retain their completed status.

- [ ] T096 **Audit and baseline.** Read project guidance/specs, map CSS/primitives/routes and all UI states. Capture current screenshots and exercise core workflows.
- [ ] T097 **Design tokens.** Consolidate global typography, palette, semantic statuses, spacing, radii, focus and media-specific contrast. Preserve compatibility and responsive base.
- [ ] T098 **Shared primitives and shell.** Update Button, Card, Badge, Tabs, form controls, Dialog/Drawer, Toast, skeleton and navigation. Verify keyboard and mobile layouts.
- [ ] T099 **Marketing and auth.** Restyle landing, interactive proof/video demo, true pricing, register/login/reset/invite and onboarding. Keep all routing and logic.
- [ ] T100 **Dashboard.** Restyle collapsible navigation, Projects list, actual filters and next actions, safe summary counts if available, empty states and creation dialog.
- [ ] T101 **Studio workspace.** Restyle Overview, Proofs and Delivery; retain media geometry, uploads, versions, comparison, activity, sharing, locks, payment and release.
- [ ] T102 **Guest review.** Restyle signed-link desktop and mobile layouts, pins, timestamp markers, feedback drawer, scope, revision limits, approval confirmation and download states.
- [ ] T103 **Settings.** Restyle existing watermark presets and project override controls, team/workspace, billing/quotas, upgrade prompts and any actual audit views.
- [ ] T104 **Interaction and accessibility.** Verify contrast, focus/keyboard, responsive long content, dialogs, reduced motion, empty/loading/locked/error branches and core media behavior.
- [ ] T105 **Regression and handoff.** Execute §8, fix regressions, complete quality gates, capture screenshots, and update tasks/spec documentation with actual results and limitations.

Work incrementally. The finished experience must be recognizably Proof Portal, with the soft neutral, editorial and restrained accent treatment of the reference applied to the project's real creative review workflows.

