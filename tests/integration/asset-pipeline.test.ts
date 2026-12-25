import { setup, studio, ctx, request } from "./fixture";
import { test, beforeAll, expect } from "vitest";
import { POST } from "@/app/api/projects/[projectId]/assets/route";
import { GET as download } from "@/app/api/assets/[versionId]/download/route";
import { GET as preview } from "@/app/api/assets/[versionId]/preview/route";
import { database } from "@/db/runtime";
import { assetVersions } from "@/db/schema";
import sharp from "sharp";
import ffmpeg from "ffmpeg-static";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { validateFile } from "@/domain/validation/asset";
import { processMedia } from "@/adapters/media";
beforeAll(setup, 30000);
test("version history, watermark, byte ranges and master denial", async () => {
  const { cookie, projectId } = await studio("Frame");
  const bytes = await sharp({
    create: { width: 500, height: 400, channels: 3, background: "#12548a" },
  })
    .png()
    .toBuffer();
  const upload = async (assetId?: string) => {
    const form = new FormData();
    form.set(
      "file",
      new File([new Uint8Array(bytes)], "draft.png", { type: "image/png" }),
    );
    if (assetId) form.set("assetId", assetId);
    const result = await POST(request(cookie, form), ctx({ projectId }));
    expect(result.status).toBe(201);
    return result.json();
  };
  const first = await upload();
  await Promise.all([upload(first.assetId), upload(first.assetId)]);
  const rows = await (
    await database()
  )
    .select()
    .from(assetVersions)
    .orderBy(assetVersions.versionNumber);
  expect(rows.map((v) => v.versionNumber)).toEqual([1, 2, 3]);
  const p = ctx({ versionId: first.id });
  expect((await download(request(cookie), p)).status).toBe(403);
  expect(rows[0]!.originalStorageKey).toMatch(/^masters\//);
  expect(rows[0]!.previewStorageKey).toMatch(/^previews\//);
  const data = Buffer.from(
    await (await preview(request(cookie), p)).arrayBuffer(),
  );
  expect(
    data.equals((await processMedia(bytes, "image/png", "Frame")).bytes),
  ).toBe(true);
  expect(
    data.equals((await processMedia(bytes, "image/png", "Other")).bytes),
  ).toBe(false);
  const r = request(cookie);
  r.headers.set("range", "bytes=1-8");
  const part = await preview(r, p);
  expect(part.status).toBe(206);
  expect(Buffer.from(await part.arrayBuffer())).toEqual(data.subarray(1, 9));
});
test("video preview is an MP4 with visible overlay and duration", async () => {
  const video = execFileSync(ffmpeg!, [
    "-v",
    "error",
    "-f",
    "lavfi",
    "-i",
    "color=c=blue:s=320x240:d=1",
    "-c:v",
    "libx264",
    "-movflags",
    "frag_keyframe+empty_moov",
    "-f",
    "mp4",
    "pipe:1",
  ]);
  const result = await processMedia(video, "video/mp4", "Studio");
  expect(result.durationMs).toBeGreaterThan(900);
  expect(result.bytes.toString("ascii", 4, 8)).toBe("ftyp");
  expect(
    result.bytes.equals(
      (await processMedia(video, "video/mp4", "Different")).bytes,
    ),
  ).toBe(false);
});
test("short video picker bounds match server validation", () => {
  const mp4 = { type: "video/mp4", size: 250 * 1024 ** 2 };
  expect(validateFile(mp4)).toBe("video/mp4");
  expect(() => validateFile({ ...mp4, size: mp4.size + 1 })).toThrow(/250 MB/);
  expect(() => validateFile({ ...mp4, size: 0 })).toThrow(/non-empty/);
  for (const type of ["video/quicktime", "video/webm"])
    expect(() => validateFile({ ...mp4, type })).toThrow(/H.264 MP4/);
});
test("the video renderer applies a PNG logo at the selected corner", async () => {
  const source = execFileSync(
    ffmpeg!,
    [
      "-v",
      "error",
      "-f",
      "lavfi",
      "-i",
      "color=c=blue:s=320x240:d=1",
      "-c:v",
      "libx264",
      "-movflags",
      "frag_keyframe+empty_moov",
      "-f",
      "mp4",
      "pipe:1",
    ],
    { windowsHide: true },
  );
  const logo = await sharp({
    create: { width: 40, height: 40, channels: 3, background: "red" },
  })
    .png()
    .toBuffer();
  const result = await processMedia(source, "video/mp4", {
    settings: {
      style: "logo",
      position: "bottom-right",
      size: 30,
      opacity: 100,
      logoId: randomUUID(),
    },
    logo,
  });
  const frame = execFileSync(
    ffmpeg!,
    [
      "-v",
      "error",
      "-i",
      "pipe:0",
      "-frames:v",
      "1",
      "-pix_fmt",
      "rgb24",
      "-f",
      "rawvideo",
      "pipe:1",
    ],
    { input: result.bytes, windowsHide: true, maxBuffer: 4 * 1024 ** 2 },
  );
  const offset = ((result.height - 72) * result.width + result.width - 72) * 3;
  expect(frame[offset]).toBeGreaterThan(225);
  expect(frame[offset + 2]).toBeLessThan(25);
  expect(frame[2]).toBeGreaterThan(225);
});
