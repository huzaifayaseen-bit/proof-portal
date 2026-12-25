import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import sharp from "sharp";

async function pagePng(label: string, color: string) {
  return sharp({
    create: { width: 520, height: 720, channels: 3, background: color },
  })
    .composite([
      {
        input: Buffer.from(
          `<svg width="520" height="720"><text x="40" y="90" font-size="36" fill="#14203a">${label}</text></svg>`,
        ),
      },
    ])
    .png()
    .toBuffer();
}

test("6-page comic commission workflow across desktop and mobile", async ({
  page,
  browser,
  isMobile,
}) => {
  test.setTimeout(150000);

  const button = (p: Page, name: string | RegExp) =>
    p.getByRole("button", { name, exact: typeof name === "string" });

  // 1. Register & complete onboarding
  const email = `studio-${randomUUID()}@example.org`;
  await page.goto("/register");
  await page.getByLabel("Your name").fill("Kira Studio");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("comic-studio-pass");
  await button(page, "Create account").click();

  await page.getByLabel("Studio name").fill("Inkwell Press");
  await button(page, "Continue").click();
  await button(page, "Open dashboard").click();

  const fits = async (p: Page) =>
    expect(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  await page.getByRole("heading", { name: "Projects" }).waitFor();
  await fits(page);
  await button(page, "New project").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Project title")).toBeFocused();
  await fits(page);
  await page.keyboard.press("Escape");
  await expect(button(page, "New project")).toBeFocused();
  // 2. Create 6-page comic scene project from dashboard New project dialog
  await expect(page.getByRole("heading", { name: "Projects" })).toBeVisible();
  await button(page, "New project").click();
  const newDialog = page.getByRole("dialog", { name: "New project" });
  await newDialog.getByLabel("Project title").fill("Issue 07 — Rooftop Chase");
  await newDialog.getByLabel("Client name").fill("Maya Lin");
  await newDialog
    .getByLabel("Client email (optional)")
    .fill("maya@example.org");
  await newDialog.getByLabel("Due date (optional)").fill("2026-12-28");
  await newDialog.getByLabel("Included revision rounds").fill("2");
  await newDialog
    .getByLabel("Project brief (studio notes)")
    .fill("High-contrast ink tones with clean lettering margins.");
  await newDialog
    .getByLabel("Agreed deliverables (shown to client)")
    .fill("6 ordered comic pages (PNG), 2 revision rounds included.");
  await newDialog.getByLabel("Release mode").selectOption("manual");
  await newDialog.getByLabel(/Require external payment confirmation/).check();
  await newDialog.getByRole("button", { name: "Create project" }).click();

  // 3. Project workspace header + Overview / Proofs / Delivery sections
  await expect(
    page.getByRole("heading", { name: "Issue 07 — Rooftop Chase" }),
  ).toBeVisible();
  await expect(page.getByText("Maya Lin")).toBeVisible();
  await expect(
    page.locator("header").getByRole("button", { name: "Upload Drafts" }),
  ).toBeVisible();

  // 4. Multi-file upload with failed upload retry (no duplication of successful uploads)
  const longName = "rooftop-" + "lettering-".repeat(13) + "01.png";
  const p1 = await pagePng("Page 1", "#f4f1ea");
  const p2 = await pagePng("Page 2", "#eae6dc");
  const p3 = await pagePng("Page 3", "#dfd9cc");
  const p4 = await pagePng("Page 4", "#d6cfbf");
  const p5 = await pagePng("Page 5", "#cbc3b1");
  const p6 = await pagePng("Page 6", "#bfb6a2");
  const p3v2 = await pagePng("Page 3 v2", "#9ec5e8");

  let uploadCalls = 0;
  await page.route("**/api/projects/*/assets", async (route) => {
    uploadCalls += 1;
    // Simulate transient failure on the 4th file upload on first attempt
    if (uploadCalls === 4) {
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({
          error: { code: "INTERNAL", message: "Simulated upload interruption" },
        }),
      });
      return;
    }
    await route.continue();
  });

  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles([
      { name: longName, mimeType: "image/png", buffer: p1 },
      { name: "page-02.png", mimeType: "image/png", buffer: p2 },
      { name: "page-03.png", mimeType: "image/png", buffer: p3 },
      { name: "page-04.png", mimeType: "image/png", buffer: p4 },
      { name: "page-05.png", mimeType: "image/png", buffer: p5 },
      { name: "page-06.png", mimeType: "image/png", buffer: p6 },
    ]);

  await expect(page.getByText("5 of 6 uploaded · 1 failed")).toBeVisible({
    timeout: 30000,
  });
  await page.unroute("**/api/projects/*/assets");
  await button(page, "Retry failed").click();
  await expect(
    page.locator(".upload-status").filter({ hasText: "6 of 6 uploaded" }),
  ).toBeVisible({
    timeout: 20000,
  });
  await expect(page.getByRole("tab", { name: /Proofs \(6\)/ })).toBeVisible();

  // 5. Reorder pages and verify order persists across reload
  const pageButtons = page.locator(".page-item");
  async function moveSecond() {
    await pageButtons.nth(1).click();
    await button(page, "Move page up").click();
    await expect(pageButtons.first()).toHaveAttribute("aria-current", "page");
  }
  await moveSecond();
  await page.reload();
  async function checkFile(p: Page, filename: string) {
    await button(p, "File details").click();
    await expect(p.getByRole("dialog")).toContainText(filename);
    await fits(p);
    await p.keyboard.press("Escape");
    await expect(button(p, "File details")).toBeFocused();
  }
  await checkFile(page, "page-02.png");
  await moveSecond();
  await checkFile(page, longName);
  await fits(page);
  await page.getByRole("tab", { name: /Proofs/ }).press("ArrowLeft");
  await expect(page.getByRole("tab", { name: "Overview" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await page.keyboard.press("ArrowRight");
  await button(page, "Share Review Link").click();
  // 6. Create and copy one review link
  await button(page, "Create review link").click();
  const reviewUrl = await page
    .getByLabel("Copy this link to share with your client")
    .inputValue();
  await expect(button(page, "Copy review link")).toBeVisible();

  // 7. Open client review room in unauthenticated context
  const client = await browser.newPage({
    viewport: page.viewportSize(),
    isMobile,
    hasTouch: isMobile,
  });
  try {
    await client.goto(reviewUrl);
    await client.locator(".rounds summary").click();
    await expect(
      client.getByText(
        "6 ordered comic pages (PNG), 2 revision rounds included.",
      ),
    ).toBeVisible();

    await client.locator(".rounds summary").click();
    await checkFile(client, longName);
    // Navigate to Page 3 via desktop nav or mobile thumbnail strip
    if (isMobile) {
      await client
        .locator('[aria-label="Page thumbnails"] .page-item')
        .nth(2)
        .click();
    } else {
      await client.locator('[aria-label="Pages"] .page-item').nth(2).click();
    }
    await checkFile(client, "page-03.png");

    // Pin Page 3 v1
    if (isMobile) await button(client, "Place pin").tap();
    else await button(client, "Place pin").click();
    await client.locator("aside form").getByLabel("Your name").fill("Maya Lin");
    await client
      .locator("aside textarea:visible")
      .fill("Sharpen speech bubble tail on panel 2");
    await button(client, "Post comment").click();
    await expect(
      client.getByText("Sharpen speech bubble tail on panel 2"),
    ).toBeVisible();

    await fits(client);
    if (isMobile)
      await expect(
        client.getByRole("dialog", { name: "Feedback" }),
      ).toBeVisible();
    const checkPin = async () => {
      const art = (await client
        .getByAltText("Watermarked proof")
        .boundingBox())!;
      const pin = (await client.locator(".proof-pin").boundingBox())!;
      expect(
        Math.abs(pin.x + pin.width / 2 - art.x - art.width * 0.5),
      ).toBeLessThan(2);
      expect(
        Math.abs(pin.y + pin.height / 2 - art.y - art.height * 0.5),
      ).toBeLessThan(2);
    };
    await checkPin();
    const viewport = client.viewportSize()!;
    await client.setViewportSize({ width: isMobile ? 350 : 900, height: 750 });
    await checkPin();
    await fits(client);
    await client.setViewportSize(viewport);
    // Also pin Page 1 v1 and submit ONE batch revision request
    if (isMobile) {
      await button(client, "Close feedback drawer").click();
      await client
        .locator('[aria-label="Page thumbnails"] .page-item')
        .nth(0)
        .click();
      await button(client, "Place pin").tap();
    } else {
      await client.locator('[aria-label="Pages"] .page-item').nth(0).click();
      await button(client, "Place pin").click();
    }
    await client
      .locator("aside textarea:visible")
      .fill("Darken title ink slightly");
    await button(client, "Post comment").click();

    if (isMobile) {
      await button(client, "Close feedback drawer").click();
    }
    await button(client, "Request changes").click();
    const reqDialog = client.getByRole("dialog", { name: "Request changes" });
    await reqDialog.getByLabel("Your name").fill("Maya Lin");
    await reqDialog
      .getByLabel("Summary note (optional)")
      .fill("Two minor tweaks across pages 1 and 3");
    await reqDialog.getByRole("button", { name: "Confirm request" }).click();
    await expect(client.getByText("1 of 2 revisions used")).toBeVisible();

    // 8. Returning studio user finds project needing attention on /dashboard
    await page.goto("/dashboard");
    const row = page
      .locator("article.row")
      .filter({ hasText: "Issue 07 — Rooftop Chase" });
    await expect(row).toContainText("Maya Lin");
    await expect(row).toContainText("Changes requested");
    await expect(row).toContainText("Review Feedback");
    await row.getByRole("link", { name: "Review Feedback" }).click();

    // Verify activity distinguishes link created vs client opened, and jump to Page 3 feedback
    await page.getByRole("tab", { name: "Overview" }).click();
    await expect(page.getByText(/Created review link/)).toBeVisible();
    await expect(page.getByText(/Client opened review link/)).toBeVisible();

    await page.getByRole("tab", { name: /Proofs/ }).click();
    if (isMobile) await button(page, /Feedback \(/).click();
    await page
      .locator('[aria-label="Pages with feedback"]')
      .getByRole("button", { name: /Page 3/ })
      .click();
    await expect(
      page.getByText("Sharpen speech bubble tail on panel 2"),
    ).toBeVisible();
    if (isMobile) await button(page, "Close feedback drawer").click();

    // Upload Page 3 v2 from Page 3's own controls
    await page.locator(".version-upload input[type=file]").setInputFiles({
      name: "page-03-v2.png",
      mimeType: "image/png",
      buffer: p3v2,
    });
    await expect(pageButtons.nth(2)).toContainText("Page 3 · v2", {
      timeout: 20000,
    });

    // 9. Client sees studio updated proofs, refreshes, verifies Page 3 v2 + Page 3 v1 comment preserved + other pages on v1
    await expect(client.getByText("Proofs updated by the studio")).toBeVisible({
      timeout: 5000,
    });
    await button(client, "Review latest set").click();

    if (isMobile) {
      await client
        .locator('[aria-label="Page thumbnails"] .page-item')
        .nth(2)
        .click();
    } else {
      await client.locator('[aria-label="Pages"] .page-item').nth(2).click();
    }
    await expect(button(client, "v2")).toHaveAttribute("aria-pressed", "true");
    await expect(client.locator(".proof-pin")).toHaveCount(0);
    await button(client, "v1").click();
    await checkPin();
    if (isMobile) {
      await button(client, /Feedback \(/).click();
    }
    await expect(
      client.getByText("Sharpen speech bubble tail on panel 2"),
    ).toBeVisible();
    if (isMobile) {
      await button(client, "Close feedback drawer").click();
    }
    await button(client, "v2").click();

    // Check Page 4 stayed on v1
    if (isMobile) {
      await client
        .locator('[aria-label="Page thumbnails"] .page-item')
        .nth(3)
        .click();
    } else {
      await client.locator('[aria-label="Pages"] .page-item').nth(3).click();
    }
    await expect(button(client, "v1")).toHaveAttribute("aria-pressed", "true");

    // 10. Client approves latest set (studio-controlled + payment pending -> button says "Approve proofs")
    await button(client, "Approve proofs").click();
    const approveDialog = client.getByRole("dialog", {
      name: "Approve final versions",
    });
    await expect(approveDialog).toContainText("Page 3 · page-03-v2.png");
    await approveDialog.getByLabel("Your name").fill("Maya Lin");
    await approveDialog
      .getByRole("button", { name: "Confirm approval" })
      .click();
    await expect(
      client.getByText("Awaiting payment confirmation").first(),
    ).toBeVisible();
    await expect(
      client.getByText(
        /Final originals will unlock after the studio confirms payment/,
      ),
    ).toBeVisible();

    await client.getByLabel("Payment screenshot").setInputFiles({
      name: "receipt.png", mimeType: "image/png", buffer: await client.screenshot(),
    });
    await button(client, "Submit payment proof").click();
    await expect(client.getByText(/Screenshot received/)).toBeVisible();
    // 11. Studio records external payment and releases approved files
    await page.reload();
    await expect(
      page.locator("header").getByRole("button", { name: "Record Payment" }),
    ).toBeVisible();
    await page
      .locator("header")
      .getByRole("button", { name: "Record Payment" })
      .click();
    await page
      .getByLabel("Invoice or reference note (optional)")
      .fill("ACH #904");
    await button(page, "Record payment received").click();
    await expect(button(page, "Release approved files")).toBeVisible();
    await button(page, "Release approved files").click();
    await expect(page.getByText(/Unlocked for client/)).toBeVisible();
    if (process.env.PP_VISUAL_RUN) {
      await page.screenshot({
        path: `specs/001-client-proofing-portal/screenshots/phase-15/${process.env.PP_VISUAL_RUN}/${page.viewportSize()!.width}/delivery-released.png`,
        animations: "disabled",
      });
    }

    // 12. Client downloads approved original for Page 3 v2
    await client.reload();
    await expect(
      client.getByText("Ready to download", { exact: true }),
    ).toBeVisible();
    await button(client, "Download originals").click();
    const downloadPromise = client.waitForEvent("download");
    await client
      .locator("#downloads .row")
      .filter({ hasText: "Page 3 · page-03-v2.png" })
      .getByRole("button", { name: "Download high resolution" })
      .click();
    const downloaded = await downloadPromise;
    expect(await readFile(await downloaded.path())).toEqual(p3v2);

    const originals = [p1, p2, p3v2, p5, p6, p4];
    for (const i of [0, 1, 3, 4, 5]) {
      const result = client.waitForEvent("download");
      await client
        .locator("#downloads .row")
        .nth(i)
        .getByRole("button")
        .click();
      expect(await readFile(await (await result).path())).toEqual(originals[i]);
    }
    // Zero horizontal overflow check on both desktop and mobile
    for (const p of [page, client]) {
      expect(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
  } finally {
    await client.close();
  }
});
