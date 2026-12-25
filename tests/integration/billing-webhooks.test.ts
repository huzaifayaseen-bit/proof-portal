import { proof } from "./proof";
import { assetVersions } from "@/db/schema";
import { POST as issue } from "@/app/api/projects/[projectId]/review-links/route";
import { POST as upload } from "@/app/api/projects/[projectId]/assets/route";
import { POST as portal } from "@/app/api/billing/portal/route";
import { beforeAll, test, expect, vi } from "vitest";
import { setup, studio, request, ctx } from "./fixture";
import { POST as hook } from "@/app/api/webhooks/stripe/route";
import { GET } from "@/app/api/billing/subscription/route";
import { POST as checkout } from "@/app/api/billing/checkout/route";
import { POST as simulate } from "@/app/api/billing/simulate/route";
import { POST as invite } from "@/app/api/workspace/invites/route";
import { POST as create } from "@/app/api/projects/route";
import { PATCH as workspace } from "@/app/api/workspace/route";
import { database } from "@/db/runtime";
import { subscriptions, billingWebhookEvents } from "@/db/schema";
import { eq } from "drizzle-orm";
import { simulator } from "@/adapters/billing/simulator";
beforeAll(async () => {
  await setup();
  vi.stubEnv("BILLING_PROVIDER", "simulator");
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", "local-hook");
}, 60000);
test("signed sync, tenant-scoped quotas and recovery", async () => {
  const { workspaceId, cookie } = await studio("Agency");
  const read = async () => (await GET(request(cookie), ctx())).json();
  const project = () =>
    create(request(cookie, { title: "Poster", clientName: "Mia" }), ctx());
  const seat = () =>
    invite(
      request(cookie, { email: "sam@example.org", role: "member" }),
      ctx(),
    );
  const brand = () =>
    workspace(
      request(cookie, { defaultWatermarkText: "Custom" }, "PATCH"),
      ctx(),
    );
  expect((await seat()).status).toBe(403);
  expect((await brand()).status).toBe(403);
  expect(
    (await Promise.all([project(), project()])).map((r) => r.status).sort(),
  ).toEqual([201, 403]);
  const input = { planTier: "solo", billingInterval: "annual" };
  expect(
    (await (await checkout(request(cookie, input), ctx())).json()).checkoutUrl,
  ).toContain("simulate=checkout");
  const adapter = simulator("local-hook", "http://localhost");
  const send = ({ raw, signature }: { raw: string; signature: string }) =>
    hook(
      new Request("http://localhost", {
        method: "POST",
        body: raw,
        headers: { "stripe-signature": signature },
      }),
      ctx(),
    );
  const event = adapter.event("checkout.session.completed", {
    customer: "cus_A",
    subscription: "sub_A",
    metadata: { workspaceId, ...input },
    payment_status: "paid",
  });
  expect((await send({ ...event, raw: event.raw + " " })).status).toBe(400);
  const results = await Promise.all([send(event), send(event)]);
  expect(await Promise.all(results.map((r) => r.json()))).toContainEqual({
    received: true,
    deduplicated: true,
  });
  const db = await database();
  expect(await db.$count(billingWebhookEvents)).toBe(1);
  expect(await read()).toMatchObject({ ...input, status: "active" });
  expect(
    (await (await portal(request(cookie, {}), ctx())).json()).portalUrl,
  ).toContain("simulate=portal");
  expect((await seat()).status).toBe(403);
  const invoice = (type: string) =>
    send(adapter.event(type, { subscription: "sub_A", customer: "cus_A" }));
  await invoice("invoice.payment_failed");
  const due = await read();
  expect(due.status).toBe("past_due");
  expect((await project()).status).toBe(201);
  await db
    .update(subscriptions)
    .set({ graceEndsAt: new Date(0) })
    .where(eq(subscriptions.workspaceId, workspaceId));
  await invoice("invoice.payment_failed");
  expect((await project()).status).toBe(403);
  await invoice("invoice.paid");
  expect(await read()).toMatchObject({ status: "active", graceEndsAt: null });
  await send(
    adapter.event("customer.subscription.updated", {
      id: "sub_A",
      customer: "cus_A",
      metadata: { planTier: "studio", billingInterval: "monthly" },
      status: "active",
      cancel_at_period_end: false,
    }),
  );
  expect((await seat()).status).toBe(201);
  expect((await brand()).status).toBe(200);
  await send(
    adapter.event("customer.subscription.deleted", {
      id: "sub_A",
      customer: "cus_A",
    }),
  );
  await send(event);
  expect((await project()).status).toBe(403);
  expect((await read()).status).toBe("canceled");
  expect(
    (await simulate(request(cookie, { ...input, action: "checkout" }), ctx()))
      .status,
  ).toBe(200);
  expect((await read()).status).toBe("active");
});

