import { beforeAll, expect, test } from "vitest";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { setup, studio, ctx, request, useStudioPlan } from "./fixture";
import { database } from "@/db/runtime";
import { reviewLinks } from "@/db/schema";
import { POST as upload } from "@/app/api/projects/[projectId]/assets/route";
import { POST as link } from "@/app/api/projects/[projectId]/review-links/route";
import { POST as pin } from "@/app/api/review/[token]/annotations/route";
import { GET, POST } from "@/app/api/realtime/review/[token]/route";
import { GET as studioRoom } from "@/app/api/realtime/projects/[projectId]/route";
import { bus } from "@/adapters/realtime";
import { relayMessage } from "@/adapters/realtime/supabase";

beforeAll(setup, 30000);
test("version, tenant, passphrase, retries and expiry on an already open room", async () => {
  const s = await studio("room");
  const other = await studio("outside");
  await useStudioPlan(s.workspaceId);
  const project = ctx({ projectId: s.projectId });
  const file = new FormData();
  const bytes = await sharp({
    create: { width: 300, height: 200, channels: 3, background: "blue" },
  })
    .png()
    .toBuffer();
  file.set(
    "file",
    new File([new Uint8Array(bytes)], "room.png", { type: "image/png" }),
  );
  const version = (
    await (await upload(request(s.cookie, file), project)).json()
  ).id;
  const issue = async (data: object) =>
    (await link(request(s.cookie, data), project)).json();
  const { token, id } = await issue({});
  const room = ctx({ token });
  const tab = crypto.randomUUID();
  const path = "/?version=" + version + "&tab=" + tab;
  const state = {
    tab,
    seq: 1,
    name: "Guest",
    typing: true,
    status: "active",
    cursor: { x: 0.3, y: 0.9 },
    preview: null,
    view: {
      time: 0,
      page: 1,
      zoom: 1,
      rotation: 0,
      playing: false,
      pan: { x: 0, y: 0 },
      flow: "paged",
      spread: "single",
    },
  };
  function send(data: object) {
    const req = request("", data, "POST", path);
    req.headers.set("content-length", String(JSON.stringify(data).length));
    return req;
  }
  expect(
    (await studioRoom(request(other.cookie, undefined, "GET", path), project))
      .status,
  ).toBe(404);
  const locked = ctx({
    token: (await issue({ passphrase: "protected" })).token,
  });
  expect((await GET(request("", undefined, "GET", path), locked)).status).toBe(
    401,
  );
  expect((await POST(send(state), locked)).status).toBe(401);
  expect(
    (await POST(send({ ...state, view: { ...state.view, page: 2 } }), room))
      .status,
  ).toBe(400);
  expect((await POST(send({ ...state, studio: true }), room)).status).toBe(400);
  const data = {
    operation: crypto.randomUUID(),
    assetVersionId: version,
    xPercent: 0.2,
    yPercent: 0.3,
    authorName: "Maya",
    body: "Title",
  };
  const results = await Promise.all([
    pin(request("", data), room),
    pin(request("", data), room),
  ]);
  expect((await results[0]!.json()).id).toEqual((await results[1]!.json()).id);
  const stream = (
    await GET(request("", undefined, "GET", path), room)
  ).body!.getReader();
  try {
    await stream.read();
    const peer = {
      ...state,
      participant: "other",
      status: "active" as const,
      view: {
        ...state.view,
        rotation: 0 as const,
        flow: "paged" as const,
        spread: "single" as const,
      },
      id: "other",
      studio: false,
      version: crypto.randomUUID(),
      projectId: s.projectId,
    };
    bus.publish(s, { type: "live", data: peer });
    const internal = {
      type: "annotation.replied" as const,
      data: {
        projectId: s.projectId,
        annotationId: "a",
        reply: { body: "private" },
        visibility: "internal" as const,
      },
    };
    bus.publish(s, internal);
    expect(JSON.stringify(relayMessage(internal))).not.toContain("private");
    bus.publish(s, {
      type: "project.updated",
      data: { projectId: s.projectId },
    });
    expect(new TextDecoder().decode((await stream.read()).value)).toContain(
      "project.updated",
    );
    await (
      await database()
    )
      .update(reviewLinks)
      .set({ expiresAt: new Date(0) })
      .where(eq(reviewLinks.id, id));
    bus.publish(s, {
      type: "project.updated",
      data: { projectId: s.projectId },
    });
    expect((await stream.read()).done).toBe(true);
    expect((await GET(request("", undefined, "GET", path), room)).status).toBe(
      401,
    );
    expect((await POST(send(state), room)).status).toBe(401);
  } finally {
    await stream.cancel();
  }
});
