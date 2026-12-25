# Proof Portal — Design System & Frontend Implementation Specification

**Target:** Phase 15 visual modernization, followed by Phase 16–17 commercial launch features  
**Baseline:** `tasks.md`, completed `T001–T095` (Phases 1–14, including image/video proofing and watermarks)  
**Stack:** Next.js App Router, React, strict TypeScript, Tailwind CSS v4, `lucide-react`  
**Visual reference:** Atrium-inspired soft minimalist SaaS (restrained palette, soft panels, editorial typography, focused interaction hierarchy)  
**Companion:** `launch-roadmap.md` — lean 48-hour launch scope, task IDs (`T096–T120`), and acceptance criteria.

---

## 0. Instructions for the Coding Agent

Implement this document in the **existing Proof Portal repository**. Preserve Proof Portal's own identity, artwork-centered workspace, navigation, and application logic. Do not recreate any third-party brand logos, AI characters, or unimplemented OS modules.

Before editing:
1. Read `AGENTS.md`, `.specify/memory/constitution.md`, `tasks.md`, and `launch-roadmap.md`. Inspect the live app, component props, routes, CSS variables, layout groups, and existing tests.
2. Locate shared primitives in `src/components/ui/`, styles in `src/app/globals.css` and `src/app/portal.css`, and font setup in `src/app/layout.tsx`.
3. Adapt the UI in place, preserve API interfaces, keep component handlers and accessible names compatible with functional tests, and run quality gates after each slice.
4. Implement Phase 15 using §§1–9; use §10 for the Phase 16–17 commercial launch features.

### 0.1 Functional Invariants

| Area | Preserve Without Change in Behavior |
|---|---|
| Core scope | Zero-AI creative client proofing core remains independently functional. Phase 15 is visual-only. Phase 16 adds only the 7 focused launch features in `launch-roadmap.md`. |
| Architecture | Existing App Router route groups, strict TS, server/client boundaries, API contracts, Zod validation, repositories, Drizzle schema/migrations, storage, email, realtime, and billing adapters. |
| Access | Tenant-scoped sessions and RBAC (`owner`/`admin`/`member`), invitation lifecycle, anonymous signed review links, expiry/revocation, and `403`/`404` isolation. Server guards remain authoritative. |
| Proofing | Ordered multi-page sets, per-file upload progress/retry, private master storage, immutable preview render settings, sequential versions, compare, version-scoped comments, normalized pin positions, timestamp capture, and SSE updates. |
| Revisions | One revision round per submitted batch, quota and lock states, authorized limit extension, preserved old version feedback. |
| Approval & Delivery | Atomic verification of the exact latest ordered version set (`409` stale-set recovery). Approval, payment status, and master release remain strictly separate state machines (`canDownloadMaster` checked server-side per request). |
| Media & Watermarks | Existing image + MP4/H.264 video support (AAC audio, HTTP Range/206 seeking, synchronized comparison), workspace watermark presets, project overrides, and immutable rendered snapshots. |
| Pricing | Preserve existing Solo ($19/mo, $180/yr) and Studio ($49/mo, $468/yr) plans and entitlements while adding the Phase 17 Free tier. |

---

## 1. Overall Aesthetic & Visual Direction

* **Soft minimalist SaaS:** Paper grey ambient canvas (`#E9E9EB`), near-black ink (`#0F1115`) for headlines and decisive actions, crisp white (`#FFFFFF`) for functional content, and rare accents to signal meaning.
* **Artwork-first review stage:** Make the creative proof the largest visual element in a review on a quiet dark stage (`#17191E`). Never apply decorative gradients, blurs, tints, or overlays across customer artwork.
* **Single primary action:** Use one prominent state-driven primary action at the project level. Keep secondary and destructive actions visually quieter.
* **Icons:** Use `lucide-react` (1.75–2px rounded outlines; 16px compact, 18–20px standard controls, 22–24px navigation). All icon-only buttons require accessible names.

---

## 2. Color System

### 2.1 Core Palette

| Token | Name | Hex | Application |
|---|---|---|---|
| `ink` | Midnight Ink | `#0F1115` | Main text, logo, primary button, active tab, featured Studio plan |
| `paper` | Paper Grey | `#E9E9EB` | Shell and ambient canvas |
| `ember` | Ember Orange | `#F26B1D` | Editorial emphasis, small brand details, visible attention accent |
| `signal` | Signal Lime | `#D7F45B` | Featured benefit, meaningful highlights, accent counter card |
| `blue` | Focus Blue | `#3B82F6` | Active selection, in-progress work, upload/processing |
| `violet` | Decision Violet | `#8B5CF6` | Review/approval-awaiting count and badge |

### 2.2 Surface & Text Tokens

