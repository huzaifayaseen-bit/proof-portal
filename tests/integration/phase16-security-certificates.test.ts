import { beforeAll, expect, test } from "vitest";
import sharp from "sharp";
import { PDFDocument } from "pdf-lib";
import { setup, studio, ctx, request, flushMail } from "./fixture";
import * as uploadRoute from "@/app/api/projects/[projectId]/assets/route";
import * as linksRoute from "@/app/api/projects/[projectId]/review-links/route";
import * as studioNotesRoute from "@/app/api/projects/[projectId]/annotations/route";
import * as projectRoute from "@/app/api/projects/[projectId]/route";
import * as reviewRoute from "@/app/api/review/[token]/route";
import * as unlockRoute from "@/app/api/review/[token]/unlock/route";
import * as reviewApproveRoute from "@/app/api/review/[token]/approve/route";
import * as guestCertRoute from "@/app/api/review/[token]/approval-certificate/route";
import * as studioCertRoute from "@/app/api/projects/[projectId]/approval-certificate/route";
import * as previewRoute from "@/app/api/assets/[versionId]/preview/route";
import * as replyGuestRoute from "@/app/api/review/[token]/annotations/[annotationId]/replies/route";
import * as notificationsRoute from "@/app/api/notifications/route";

beforeAll(setup, 30000);

test(
  "T108-T110: passphrase gate, internal studio notes isolation, and approval certificate PDF",
  async () => {
    const { cookie, projectId } = await studio("VaultStudio");

    // Set client email to verify internal notes never email client
    await projectRoute.PATCH(
      request(cookie, {
        clientEmail: "client@example.org",
        agreedDeliverables: "1 hero poster (PNG)",
      }, "PATCH"),
      ctx({ projectId }),
    );

    const png = await sharp({
      create: { width: 400, height: 300, channels: 3, background: "#234567" },
    })
      .png()
      .toBuffer();
    const form = new FormData();
    form.set("file", new File([new Uint8Array(png)], "poster.png", { type: "image/png" }));
    const uploadRes = await uploadRoute.POST(
      request(cookie, form),
      ctx({ projectId }),
    );
    expect(uploadRes.status).toBe(201);
    const version = await uploadRes.json();

    // T110: Create passphrase-protected review link
    const linkRes = await linksRoute.POST(
      request(cookie, {
        label: "Protected review",
        expiresInDays: 7,
        passphrase: "studio-pin-42",
      }),
      ctx({ projectId }),
    );
    expect(linkRes.status).toBe(201);
    const { token } = (await linkRes.json()) as { token: string };

    // Locked guest requests fail with 401 and leak zero project metadata
    const lockedRes = await reviewRoute.GET(
      request(),
      ctx({ token }),
    );
    expect(lockedRes.status).toBe(401);
    const lockedBody = await lockedRes.json();
    expect(lockedBody.error.code).toBe("PASSPHRASE_REQUIRED");
    expect(lockedBody.project).toBeUndefined();
    expect(JSON.stringify(lockedBody)).not.toContain("Summer");
    expect(JSON.stringify(lockedBody)).not.toContain("poster.png");

    // Preview image also blocked when passphrase cookie missing
    const lockedPreview = await previewRoute.GET(
      request("", undefined, "GET", `/api/assets/${version.id}/preview?token=${token}`),
      ctx({ versionId: version.id }),
    );
    expect(lockedPreview.status).toBe(401);

    // Wrong passphrase returns 401 and eventually 429 rate limit
    for (let i = 0; i < 8; i++) {
      const badUnlock = await unlockRoute.POST(
        request("", { passphrase: "wrong-pin" }),
        ctx({ token }),
      );
      expect(badUnlock.status).toBe(401);
    }
    const rateLimited = await unlockRoute.POST(
      request("", { passphrase: "studio-pin-42" }),
      ctx({ token }),
    );
    expect(rateLimited.status).toBe(429);

    // Unlock from a different client IP succeeds and issues HttpOnly cookie
    const unlockReq = request("", { passphrase: "studio-pin-42" });
    unlockReq.headers.set("x-forwarded-for", "203.0.113.55");
    const unlockRes = await unlockRoute.POST(unlockReq, ctx({ token }));
    expect(unlockRes.status).toBe(200);
    const unlockCookie = unlockRes.headers.get("set-cookie")!.split(";")[0]!;

    // T109: Studio posts one internal note and one public note
    await flushMail();
    const beforeInternal = (await (
      await notificationsRoute.GET(request(cookie), ctx())
    ).json()) as { eventType: string; subject: string }[];

    const internalRes = await studioNotesRoute.POST(
      request(cookie, {
        assetVersionId: version.id,
        xPercent: 0.25,
        yPercent: 0.25,
        body: "INTERNAL: Margin budget is tight",
        visibility: "internal",
      }),
      ctx({ projectId }),
    );
    expect(internalRes.status).toBe(201);
    const internalNote = await internalRes.json();
    await flushMail();
    const afterInternal = (await (
      await notificationsRoute.GET(request(cookie), ctx())
    ).json()) as { eventType: string; subject: string }[];
    expect(afterInternal).toHaveLength(beforeInternal.length);

    const publicRes = await studioNotesRoute.POST(
      request(cookie, {
        assetVersionId: version.id,
        xPercent: 0.65,
        yPercent: 0.55,
        body: "Please check headline contrast",
        visibility: "public",
      }),
      ctx({ projectId }),
    );
    expect(publicRes.status).toBe(201);
    await flushMail();
    const afterPublic = (await (
      await notificationsRoute.GET(request(cookie), ctx())
    ).json()) as { eventType: string; subject: string }[];
    expect(afterPublic.length).toBe(beforeInternal.length + 1);

    // Studio sees both notes; unlocked guest sees ONLY public note
    const studioData = await (
      await projectRoute.GET(request(cookie), ctx({ projectId }))
    ).json();
    expect(studioData.annotations).toHaveLength(2);

    const guestData = await (
      await reviewRoute.GET(request(unlockCookie), ctx({ token }))
    ).json();
    expect(guestData.annotations).toHaveLength(1);
    expect(guestData.annotations[0].body).toBe("Please check headline contrast");

    // Guest cannot reply to internal note UUID
    const probeReply = await replyGuestRoute.POST(
      request(unlockCookie, { authorName: "Sam", body: "Snooping" }),
      ctx({ token, annotationId: internalNote.id }),
    );
    expect(probeReply.status).toBe(404);

    // T108: Pre-approval certificate fails with 409; post-approval certificate returns valid PDF
    const preCert = await studioCertRoute.GET(
      request(cookie),
      ctx({ projectId }),
    );
    expect(preCert.status).toBe(409);

    const approveRes = await reviewApproveRoute.POST(
      request(unlockCookie, {
        approvedByName: "Sam Client",
        confirm: true,
        versionIds: [version.id],
      }),
      ctx({ token }),
    );
    expect(approveRes.status).toBe(200);

    const studioCert = await studioCertRoute.GET(
      request(cookie),
      ctx({ projectId }),
    );
    expect(studioCert.status).toBe(200);
    expect(studioCert.headers.get("content-type")).toBe("application/pdf");
    const certBytes = Buffer.from(await studioCert.arrayBuffer());
    const parsedCert = await PDFDocument.load(certBytes);
    expect(parsedCert.getPageCount()).toBe(1);

    const guestCert = await guestCertRoute.GET(
      request(unlockCookie),
      ctx({ token }),
    );
    expect(guestCert.status).toBe(200);
    expect(guestCert.headers.get("content-type")).toBe("application/pdf");
  },
  60000,
);
