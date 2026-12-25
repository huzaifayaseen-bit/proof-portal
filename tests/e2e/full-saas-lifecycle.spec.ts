import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import ffmpeg from "ffmpeg-static";
import sharp from "sharp";
import Stripe from "stripe";

test("owner upgrades, publishes two versions and releases approved originals", async ({
  page,
  browser,
  isMobile,
}) => {
  test.setTimeout(120000);
  const button = (p: Page, name: string) =>
    p.getByRole("button", { name, exact: true });
  const click = (p: Page, name: string) => button(p, name).click();
  const email = randomUUID() + "@example.org";
  await page.goto("/register");
  await page.getByLabel("Your name").fill("Lee");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("offline-password");
  await click(page, "Create account");
  await page.getByLabel("Studio name").fill("North Studio");
  await click(page, "Continue");
  await page.getByLabel("Project title").fill("Spring proofs");
  await page.getByLabel("Client name").fill("Ari");
  await page.locator('input[name="paymentRequired"]').uncheck();
  await click(page, "Open dashboard");
  if (isMobile) await click(page, "Open navigation");
  await page.getByRole("link", { name: "Billing" }).click();
  await expect(page.getByText("Trial · trialing")).toBeVisible();
  const { workspaceId } = await (
    await page.request.get("/api/billing/subscription")
  ).json();
  const stripe = new Stripe("sk_test_offline");
  const customer = "cus_" + workspaceId,
    subscription = "sub_" + workspaceId;
  const webhook = async (type: string, object: object, id = randomUUID()) => {
    const payload = JSON.stringify({ id, type, data: { object } });
    const signature = stripe.webhooks.generateTestHeaderString({
      payload,
      secret: process.env.E2E_WEBHOOK_SECRET!,
    });
    const response = await page.request.post("/api/webhooks/stripe", {
      data: payload,
      headers: {
        "stripe-signature": signature,
        "content-type": "application/json",
      },
    });
    expect(response.status()).toBe(200);
    return response.json();
  };
  await webhook("checkout.session.completed", {
    metadata: { workspaceId, planTier: "solo", billingInterval: "monthly" },
    payment_status: "paid",
    customer,
    subscription,
  });
  if (isMobile) await click(page, "Open navigation");
  await page.getByRole("link", { name: "Team" }).click();
  const invite = async () => {
    await page.getByLabel("Email").fill("guest@example.org");
    await click(page, "Send invitation");
  };
  await invite();
  await expect(page.locator("main").getByRole("alert")).toContainText(
    "All team seats",
  );
  if (isMobile) await click(page, "Open navigation");
  await page.getByRole("link", { name: "Billing", exact: true }).click();
  await click(page, "Annual");
  await expect(page.getByText("$468", { exact: true })).toBeVisible();
  await webhook("customer.subscription.updated", {
    id: subscription,
    customer,
    status: "active",
    items: { data: [{ price: { id: "price_studio_annual" } }] },
  });
  await page.reload();
  await expect(page.getByText("Studio · active")).toBeVisible();
  const failed = randomUUID();
  await webhook("invoice.payment_failed", { customer, subscription }, failed);
  expect(
    (
      await webhook(
        "invoice.payment_failed",
        { customer, subscription },
        failed,
      )
    ).deduplicated,
  ).toBe(true);
  await page.reload();
  await expect(page.locator("main").getByRole("alert")).toContainText(
    "Payment failed",
  );
  await webhook("invoice.paid", { customer, subscription });
  if (isMobile) await click(page, "Open navigation");
  await page.getByRole("link", { name: "Team" }).click();
  await invite();
  await expect(page.getByText("Pending invitations")).toBeVisible();
  if (isMobile) await click(page, "Open navigation");
  await page.getByRole("link", { name: "Projects" }).click();
  await page.getByRole("link", { name: "Spring proofs" }).click();
  await expect(page.getByText("No proofs yet")).toBeVisible();
  const path = "/api" + new URL(page.url()).pathname;
  expect(
    (
      await page.request.patch(path, {
        data: { revisionLimit: 2, clientEmail: "ari@example.org" },
      })
    ).ok(),
  ).toBeTruthy();
  const image = (background: string) =>
    sharp({ create: { width: 520, height: 320, channels: 3, background } })
      .png()
      .toBuffer();
  const final = await image("steelblue");
  async function upload(buffer: Buffer, next = false, video = false) {
    if (video) await click(page, "Add pages");
    const result = page.waitForResponse(
      (r) =>
        r.url().endsWith(path + "/assets") && r.request().method() === "POST",
    );
    await page
      .locator("input[type=file]")
      .nth(next ? 1 : 0)
      .setInputFiles({
        name: video ? "reel.mp4" : "cover.png",
        mimeType: video ? "video/mp4" : "image/png",
        buffer,
      });
    const response = await result;
    expect(response.status()).toBe(201);
    return response.json();
  }
  const first = await upload(await image("gold"));
  expect(
    (await page.request.get("/api/assets/" + first.id + "/download")).status(),
  ).toBe(403);
  const movie = execFileSync(
    ffmpeg!,
    [
      "-v",
      "error",
      "-f",
      "lavfi",
      "-i",
      "color=c=blue:s=320x240:d=1",
      "-c:v",
      "libx264",
      "-movflags",
      "frag_keyframe+empty_moov",
      "-f",
      "mp4",
      "pipe:1",
    ],
    { windowsHide: true },
  );
  await upload(movie, false, true);
  await expect(page.locator("video")).toBeVisible();
  await click(page, "Share Review Link");
  await click(page, "Create review link");
  const link = await page.getByLabel(/Copy this link/).inputValue();
  await click(page, "Close sharing");
  const client = await browser.newPage({
    viewport: page.viewportSize(),
    isMobile,
    hasTouch: isMobile,
  });
  try {
    await client.goto(link);
    const comment = async (text: string) => {
      await client.locator("aside form").getByLabel("Your name").fill("Ari");
      await client.locator("aside textarea:visible").fill(text);
      if (isMobile) await page.getByRole("button", { name: /^Feedback \(/ }).click();
      await click(client, "Post comment");
      if (isMobile) await click(client, "Close feedback drawer");
      await expect(page.getByText(text, { exact: true })).toBeVisible({
        timeout: 3000,
      });
      if (isMobile) await click(page, "Close feedback drawer");
    };
    await page.locator(".page-item").nth(0).click();
    if (isMobile) await button(client, "Place pin").tap();
    else await click(client, "Place pin");
    await comment("Lift the shadows");
    for (const p of [page, client])
      await p.locator(".page-item").nth(1).click();
    await client.locator("video").evaluate((v: HTMLVideoElement) => {
      v.currentTime = 0.4;
    });
    await click(client, "Add comment");
    await comment("Hold this frame");
    for (const p of [page, client])
      await p.locator(".page-item").nth(0).click();
    async function requestChanges() {
      await click(client, "Request changes");
      await client.getByRole("dialog").getByLabel("Your name").fill("Ari");
      await click(client, "Confirm request");
    }
    await requestChanges();
    await expect(page.getByText("1 of 2 revisions used")).toBeVisible();
    await upload(final, true);
    await click(page, "Compare versions");
    await expect(page.getByLabel("Reveal earlier version")).toBeVisible();
    await click(page, "Back to feedback");
    await click(client, "Review latest set");
    await click(client, "v2");
    await requestChanges();
    await expect(client.getByText(/Revision limit reached/)).toBeVisible();
    await expect(button(client, "Request changes")).toHaveCount(0);
    await click(client, "Approve proofs");
    await client.getByRole("dialog").getByLabel("Your name").fill("Ari");
    await click(client, "Confirm approval");
    await expect(
      client.getByText("Ready to download", { exact: true }),
    ).toBeVisible();
    await expect(page.getByText("Approved · Revisions closed")).toBeVisible();
    await click(client, "Download originals");
    const download = client.waitForEvent("download");
    await client
      .locator(".row")
      .filter({ hasText: "cover.png" })
      .getByRole("button", { name: "Download high resolution" })
      .click();
    expect(await readFile(await (await download).path())).toEqual(final);
    await expect
      .poll(async () =>
        (await (await page.request.get("/api/notifications")).json())
          .filter((n: { status: string }) => n.status === "sent")
          .map((n: { eventType: string }) => n.eventType),
      )
      .toEqual(
        expect.arrayContaining([
          "comment_added",
          "revision_requested",
          "version_published",
          "project_approved",
          "workspace_invite",
        ]),
      );
    for (const p of [page, client])
      expect(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    page.once("dialog", (d) => d.accept());
    await click(page, "Share");
    await click(page, "Revoke");
    await expect(client.getByText("Review unavailable")).toBeVisible();
  } finally {
    await client.close();
  }
});