| Role | Value | Usage |
|---|---|---|
| `bg` | `#E9E9EB` | App canvas |
| `surface` | `#F7F7F8` | Shell panels, sidebar background, large cards |
| `raised` | `#FFFFFF` | Inputs, project list, comment rows, dialogs |
| `subtle` | `#F0F1F3` | Secondary control hover, quiet fills |
| `text` | `#0F1115` | Primary copy |
| `text-secondary` | `#33363D` | Body copy |
| `muted` | `#62656D` | Meaningful captions and metadata |
| `border` | `#DCDDE1` | Dividers, inactive card edges |
| `control-border` | `#777B84` | Distinct input or target outline |
| `selected` | `#EAF2FF` | Selection background paired with a blue edge |
| `primary-hover` | `#292D32` | Ink button hover |
| `media` | `#17191E` | Dark proof stage |
| `media-control` | `#262930` | Stage controls and toolbars |
| `media-text` | `#F5F5F6` | Media controls, timestamps, and labels |
| `media-muted` | `#B8BBC4` | Stage secondary copy |
| `focus-ring` | `#A83F08` | Strong high-contrast focus outline with offset |

*Contrast rule:* White on Ember (`3.05:1`) and white on Focus Blue (`3.68:1`) fail small-text AA contrast. Always use dark ink or darker semantic label colors for small copy.

### 2.3 Semantic Status Mapping

Never rely on color alone—every badge includes visible text and an optional icon.

| Status | Dot/Icon | Background | Text |
|---|---|---|---|
| Draft / Not sent | `#8A8D95` | `#F0F1F3` | `#545861` |
| In progress / Uploading / Processing | `#3B82F6` | `#EAF2FF` | `#174EAA` |
| Awaiting review / Approval required | `#8B5CF6` | `#F1EBFF` | `#6336B5` |
| Changes requested / Awaiting payment / Hold | `#E9A11A` | `#FFF4DD` | `#865000` |
| Approved / Resolved / Released | `#22B66B` | `#E4F8EC` | `#12663F` |
| Locked / Revoked / Expired | `#8A8D95` | `#F0F1F3` | `#545861` |
| Failed / Error | `#E44748` | `#FDECEC` | `#A62329` |
| Internal studio note (Phase 16) | `#E9A11A` | `#FFF4DD` | `#865000` |

### 2.4 Signature Gradients

Use sparingly—on the marketing hero wash and at most 1–2 dashboard metric cards:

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

---

## 3. Typography

* **UI, headings, body:** `Geist` (400/500/600)
* **Marketing emphasis:** `Instrument Serif Italic` (400 italic, selective single phrase in large hero headlines only)
* **Featured metrics (optional):** `Doto` (700–800, paired with ordinary text labels)
* **Technical metadata:** `Geist Mono` (timecodes, versions, SHA-256 checksums, file sizes)

Use tabular numerals (`tabular-nums`) for timecodes, counters, quota bars, prices, and version lists.

| Role | Desktop | Tablet | Phone | Weight | Tracking |
|---|---|---|---|---|---|
| Marketing hero | 64/68 | 52/56 | 38/42 | 400 | `-0.050em` |
| Marketing section | 44/49 | 38/44 | 30/36 | 400 | `-0.040em` |
| App page title | 36/42 | 32/38 | 26/32 | 500 | `-0.035em` |
| Project header | 28/34 | 26/32 | 22/28 | 500 | `-0.025em` |
| Section heading | 22/28 | 20/26 | 18/24 | 500 | `-0.020em` |
| Card title / list name | 16/22 | 16/22 | 16/22 | 500–600 | `-0.012em` |
| Body | 15/24 | 15/24 | 15/23 | 400 | `0` |
| Button / input | 14/20 | 14/20 | 16/22 input, 14/20 btn | 500 | `0` |
| Labels & captions | 13/18 | 13/18 | 13/18 | 400–500 | `0` |
| Featured stat | 48/52 | 40/46 | 32/36 | 700 | `-0.035em` |

---

## 4. Layout, Spacing & Tailwind v4 Integration

### 4.1 Responsive Geometry

* **Outer padding:** `24–32px` desktop (`>=1280`), `16–24px` tablet (`768–1279`), `16px` mobile (`<768`).
* **Studio sidebar:** `232–248px` expanded, `64–72px` collapsed rail, mobile drawer `<768px`.
* **Review room:** Full viewport width (`120–144px` page rail + flexible `minmax(0, 1fr)` dark media stage + `320–376px` feedback pane on desktop; horizontal thumbnail strip + full preview + accessible comments drawer on mobile).
* **Radii:** `8px` small controls, `12px` inputs, `16px` cards/rows, `24px` main panels/dialogs, `9999px` pill buttons/badges.
* **Touch targets:** Minimum `44×44px` for interactive controls where practicable. No document-level horizontal overflow at `1440`, `1024`, `390`, or `375px`.

