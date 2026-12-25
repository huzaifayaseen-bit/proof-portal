import { beforeAll, expect, test } from "vitest";
import sharp from "sharp";
import { setup, studio, ctx, request } from "./fixture";
import * as websiteRoute from "@/app/api/projects/[projectId]/websites/route";
import * as webFrameRoute from "@/app/api/assets/[versionId]/web-frame/route";
import * as previewRoute from "@/app/api/assets/[versionId]/preview/route";
import * as projectRoute from "@/app/api/projects/[projectId]/route";
import * as projectsRoute from "@/app/api/projects/route";
import * as uploadRoute from "@/app/api/projects/[projectId]/assets/route";
import * as studioNotesRoute from "@/app/api/projects/[projectId]/annotations/route";
import * as annotationRoute from "@/app/api/projects/[projectId]/annotations/[annotationId]/route";
import * as linksRoute from "@/app/api/projects/[projectId]/review-links/route";
import * as reviewRoute from "@/app/api/review/[token]/route";
import * as reviewNotesRoute from "@/app/api/review/[token]/annotations/route";
import * as approveRoute from "@/app/api/review/[token]/approve/route";
import * as tasksRoute from "@/app/api/tasks/route";
import * as insightsRoute from "@/app/api/insights/route";
import * as authMeRoute from "@/app/api/auth/me/route";
import {
  extractHtmlTitle,
  isEmptyClientSpaShell,
  sanitizeHtmlForProofFrame,
} from "@/lib/ssrf";

beforeAll(setup, 30000);

async function makePng() {
  return sharp({
    create: { width: 240, height: 180, channels: 3, background: "#445566" },
  })
    .png()
    .toBuffer();
}

test("Website proof: SSRF blocks private targets, publishes v1 & v2, frames safely, annotates viewports, and approves", async () => {
  const studioA = await studio("web-studio-a");
  const studioB = await studio("web-studio-b");

  // SSRF / URL rejection
  for (const badUrl of [
    "http://example.com",
    "https://localhost/admin",
    "https://127.0.0.1:8080/",
    "https://169.254.169.254/latest/meta-data/",
    "https://192.168.1.10/",
  ]) {
    const res = await websiteRoute.POST(
      request(studioA.cookie, { websiteUrl: badUrl }),
      ctx({ projectId: studioA.projectId }),
    );
    expect(res.status).toBe(400);
  }

  // Publish public website v1
  const v1Res = await websiteRoute.POST(
    request(studioA.cookie, {
      websiteUrl: "https://example.com/landing",
      title: "Landing Redesign",
    }),
    ctx({ projectId: studioA.projectId }),
  );
  expect(v1Res.status).toBe(201);
  const v1 = await v1Res.json();
  expect(v1.versionNumber).toBe(1);

  // Preview WebP snapshot and sandboxed live web-frame endpoint both work for Studio A
  const previewRes = await previewRoute.GET(
    request(studioA.cookie),
    ctx({ versionId: v1.id }),
  );
  expect(previewRes.status).toBe(200);
  expect(previewRes.headers.get("content-type")).toBe("image/webp");

  const frameRes = await webFrameRoute.GET(
    request(studioA.cookie),
    ctx({ versionId: v1.id }),
  );
  expect(frameRes.status).toBe(200);
  expect(frameRes.headers.get("content-type")).toContain("text/html");
  expect(frameRes.headers.get("content-security-policy")).toBe(
    "frame-ancestors 'self'",
  );

  // Cross-tenant isolation: Studio B cannot access Studio A's website frame or publish into Studio A's project
  expect(
    (
      await webFrameRoute.GET(
        request(studioB.cookie),
        ctx({ versionId: v1.id }),
      )
    ).status,
  ).toBe(404);
  expect(
    (
      await websiteRoute.POST(
        request(studioB.cookie, { websiteUrl: "https://example.com" }),
        ctx({ projectId: studioA.projectId }),
      )
    ).status,
  ).toBe(404);

  // Publish v2 for the same website asset
  const v2Res = await websiteRoute.POST(
    request(studioA.cookie, {
      websiteUrl: "https://example.com/landing-v2",
      assetId: v1.assetId,
    }),
    ctx({ projectId: studioA.projectId }),
  );
  expect(v2Res.status).toBe(201);
  const v2 = await v2Res.json();
  expect(v2.assetId).toBe(v1.assetId);
  expect(v2.versionNumber).toBe(2);

  // Share review link and post viewport-scoped guest annotation
  const linkRes = await linksRoute.POST(
    request(studioA.cookie, { label: "Web Review", expiresInDays: 7 }),
    ctx({ projectId: studioA.projectId }),
  );
  expect(linkRes.status).toBe(201);
  const { token } = await linkRes.json();

  const reviewRes = await reviewRoute.GET(
    request(),
    ctx({ token }),
  );
  expect(reviewRes.status).toBe(200);
  const reviewData = await reviewRes.json();
  expect(reviewData.assets[0].mediaType).toBe("website");
  expect(reviewData.assets[0].versions[1].websiteUrl).toBe(
    "https://example.com/landing-v2",
  );
  expect(reviewData.assets[0].versions[1].webFrameUrl).toContain(
    `/api/assets/${v2.id}/web-frame?token=`,
  );

  // Guest can also load the web-frame with ?token=...
  const guestFrameRes = await webFrameRoute.GET(
    request("", undefined, "GET", `/?token=${encodeURIComponent(token)}`),
    ctx({ versionId: v2.id }),
  );
  expect(guestFrameRes.status).toBe(200);

  // Client leaves mobile-viewport annotation
  const pinRes = await reviewNotesRoute.POST(
    request("", {
      assetVersionId: v2.id,
      authorName: "Maya",
      body: "Mobile CTA button wraps awkwardly",
      xPercent: 0.45,
      yPercent: 0.72,
      viewport: "mobile",
      markupKind: "pin",
    }),
    ctx({ token }),
  );
  expect(pinRes.status).toBe(201);
  const pin = await pinRes.json();
  expect(pin.viewport).toBe("mobile");

  // Approve exact latest version set (including website proof)
  const approveRes = await approveRoute.POST(
    request("", {
      approvedByName: "Maya",
      confirm: true,
      versionIds: [v2.id],
    }),
    ctx({ token }),
  );
  expect(approveRes.status).toBe(200);
});

