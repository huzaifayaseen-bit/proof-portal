import { beforeAll, expect, test } from "vitest";
import sharp from "sharp";
import { setup, studio, request, ctx, useStudioPlan } from "./fixture";
import { GET as listProjects, POST as createProject } from "@/app/api/projects/route";
import { GET as getProjectDetail } from "@/app/api/projects/[projectId]/route";
import { POST as uploadAsset } from "@/app/api/projects/[projectId]/assets/route";
import { PATCH as reorderAssets } from "@/app/api/projects/[projectId]/assets/reorder/route";
import { POST as issueLink } from "@/app/api/projects/[projectId]/review-links/route";
import { POST as recordPayment } from "@/app/api/projects/[projectId]/payment/route";
import { POST as releaseFiles } from "@/app/api/projects/[projectId]/release/route";
import { GET as getReview } from "@/app/api/review/[token]/route";
import { POST as postClientPin } from "@/app/api/review/[token]/annotations/route";
import { PATCH as updateAnnotation } from "@/app/api/projects/[projectId]/annotations/[annotationId]/route";
import { POST as requestRevisions } from "@/app/api/review/[token]/request-revisions/route";
import { POST as approveSet } from "@/app/api/review/[token]/approve/route";
import { GET as downloadMaster } from "@/app/api/assets/[versionId]/download/route";
import { POST as createInvite } from "@/app/api/workspace/invites/route";
import { POST as acceptInvite } from "@/app/api/invites/accept/route";
import { flushMail } from "./fixture";
import { readdir, readFile } from "node:fs/promises";

beforeAll(setup, 60000);

async function makePng(color: string) {
  return sharp({
    create: { width: 320, height: 420, channels: 3, background: color },
  })
    .png()
    .toBuffer();
}

async function uploadPage(
  cookie: string,
  projectId: string,
  name: string,
  bytes: Buffer,
  assetId?: string,
) {
  const form = new FormData();
  form.set(
    "file",
    new File([new Uint8Array(bytes)], name, { type: "image/png" }),
  );
  if (assetId) form.set("assetId", assetId);
  const res = await uploadAsset(request(cookie, form), ctx({ projectId }));
  expect(res.status).toBe(201);
  return res.json() as Promise<{
    id: string;
    assetId: string;
    versionNumber: number;
    sortOrder: number;
  }>;
}

