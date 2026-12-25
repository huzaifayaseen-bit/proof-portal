import { beforeAll, expect, test } from "vitest";
import { PDFDocument } from "pdf-lib";
import { setup, studio, ctx, request } from "./fixture";
import * as previewRoute from "@/app/api/assets/[versionId]/preview/route";
import * as downloadRoute from "@/app/api/assets/[versionId]/download/route";
import * as uploadRoute from "@/app/api/projects/[projectId]/assets/route";
import * as linksRoute from "@/app/api/projects/[projectId]/review-links/route";
import * as reviewRoute from "@/app/api/review/[token]/route";
import * as reviewNotesRoute from "@/app/api/review/[token]/annotations/route";
import * as approveRoute from "@/app/api/review/[token]/approve/route";

beforeAll(setup, 30000);

test(
  "T106-T107: multi-page PDF previews, encryption/page-limit guards, vector markup, and locked master PDF release",
  async () => {
    const { cookie, projectId } = await studio("PdfStudio");

    const makePdf = async (count: number) => {
      const doc = await PDFDocument.create();
      for (let i = 1; i <= count; i++) {
        doc.addPage([420, 595]).drawText(`Layout page ${i}`);
      }
      return Buffer.from(await doc.save());
    };

    // Reject malformed PDF
    const badForm = new FormData();
    badForm.set(
      "file",
      new File([Buffer.from("not-a-pdf")], "broken.pdf", {
        type: "application/pdf",
      }),
    );
    const badRes = await uploadRoute.POST(
      request(cookie, badForm),
      ctx({ projectId }),
    );
    expect(badRes.status).toBe(400);

    // Reject >50 page PDF
    const oversizedPdf = await makePdf(51);
    const tooManyForm = new FormData();
    tooManyForm.set(
      "file",
      new File([oversizedPdf], "too-long.pdf", { type: "application/pdf" }),
    );
    const tooManyRes = await uploadRoute.POST(
      request(cookie, tooManyForm),
      ctx({ projectId }),
    );
    expect(tooManyRes.status).toBe(400);

    // Upload valid 3-page PDF
    const pdfBytes = await makePdf(3);
    const goodForm = new FormData();
    goodForm.set(
      "file",
      new File([pdfBytes], "brand-book.pdf", { type: "application/pdf" }),
    );
    const goodRes = await uploadRoute.POST(
      request(cookie, goodForm),
      ctx({ projectId }),
    );
    expect(goodRes.status).toBe(201);
    const uploaded = await goodRes.json();
    expect(uploaded.pageCount).toBe(3);

    const linkRes = await linksRoute.POST(
      request(cookie, { label: "PDF review", expiresInDays: 7 }),
      ctx({ projectId }),
    );
    expect(linkRes.status).toBe(201);
    const { token } = (await linkRes.json()) as { token: string };

    // Master download is locked before approval
    const preDownload = await downloadRoute.GET(
      request("", undefined, "GET", `/api/assets/${uploaded.id}/download?token=${token}`),
      ctx({ versionId: uploaded.id }),
    );
    expect(preDownload.status).toBe(403);

    // Page 1..3 previews serve watermarked WebP, page 4 rejects
    for (const pg of [1, 2, 3]) {
      const prev = await previewRoute.GET(
        request(
          "",
          undefined,
          "GET",
          `/api/assets/${uploaded.id}/preview?page=${pg}&token=${token}`,
        ),
        ctx({ versionId: uploaded.id }),
      );
      expect(prev.status).toBe(200);
      expect(prev.headers.get("content-type")).toBe("image/webp");
    }
    const page4 = await previewRoute.GET(
      request(
        "",
        undefined,
        "GET",
        `/api/assets/${uploaded.id}/preview?page=4&token=${token}`,
      ),
      ctx({ versionId: uploaded.id }),
    );
    expect(page4.status).toBe(400);

    // Page-scoped vector markup validation & creation
    const invalidPageNote = await reviewNotesRoute.POST(
      request("", {
        assetVersionId: uploaded.id,
        authorName: "Maya",
        body: "Out of bounds page",
        xPercent: 0.3,
        yPercent: 0.3,
        pageNumber: 4,
      }),
      ctx({ token }),
    );
    expect(invalidPageNote.status).toBe(400);

    const rectNote = await reviewNotesRoute.POST(
      request("", {
        assetVersionId: uploaded.id,
        authorName: "Maya",
        body: "Tighten kerning in headline box",
        xPercent: 0.15,
        yPercent: 0.2,
        pageNumber: 2,
        markupKind: "rect",
        markupData: { kind: "rect", x: 0.15, y: 0.2, w: 0.4, h: 0.18 },
      }),
      ctx({ token }),
    );
    expect(rectNote.status).toBe(201);

    const arrowNote = await reviewNotesRoute.POST(
      request("", {
        assetVersionId: uploaded.id,
        authorName: "Maya",
        body: "Align margin here",
        xPercent: 0.2,
        yPercent: 0.4,
        pageNumber: 3,
        markupKind: "arrow",
        markupData: { kind: "arrow", x1: 0.2, y1: 0.4, x2: 0.6, y2: 0.5 },
      }),
      ctx({ token }),
    );
    expect(arrowNote.status).toBe(201);

    const freehandNote = await reviewNotesRoute.POST(
      request("", {
        assetVersionId: uploaded.id,
        authorName: "Maya",
        body: "Adjust curve",
        xPercent: 0.1,
        yPercent: 0.1,
        pageNumber: 1,
        markupKind: "freehand",
        markupData: {
          kind: "freehand",
          points: [
            { x: 0.1, y: 0.1 },
            { x: 0.25, y: 0.22 },
            { x: 0.35, y: 0.3 },
          ],
        },
      }),
      ctx({ token }),
    );
    expect(freehandNote.status).toBe(201);

    const reviewPayload = await (
      await reviewRoute.GET(request(), ctx({ token }))
    ).json();
    expect(reviewPayload.assets[0].mediaType).toBe("pdf");
    expect(reviewPayload.assets[0].versions[0].pages).toHaveLength(3);
    expect(reviewPayload.annotations).toHaveLength(3);
    expect(reviewPayload.annotations[0].markupKind).toBe("rect");
    expect(reviewPayload.annotations[0].pageNumber).toBe(2);

    // Approve and download exact original PDF
    const approveRes = await approveRoute.POST(
      request("", {
        approvedByName: "Maya",
        confirm: true,
        versionIds: [uploaded.id],
      }),
      ctx({ token }),
    );
    expect(approveRes.status).toBe(200);

    const postDownload = await downloadRoute.GET(
      request("", undefined, "GET", `/api/assets/${uploaded.id}/download?token=${token}`),
      ctx({ versionId: uploaded.id }),
    );
    expect(postDownload.status).toBe(200);
    expect(postDownload.headers.get("content-type")).toBe("application/pdf");
    const downloadedBytes = Buffer.from(await postDownload.arrayBuffer());
    expect(downloadedBytes.equals(pdfBytes)).toBe(true);
  },
  60000,
);