### 4.2 Tailwind v4 Starter (`globals.css`)

Merge into existing `globals.css` and map existing CSS variables to these roles:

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

---

## 5. Phase 15 Screen-by-Screen Implementation

1. **Public Marketing (`/`):** Clean centered header, editorial hero with `.pp-hero-wash` and real proof preview, interactive zero-login demo on dark canvas, workflow cards, MP4 video timestamp demo, pricing cards (Free / Solo white / Studio ink with lime checkmarks), and footer with links to `/tools/watermark` and `/tools/revision-calculator` (once Phase 16 ships).
2. **Auth & Onboarding (`/login`, `/register`, `/onboarding`):** Desktop split layout (55% form max `420px`, 45% muted proof montage), `44–48px` inputs, ink primary CTA. Stack form first on mobile.
3. **Projects Dashboard (`/dashboard`):** Collapsible left nav, page title + single **New project** CTA, compact real-data metric strip (Total, Awaiting review, Needs attention, Approved), and main `.pp-panel` project list with search/status filters. Transform rows into readable cards on mobile.
4. **Studio Project Workspace (`/projects/[projectId]`):** Unified **Overview / Proofs / Delivery** tabs synced to URL.
   * **Overview:** Two-column desktop layout (brief, scope, due date, revision meter, reminder settings on left; review link status, activity feed, and watermark settings on right).
   * **Proofs:** 3-pane artwork-first workstation (left thumbnail rail, center dark `.pp-media-stage` with pins/timeline/compare, right feedback pane). Preserve exact normalized pin math and Range/206 video playback.
   * **Delivery:** Clear separation of Approval status, Payment hold/Pay-to-Unlock link, and Release status. Never display "Download ready" unless server authorizes release.
5. **Anonymous Client Review (`/review/[token]`):** Independent guest surface with zero studio admin navigation. Clean header with workspace/project identity, revision allowance, and **Request changes** / **Approve** actions. Explicit confirmation dialog showing exact latest ordered set and stale `409` recovery.
6. **Settings (`/settings/*`):** Workspace/branding, Watermarks (split controls + live preview), Team, Billing (usage meters + plan cards), and Webhooks (Phase 16).

---

## 6. Accessibility, Motion & Verification (Phase 15)

* **Motion:** Subtle `120–220ms` color/shadow/drawer transitions. Zero decorative motion on media coordinate containers. Respect `prefers-reduced-motion`.
* **Accessibility:** WCAG AA contrast on both light shell and dark stage, visible focus rings, keyboard-accessible dialogs/drawers (focus trap + Escape + restore focus), and text+icon status badges.
* **Quality Gates:** Run `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm test:e2e`, and `pnpm build`. Verify `1440px`, `1024px`, `390px`, and `375px` viewports with zero console/hydration errors.

---

## 7. Phase 15 Task Checklist (`T096–T105`)

* [ ] **T096** Audit existing CSS/primitives/routes and capture baseline screenshots.
* [ ] **T097** Consolidate design tokens and Tailwind v4 theme in `globals.css` / `portal.css`.
* [ ] **T098** Update shared primitives (`Button`, `Card`, `Badge`, `Tabs`, inputs, `Dialog`, `Drawer`, `Toast`, `Skeleton`) and studio shell.
* [ ] **T099** Restyle marketing site, interactive demo, pricing, auth, and onboarding.
* [ ] **T100** Restyle `/dashboard` projects list, filters, metric strip, and New Project dialog.
* [ ] **T101** Restyle Studio Project Workspace (`Overview`, `Proofs`, `Delivery`).
* [ ] **T102** Restyle guest `/review/[token]` desktop and mobile layouts.
* [ ] **T103** Restyle Settings (watermarks, team, billing, upgrade prompts).
* [ ] **T104** Verify contrast, keyboard focus, reduced motion, and responsive edge cases.
* [ ] **T105** Run full regression suite and quality gates.

---

## 8. Phase 16–17 Launch Features UI Specification

Apply these UI patterns as each task in `launch-roadmap.md` (`T106–T120`) is implemented. Keep navigation lean—do not add extra top-level sidebar groups.

### 8.1 PDF Proofing & Vector Markup (`T106–T107`)
* **PDF Page Strip:** Reuse the existing Proofs left thumbnail rail (`120–144px`). Display `Page N / Total`, page thumbnail, and per-page feedback badge.
* **Markup Toolbar:** Floating compact dark pill bar (`#262930`, border `1px solid rgba(255,255,255,0.12)`) anchored at the bottom-center of `.pp-media-stage`.
  * Tools: `Pin` (default), `Rectangle`, `Arrow`, `Freehand`, plus `Undo` and `Cancel` when drawing.
  * Active tool uses `#3B82F6` fill with `#FFFFFF` icon. Drawn shapes use high-contrast stroke (`#F26B1D` or `#D7F45B` with subtle dark halo) so they remain visible on both light and dark artwork.

