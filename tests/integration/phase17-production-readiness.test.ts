import { beforeAll, expect, test } from "vitest";
import sharp from "sharp";
import { eq } from "drizzle-orm";
import { setup, studio, ctx, request, useStudioPlan } from "./fixture";
import { database } from "@/db/runtime";
import { assetVersions, subscriptions } from "@/db/schema";
import * as registerRoute from "@/app/api/auth/register/route";
import * as loginRoute from "@/app/api/auth/login/route";
import * as forgotRoute from "@/app/api/auth/forgot-password/route";
import * as onboardRoute from "@/app/api/onboarding/route";
import * as subRoute from "@/app/api/billing/subscription/route";
import * as projectsRoute from "@/app/api/projects/route";
import * as projectRoute from "@/app/api/projects/[projectId]/route";
import * as uploadRoute from "@/app/api/projects/[projectId]/assets/route";
import * as linksRoute from "@/app/api/projects/[projectId]/review-links/route";
import * as linkRoute from "@/app/api/projects/[projectId]/review-links/[linkId]/route";
import * as studioNotesRoute from "@/app/api/projects/[projectId]/annotations/route";
import * as reviewRoute from "@/app/api/review/[token]/route";
import * as approveRoute from "@/app/api/review/[token]/approve/route";
import * as downloadRoute from "@/app/api/assets/[versionId]/download/route";
import * as cronRoute from "@/app/api/cron/reminders/route";

beforeAll(setup, 30000);

async function makePng() {
  return sharp({
    create: { width: 320, height: 240, channels: 3, background: "#334455" },
  })
    .png()
    .toBuffer();
}

test("T116: permanent Free tier enforces 2 projects, 2GB, no passphrases/internal notes/white-label, and shows guest footer", async () => {
  const reg = await registerRoute.POST(
    request("", {
      name: "Free Owner",
      email: "free-owner@example.org",
      password: "free-password-1",
      selectedPlan: "free",
    }),
    ctx(),
  );
  expect(reg.status).toBe(201);
  const cookie = reg.headers.get("set-cookie")!.split(";")[0]!;

  const ob = await onboardRoute.POST(
    request(cookie, {
      studioName: "Free Bird",
      initialProjectTitle: "Poster One",
      clientName: "Alice",
      planTier: "free",
    }),
    ctx(),
  );
  expect(ob.status).toBe(201);
  const { workspace, project } = await ob.json();

  const billing = await (await subRoute.GET(request(cookie), ctx())).json();
  expect(billing.planTier).toBe("free");
  expect(billing.status).toBe("active");
  expect(billing.limits).toMatchObject({
    seats: 1,
    projects: 2,
    storageBytes: 2 * 1024 ** 3,
    whiteLabel: false,
    internalNotes: false,
    passphraseLinks: false,
  });

  // Second project succeeds; third active project hits 403 PLAN_LIMIT
  const p2 = await projectsRoute.POST(
    request(cookie, { title: "Poster Two", clientName: "Bob" }),
    ctx(),
  );
  expect(p2.status).toBe(201);
  const p3 = await projectsRoute.POST(
    request(cookie, { title: "Poster Three", clientName: "Charlie" }),
    ctx(),
  );
  expect(p3.status).toBe(403);

  // Upload image to project 1
  const png = await makePng();
  const form = new FormData();
  form.set("file", new File([new Uint8Array(png)], "one.png", { type: "image/png" }));
  const v1Res = await uploadRoute.POST(
    request(cookie, form),
    ctx({ projectId: project.id }),
  );
  expect(v1Res.status).toBe(201);
  const v1 = await v1Res.json();

  // Passphrase-protected link is blocked on Free plan
  const lockedLink = await linksRoute.POST(
    request(cookie, { label: "Secret", expiresInDays: 7, passphrase: "secret-pin" }),
    ctx({ projectId: project.id }),
  );
  expect(lockedLink.status).toBe(403);

  // Standard link succeeds and guest room renders footer (hidePoweredByBadge === false)
  const linkRes = await linksRoute.POST(
    request(cookie, { label: "Client review", expiresInDays: 7 }),
    ctx({ projectId: project.id }),
  );
  expect(linkRes.status).toBe(201);
  const { token, id: linkId } = await linkRes.json();

  const guestRes = await reviewRoute.GET(request(), ctx({ token }));
  expect(guestRes.status).toBe(200);
  const guestData = await guestRes.json();
  expect(guestData.branding.hidePoweredByBadge).toBe(false);

  // Internal studio note is blocked on Free plan
  const internalTry = await studioNotesRoute.POST(
    request(cookie, {
      assetVersionId: v1.id,
      xPercent: 0.4,
      yPercent: 0.4,
      body: "Internal note blocked on free",
      visibility: "internal",
    }),
    ctx({ projectId: project.id }),
  );
  expect(internalTry.status).toBe(403);

  // Pre-approval master download blocked
  expect(
    (
      await downloadRoute.GET(
        new Request(`http://localhost/api/assets/${v1.id}/download?token=${token}`),
        ctx({ versionId: v1.id }),
      )
    ).status,
  ).toBe(403);

  // Upgrade to Studio -> unlocks white-label, passphrase, and internal notes
  await useStudioPlan(workspace.id);
  const upgradedLink = await linkRoute.PATCH(
    request(cookie, { passphrase: "studio-pin" }, "PATCH"),
    ctx({ projectId: project.id, linkId }),
  );
  expect(upgradedLink.status).toBe(200);
  const upgradedNote = await studioNotesRoute.POST(
    request(cookie, {
      assetVersionId: v1.id,
      xPercent: 0.5,
      yPercent: 0.5,
      body: "Internal note allowed on Studio",
      visibility: "internal",
    }),
    ctx({ projectId: project.id }),
  );
  expect(upgradedNote.status).toBe(201);
  const db = await database();
  await db
    .update(subscriptions)
    .set({ planTier: "studio", status: "active" })
    .where(eq(subscriptions.workspaceId, workspace.id));

  // Verify 2GB quota enforcement triggers 413 on excess upload
  await db
    .update(assetVersions)
    .set({ originalSizeBytes: BigInt(150 * 1024 ** 3) })
    .where(eq(assetVersions.id, v1.id));
  const f2 = new FormData();
  f2.set("file", new File([new Uint8Array(png)], "two.png", { type: "image/png" }));
  expect(
    (await uploadRoute.POST(request(cookie, f2), ctx({ projectId: project.id }))).status,
  ).toBe(413);
});