test("Inline due date, cross-project Tasks assignment & isolation, and workspace Insights KPIs", async () => {
  const studioA = await studio("tasks-studio-a");
  const studioB = await studio("tasks-studio-b");

  const meA = await (await authMeRoute.GET(request(studioA.cookie), ctx())).json();
  const meB = await (await authMeRoute.GET(request(studioB.cookie), ctx())).json();

  // Inline project due date PATCH
  const patchDue = await projectRoute.PATCH(
    request(studioA.cookie, { dueDate: "2027-01-15" }, "PATCH"),
    ctx({ projectId: studioA.projectId }),
  );
  expect(patchDue.status).toBe(200);
  const patchedProject = await patchDue.json();
  expect(patchedProject.dueDate).toContain("2027-01-15");

  // Upload image to Studio A + website to Studio A + second project in Studio A
  const form = new FormData();
  form.set(
    "file",
    new File([new Uint8Array(await makePng())], "hero.png", {
      type: "image/png",
    }),
  );
  const upRes = await uploadRoute.POST(
    request(studioA.cookie, form),
    ctx({ projectId: studioA.projectId }),
  );
  expect(upRes.status).toBe(201);
  const imgVersion = await upRes.json();

  const note1Res = await studioNotesRoute.POST(
    request(studioA.cookie, {
      assetVersionId: imgVersion.id,
      xPercent: 0.3,
      yPercent: 0.4,
      body: "Adjust contrast on hero headline",
    }),
    ctx({ projectId: studioA.projectId }),
  );
  expect(note1Res.status).toBe(201);
  const note1 = await note1Res.json();

  // Assign note1 to Studio A owner + set due date + mark resolved
  const assignRes = await annotationRoute.PATCH(
    request(
      studioA.cookie,
      {
        assigneeUserId: meA.user.id,
        dueDate: "2027-01-20",
        status: "resolved",
      },
      "PATCH",
    ),
    ctx({ projectId: studioA.projectId, annotationId: note1.id }),
  );
  expect(assignRes.status).toBe(200);
  const updatedNote = await assignRes.json();
  expect(updatedNote.assigneeUserId).toBe(meA.user.id);
  expect(updatedNote.assigneeName).toBe(meA.user.name);
  expect(updatedNote.status).toBe("resolved");
  expect(updatedNote.dueDate).toContain("2027-01-20");

  // Cross-tenant security: assigning Studio B user to Studio A annotation is rejected
  const crossAssignRes = await annotationRoute.PATCH(
    request(
      studioA.cookie,
      { assigneeUserId: meB.user.id },
      "PATCH",
    ),
    ctx({ projectId: studioA.projectId, annotationId: note1.id }),
  );
  expect(crossAssignRes.status).toBe(400);

  // Studio B creates its own project + task
  const p2Res = await projectsRoute.POST(
    request(studioB.cookie, {
      title: "Studio B Confidential",
      clientName: "Secret Client",
    }),
    ctx(),
  );
  expect(p2Res.status).toBe(201);
  const p2 = await p2Res.json();
  const formB = new FormData();
  formB.set(
    "file",
    new File([new Uint8Array(await makePng())], "b.png", { type: "image/png" }),
  );
  const upB = await (
    await uploadRoute.POST(request(studioB.cookie, formB), ctx({ projectId: p2.id }))
  ).json();
  await studioNotesRoute.POST(
    request(studioB.cookie, {
      assetVersionId: upB.id,
      xPercent: 0.2,
      yPercent: 0.2,
      body: "Secret Studio B task",
    }),
    ctx({ projectId: p2.id }),
  );

  // Verify GET /api/tasks for Studio A returns only Studio A tasks
  const tasksRes = await tasksRoute.GET(request(studioA.cookie), ctx());
  expect(tasksRes.status).toBe(200);
  const tasksData = await tasksRes.json();
  expect(tasksData.tasks).toHaveLength(1);
  expect(tasksData.tasks[0].id).toBe(note1.id);
  expect(tasksData.tasks[0].assigneeName).toBe(meA.user.name);
  expect(tasksData.tasks[0].projectTitle).toBe("Summer");

  // Verify GET /api/insights returns deterministic scoped KPIs for Studio A
  const insightsRes = await insightsRoute.GET(
    request(studioA.cookie, undefined, "GET", "/api/insights?days=30"),
    ctx(),
  );
  expect(insightsRes.status).toBe(200);
  const insights = await insightsRes.json();
  expect(insights.summary.totalProjects).toBe(1);
  expect(insights.summary.totalAnnotations).toBe(1);
  expect(insights.summary.resolvedAnnotations).toBe(1);
  expect(insights.summary.resolutionRatePercent).toBe(100);
  expect(insights.mediaMix.find((m: { mediaType: string }) => m.mediaType === "image").count).toBe(1);
});

