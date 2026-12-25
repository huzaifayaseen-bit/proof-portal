import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { PDFDocument, rgb } from "pdf-lib";

test("T130 | one studio and two guest browsers share a proof", async ({
  browser,
  page,
  isMobile,
  baseURL,
}) => {
  test.setTimeout(120000);
  const studio = page;
  const create = async (p: Page) => {
    const registered = await p.request.post(baseURL + "/api/auth/register", {
      data: {
        name: "Noor Ali",
        email: randomUUID() + "@example.org",
        password: "proofing-pass18",
      },
    });
    expect(registered.ok()).toBeTruthy();
    const r = await p.request.post(baseURL + "/api/onboarding", {
      data: {
        studioName: "Studio Alder",
        initialProjectTitle: "Coastal editions",
        clientName: "North Press",
      },
    });
    expect(r.ok()).toBeTruthy();
    return (await r.json()).project.id as string;
  };
  const project = await create(studio);
  const root = baseURL + "/api/projects/" + project;
  const pdf = await PDFDocument.create();
  for (const label of ["Coastal editions", "The winter issue"]) {
    const sheet = pdf.addPage([640, 440]);
    sheet.drawRectangle({
      x: 0,
      y: 0,
      width: 640,
      height: 440,
      color: rgb(0.04, 0.23, 0.29),
    });
    sheet.drawCircle({
      x: 512,
      y: 312,
      size: 80,
      color: rgb(0.98, 0.59, 0.35),
    });
    sheet.drawText(label, { x: 40, y: 155, size: 48, color: rgb(1, 1, 1) });
    sheet.drawText("NORTH PRESS     /     2026", {
      x: 40,
      y: 110,
      size: 15,
      color: rgb(0.72, 0.89, 0.83),
    });
  }
  const upload = await studio.request.post(root + "/assets", {
    multipart: {
      file: {
        name: "coastal.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from(await pdf.save()),
      },
    },
  });
  expect(upload.ok()).toBeTruthy();
  const version = (await upload.json()).id;
  const link = await (
    await studio.request.post(root + "/review-links", { data: {} })
  ).json();
  const url = baseURL + "/review/" + link.token;
  const a = await browser.newPage({ viewport: { width: 1280, height: 850 } });
  const b = await browser.newPage({ viewport: { width: 1160, height: 820 } });
  const guests = [a, b];
  const button = (p: Page, name: string) =>
    p.getByRole("button", { name, exact: true });
  const stack = (p: Page) => p.locator(".live-stack");
  try {
    await Promise.all([
      studio.goto("/projects/" + project + "?tab=proofs"),
      a.goto(url),
      b.goto(url),
    ]);
    for (const [i, p] of guests.entries()) {
      await stack(p).click();
      await p.getByLabel("Display name").fill(i ? "Iman" : "Maya");
      await stack(p).click();
    }
    await expect(stack(studio)).toContainText("3 online", { timeout: 15000 });
    await expect(stack(b)).toContainText("3 online", { timeout: 15000 });
    await stack(b).click();
    await button(b, "Follow Maya").click();
    await button(a, "Zoom in").click();
    await expect(b.locator(".viewer-zoom-reset")).toHaveText("125%");
    await a.locator(".pdf-page-item").nth(1).click();
    await expect(b.locator(".pdf-page-item").nth(1)).toHaveAttribute(
      "aria-current",
      "page",
    );
    await button(b, "Stop following Maya").click();
    await a.locator(".pdf-page-item").first().click();
    await expect(b.locator(".pdf-page-item").nth(1)).toHaveAttribute(
      "aria-current",
      "page",
    );
    await b.locator(".pdf-page-item").first().click();
    await button(a, "Rectangle").click();
    const canvas = a.getByRole("application", { name: "Draw rect markup" });
    const box = (await canvas.boundingBox())!;
    await a.mouse.move(box.x + box.width * 0.21, box.y + box.height * 0.24);
    await a.mouse.down();
    await a.mouse.move(box.x + box.width * 0.49, box.y + box.height * 0.45, {
      steps: 8,
    });
    await expect(studio.locator(".pin-surface svg rect").first()).toBeVisible();
    await a.mouse.up();
    await button(b, "Place pin").click({ position: { x: 140, y: 155 } });
    await expect(studio.locator(".live-pin")).toBeVisible();
    await expect(studio.locator(".live-cursor")).toHaveCount(2);
    const folder =
      "specs/001-client-proofing-portal/screenshots/phase-18/" +
      (isMobile ? "mobile" : "desktop") +
      "/";
    await studio.screenshot({ path: folder + "studio.png" });
    for (const [i, p] of guests.entries()) {
      await p
        .locator(".feedback-panel")
        .getByLabel("Your name")
        .fill(i ? "Iman" : "Maya");
      await p
        .locator("aside textarea:visible")
        .fill(i ? "Move the title up" : "@");
    }
    await button(a, "@Iman").click();
    await a
      .locator("aside textarea:visible")
      .pressSequentially("check this spacing");
    await expect(studio.locator(".live-bar")).toContainText("typing");
    await Promise.all(guests.map((p) => button(p, "Post comment").click()));
    for (const p of [a, b, studio]) {
      if (p === studio && isMobile)
        await p.locator(".stage-tools .mobile-feedback").click();
      await expect(p.locator(".comment-body")).toHaveCount(2, {
        timeout: 12000,
      });
      await expect(p.locator(".feedback-panel")).toContainText(
        "@Iman check this spacing",
      );
    }
    await a.locator(".pin-surface").hover({ position: { x: 155, y: 132 } });
    await b.locator(".pin-surface").hover({ position: { x: 240, y: 190 } });
    await expect(a.locator(".live-cursor")).toContainText("Iman");
    await expect(b.locator(".live-cursor")).toContainText("Maya");
    await a.screenshot({ path: folder + "maya.png" });
    await b.screenshot({ path: folder + "iman.png" });
    await b.context().setOffline(true);
    await a.locator("summary").filter({ hasText: "Reply" }).first().click();
    await a.locator("details[open]").getByLabel("Your name").fill("Maya");
    await a.locator("details[open] textarea").fill("New baseline");
    await button(a, "Send reply").click();
    await expect(studio.locator(".feedback-panel")).toContainText(
      "New baseline",
    );
    await b.context().setOffline(false);
    await expect(b.locator(".feedback-panel")).toContainText("New baseline", {
      timeout: 15000,
    });
    await button(studio, "Resolve").first().click();
    await expect(a.locator(".feedback-panel")).toContainText("resolved");
    await button(studio, "Reopen").first().click();
    await expect(a.locator(".feedback-panel")).not.toContainText("resolved");
    const other = await browser.newPage();
    try {
      const otherProject = await create(other);
      const query = "?version=" + version + "&tab=" + randomUUID();
      const denied = await other.request.get(
        baseURL + "/api/realtime/projects/" + otherProject + query,
        { timeout: 5000 },
      );
      expect(denied.status()).toBe(404);
    } finally {
      await other.close();
    }
    const revoke = await studio.request.patch(
      root + "/review-links/" + link.id,
      { data: { revoked: true } },
    );
    expect(revoke.ok()).toBeTruthy();
    for (const p of guests)
      await expect(p.getByText("Review unavailable")).toBeVisible({
        timeout: 10000,
      });
  } finally {
    await Promise.all(guests.map((p) => p.close()));
  }
});