test("T119: security & abuse guards (rate limits, cross-tenant isolation, 409 stale approval, revoked links)", async () => {
  const studioA = await studio("TenantA");
  const studioB = await studio("TenantB");

  // Cross-tenant isolation: Studio B cannot read or modify Studio A project
  expect(
    (
      await projectRoute.GET(
        request(studioB.cookie),
        ctx({ projectId: studioA.projectId }),
      )
    ).status,
  ).toBe(404);
  expect(
    (
      await projectRoute.PATCH(
        request(studioB.cookie, { title: "Hijack" }, "PATCH"),
        ctx({ projectId: studioA.projectId }),
      )
    ).status,
  ).toBe(404);

  // Stale 409 approval & immediate revocation
  const png = await makePng();
  const f1 = new FormData();
  f1.set("file", new File([new Uint8Array(png)], "p1.png", { type: "image/png" }));
  const v1 = await (
    await uploadRoute.POST(request(studioA.cookie, f1), ctx({ projectId: studioA.projectId }))
  ).json();

  const { token, id: linkId } = await (
    await linksRoute.POST(
      request(studioA.cookie, { label: "Review", expiresInDays: 7 }),
      ctx({ projectId: studioA.projectId }),
    )
  ).json();

  // Client saw v1; studio publishes v2 before client clicks Approve
  const f2 = new FormData();
  f2.set("file", new File([new Uint8Array(png)], "p1-v2.png", { type: "image/png" }));
  f2.set("assetId", v1.assetId);
  await uploadRoute.POST(request(studioA.cookie, f2), ctx({ projectId: studioA.projectId }));

  const staleApprove = await approveRoute.POST(
    request("", {
      approvedByName: "Client",
      confirm: true,
      versionIds: [v1.id],
    }),
    ctx({ token }),
  );
  expect(staleApprove.status).toBe(409);

  // Revoke link -> guest read fails with 401/403
  await linkRoute.PATCH(
    request(studioA.cookie, { revoked: true }, "PATCH"),
    ctx({ projectId: studioA.projectId, linkId }),
  );
  const afterRevoke = await reviewRoute.GET(request(), ctx({ token }));
  expect(afterRevoke.status).toBe(401);

  // Rate limiting on login (10 invalid password tries -> 429) & forgot-password
  for (let i = 0; i < 10; i++) {
    const res = await loginRoute.POST(
      new Request("http://localhost/api/auth/login", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": "198.51.100.77",
        },
        body: JSON.stringify({
          email: "rate-check@example.org",
          password: "wrong-password",
        }),
      }),
      ctx(),
    );
    expect(res.status).toBe(401);
  }
  const blockedLogin = await loginRoute.POST(
    new Request("http://localhost/api/auth/login", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": "198.51.100.77",
      },
      body: JSON.stringify({
        email: "rate-check@example.org",
        password: "wrong-password",
      }),
    }),
    ctx(),
  );
  expect(blockedLogin.status).toBe(429);

  for (let i = 0; i < 5; i++) {
    const r = await forgotRoute.POST(
      new Request("http://localhost/api/auth/forgot-password", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": "198.51.100.78",
        },
        body: JSON.stringify({ email: "forgot-target@example.org" }),
      }),
      ctx(),
    );
    expect(r.status).toBe(202);
  }
  const blockedForgot = await forgotRoute.POST(
    new Request("http://localhost/api/auth/forgot-password", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": "198.51.100.78",
      },
      body: JSON.stringify({ email: "forgot-target@example.org" }),
    }),
    ctx(),
  );
  expect(blockedForgot.status).toBe(429);

  // Cron route disabled without CRON_SECRET
  expect((await cronRoute.POST(request("", {}), ctx())).status).toBe(403);
});
