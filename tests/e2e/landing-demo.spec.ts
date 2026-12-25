import { test, expect } from "@playwright/test";
test("visitor reviews a proof and chooses a plan", async ({
  page,
  isMobile,
}) => {
  const calls: string[] = [];
  page.on("request", (r) => {
    if (["fetch", "xhr"].includes(r.resourceType())) calls.push(r.url());
  });
  await page.goto("/");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const overflow = () =>
    page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await button("v1").click();
  await expect(button("v1")).toHaveAttribute("aria-pressed", "true");
  await button("v2").click();
  expect(await page.evaluate(() => performance.now())).toBeLessThan(2000);
  expect(await overflow()).toBe(false);
  const proof = button("Add pin");
  await proof.scrollIntoViewIfNeeded();
  if (isMobile) await proof.tap({ position: { x: 75, y: 90 } });
  else await proof.click({ position: { x: 75, y: 90 } });
  await page.getByLabel("Your comment").fill("Lift the shadows");
  await button("Post comment").click();
  await expect(page.getByText("Lift the shadows")).toBeVisible();
  await button("v1").click();
  await expect(page.getByText("Lift the shadows")).toHaveCount(0);
  await button("Compare").click();
  await page.getByRole("slider").press("ArrowRight");
  await expect(page.getByRole("slider")).toHaveValue("51");
  await button("Compare").click();
  await button("v2").click();
  await expect(page.getByText("1 of 3 revisions used")).toBeVisible();
  await button("Request changes").click();
  await expect(page.getByText("2 of 3 revisions used")).toBeVisible();
  await button("Request changes").click();
  await expect(button("Revision limit reached")).toBeDisabled();
  await button("Reset demo").click();
  await expect(page.getByText("Lift the shadows")).toHaveCount(0);
  for (const annual of [false, true]) {
    if (annual) await button("Annual").click();
    for (const [plan, price] of [
      ["Solo", annual ? 15 : 19],
      ["Studio", annual ? 39 : 49],
    ] as const) {
      await expect(page.getByText("$" + price, { exact: true })).toBeVisible();
      await expect(
        page.getByRole("link", { name: "Choose " + plan }),
      ).toHaveAttribute(
        "href",
        "/register?plan=" +
          plan.toLowerCase() +
          "&interval=" +
          (annual ? "annual" : "monthly"),
      );
    }
  }
  expect(await overflow()).toBe(false);
  expect(calls).toEqual([]);
  const menu = page.getByLabel("Product menu");
  if (await menu.isVisible()) await menu.click();
  await page.getByRole("link", { name: "Video & Animation Review" }).click();
  await expect(page).toHaveURL(/#video$/);
  for (const [cut, action] of [
    [1, /warm up the sky/],
    [2, /See v2 at/],
    [1, /warm up the sky/],
  ] as const) {
    await page.getByRole("button", { name: action }).click();
    const player = page.getByLabel("Amalfi sample cut " + cut);
    await expect
      .poll(() => player.evaluate((v: HTMLVideoElement) => v.currentTime))
      .toBeCloseTo(18, 2);
  }
  expect(await overflow()).toBe(false);
  await page.route("**/register?*", (route) =>
    route.fulfill({ body: "", contentType: "text/html" }),
  );
  await page.getByRole("link", { name: "Choose Studio" }).click();
  await expect(page).toHaveURL(/register\?plan=studio&interval=annual$/);
});