test("Website proof sanitizer strips scripts/hydration traps, decodes title entities, and detects empty SPA shells", () => {
  const rawNextHtml = `<!doctype html>
    <html>
      <head>
        <title>Emilia 2D Cel Shaded Artist &amp; Illustrator</title>
        <base href="https://old.example.com/" />
        <meta http-equiv="Content-Security-Policy" content="default-src 'self'" />
        <meta http-equiv="refresh" content="0;url=https://evil.example" />
        <link rel="stylesheet" href="/_next/static/app.css" crossorigin="anonymous" />
        <link rel="preload" as="script" href="/_next/static/main.js" />
        <link rel="modulepreload" href="/_next/static/chunk.js" />
        <script src="/_next/static/main.js"></script>
        <script>self.__next_f.push([1,"boom"])</script>
      </head>
      <body>
        <main>
          <h1>Portfolio</h1>
          <img src="/art.png" loading="lazy" crossorigin="" />
          <p>How the crossorigin attribute works in prose.</p>
        </main>
      </body>
    </html>`;

  expect(extractHtmlTitle(rawNextHtml)).toBe(
    "Emilia 2D Cel Shaded Artist & Illustrator",
  );
  expect(extractHtmlTitle("<title>A &amp;lt; B</title>")).toBe("A &lt; B");

  const sanitized = sanitizeHtmlForProofFrame(
    rawNextHtml,
    new URL("https://portfolio.example.com/en/emilia"),
  );
  expect(sanitized).not.toMatch(/<script\b/i);
  expect(sanitized).not.toMatch(/http-equiv=["']?refresh/i);
  expect(sanitized).not.toMatch(/modulepreload/i);
  expect(sanitized).not.toMatch(/as=["']?script/i);
  expect(sanitized).not.toContain('href="https://old.example.com/"');
  expect(sanitized).toContain(
    `<meta http-equiv="Content-Security-Policy" content="script-src 'none'; object-src 'none'">`,
  );
  expect(sanitized).toContain(
    `<base href="https://portfolio.example.com/en/emilia" target="_blank">`,
  );
  expect(sanitized).toContain('loading="eager"');
  expect(sanitized).toContain('href="/_next/static/app.css"');
  expect(sanitized).not.toContain('crossorigin="anonymous"');
  expect(sanitized).not.toContain('crossorigin=""');
  expect(sanitized).toContain("How the crossorigin attribute works in prose.");
  expect(isEmptyClientSpaShell(sanitized)).toBe(false);

  const emptySpa = `<!doctype html><html><head><title>App</title></head><body><div id="root"></div></body></html>`;
  expect(isEmptyClientSpaShell(emptySpa)).toBe(true);
});