test("local checkout requires explicit simulator opt-in and activates Studio on confirmation", async () => {
  const { cookie, workspaceId } = await studio("LocalBilling");
  const read = async () => (await GET(request(cookie), ctx())).json();
  const plan = { planTier: "studio", billingInterval: "monthly" };
  const start = () => checkout(request(cookie, plan), ctx());
  const confirm = () =>
    simulate(request(cookie, { ...plan, action: "checkout" }), ctx());
  vi.stubEnv("BILLING_PROVIDER", undefined);
  try {
    expect(await read()).toMatchObject({
      simulator: false,
      billingConfigured: false,
    });
    expect((await start()).status).toBe(403);
    expect((await confirm()).status).toBe(403);
  } finally {
    vi.stubEnv("BILLING_PROVIDER", "simulator");
  }
  expect(await read()).toMatchObject({
    simulator: true,
    billingConfigured: true,
  });
  const { checkoutUrl } = await (await start()).json();
  expect(Object.fromEntries(new URL(checkoutUrl).searchParams)).toEqual({
    workspaceId,
    plan: "studio",
    interval: "monthly",
    simulate: "checkout",
  });
  expect((await confirm()).status).toBe(200);
  expect(await read()).toMatchObject({ ...plan, status: "active" });
});

test("Stripe SDK rejects a forged signature and simulator access", async () => {
  vi.stubEnv("BILLING_PROVIDER", "stripe");
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_offline");
  const response = await hook(
    new Request("http://localhost", {
      method: "POST",
      body: "{}",
      headers: { "stripe-signature": "t=0,v1=forged" },
    }),
    ctx(),
  );
  expect(response.status).toBe(400);
  const { cookie } = await studio("NoSimulation");
  expect(
    (await simulate(request(cookie, { action: "invoice.paid" }), ctx())).status,
  ).toBe(403);
});

test("originals consume quota across versions and cancellation blocks sharing and uploads", async () => {
  const s = await proof("Quota");
  const db = await database();
  const p = ctx({ projectId: s.projectId });
  const publish = () => {
    const form = new FormData();
    form.set(
      "file",
      new File([new Uint8Array(s.bytes)], "proof.png", { type: "image/png" }),
    );
    form.set("assetId", s.version.assetId);
    return upload(request(s.cookie, form), p);
  };
  await db
    .update(assetVersions)
    .set({ originalSizeBytes: 2147483648n })
    .where(eq(assetVersions.id, s.version.id));
  expect((await publish()).status).toBe(413);
  expect((await s.patch({ watermarkText: "Private" })).status).toBe(403);
  await db
    .update(subscriptions)
    .set({ status: "canceled" })
    .where(eq(subscriptions.workspaceId, s.workspaceId));
  expect((await issue(request(s.cookie, {}), p)).status).toBe(403);
  expect((await publish()).status).toBe(403);
  expect(
    await db.$count(
      assetVersions,
      eq(assetVersions.workspaceId, s.workspaceId),
    ),
  ).toBe(1);
});
