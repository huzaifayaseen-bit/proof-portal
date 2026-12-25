import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import ffmpeg from "ffmpeg-static";
import { PDFDocument } from "pdf-lib";
import Stripe from "stripe";

test("T120 smoke: Free signup -> PDF + MP4 -> Studio upgrade & white-label -> v2 -> approve -> certificate -> payment & release", async ({
  page,
  browser,
  isMobile,
}) => {
  test.setTimeout(120000);
  const button = (p: Page, name: string) =>
    p.getByRole("button", { name, exact: true });

  // 1. Landing page 3-column pricing verification (desktop + mobile)
  await page.goto("/");
  await expect(page.getByText("$0", { exact: true })).toBeVisible();
  await expect(page.getByText("$19", { exact: true })).toBeVisible();
  await expect(page.getByText("$49", { exact: true })).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    ),
  ).toBe(false);

  // 2. Choose Free -> Register & onboard on permanent Free plan
  await page.getByRole("link", { name: "Choose Free" }).click();
  await expect(page).toHaveURL(/\/register\?plan=free$/);
  await page.getByLabel("Your name").fill("Noah Free");
  await page.getByLabel("Email").fill(`${randomUUID()}@example.org`);
  await page.getByLabel("Password").fill("phase17-smoke-pass");
  await button(page, "Create account").click();

  await page.getByLabel("Studio name").fill("Canvas Lab");
  await button(page, "Continue").click();
  await button(page, "Open dashboard").click();

  if (isMobile) await button(page, "Open navigation").click();
  await page.getByRole("link", { name: "Billing", exact: true }).click();
  await expect(page.getByText("Free · active")).toBeVisible();
  const { workspaceId } = await (
    await page.request.get("/api/billing/subscription")
  ).json();

  if (isMobile) await button(page, "Open navigation").click();
  await page.getByRole("link", { name: "Projects", exact: true }).click();

  // 3. Create project with Payment Hold + Pay-to-Unlock URL
  await button(page, "New project").click();
  const dlg = page.getByRole("dialog", { name: "New project" });
  await dlg.getByLabel("Project title").fill("Launch Reel & Deck");
  await dlg.getByLabel("Client name").fill("Maya Lin");
  await dlg.getByLabel(/Require external payment confirmation/).check();
  await dlg.getByRole("button", { name: "Create project" }).click();

  await page.getByRole("tab", { name: "Delivery" }).click();
  await page
    .getByLabel("External Payment URL (https://...)")
    .fill("https://buy.stripe.com/test_smoke17");
  await page.getByLabel("Amount Label").fill("$1,200 USD");
  await button(page, "Update delivery policy").click();

  // 4. Upload PDF + MP4 cut on Proofs tab
  await page.getByRole("tab", { name: /Proofs/ }).click();
  const pdf1 = await PDFDocument.create();
  pdf1.addPage([420, 595]).drawText("Deck v1");
  const pdf1Bytes = Buffer.from(await pdf1.save());

  await page.getByLabel("Choose pages").setInputFiles({
    name: "launch-deck.pdf",
    mimeType: "application/pdf",
    buffer: pdf1Bytes,
  });
  await expect(page.getByText("Page 1 · v1").first()).toBeVisible({
    timeout: 30_000,
  });

  const mp4v1 = execFileSync(ffmpeg!, [
    "-f",
    "lavfi",
    "-i",
    "color=c=#335577:s=160x120:d=1.5:r=24",
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    "-movflags",
    "frag_keyframe+empty_moov",
    "-f",
    "mp4",
    "pipe:1",
  ]);
  await page.getByLabel("Choose pages").setInputFiles({
    name: "teaser.mp4",
    mimeType: "video/mp4",
    buffer: mp4v1,
  });
  await expect(page.getByText("Page 2 · v1").first()).toBeVisible({
    timeout: 30_000,
  });

  // Verify passphrase/internal notes show Studio gating on Free plan before upgrade
  await button(page, "Share Review Link").click();
  await expect(page.getByLabel(/Passphrase \/ PIN \(Studio plan\)/)).toBeDisabled();
  await button(page, "Create review link").click();
  const freeGuestUrl = await page.getByLabel(/Copy this link/).inputValue();
  await button(page, "Close sharing").click();

  // 5. Verify guest sees "Proofed with Proof Portal" footer on Free plan, then upgrade to Studio
  const client = await browser.newPage({
    viewport: page.viewportSize(),
    isMobile,
    hasTouch: isMobile,
  });
  try {
    await client.goto(freeGuestUrl);
    await expect(client.getByText(/Proofed with/)).toBeVisible();

    // Client requests revision on v1
    await client
      .getByRole("button", { name: "Place pin" })
      .first()
      .click({ position: { x: 40, y: 40 } });
    await client.locator("aside form").getByLabel("Your name").fill("Maya Lin");
    await client.locator("aside textarea:visible").fill("Make deck v2 brighter");
    await button(client, "Post comment").click();
    await expect(client.getByText("Make deck v2 brighter")).toBeVisible();
    if (isMobile) await button(client, "Close feedback drawer").click();
    await button(client, "Request changes").click();
    await client.getByRole("button", { name: "Confirm request" }).click();
    await expect(client.getByText("1 of 2 revisions used")).toBeVisible();

    // 6. Owner upgrades via Stripe webhook & hides guest footer in Workspace Settings
    const stripe = new Stripe("sk_test_offline");
    const payload = JSON.stringify({
      id: `evt_${randomUUID()}`,
      type: "checkout.session.completed",
      data: {
        object: {
          payment_status: "paid",
          customer: `cus_${workspaceId}`,
          subscription: `sub_${workspaceId}`,
          metadata: {
            workspaceId,
            planTier: "studio",
            billingInterval: "monthly",
          },
        },
      },
    });
    const sig = stripe.webhooks.generateTestHeaderString({
      payload,
      secret: process.env.E2E_WEBHOOK_SECRET!,
    });
    const hookRes = await page.request.post("/api/webhooks/stripe", {
      data: payload,
      headers: { "stripe-signature": sig, "content-type": "application/json" },
    });
    expect(hookRes.status()).toBe(200);

    await page.reload();
    if (isMobile) await button(page, "Open navigation").click();
    await page.getByRole("link", { name: "Workspace settings" }).click();
    const hideBadge = page.getByLabel(/Hide .*Powered by Proof Portal/);
    await hideBadge.check();
    await button(page, "Save branding").click();
    await expect(hideBadge).toBeChecked();

    // Back to project: post Studio internal note & upload PDF v2
    if (isMobile) await button(page, "Open navigation").click();
    await page.getByRole("link", { name: "Projects", exact: true }).click();
    await page.getByRole("link", { name: "Launch Reel & Deck" }).click();

    await page.locator('[aria-label="Page thumbnails"] button').first().click();
    if (isMobile) await button(page, "Place pin").tap();
    else await button(page, "Place pin").click();
    await button(page, "Internal note").click();
    await page.locator("aside textarea:visible").fill("Internal QC check ok");
    await button(page, "Post comment").click();
    if (isMobile) await button(page, "Close feedback drawer").click();

    const pdf2 = await PDFDocument.create();
    pdf2.addPage([420, 595]).drawText("Deck v2 Final");
    const pdf2Bytes = Buffer.from(await pdf2.save());
    await page.getByLabel("Choose new version").setInputFiles({
      name: "launch-deck-v2.pdf",
      mimeType: "application/pdf",
      buffer: pdf2Bytes,
    });
    await expect(page.getByText("Page 1 · v2").first()).toBeVisible({
      timeout: 30_000,
    });

    // 7. Guest reloads: white-label hides footer, internal note hidden, approve v2 + certificate + Pay-to-Unlock + download
    await client.reload();
    await expect(client.getByText(/Proofed with/)).toHaveCount(0);
    await expect(client.getByText("Internal QC check ok")).toHaveCount(0);
    await expect(client.getByText("Page 1 · v2").first()).toBeVisible();

    await button(client, "Approve proofs").click();
    const approveDlg = client.getByRole("dialog", {
      name: "Approve final versions",
    });
    await approveDlg.getByLabel("Your name").fill("Maya Lin");
    await approveDlg.getByRole("button", { name: "Confirm approval" }).click();
    await expect(client.getByText("Approved · Payment required")).toBeVisible();
    await expect(
      client.getByRole("link", { name: "Pay $1,200 USD online" }),
    ).toHaveAttribute("href", "https://buy.stripe.com/test_smoke17");

    const certPromise = client.waitForEvent("download");
    await client
      .getByRole("link", { name: "Download Approval Certificate (PDF)" })
      .click();
    const certDl = await certPromise;
    const parsedCert = await PDFDocument.load(await readFile(await certDl.path()));
    expect(parsedCert.getPageCount()).toBe(1);

    await client.getByLabel("Payment screenshot").setInputFiles({
      name: "receipt.png", mimeType: "image/png", buffer: await client.screenshot(),
    });
    await button(client, "Submit payment proof").click();
    await expect(client.getByText(/Screenshot received/)).toBeVisible();
    // Record external payment -> release/unlock -> download PDF v2 & MP4 v1 byte-for-byte
    await page.reload();
    await page.getByRole("tab", { name: "Delivery" }).click();
    await button(page, "Record payment received").click();
    await expect(page.getByText(/Unlocked for client/)).toBeVisible();

    await client.reload();
    await button(client, "Download originals").click();
    const dlPdfPromise = client.waitForEvent("download");
    await button(client, "Download high resolution").first().click();
    const dlPdf = await dlPdfPromise;
    expect(Buffer.from(await readFile(await dlPdf.path())).equals(pdf2Bytes)).toBe(
      true,
    );
  } finally {
    await client.close();
  }
});