test("ordered multi-page workflow, batch revisions, stale approval, cross-project isolation, and payment/release gating", async () => {
  const owner = await studio("ComicOwner");
  await useStudioPlan(owner.workspaceId);
  const other = await studio("OtherStudio");

  const projectRes = await createProject(
    request(owner.cookie, {
      title: "Six Page Comic",
      clientName: "Maya Lin",
      brief: "Noir rooftop ink",
      agreedDeliverables: "6 lettered pages, 2 revision rounds",
      dueDate: "2026-12-30",
      revisionLimit: 2,
      releaseMode: "manual",
      paymentRequired: true,
    }),
    ctx(),
  );
  expect(projectRes.status).toBe(201);
  const project = (await projectRes.json()) as { id: string };
  const pid = project.id;

  // Upload 3 pages sequentially; verify sortOrder 1, 2, 3
  const p1Bytes = await makePng("#111111");
  const p2Bytes = await makePng("#222222");
  const p3Bytes = await makePng("#333333");
  const p3v2Bytes = await makePng("#444444");

  const p1 = await uploadPage(owner.cookie, pid, "page-1.png", p1Bytes);
  const p2 = await uploadPage(owner.cookie, pid, "page-2.png", p2Bytes);
  const p3 = await uploadPage(owner.cookie, pid, "page-3.png", p3Bytes);
  expect([p1.sortOrder, p2.sortOrder, p3.sortOrder]).toEqual([1, 2, 3]);

  // Cross-project / cross-tenant isolation
  expect(
    (
      await reorderAssets(
        request(other.cookie, { assetIds: [p3.assetId, p1.assetId, p2.assetId] }, "PATCH"),
        ctx({ projectId: pid }),
      )
    ).status,
  ).toBe(404);
  expect(
    (
      await recordPayment(
        request(other.cookie, { note: "Spoof" }),
        ctx({ projectId: pid }),
      )
    ).status,
  ).toBe(404);
  expect(
    (await releaseFiles(request(other.cookie, {}), ctx({ projectId: pid })))
      .status,
  ).toBe(404);

  // Reorder pages: [p2, p1, p3]
  const reorderRes = await reorderAssets(
    request(
      owner.cookie,
      { assetIds: [p2.assetId, p1.assetId, p3.assetId] },
      "PATCH",
    ),
    ctx({ projectId: pid }),
  );
  expect(reorderRes.status).toBe(200);

  // Issue review link -> activity should log review_link_created (not opened yet)
  const linkRes = await issueLink(
    request(owner.cookie, { label: "Author review", expiresInDays: 7 }),
    ctx({ projectId: pid }),
  );
  expect(linkRes.status).toBe(201);
  const { token } = (await linkRes.json()) as { token: string };

  let detail = await (
    await getProjectDetail(request(owner.cookie), ctx({ projectId: pid }))
  ).json();
  expect(detail.nextAction.label).toBe("Share Review Link");
  expect(
    detail.events.some(
      (e: { eventType: string }) => e.eventType === "review_link_created",
    ),
  ).toBe(true);
  expect(
    detail.events.some(
      (e: { eventType: string }) => e.eventType === "review_link_opened",
    ),
  ).toBe(false);

  // Client opens review room -> logs review_link_opened and exposes agreedDeliverables without secrets
  const roomRes = await getReview(request(), ctx({ token }));
  expect(roomRes.status).toBe(200);
  const roomData = await roomRes.json();
  expect(roomData.project.agreedDeliverables).toBe(
    "6 lettered pages, 2 revision rounds",
  );
  expect(roomData.assets.map((a: { title: string }) => a.title)).toEqual([
    "page-2.png",
    "page-1.png",
    "page-3.png",
  ]);

  detail = await (
    await getProjectDetail(request(owner.cookie), ctx({ projectId: pid }))
  ).json();
  expect(
    detail.events.some(
      (e: { eventType: string }) => e.eventType === "review_link_opened",
    ),
  ).toBe(true);
  expect(detail.nextAction.label).toBe("Awaiting Client");

  // Client pins both page 1 and page 3, then submits ONE revision request
  const p1PinRes = await postClientPin(
    request("", {
      assetVersionId: p1.id,
      authorName: "Maya Lin",
      body: "Check panel border",
      xPercent: 0.25,
      yPercent: 0.25,
    }),
    ctx({ token }),
  );
  expect(p1PinRes.status).toBe(201);
  const p1Pin = (await p1PinRes.json()) as { id: string };
  expect(
    (
      await postClientPin(
        request("", {
          assetVersionId: p3.id,
          authorName: "Maya Lin",
          body: "Fix rooftop perspective",
          xPercent: 0.5,
          yPercent: 0.5,
        }),
        ctx({ token }),
      )
    ).status,
  ).toBe(201);

  const revRes = await requestRevisions(
    request("", {
      submittedByName: "Maya Lin",
      summaryNote: "Two minor adjustments",
    }),
    ctx({ token }),
  );
  expect(revRes.status).toBe(200);

  // Dashboard and project detail header agree on "Review Feedback"
  const dashRows = await (await listProjects(request(owner.cookie), ctx())).json();
  const dashRow = dashRows.find(
    (r: { project: { id: string } }) => r.project.id === pid,
  );
  expect(dashRow.nextAction.label).toBe("Review Feedback");
  detail = await (
    await getProjectDetail(request(owner.cookie), ctx({ projectId: pid }))
  ).json();
  expect(detail.nextAction.label).toBe("Review Feedback");

  // Studio uploads page 3 v2; page 1 and page 2 remain v1, and page 3 v1 keeps its comment
  const p3v2 = await uploadPage(
    owner.cookie,
    pid,
    "page-3-v2.png",
    p3v2Bytes,
    p3.assetId,
  );
  expect(p3v2.versionNumber).toBe(2);

  // Page 1 v1 still has an unresolved open pin on its latest version, so nextAction remains Review Feedback;
  // resolving Page 1 pin leaves only v1 pins superseded by Page 3 v2, advancing nextAction to Awaiting Client
  detail = await (
    await getProjectDetail(request(owner.cookie), ctx({ projectId: pid }))
  ).json();
  expect(detail.nextAction.label).toBe("Review Feedback");
  expect(
    (
      await updateAnnotation(
        request(owner.cookie, { status: "resolved" }, "PATCH"),
        ctx({ projectId: pid, annotationId: p1Pin.id }),
      )
    ).status,
  ).toBe(200);
  detail = await (
    await getProjectDetail(request(owner.cookie), ctx({ projectId: pid }))
  ).json();
  expect(detail.nextAction.label).toBe("Awaiting Client");

  // Stale approval checks:
  // 1) Wrong order [p1, p2, p3v2] vs [p2, p1, p3v2]
  const staleOrder = await approveSet(
    request("", {
      approvedByName: "Maya Lin",
      confirm: true,
      versionIds: [p1.id, p2.id, p3v2.id],
    }),
    ctx({ token }),
  );
  expect(staleOrder.status).toBe(409);
  expect((await staleOrder.json()).error.code).toBe("STALE_REVIEW_SET");

  // 2) Stale version [p2, p1, p3 (v1)]
  const staleVersion = await approveSet(
    request("", {
      approvedByName: "Maya Lin",
      confirm: true,
      versionIds: [p2.id, p1.id, p3.id],
    }),
    ctx({ token }),
  );
  expect(staleVersion.status).toBe(409);
  expect((await staleVersion.json()).error.code).toBe("STALE_REVIEW_SET");

  // Pre-approval download protection
  expect(
    (
      await downloadMaster(
        request("", undefined, "GET", "/?token=" + token),
        ctx({ versionId: p3v2.id }),
      )
    ).status,
  ).toBe(403);

  // Exact current ordered approval succeeds
  const approved = await approveSet(
    request("", {
      approvedByName: "Maya Lin",
      confirm: true,
      versionIds: [p2.id, p1.id, p3v2.id],
    }),
    ctx({ token }),
  );
  expect(approved.status).toBe(200);

  // Post-approval BEFORE payment and release -> still 403!
  expect(
    (
      await downloadMaster(
        request("", undefined, "GET", "/?token=" + token),
        ctx({ versionId: p3v2.id }),
      )
    ).status,
  ).toBe(403);

  // RBAC: member cannot record payment or release
  const memberName = "Member" + crypto.randomUUID().slice(0, 6);
  const member = await studio(memberName);
  const memberEmail = memberName.toLowerCase() + "@example.org";
  await createInvite(
    request(owner.cookie, { email: memberEmail, role: "member" }),
    ctx(),
  );
  await flushMail();
  let inviteToken = "";
  for (const fname of await readdir(".data/outbox")) {
    const mail = JSON.parse(await readFile(".data/outbox/" + fname, "utf8"));
    if (mail.to === memberEmail) {
      inviteToken = new URL(mail.text.split("\n").at(-1)).pathname
        .split("/")
        .at(-1)!;
    }
  }
  await acceptInvite(request(member.cookie, { token: inviteToken }), ctx());
  expect(
    (
      await recordPayment(
        request(member.cookie, { note: "Unauthorized" }),
        ctx({ projectId: pid }),
      )
    ).status,
  ).toBe(403);
  expect(
    (await releaseFiles(request(member.cookie, {}), ctx({ projectId: pid })))
      .status,
  ).toBe(403);

  // Cannot release before payment
  expect(
    (await releaseFiles(request(owner.cookie, {}), ctx({ projectId: pid })))
      .status,
  ).toBe(409);

  const proofRoute = await import("@/app/api/review/[token]/payment-proof/route");
  const payment = await import("@/app/api/projects/[projectId]/payment/route");
  const projectCtx = ctx({ projectId: pid });
  const uploadProof = (data: Uint8Array) => proofRoute.POST(
    new Request("http://localhost/", { method: "POST", body: new Uint8Array(data) }), ctx({ token }),
  );
  expect((await uploadProof(p1Bytes)).status).toBe(201);
  const { project: { proofDigest } } = await (await (await import("@/app/api/projects/[projectId]/route")).GET(request(owner.cookie), projectCtx)).json();
  expect(proofDigest).toHaveLength(64);
  const proofUrl = "/?proof=" + proofDigest;
  expect((await payment.GET(request(member.cookie, undefined, "GET", proofUrl), projectCtx)).status).toBe(403);
  expect((await payment.GET(request(other.cookie, undefined, "GET", proofUrl), projectCtx)).status).toBe(404);
  expect((await downloadMaster(request("", undefined, "GET", "/?token=" + token), ctx({ versionId: p3v2.id }))).status).toBe(403);
  // Record external payment -> still blocked until manual release
  expect(
    (
      await recordPayment(
        request(owner.cookie, { proofDigest, note: "INV-2026-07" }),
        ctx({ projectId: pid }),
      )
    ).status,
  ).toBe(200);
  expect(
    (
      await downloadMaster(
        request("", undefined, "GET", "/?token=" + token),
        ctx({ versionId: p3v2.id }),
      )
    ).status,
  ).toBe(403);

  // Release approved files -> client can download approved originals!
  expect(
    (await releaseFiles(request(owner.cookie, {}), ctx({ projectId: pid })))
      .status,
  ).toBe(200);

  const dl = await downloadMaster(
    request("", undefined, "GET", "/?token=" + token),
    ctx({ versionId: p3v2.id }),
  );
  expect(dl.status).toBe(200);
  expect(Buffer.from(await dl.arrayBuffer())).toEqual(p3v2Bytes);
}, 60000);
