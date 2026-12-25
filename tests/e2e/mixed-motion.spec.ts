import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { sampleMovie } from "../motion-sample";
import Stripe from "stripe";

const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const click = (p: Page, name: string) => button(p, name).click();
const fits = async (p: Page) =>
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBe(true);
const capture = async (p: Page, name: string) => {
  if (process.env.PP_VISUAL_RUN) {
    const width = p.viewportSize()!.width;
    await p.screenshot({
      path: `specs/001-client-proofing-portal/screenshots/phase-15/${process.env.PP_VISUAL_RUN}/${width}/${name}.png`,
      animations: "disabled",
    });
  }
  if (process.env.PROOF_SCREENSHOTS)
    await p.screenshot({
      path: "specs/001-client-proofing-portal/screenshots/" + name + ".png",
      animations: "disabled",
    });
};
test("mixed commission with a timestamp on the original cut", async ({
  page,
  browser,
  isMobile,
}) => {
  test.setTimeout(180000);
  if (isMobile) await page.setViewportSize({ width: 390, height: 844 });
  const nav = async (name: string) => {
    if (isMobile) await click(page, "Open navigation");
    await page.getByRole("link", { name, exact: true }).click();
  };
  await page.goto("/register");
  await page.getByLabel("Your name").fill("Elliot Grey");
  await page.getByLabel("Email").fill(randomUUID() + "@example.org");
  await page.getByLabel("Password").fill("offline-password");
  await click(page, "Create account");
  await page.getByLabel("Studio name").fill("Northline Studio");
  await click(page, "Continue");
  await click(page, "Open dashboard");
  await page.getByRole("heading", { name: "Projects" }).waitFor();
  const { workspaceId } = await (
    await page.request.get("/api/billing/subscription")
  ).json();
  const stripe = new Stripe("sk_test_offline");
  const payload = JSON.stringify({
    id: randomUUID(),
    type: "checkout.session.completed",
    data: {
      object: {
        metadata: {
          workspaceId,
          planTier: "studio",
          billingInterval: "monthly",
        },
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
  expect(
    (
      await page.request.post("/api/webhooks/stripe", {
        data: payload,
        headers: {
          "stripe-signature": signature,
          "content-type": "application/json",
        },
      })
    ).ok(),
  ).toBeTruthy();
  await nav("Watermarks");
  await page.getByLabel("Preset name").fill("Editorial review");
  await click(page, "Diagonal tiles");
  await page.getByLabel("Watermark text").fill("NORTHLINE");
  await click(page, "Save preset");
  await page.getByText("Preset saved for future uploads.").waitFor();
  await page
    .getByLabel("Workspace default")
    .selectOption({ label: "Editorial review" });
  await page.getByText("Workspace default updated.").waitFor();
  await click(page, "New preset");
  await page.getByLabel("Preset name").fill("Amalfi campaign");
  await page.getByLabel("Watermark text").fill("NORTHLINE");
  await click(page, "Save preset");
  await page.getByText("Preset saved for future uploads.").waitFor();
  await expect(
    page.getByRole("img", { name: "Watermark sample" }),
  ).toHaveAttribute("style", /base64/);
  await fits(page);
  await capture(page, "watermarks");
  await nav("Projects");
  await click(page, "New project");
  await page.getByLabel("Project title").fill("Amalfi in motion");
  await page.getByLabel("Client name").fill("Maya Lin");
  await page.locator('input[name="paymentRequired"]').uncheck();
  await click(page, "Create project");
  await page
    .getByLabel("Project watermark")
    .selectOption({ label: "Amalfi campaign" });
  await expect(page.getByLabel("Project watermark")).toBeEnabled();
  await page.reload();
  await expect(
    page.getByLabel("Project watermark").locator("option:checked"),
  ).toHaveText("Amalfi campaign");
  const path = "/api" + new URL(page.url()).pathname;
  const image = await readFile("public/amalfi-v2.webp"),
    movie = sampleMovie(1),
    revised = sampleMovie(2);
  const file = (buffer: Buffer, name: string) => ({
    name,
    mimeType: "video/mp4",
    buffer,
  });
  const longName = "amalfi-" + "long-title-".repeat(14) + "01.mp4";
  await page
    .getByLabel("Choose pages")
    .setInputFiles([
      { name: "cover.webp", mimeType: "image/webp", buffer: image },
      file(movie, longName),
    ]);
  await expect(button(page, "Add comment")).toBeEnabled({ timeout: 40000 });
  const state = async () =>
    (await (await page.request.get(path)).json()).assets as {
      versions: { id: string; durationMs: number }[];
    }[];
  const original = await state();
  const ids = original.map((a) => a.versions[0]!.id);
  expect(ids.length).toBe(2);
  expect(original[1]!.versions[0]!.durationMs).toBeGreaterThan(23000);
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
    const token = new URL(link).pathname.split("/").pop()!;
    const video = client.locator("video");
    const jump = async (seconds: number) =>
      video.evaluate((v: HTMLVideoElement, sec) => {
        v.pause();
        v.currentTime = sec;
      }, seconds);
    const time = () => video.evaluate((v: HTMLVideoElement) => v.currentTime);
    const api = "/api/assets/" + ids[1];
    expect((await client.request.get(api + "/preview")).ok()).toBeFalsy();
    expect(
      (await client.request.get(api + "/download?token=" + token)).status(),
    ).toBe(403);
    const range = await client.request.get(api + "/preview?token=" + token, {
      headers: { range: "bytes=200-239" },
    });
    expect(range.status()).toBe(206);
    expect((await range.body()).length).toBe(40);
    const comment = async (text: string) => {
      await client
        .locator("aside form")
        .getByLabel("Your name")
        .fill("Maya Lin");
      await client.locator("aside textarea:visible").fill(text);
      await click(client, "Post comment");
      await expect(client.getByText(text, { exact: true })).toBeVisible();
      if (isMobile) await click(client, "Close feedback drawer");
    };
    await expect(client.locator(".artwork")).toBeVisible();
    if (!isMobile) await capture(client, "motion-cover");
    await click(client, "Place pin");
    await comment("Keep this crop for the cover.");
    await client.locator(".page-item").nth(1).click();
    await expect(button(client, "Add comment")).toBeEnabled();
    await click(client, "File details");
    await expect(
      client.getByRole("dialog", { name: "File details" }).getByText(longName),
    ).toBeVisible();
    await fits(client);
    await click(client, "Close file details");
    await video.evaluate((v: HTMLVideoElement) => v.play());
    await expect.poll(time).toBeGreaterThan(0.3);
    expect(
      await video.evaluate((v: HTMLVideoElement) =>
        Reflect.get(v, "webkitAudioDecodedByteCount"),
      ),
    ).toBeGreaterThan(0);
    await jump(18);
    await click(client, "Add comment");
    await expect(client.getByText("At 00:18")).toBeVisible();
    await jump(4);
    const note = "Hold on the coastline a little longer before the fade.";
    await comment(note);
    if (isMobile) await click(client, "Feedback (1)");
    await client.getByText(note, { exact: true }).click();
    await expect.poll(time).toBeCloseTo(18, 2);
    await expect(video).toHaveJSProperty("seeking", false);
    await fits(client);
    await capture(client, isMobile ? "motion-mobile" : "motion-review");
    const reviewViewport = client.viewportSize()!;
    await client.setViewportSize(
      isMobile ? { width: 375, height: 812 } : { width: 1024, height: 768 },
    );
    await fits(client);
    await expect.poll(time).toBeCloseTo(18, 2);
    await capture(client, "video-responsive");
    await client.setViewportSize(reviewViewport);
    await jump(2);
    await click(client, "Comment 1 at 00:18");
    await expect.poll(time).toBeCloseTo(18, 2);
    if (isMobile) {
      await expect(
        client.getByRole("dialog", { name: "Feedback" }),
      ).toContainText(note);
      await capture(client, "motion-feedback");
      await click(client, "Close feedback drawer");
    }
    await page
      .getByLabel("Choose new version")
      .setInputFiles(file(revised, "cut-2.mp4"));
    await expect(button(client, "Review latest set")).toBeVisible({
      timeout: 40000,
    });
    const latest = await state();
    expect(latest.map((a) => a.versions.length)).toEqual([1, 2]);
    expect(latest[0]!.versions[0]!.id).toBe(ids[0]);
    const approval = "/api/review/" + token + "/approve";
    expect(
      (
        await client.request.post(approval, {
          data: { approvedByName: "Maya", confirm: true, versionIds: ids },
        })
      ).status(),
    ).toBe(409);
    await click(client, "Review latest set");
    await expect(button(client, "v2")).toHaveAttribute("aria-pressed", "true");
    if (isMobile) await click(client, "Feedback (0)");
    await client.locator(".other-cuts button").click();
    await expect(button(client, "v1")).toHaveAttribute("aria-pressed", "true");
    await expect.poll(time).toBeCloseTo(18, 2);
    await click(client, "v2");
    await expect(button(client, "Add comment")).toBeEnabled();
    await video.evaluate((v: HTMLVideoElement) => v.play());
    await expect.poll(time).toBeGreaterThan(0.2);
    await click(client, "Compare versions");
    const pair = client.locator("video");
    await expect(pair).toHaveCount(2);
    await expect
      .poll(() => pair.last().evaluate((v: HTMLVideoElement) => v.readyState))
      .toBeGreaterThan(0);
    await pair.last().evaluate((v: HTMLVideoElement) => {
      v.currentTime = 10;
      return v.play();
    });
    await expect
      .poll(() => pair.first().evaluate((v: HTMLVideoElement) => v.currentTime))
      .toBeGreaterThan(10);
    await pair.last().evaluate((v: HTMLVideoElement) => v.pause());
    await expect
      .poll(() =>
        pair.evaluateAll((videos) =>
          Math.abs(
            (videos[0] as HTMLVideoElement).currentTime -
              (videos[1] as HTMLVideoElement).currentTime,
          ),
        ),
      )
      .toBeLessThan(0.3);
    await capture(client, "video-compare");
    await click(client, "Back to feedback");
    await fits(client);
    await click(client, "Approve proofs");
    await client.getByRole("dialog").getByLabel("Your name").fill("Maya Lin");
    await capture(client, "approval");
    await click(client, "Confirm approval");
    await click(client, "Download originals");
    for (const [i, bytes] of [image, revised].entries()) {
      const pending = client.waitForEvent("download");
      await button(client, "Download high resolution").nth(i).click();
      expect((await readFile(await (await pending).path())).equals(bytes)).toBe(
        true,
      );
    }
    expect(
      (await client.request.get(api + "/download?token=" + token)).status(),
    ).toBe(403);
  } finally {
    await client.close();
  }
});
