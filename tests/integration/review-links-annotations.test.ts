import { beforeAll, test, expect } from "vitest";
import { setup, studio, ctx, request } from "./fixture";
import { POST as upload } from "@/app/api/projects/[projectId]/assets/route";
import { POST as link } from "@/app/api/projects/[projectId]/review-links/route";
import { PATCH as revoke } from "@/app/api/projects/[projectId]/review-links/[linkId]/route";
import { GET as review } from "@/app/api/review/[token]/route";
import { GET as preview } from "@/app/api/assets/[versionId]/preview/route";
import { POST as pin } from "@/app/api/review/[token]/annotations/route";
import { POST as reply } from "@/app/api/review/[token]/annotations/[annotationId]/replies/route";
import { PATCH as resolve } from "@/app/api/projects/[projectId]/annotations/[annotationId]/route";
import { GET as events } from "@/app/api/realtime/projects/[projectId]/route";
import { GET as live } from "@/app/api/realtime/review/[token]/route";
import { reviewLinks } from "@/db/schema";
import { database } from "@/db/runtime";
import { eq } from "drizzle-orm";
import sharp from "sharp";
beforeAll(setup, 30000);
test("scoped signed reviews, threaded feedback, SSE and immediate revocation", async () => {
  const { cookie, projectId } = await studio("Gallery");
  const p = ctx({ projectId });
  const data = new FormData();
  const buf = await sharp({
    create: { width: 360, height: 180, channels: 3, background: "red" },
  })
    .png()
    .toBuffer();
  data.set(
    "file",
    new File([new Uint8Array(buf)], "proof.png", { type: "image/png" }),
  );
  const { id: assetVersionId } = await (
    await upload(request(cookie, data), p)
  ).json();
  const issue = async () => {
    const response = await link(request(cookie, {}), p);
    expect(response.status).toBe(201);
    return response.json();
  };
  const { token, id: linkId } = await issue(),
    room = ctx({ token });
  expect((await review(request(), ctx({ token: token + "z" }))).status).toBe(
    401,
  );
  const proof = await review(request(), room);
  expect(proof.status).toBe(200);
  expect(await proof.text()).not.toMatch(
    /storageKey|masters\/|password|clientEmail|tokenHash/i,
  );
  const image = () =>
    preview(
      request("", undefined, "GET", "/?token=" + token),
      ctx({ versionId: assetVersionId }),
    );
  expect((await image()).status).toBe(200);
  const feedback = {
    assetVersionId,
    authorName: "Rose",
    body: "Warmer",
    xPercent: 0,
    yPercent: 1,
  };
  expect(
    (await pin(request("", { ...feedback, xPercent: 1.1 }), room)).status,
  ).toBe(400);
  expect(
    (
      await pin(
        request("", { ...feedback, assetVersionId: crypto.randomUUID() }),
        room,
      )
    ).status,
  ).toBe(404);
  const stream = (await events(request(cookie), p)).body!.getReader();
  const client = (await live(request(), room)).body!.getReader();
  const text = async (r: typeof stream) =>
    new TextDecoder().decode((await r.read()).value);
  try {
    await text(stream);
    await text(client);
    const responses = await Promise.all([
      pin(request("", feedback), room),
      pin(request("", feedback), room),
    ]);
    const rows = await Promise.all(responses.map((r) => r.json()));
    expect(rows.map((r) => r.pinNumber).sort()).toEqual([1, 2]);
    expect(await text(stream)).toContain("annotation.created");
    await text(stream);
    const annotationId = rows[0].id;
    expect(
      (
        await reply(
          request("", { body: "Please", authorName: "Rose" }),
          ctx({ token, annotationId }),
        )
      ).status,
    ).toBe(201);
    expect(await text(stream)).toContain("annotation.replied");
    expect(
      (
        await resolve(
          request(cookie, { status: "resolved" }, "PATCH"),
          ctx({ projectId, annotationId }),
        )
      ).status,
    ).toBe(200);
    expect(await text(stream)).toContain("annotation.updated");
    expect(
      (
        await revoke(
          request(cookie, { revoked: true }, "PATCH"),
          ctx({ projectId, linkId }),
        )
      ).status,
    ).toBe(200);
    expect((await image()).status).toBe(401);
    expect((await pin(request("", feedback), room)).status).toBe(401);
    let message = "";
    while (!message.includes("link.revoked")) {
      const event = await text(client);
      if (!event) break;
      message += event;
    }
    expect(message).toContain("link.revoked");
    expect((await client.read()).done).toBe(true);
  } finally {
    await stream.cancel();
    await client.cancel();
  }
  const expired = await issue();
  await (
    await database()
  )
    .update(reviewLinks)
    .set({ expiresAt: new Date(0) })
    .where(eq(reviewLinks.id, expired.id));
  expect((await review(request(), ctx({ token: expired.token }))).status).toBe(
    401,
  );
}, 60000);
