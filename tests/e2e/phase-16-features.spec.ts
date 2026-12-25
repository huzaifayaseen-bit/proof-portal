import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { PDFDocument } from "pdf-lib";

test("Phase 16 commercial features: PDF proofing, vector markup, internal notes, passphrase gate, certificate, pay-to-unlock, and SEO mini-tools", async ({
  page,
  browser,
  isMobile,
}) => {
  test.setTimeout(150_000);
  const button = (p: Page, name: string | RegExp) =>
    p.getByRole("button", { name, exact: typeof name === "string" });

  // 1. Public SEO mini-tools (/tools/watermark & /tools/revision-calculator) with zero network/API calls
  const apiCalls: string[] = [];
  page.on("request", (req) => {
    if (req.url().includes("/api/")) apiCalls.push(req.url());
  });
  await page.goto("/tools/watermark");
  await expect(
    page.getByRole("heading", { name: "Instant Image Watermarker" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Download Watermarked Image" }),
  ).toBeEnabled();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);

  await page.goto("/tools/revision-calculator");
  await expect(
    page.getByRole("heading", {
      name: "Freelance Revision & Scope-Creep Calculator",
    }),
  ).toBeVisible();
  await page.getByLabel("Extra unbilled rounds").fill("4");
  await expect(page.getByText("$850")).toBeVisible();
  expect(apiCalls).toEqual([]);

  // 2. Register studio, onboard, create project with payment-required + Pay-to-Unlock URL
  await page.goto("/register");
  await page.getByLabel("Your name").fill("Aria Studio");
  await page.getByLabel("Email").fill(`${randomUUID()}@example.org`);
  await page.getByLabel("Password").fill("phase16-pass");
  await button(page, "Create account").click();

  await page.getByLabel("Studio name").fill("Atelier North");
  await button(page, "Continue").click();
  await button(page, "Open dashboard").click();

  await button(page, "New project").click();
  const dlg = page.getByRole("dialog", { name: "New project" });
  await dlg.getByLabel("Project title").fill("Brand Guidelines PDF");
  await dlg.getByLabel("Client name").fill("Elena Vance");
  await dlg.getByLabel(/Require external payment confirmation/).check();
  await dlg.getByRole("button", { name: "Create project" }).click();

  // Configure Pay-to-Unlock URL on Delivery tab
  await page.getByRole("tab", { name: "Delivery" }).click();
  await page
    .getByLabel("External Payment URL (https://...)")
    .fill("https://buy.stripe.com/test_demo");
  await page.getByLabel("Amount Label").fill("$850 USD");
  await button(page, "Update delivery policy").click();

  // 3. Upload a 2-page PDF on Proofs tab
  await page.getByRole("tab", { name: /Proofs/ }).click();
  const pdfDoc = await PDFDocument.create();
  pdfDoc.addPage([420, 595]).drawText("Brand Guide Page 1");
  pdfDoc.addPage([420, 595]).drawText("Brand Guide Page 2");
  const pdfBytes = Buffer.from(await pdfDoc.save());

  await page.getByLabel("Choose pages").setInputFiles({
    name: "brand-guide.pdf",
    mimeType: "application/pdf",
    buffer: pdfBytes,
  });
  await expect(page.getByText("Page 1 / 2").first()).toBeVisible({
    timeout: 30_000,
  });

  // 4. Studio posts an internal note on PDF Page 1
  if (isMobile) await button(page, "Place pin").tap();
  else await button(page, "Place pin").click();
  await button(page, "Internal note").click();
  await expect(page.getByText("Only visible to studio members.")).toBeVisible();
  await page
    .locator("aside textarea:visible")
    .fill("INTERNAL: Check bleed margin before print");
  await button(page, "Post comment").click();
  await expect(
    page.getByText("INTERNAL: Check bleed margin before print"),
  ).toBeVisible();
  if (isMobile) await button(page, "Close feedback drawer").click();

  // 5. Create passphrase-protected review link
  await button(page, "Share").click();
  await page
    .getByLabel("Passphrase / PIN (optional)")
    .fill("studio-pin-42");
  await button(page, "Create review link").click();
  const guestUrl = await page.getByLabel(/Copy this link/).inputValue();
  await button(page, "Close sharing").click();

  // 6. Guest opens link -> Passphrase gate -> unlock -> PDF & vector markup -> approve -> certificate + Pay-to-Unlock
  const client = await browser.newPage({
    viewport: page.viewportSize(),
    isMobile,
    hasTouch: isMobile,
  });
  try {
    await client.goto(guestUrl);
    await expect(
      client.getByRole("heading", { name: "This review is protected" }),
    ).toBeVisible();
    await expect(client.getByText("Brand Guidelines PDF")).toHaveCount(0);

    await client.getByLabel("Passphrase or PIN").fill("wrong");
    await button(client, "Unlock review").click();
    await expect(
      client.getByText(/Incorrect passphrase/i),
    ).toBeVisible();

    await client.getByLabel("Passphrase or PIN").fill("studio-pin-42");
    await button(client, "Unlock review").click();

    await expect(
      client.getByRole("heading", { name: "Brand Guidelines PDF" }),
    ).toBeVisible();
    await expect(
      client.getByText("INTERNAL: Check bleed margin before print"),
    ).toHaveCount(0);

    // Navigate to PDF Page 2 and draw a Rectangle markup
    await client
      .locator('[aria-label="PDF pages"] .pdf-page-item')
      .nth(1)
      .click();
    await expect(client.getByText("Page 2 / 2").first()).toBeVisible();

    await button(client, "Rectangle").click();
    const canvas = client.getByRole("application", {
      name: "Draw rect markup",
    });
    const box = (await canvas.boundingBox())!;
    await client.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.2);
    await client.mouse.down();
    await client.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.5);
    await client.mouse.up();
    await client.locator("aside form").getByLabel("Your name").fill("Elena Vance");
    await client
      .locator("aside textarea:visible")
      .fill("Center logo inside box");
    await button(client, "Post comment").click();
    await expect(client.getByText("Center logo inside box")).toBeVisible();
    if (isMobile) await button(client, "Close feedback drawer").click();

    // Approve PDF and verify Pay-to-Unlock + Approval Certificate download
    await button(client, "Approve proofs").click();
    const approveDlg = client.getByRole("dialog", {
      name: "Approve final versions",
    });
    await approveDlg.getByLabel("Your name").fill("Elena Vance");
    await approveDlg.getByRole("button", { name: "Confirm approval" }).click();

    await expect(client.getByText("Approved · Payment required")).toBeVisible();
    const payLink = client.getByRole("link", {
      name: "Pay $850 USD online",
    });
    await expect(payLink).toHaveAttribute(
      "href",
      "https://buy.stripe.com/test_demo",
    );

    const certPromise = client.waitForEvent("download");
    await client
      .getByRole("link", { name: "Download Approval Certificate (PDF)" })
      .click();
    const certDownload = await certPromise;
    const certBuf = await readFile(await certDownload.path());
    const parsedCert = await PDFDocument.load(certBuf);
    expect(parsedCert.getPageCount()).toBe(1);

    await client.getByLabel("Payment screenshot").setInputFiles({
      name: "receipt.png", mimeType: "image/png", buffer: await client.screenshot(),
    });
    await button(client, "Submit payment proof").click();
    await expect(client.getByText(/Screenshot received/)).toBeVisible();
    // Record payment on studio and download original PDF
    await page.reload();
    await page.getByRole("tab", { name: "Delivery" }).click();
    await button(page, "Record payment received").click();
    await expect(page.getByText(/Unlocked for client/)).toBeVisible();

    await client.reload();
    await button(client, "Download originals").click();
    const pdfDownloadPromise = client.waitForEvent("download");
    await button(client, "Download high resolution").click();
    const pdfDl = await pdfDownloadPromise;
    expect(Buffer.from(await readFile(await pdfDl.path())).equals(pdfBytes)).toBe(
      true,
    );
  } finally {
    await client.close();
  }
});
