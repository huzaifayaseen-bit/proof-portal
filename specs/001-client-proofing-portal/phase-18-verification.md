# Phase 18 verification

## Local verification

The Playwright global setup builds the application with webpack and runs Next.js on loopback with a fresh PGlite database, private local storage, outbox email and the memory transport. These tests use real HTTP mutations, media processing, browser input and SSE. No synthetic participant generator is involved.

### Quality gates on 22 December 2026

| Check | Result |
| --- | --- |
| `pnpm typecheck` | Passed |
| `pnpm lint` | Passed |
| `pnpm test` | 44 passed in 23 files. The room authorization and SSE tests also passed again after the final projection change. |
| `pnpm build` | Passed with webpack, 44 static pages plus dynamic routes |
| `pnpm test:e2e` | Final full run passed all 20 tests in 4.2 minutes, 10 desktop and 10 mobile |

The first full browser run exposed a Playwright tab setup error and a mobile landing timing failure. The tab test now uses a dedicated browser context and starts the second stroke away from the existing clickable pin. The original landing threshold remains unchanged. The rerun uses `PP_REUSE_BUILD=1` with the freshly built production output. Omit this switch for a normal clean test run.

- [Three-session PDF review](../../tests/e2e/phase-18-collaboration.spec.ts) uses an authenticated studio browser and two independent guest contexts on one link. The guests use different viewport sizes. The mobile project switches the studio to a 375 px touch viewport. It checks live geometry, normalized pointers, presence, zoom and page following, exit, simultaneous feedback, typing, mentions, offline recovery, replies, resolve, reopen, foreign tenant denial and revocation.
- [Frame review](../../tests/e2e/phase-18-video.spec.ts) exercises a real MP4, a second tab, a followed seek, Escape, timestamp-scoped arrow and freehand previews, persistence and disconnect. The [frame capture](screenshots/phase-18/desktop/frame.png) shows a committed arrow and a guest drawing on the same frame.
- [Room integration](../../tests/integration/phase18-rooms.test.ts) checks a locked passphrase, a foreign workspace, an invalid page, forged role data, version isolation, internal visibility, idempotent pin retries and a link whose database expiry changes while connected.
- Browser evidence is in [desktop studio](screenshots/phase-18/desktop/studio.png), [Maya](screenshots/phase-18/desktop/maya.png), [Iman](screenshots/phase-18/desktop/iman.png) and [mobile studio](screenshots/phase-18/mobile/studio.png). The studio captures show drafts before submission. Guest captures show saved comments and remote pointers.

## Hosted verification — pending

No hosted rehearsal, load test or production deployment was performed. A successful local run does not exercise Supabase or multi-worker delivery.

1. Use a dedicated staging project with private Realtime Broadcast enabled. Check policies on `realtime.messages` for unintended public, anon or authenticated access. The portal’s server-only service role subscribes to private topics. Browser clients require no Supabase grants or database publication.
2. Supply the same `TOKEN_SIGNING_SECRET`, shared PostgreSQL database, storage configuration and `APP_URL` to two long-lived Node workers. Set `REALTIME_PROVIDER=supabase`, `SUPABASE_REALTIME_URL=https://<ref>.supabase.co` and `SUPABASE_REALTIME_SERVICE_ROLE_KEY` to the staging service-role JWT in server secret storage. Never use NEXT_PUBLIC variables. Existing storage credentials are separate.
3. Allow outbound HTTPS and WebSocket traffic to Supabase. Configure the proxy for unbuffered SSE, keepalive beyond the ten-second heartbeat, redaction of review URLs, trusted forwarding headers and distributed rate limits. Local request counters are per worker. Synchronize worker clocks.
4. Route a studio to worker A and two guests to worker B. Confirm bidirectional cursor, draw, typing, presence and follow updates before the four-second heartbeat. Post from a worker without a subscriber to exercise REST delivery. Verify each pin persists once, internal bodies never appear in guest frames, and revocation closes an already-open guest stream on the other worker.
5. Restart one worker and interrupt the relay. Check reconnection, stale removal, invalidation after resubscribe and authoritative project state after recovery. Inspect Supabase channel quotas, Postgres pool saturation and event latency at the intended room size. Confirm no service secret appears in browser traffic or client bundles. Record actual worker IDs, timing, test date and evidence here before sign-off.

See [Supabase Broadcast](https://supabase.com/docs/guides/realtime/broadcast) and [Realtime authorization](https://supabase.com/docs/guides/realtime/authorization).
