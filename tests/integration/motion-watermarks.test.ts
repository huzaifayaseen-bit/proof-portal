import { beforeAll, expect, test, vi } from "vitest";
import { eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { setup, studio, useStudioPlan, request, ctx } from "./fixture";
import { proof } from "./proof";
import { database } from "@/db/runtime";
import { assetVersions, assets } from "@/db/schema";
import { usage } from "@/repositories/subscription-repo";
import { POST as upload } from "@/app/api/projects/[projectId]/assets/route";
import { GET as preview } from "@/app/api/assets/[versionId]/preview/route";
import { POST as comment } from "@/app/api/review/[token]/annotations/route";
import { GET as room } from "@/app/api/review/[token]/route";
import {
  POST as save,
  PATCH as select,
} from "@/app/api/workspace/watermarks/route";
import * as provider from "@/adapters/storage/provider";
import { processMedia } from "@/adapters/media";
import { loadMark } from "@/repositories/watermark-repo";
import { renderSettings } from "@/domain/validation/watermark";
import { sampleMovie } from "../motion-sample";
beforeAll(setup, 60000);
const text = { style: "center", text: "FIRST EDIT", opacity: 65, size: 15 };
const tile = { ...text, style: "tile", text: "Draft" };
function preset(
  cookie: string,
  name: string,
  settings: object,
  id?: string,
  logo?: Buffer,
) {
  const form = new FormData();
  form.set("preset", JSON.stringify({ id, name, settings }));
  if (logo)
    form.set(
      "logo",
      new File([new Uint8Array(logo)], "logo.png", { type: "image/png" }),
    );
  return save(request(cookie, form), ctx());
}
const choose = (cookie: string, presetId: string | null, projectId?: string) =>
  select(request(cookie, { presetId, projectId }, "PATCH"), ctx());
async function getVersion(id: string) {
  return (
    await (
      await database()
    )
      .select()
      .from(assetVersions)
      .where(eq(assetVersions.id, id))
  )[0]!;
}
test("legacy project, preset precedence, isolation and retained private logo", async () => {
  const s = await proof("Legacy");
  const { cookie, projectId } = s;
  expect((await preset(cookie, "Bad", tile)).status).toBe(403);
  await useStudioPlan(s.workspaceId);
  await s.patch({ watermarkText: "Existing project mark" });
  const legacy = await s.publish(s.version.assetId);
  expect((await getVersion(legacy.id)).renderSettings).toMatchObject({
    text: "Existing project mark",
  });
  await (
    await database()
  )
    .update(assetVersions)
    .set({ renderSettings: null })
    .where(eq(assetVersions.id, s.version.id));
  const first = await (await room(request(), s.room)).json();
  expect(first.assets[0].versions).toHaveLength(2);
  expect(
    (await preview(request(cookie), ctx({ versionId: s.version.id }))).ok,
  ).toBe(true);
  const { id } = await (await preset(cookie, "Default", tile)).json();
  expect((await choose(cookie, id)).status).toBe(200);
  const next = await s.publish(s.version.assetId);
  expect((await getVersion(next.id)).renderSettings).toEqual(tile);
  const other = await studio("Another");
  await useStudioPlan(other.workspaceId);
  expect((await choose(other.cookie, id)).status).toBe(404);
  const logo = await sharp({
    create: { width: 48, height: 48, channels: 3, background: "red" },
  })
    .png()
    .toBuffer();
  const settings = {
    style: "logo",
    position: "top-left",
    opacity: 100,
    size: 25,
  };
  const override = await (
    await preset(cookie, "Stamp", settings, undefined, logo)
  ).json();
  expect((await choose(cookie, override.id, projectId)).status).toBe(200);
  const stamped = await s.publish(s.version.assetId);
  const mark = renderSettings.parse(
    (await getVersion(stamped.id)).renderSettings,
  );
  expect(mark).toMatchObject(settings);
  expect((await preset(cookie, "Stamp", text, override.id)).ok).toBeTruthy();
  const retained = await loadMark(s.workspaceId, mark);
  for (const [width, height] of [
    [300, 600],
    [600, 300],
  ] as const) {
    const bytes = await sharp({
      create: { width, height, channels: 3, background: "blue" },
    })
      .png()
      .toBuffer();
    const result = await processMedia(bytes, "image/png", retained);
    const pixels = await sharp(result.bytes).raw().toBuffer();
    expect(pixels[(width * 36 + 36) * 3]).toBeGreaterThan(220);
    expect(pixels[(width * 160 + 160) * 3]).toBeLessThan(12);
  }
  expect(
    JSON.stringify(await (await room(request(), s.room)).json()),
  ).not.toContain("logoId");
});
test("preview failure retries one original with frozen settings, version and quota", async () => {
  const s = await proof("Cinema");
  const { workspaceId, projectId, cookie } = s;
  const project = ctx({ projectId });
  await useStudioPlan(workspaceId);
  const { id } = await (await preset(cookie, "Film", text)).json();
  await choose(cookie, id, projectId);
  const movie = sampleMovie(1);
  const data = new FormData();
  data.set("uploadId", randomUUID());
  data.set(
    "file",
    new File([new Uint8Array(movie)], "scene.mp4", { type: "video/mp4" }),
  );
  const store = provider.storage();
  const stub = vi.spyOn(provider, "storage").mockReturnValue({
    ...store,
    put: async (loc, bytes, mime) => {
      if (loc.area === "previews") throw Error("Temporary failure");
      return store.put(loc, bytes, mime);
    },
  });
  try {
    expect((await upload(request(cookie, data), project)).status).toBe(400);
  } finally {
    stub.mockRestore();
  }
  const db = await database();
  const pending = (
    await db
      .select()
      .from(assetVersions)
      .where(eq(assetVersions.projectId, projectId))
  ).find((v) => v.processingStatus === "failed")!;
  expect(pending.versionNumber).toBe(1);
  expect((await usage(db, workspaceId)).storageBytes).toBe(
    movie.length + s.bytes.length,
  );
  expect((await room(request(), s.room)).status).toBe(200);
  expect(
    (await preview(request(cookie), ctx({ versionId: pending.id }))).status,
  ).toBe(404);
  await preset(cookie, "Film", tile, id);
  const retry = new FormData();
  retry.set("retry", pending.id);
  const result = await upload(request(cookie, retry), project);
  expect(result.status).toBe(201);
  expect(await result.json()).toMatchObject({
    id: pending.id,
    versionNumber: 1,
    sortOrder: 2,
  });
  expect((await getVersion(pending.id)).renderSettings).toEqual(text);
  expect((await upload(request(cookie, retry), project)).status).toBe(409);
  expect((await upload(request(cookie, data), project)).status).toBe(200);
  expect((await usage(db, workspaceId)).storageBytes).toBe(
    movie.length + s.bytes.length,
  );
  expect(
    await db.select().from(assets).where(eq(assets.projectId, projectId)),
  ).toHaveLength(2);
  const post = (timestampMs: number) =>
    comment(
      request("", {
        assetVersionId: pending.id,
        authorName: "Maya",
        body: "Cut",
        timestampMs,
      }),
      s.room,
    );
  expect((await post(-1)).status).toBe(400);
  expect((await post(25000)).status).toBe(400);
  expect((await post(18000)).status).toBe(201);
  expect(
    (await (await room(request(), s.room)).json()).annotations[0],
  ).toMatchObject({ assetVersionId: pending.id, timestampMs: 18000 });
  vi.stubEnv("VIDEO_MAX_SECONDS", "12");
  try {
    const tooLong = new FormData();
    tooLong.set("file", data.get("file")!);
    tooLong.set("assetId", pending.assetId);
    const rejected = await upload(request(cookie, tooLong), project);
    expect((await rejected.json()).error.code).toBe("DURATION");
    expect((await usage(db, workspaceId)).storageBytes).toBe(
      movie.length + s.bytes.length,
    );
    expect(
      (await db.select().from(assets).where(eq(assets.id, pending.assetId)))[0]
        ?.latestVersionNumber,
    ).toBe(1);
    await expect(
      processMedia(movie, "video/mp4", "Test"),
    ).rejects.toMatchObject({ code: "DURATION" });
  } finally {
    vi.stubEnv("VIDEO_MAX_SECONDS", "120");
  }
}, 90000);
