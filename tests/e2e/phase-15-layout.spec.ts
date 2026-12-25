import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import Stripe from "stripe";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

async function record(page: Page, name: string) {
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(page.viewportSize()!.width);
  if (process.env.PP_VISUAL_RUN) {
    await page.screenshot({
      path: `specs/001-client-proofing-portal/screenshots/phase-15/${process.env.PP_VISUAL_RUN}/${page.viewportSize()!.width}/${name}.png`,
      animations: "disabled",
      mask: [page.locator("input[readonly]")],
      maskColor: "#e9e9eb",
    });
  }
}

test("proofing surfaces fit the responsive visual matrix", async ({
  page,
  browser,
  isMobile,
}) => {
  test.setTimeout(120_000);
  const pageErrors: string[] = [];
  const watchErrors = (current: Page) =>
    current.on("pageerror", (error) => pageErrors.push(error.message));
  watchErrors(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/register");
  await page.getByLabel("Your name").waitFor();
  await record(page, "register");
  await page.getByLabel("Your name").fill("Elliot Grey");
  await page.getByLabel("Email").fill(randomUUID() + "@example.org");
  await page.getByLabel("Password").fill("offline-password");
  await button(page, "Create account").click();
  await page.getByLabel("Studio name").waitFor();
  await record(page, "onboarding");
  await page.getByLabel("Studio name").fill("Northline Studio");
  await button(page, "Continue").click();
  await button(page, "Open dashboard").click();
  await expect(page.getByText("Start your first project")).toBeVisible();
  const { workspaceId } = await (await page.request.get("/api/billing/subscription")).json();
  const stripe = new Stripe("sk_test_offline");
  const payload = JSON.stringify({
    id: randomUUID(),
    type: "checkout.session.completed",
    data: {
      object: {
        metadata: { workspaceId, planTier: "studio", billingInterval: "monthly" },
        payment_status: "paid",
        customer: "cus_" + workspaceId,
        subscription: "sub_" + workspaceId,
      },
    },
  });
  const signature = stripe.webhooks.generateTestHeaderString({
    payload,
    secret: process.env.E2E_WEBHOOK_SECRET!,
  });
  const activated = await page.request.post("/api/webhooks/stripe", {
    data: payload,
    headers: { "stripe-signature": signature, "content-type": "application/json" },
  });
  expect(activated.ok()).toBe(true);

  await button(page, "New project").click();
  await page.getByLabel("Project title").fill("Amalfi travel campaign");
  await page.getByLabel("Client name").fill("Maya Lin");
  await button(page, "Create project").click();
  await page.getByLabel("Choose pages").setInputFiles("public/amalfi-v1.webp");
  await expect(button(page, "Place pin")).toBeEnabled({ timeout: 30_000 });
  const projectUrl = new URL(page.url()).pathname;
  await button(page, "Share Review Link").click();
  await button(page, "Create review link").click();
  const guestUrl = await page.getByLabel(/Copy this link/).inputValue();
  await button(page, "Close sharing").click();

  for (const title of [
    "Festival identity", "The rooftop sequence", "Winter collection",
    "Spring catalogue", "Illustrated city guide", "Cover lettering",
  ]) {
    await page.goto("/dashboard");
    await button(page, "New project").click();
    await page.getByLabel("Project title").fill(title);
    await page.getByLabel("Client name").fill("Northline Editorial and Communications Team");
    await button(page, "Create project").click();
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
  }

  const guest = await browser.newPage({ isMobile, hasTouch: isMobile });
  watchErrors(guest);
  await guest.emulateMedia({ reducedMotion: "reduce" });
  for (const width of isMobile ? [375, 390] : [1440, 1024]) {
    const height = { 375: 812, 390: 844, 1024: 768, 1440: 900 }[width]!;
    await page.setViewportSize({ width, height });
    await guest.setViewportSize({ width, height });

    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await record(page, "marketing");
    if (isMobile) {
      const menu = page.getByLabel("Product menu");
      await menu.focus();
      await page.keyboard.press("Enter");
      const pricing = page.getByRole("link", { name: "Pricing", exact: true });
      await expect(pricing).toBeVisible();
      await pricing.focus();
      await page.keyboard.press("Escape");
      await expect(pricing).toBeHidden();
      await expect(menu).toBeFocused();
    }
    await page.locator("#pricing").scrollIntoViewIfNeeded();
    await record(page, "pricing");
    await page.goto("/login");
    await expect(page.getByLabel("Password")).toBeVisible();
    await record(page, "login");
    await page.goto("/dashboard");
    await expect(page.getByRole("link", { name: "Amalfi travel campaign" })).toBeVisible();
    await record(page, "projects");
    await expect(page.locator(".project-metrics").getByText("7", { exact: true })).toBeVisible();
    if (width <= 1100) {
      const navigation = button(page, "Open navigation");
      await navigation.focus();
      await page.keyboard.press("Enter");
      await expect(page.getByRole("dialog", { name: "Navigation" })).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(navigation).toBeFocused();
    }
    const create = button(page, "New project");
    await create.click();
    const dialog = page.getByRole("dialog", { name: "New project" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel("Project title")).toBeFocused();
    if (isMobile) expect((await dialog.boundingBox())?.width).toBe(width);
    await record(page, "new-project");
    await dialog.getByRole("button", { name: "Create project" }).focus();
    await expect(dialog.getByRole("button", { name: "Create project" })).toBeInViewport();
    await page.keyboard.press("Escape");
    await expect(create).toBeFocused();
    await page.getByRole("searchbox", { name: "Find a project" }).fill("No matching title");
    await expect(page.getByText("No matching projects.")).toBeVisible();
    await button(page, "Clear filters").click();
    await expect(page.getByRole("link", { name: "Amalfi travel campaign" })).toBeVisible();

    for (const tab of ["overview", "proofs", "delivery"]) {
      await page.goto(`${projectUrl}?tab=${tab}`);
      await expect(page.getByRole("tab", { name: new RegExp(tab, "i") })).toHaveAttribute("aria-selected", "true");
      await record(page, tab);
    }

    await page.goto("/settings/billing");
    await expect(page.getByRole("heading", { name: "Billing & usage" })).toBeVisible();
    await record(page, "billing");
    await page.goto("/settings/team");
    await expect(page.getByRole("heading", { name: "Studio team" })).toBeVisible();
    await record(page, "team");
    await page.goto("/settings/watermarks");
    await expect(page.getByRole("img", { name: "Watermark sample" })).toBeVisible();
    await record(page, "watermark-settings");

    await guest.goto(guestUrl);
    await expect(guest.getByRole("heading", { name: "Amalfi travel campaign" })).toBeVisible();
    if (width === (isMobile ? 375 : 1440)) {
      await button(guest, "Place pin").click({ position: { x: 70, y: 55 } });
      await guest.locator("aside form").getByLabel("Your name").fill("Maya Lin");
      await guest.getByLabel("Pinned comment").fill("Keep the coastline crop.");
      await button(guest, "Post comment").click();
      await expect(guest.getByText("Keep the coastline crop.")).toBeVisible();
      await expect(guest.locator(".feedback-author").getByText("Client", { exact: true })).toBeVisible();
      if (isMobile) await button(guest, "Close feedback drawer").click();
    }
    const pin = button(guest, "Comment 1");
    await expect(pin).toBeVisible();
    const pinCenter = await pin.evaluate((marker) => {
      const artwork = marker.parentElement!.querySelector("img")!.getBoundingClientRect();
      const rect = marker.getBoundingClientRect();
      return {
        x: (rect.left + rect.width / 2 - artwork.left) / artwork.width,
        y: (rect.top + rect.height / 2 - artwork.top) / artwork.height,
        width: artwork.width,
        height: artwork.height,
        savedX: parseFloat(marker.style.left) / 100,
        savedY: parseFloat(marker.style.top) / 100,
      };
    });
    expect(Math.abs(pinCenter.x - pinCenter.savedX) * pinCenter.width).toBeLessThanOrEqual(1);
    expect(Math.abs(pinCenter.y - pinCenter.savedY) * pinCenter.height).toBeLessThanOrEqual(1);
    await record(guest, "client");
    if (isMobile) {
      const feedback = guest.getByRole("button", { name: /^Feedback/ });
      await feedback.click();
      await expect(guest.getByRole("dialog", { name: "Feedback" })).toBeVisible();
      await record(guest, "client-feedback");
      await guest.keyboard.press("Escape");
      await expect(feedback).toBeFocused();
    }
    await guest.goto("/review/invalid-local-link");
    await expect(guest.getByRole("heading", { name: "Review unavailable" })).toBeVisible();
    await record(guest, "review-unavailable");
  }
  await guest.close();
  expect(pageErrors).toEqual([]);
});
