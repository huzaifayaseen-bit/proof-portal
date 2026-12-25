import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";

test("T130 | video position, frame markup and independent tab leases", async ({
  page,
  browser,
  baseURL,
  isMobile,
}) => {
  test.setTimeout(90000);
  const register = await page.request.post("/api/auth/register", {
    data: {
      name: "Fin",
      email: randomUUID() + "@example.org",
      password: "cut-review-18",
    },
  });
  expect(register.ok()).toBeTruthy();
  const response = await page.request.post("/api/onboarding", {
    data: {
      studioName: "Fin Studio",
      initialProjectTitle: "Amalfi edit",
      clientName: "Noa",
    },
  });
  const project = (await response.json()).project.id;
  const root = "/api/projects/" + project;
  const upload = await page.request.post(root + "/assets", {
    multipart: {
      file: {
        name: "cut.mp4",
        mimeType: "video/mp4",
        buffer: await readFile("public/amalfi-cut-1.mp4"),
      },
    },
  });
  expect(upload.ok()).toBeTruthy();
  const link = await (
    await page.request.post(root + "/review-links", { data: {} })
  ).json();
  const context = await browser.newContext({
    viewport: { width: 1280, height: 850 },
  });
  const guest = await context.newPage();
  try {
    await page.goto("/projects/" + project + "?tab=proofs");
    await guest.goto(baseURL + "/review/" + link.token);
    const roster = page.locator(".live-stack");
    await expect(roster).toContainText("2 online", { timeout: 12000 });
    const tab = await guest.context().newPage();
    await tab.goto(guest.url());
    await expect(tab.locator(".live-stack")).toContainText("2 online", {
      timeout: 12000,
    });
    await tab.close();
    await expect(roster).toContainText("2 online");
    await guest.locator(".live-stack").click();
    await guest.getByRole("button", { name: "Follow Fin" }).click();
    await page.locator("video").evaluate((v: HTMLVideoElement) => {
      v.currentTime = 1;
    });
    await expect
      .poll(() =>
        guest.locator("video").evaluate((v: HTMLVideoElement) => v.currentTime),
      )
      .toBeCloseTo(1, 1);
    await guest.keyboard.press("Escape");
    await expect(guest.locator(".live-stop")).toHaveCount(0);
    for (const tool of ["arrow", "freehand"]) {
      await guest.getByLabel("Frame markup").selectOption(tool);
      const canvas = guest.getByRole("application", {
        name: "Draw " + tool + " markup",
      });
      const box = (await canvas.boundingBox())!;
      await guest.mouse.move(
        box.x + box.width * 0.25,
        box.y + box.height * (tool === "arrow" ? 0.3 : 0.72),
      );
      await guest.mouse.down();
      await guest.mouse.move(
        box.x + box.width * 0.65,
        box.y + box.height * 0.5,
        { steps: 10 },
      );
      await expect(page.locator(".pin-surface svg g")).toHaveCount(
        tool === "arrow" ? 1 : 2,
      );
      if (tool === "freehand") {
        const folder = isMobile ? "mobile" : "desktop";
        await page.screenshot({
          path: "specs/001-client-proofing-portal/screenshots/phase-18/" + folder + "/frame.png",
        });
      }
      await guest.mouse.up();
      await guest
        .locator("aside form:visible")
        .getByLabel("Your name")
        .fill("Noa");
      await guest.locator("aside textarea:visible").fill("Frame " + tool);
      await guest.getByRole("button", { name: "Post comment" }).click();
      await expect(
        guest.locator(".comment-body").filter({ hasText: "Frame " + tool }),
      ).toBeVisible();
      await expect(page.locator(".cue-track button")).toHaveCount(
        tool === "arrow" ? 1 : 2,
      );
    }
    await page.locator("video").evaluate((v: HTMLVideoElement) => {
      v.currentTime = 0;
    });
    await expect(page.locator(".pin-surface svg g")).toHaveCount(0);
    await guest.close();
    await expect(roster).toContainText("1 online", { timeout: 16000 });
  } finally {
    await context.close();
  }
});
