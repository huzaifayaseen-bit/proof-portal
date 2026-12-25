import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { PDFDocument } from "pdf-lib";

test("Viewer controls, inline due date, live website review, Tasks, and Insights work across desktop and mobile", async ({
  page,
  isMobile,
}) => {
  test.setTimeout(90000);
  const button = (p: Page, name: string) =>
    p.getByRole("button", { name, exact: true });

  // 1. Register & onboard Studio user
  await page.goto("/register");
  await page.getByLabel("Your name").fill("Avery Studio");
  await page.getByLabel("Email").fill(`${randomUUID()}@example.org`);
  await page.getByLabel("Password").fill("filestage-features-pass");
  await button(page, "Create account").click();

  await page.getByLabel("Studio name").fill("Northline Creative");
  await button(page, "Continue").click();
  await page.getByLabel("Project title").fill("Brand Site & Deck");
  await page.getByLabel("Client name").fill("Acme Co");
  await button(page, "Open dashboard").click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.getByRole("link", { name: "Brand Site & Deck" }).click();
  await expect(page).toHaveURL(/\/projects\//);

  // 2. Inline "Add due date" in Project header
  await expect(button(page, "Add due date")).toBeVisible();
  await button(page, "Add due date").click();
  const dueDialog = page.getByRole("dialog", { name: "Project due date" });
  await dueDialog.getByLabel("Due date").fill("2027-03-10");
  await dueDialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: /Due Mar 10/ })).toBeVisible();

  // 3. Upload a 3-page PDF and verify Viewer Settings popover (Continuous/Paged, Rotate, Single/Double/Cover Facing, Hide markers)
  const pdfDoc = await PDFDocument.create();
  pdfDoc.addPage([400, 520]);
  pdfDoc.addPage([400, 520]);
  pdfDoc.addPage([400, 520]);
  const pdfBytes = Buffer.from(await pdfDoc.save());

  await page.locator('input[type="file"]').first().setInputFiles({
    name: "brand-deck.pdf",
    mimeType: "application/pdf",
    buffer: pdfBytes,
  });

  await expect(page.locator(".viewer-controls-dock")).toBeVisible({
    timeout: 20000,
  });
  await page.getByRole("button", { name: "Viewer settings" }).click();
  const menu = page.getByRole("menu", { name: "Viewer display options" });
  await expect(
    menu.getByRole("menuitemradio", { name: "Continuous Page" }),
  ).toBeVisible();
  await expect(
    menu.getByRole("menuitemradio", { name: "Double Page" }),
  ).toBeVisible();
  await expect(
    menu.getByRole("menuitemradio", { name: "Cover Facing Page" }),
  ).toBeVisible();
  await expect(
    menu.getByRole("menuitem", { name: "Rotate Clockwise" }),
  ).toBeVisible();
  await expect(
    menu.getByRole("menuitem", { name: "Enter Full Screen" }),
  ).toBeVisible();

  await menu.getByRole("menuitem", { name: "Rotate Clockwise" }).click();
  await menu.getByRole("menuitemradio", { name: "Continuous Page" }).click();
  await expect(page.locator(".pdf-pages-flow .pin-surface")).toHaveCount(3);

  // Switch back to Page By Page + Double Page
  await page.getByRole("button", { name: "Viewer settings" }).click();
  await page
    .getByRole("menu", { name: "Viewer display options" })
    .getByRole("menuitemradio", { name: "Page By Page" })
    .click();
  await page.getByRole("button", { name: "Viewer settings" }).click();
  await page
    .getByRole("menu", { name: "Viewer display options" })
    .getByRole("menuitemradio", { name: "Double Page" })
    .click();
  await expect(page.locator(".pdf-spread-row.is-double")).toBeVisible();

  // Toggle Hide markers switch
  const hideSwitch = page.getByRole("switch", { name: /Hide markers/i });
  await hideSwitch.click();
  await expect(hideSwitch).toHaveAttribute("aria-checked", "true");
  await hideSwitch.click();

  // 4. Add Website Review proof and test Browse/Annotate + Desktop/Tablet/Mobile viewports
  await button(page, "Add pages").click();
  await button(page, "Add website URL").click();
  const webDialog = page.getByRole("dialog", { name: "Add website proof" });
  await webDialog.getByLabel("Website URL").fill("https://example.com");
  await webDialog.getByLabel("Label (optional)").fill("Homepage Proof");
  await webDialog
    .getByRole("button", { name: "Capture & add website", exact: true })
    .click();

  await expect(page.locator(".website-proof-shell")).toBeVisible({
    timeout: 20000,
  });
  await page.getByRole("button", { name: "Mobile viewport" }).click();
  await page.getByRole("button", { name: "Annotate", exact: true }).click();
  const pinOverlay = page.getByRole("button", { name: "Place pin" });
  await pinOverlay.click({ position: { x: 80, y: 100 } });

  await page.getByLabel("Pinned comment").fill("Fix mobile header spacing");
  await button(page, "Post comment").click();
  await expect(page.getByText("Fix mobile header spacing")).toBeVisible();
  if (isMobile) {
    await page.getByRole("button", { name: "Close feedback drawer" }).click();
  }

  // 5. Navigate to Tasks and verify task row + assignee + filter + deep link
  if (isMobile) await button(page, "Open navigation").click();
  await page.getByRole("link", { name: "Tasks", exact: true }).click();
  await expect(page).toHaveURL(/\/tasks$/);
  await expect(page.getByText("Fix mobile header spacing")).toBeVisible();

  await page.getByLabel(/Assign task #1/).selectOption({ label: "Avery Studio" });
  await page.getByLabel("Assignee filter").selectOption("me");
  await expect(page.getByText("Fix mobile header spacing")).toBeVisible();
  await page.getByRole("button", { name: "Clear assignee filter" }).click();

  // 6. Navigate to Insights and verify KPIs & charts render cleanly
  if (isMobile) await button(page, "Open navigation").click();
  await page.getByRole("link", { name: "Insights", exact: true }).click();
  await expect(page).toHaveURL(/\/insights$/);
  await expect(page.getByLabel("Workspace KPI metrics")).toBeVisible();
  await expect(page.getByText("Projects by stage")).toBeVisible();
  await expect(page.getByText("Proof format mix")).toBeVisible();

  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    ),
  ).toBe(false);
});