### 8.2 Approval Certificate Download (`T108`)
* **Studio Delivery Tab & Guest Post-Approval Banner:** Once a project is approved, display a quiet secondary pill button: **`Download Approval Certificate (PDF)`** with a `FileCheck` icon.
* **PDF Layout:** Clean A4/Letter white document with Proof Portal or Studio header, project title, approval UTC timestamp, reviewer identity, agreed scope box, and a bordered monospace table of approved filenames, version numbers, and SHA-256 checksums.

### 8.3 Internal Studio Notes & Passphrase Gate (`T109–T110`)
* **Internal Note Toggle:** In the Studio feedback composer only, add a compact segmented pill or switch: `Client-visible` vs `Internal note`. When `Internal note` is active, tint the composer border/background softly amber (`#FFF4DD`) with a `Lock` icon and helper text: *"Only visible to studio members."*
* **Internal Thread Styling:** Render internal comments in `#FFF4DD` background with `#865000` `Internal` badge so studio members never confuse them with client-visible replies.
* **Passphrase Gate (`/review/[token]`):** Centered white `.pp-panel` (`max-w-md`) on `#E9E9EB` canvas showing workspace logo/name, `Lock` icon, heading *"This review is protected"*, single password/PIN input (`48px` height), and ink **Unlock review** button. Display inline rate-limit/invalid errors without revealing project metadata.

### 8.4 Automated Client "Nudge" Reminders (`T111`)
* **Project Overview / Review Link Card:** Add a compact collapsible section **Client Reminders** with:
  * Switch: `Auto-remind client if no response`
  * Inline selects: `Every [3] days`, `Up to [3] reminders`, and recipient email input.
  * Status line showing `Sent 1 of 3 · Next scheduled: [date]` or `Stopped (client approved)`.

### 8.5 Pay-to-Unlock Link & White-Label Branding (`T112–T113`)
* **Studio Delivery Tab:** Under Payment Hold settings, add inputs for `External Payment URL (https://...)`, `Amount Label` (e.g., `$850 USD`), and optional `Instructions`.
* **Guest `/review/[token]` Callout:** When Approved + Awaiting Payment, render an amber-bordered white card above the locked file list:
  * Badge: `Approved · Payment required`
  * Copy: *"Your deliverables are approved. Complete payment of **[Amount]** to unlock your final originals."*
  * Primary ink pill CTA: **`Pay [Amount] to Unlock`** (opens `paymentUrl` in new tab with `rel="noopener noreferrer"`).
* **White-Label Settings (`/settings/workspace`):** Studio-plan section for workspace logo upload, brand accent hex input, and toggle `Hide "Powered by Proof Portal" badge` (gated with a neutral upgrade prompt on Free/Solo).
* **Viral Guest Footer (Free/Solo):** Subtle centered `13px` muted footer at the bottom of `/review/[token]`: *"Proofed & delivered with **Proof Portal**"* linking to `/?ref=guest-footer`.

### 8.6 Discord & Slack Webhook Settings (`T114`)
* **Settings (`/settings/notifications` or `/settings/webhooks`):** Single `.pp-panel` with:
  * Provider selector (`Slack` / `Discord`), masked URL input (`https://hooks.slack.com/...` or `https://discord.com/api/webhooks/...`), and event checkboxes (`Review opened`, `Feedback submitted`, `Revision requested`, `Project approved`).
  * Primary **Save webhook** button + secondary **Send test notification** button with inline success/error toast.

### 8.7 Public SEO Mini-Tools (`/tools/watermark` & `/tools/revision-calculator`) (`T115`)
* **Layout:** Reuse the marketing header/footer and `.pp-hero-wash` top band. Main workspace sits in a centered `max-w-5xl` white `.pp-panel`.
* **`/tools/watermark`:** Left `320px` options column (text, opacity, size, centered vs tiled) + right dark `.pp-media-stage` live HTML5 Canvas preview + **Download Watermarked Image** button.
* **`/tools/revision-calculator`:** Clean 2-column form (project rate, included rounds, extra rounds, hourly value) + right live result card showing **Estimated Unpaid Scope Creep** and a copyable **Revision Policy Clause** textarea.
* **Conversion Banner:** Directly below each tool, render a clean dark ink (`#0F1115`) CTA banner with `#D7F45B` lime accent button: *"Stop chasing approvals and free revisions — Try Proof Portal Free."*

### 8.8 Free Tier Pricing Card (`T116`)
* **Pricing Section & Billing Settings:** Update the 2-column pricing grid to a clean **3-column grid** on desktop (`Free $0` white surface, `Solo $19/mo` white surface, `Studio $49/mo` featured `#0F1115` ink surface with `#D7F45B` lime checkmarks). Stack cleanly on mobile.