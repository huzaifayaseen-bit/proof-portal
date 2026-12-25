import { createHash, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import ffmpeg from "ffmpeg-static";
import sharp from "sharp";
import { PDFDocument } from "pdf-lib";
import { and, eq } from "drizzle-orm";
import { beforeAll, afterAll, expect, test, vi } from "vitest";
import { setup, studio, ctx, request, useStudioPlan } from "./fixture";
import { PATCH, POST, PUT } from "@/app/api/projects/[projectId]/assets/uploads/route";
import { POST as issueLink } from "@/app/api/projects/[projectId]/review-links/route";
import { PATCH as editLink } from "@/app/api/projects/[projectId]/review-links/[linkId]/route";
import { POST as approve } from "@/app/api/review/[token]/approve/route";
import { GET as preview } from "@/app/api/assets/[versionId]/preview/route";
import { GET as download } from "@/app/api/assets/[versionId]/download/route";
import { database } from "@/db/runtime";
import { assetVersions, projects, reviewLinks, storageUploads } from "@/db/schema";
import { UPLOAD_CHUNK_BYTES } from "@/adapters/storage";
import { cleanExpiredUploads } from "@/repositories/storage-upload-repo";

const live = process.env.PROOF_PORTAL_LIVE_STORAGE === "1";
const cloudUrl = live ? process.env.SUPABASE_STORAGE_URL! : "https://storage.test";
const secret = live ? process.env.SUPABASE_STORAGE_SECRET_KEY! : "sb_secret_test";
const objects = new Map<string, Uint8Array>();
const isolated = new Set<string>();
const network = globalThis.fetch;
let loseAck = false;
let requests = 0;

beforeAll(async () => {
  await setup();
  vi.stubEnv("STORAGE_PROVIDER", "supabase");
  vi.stubEnv("SUPABASE_STORAGE_URL", cloudUrl);
  vi.stubEnv("SUPABASE_STORAGE_SECRET_KEY", secret);
  vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.origin !== cloudUrl) return network(input, init);
    requests++;
    expect(new Headers(init?.headers).get("apikey") === secret).toBe(true);
    const path = url.pathname.replace(/^\/storage\/v1\/object\/(?:authenticated\/)?/, "");
    if (init?.method === "POST") isolated.add(path);
    const interrupted = init?.method === "POST" && loseAck;
    if (interrupted) loseAck = false;
    if (live) {
      const result = await network(input, init);
      if (interrupted && result.ok) {
        await result.body?.cancel();
        return new Response(null, { status: 503 });
      }
      return result;
    }
    if (init?.method === "DELETE") {
      for (const name of JSON.parse(String(init.body)).prefixes) objects.delete(path + "/" + name);
      return Response.json([]);
    }
    if (init?.method === "POST") {
      if (objects.has(path)) return Response.json({ error: "Duplicate" }, { status: 409 });
      expect(new Headers(init.headers).get("x-upsert")).toBe("false");
      objects.set(path, new Uint8Array(init.body as Buffer));
      return Response.json({}, { status: interrupted ? 503 : 200 });
    }
    const value = objects.get(path);
    if (!value) return new Response(null, { status: 404 });
    const range = /^bytes=(\d+)-(\d+)$/.exec(new Headers(init?.headers).get("range") ?? "");
    if (range) {
      const start = Number(range[1]), end = Number(range[2]);
      return new Response(new Uint8Array(value.slice(start, end + 1)), {
        status: 206, headers: { "Content-Range": `bytes ${start}-${end}/${value.length}`, "Content-Length": String(end - start + 1) },
      });
    }
    return new Response(new Uint8Array(value), { headers: { "Content-Length": String(value.length) } });
  });
}, 60_000);

afterAll(async () => {
  vi.unstubAllGlobals();
  if (!live) return;
  for (const bucket of ["proof-originals", "proof-previews", "proof-deliverables"]) {
    const paths = [...isolated].filter((path) => path.startsWith(bucket + "/"))
      .map((path) => path.slice(bucket.length + 1));
    if (!paths.length) continue;
    const response = await network(cloudUrl + "/storage/v1/object/" + bucket, {
      method: "DELETE", headers: { apikey: secret, "Content-Type": "application/json" },
      body: JSON.stringify({ prefixes: paths }),
    });
    expect(response.ok).toBe(true);
    await response.body?.cancel();
  }
});

const png = () => sharp({
  create: { width: 640, height: 320, channels: 3, background: "#523160" },
}).png().toBuffer();

const meta = (bytes: Buffer, assetId?: string) => ({
  uploadId: randomUUID(), assetId, name: "proof.png", size: bytes.length,
  type: "image/png", sha256: createHash("sha256").update(bytes).digest("hex"),
});

function chunk(cookie: string, uploadId: string, offset: number, bytes: Buffer, projectId: string) {
  const url = `http://localhost:3000/?id=${uploadId}&offset=${offset}`;
  return PATCH(new Request(url, { method: "PATCH", headers: { cookie }, body: new Uint8Array(bytes) }), ctx({ projectId }));
}

test("validates upload type, size, studio membership and upload scope before touching storage", async () => {
  const owner = await studio("StorageValidation");
  const other = await studio("StorageForeign");
  const scope = ctx({ projectId: owner.projectId });
  const bytes = await png();
  const input = meta(bytes);
  const before = requests;
  expect((await POST(request("", input), scope)).status).toBe(401);
  expect((await POST(request(other.cookie, input), scope)).status).toBe(404);
  expect((await POST(request(owner.cookie, { ...input, type: "text/html" }), scope)).status).toBe(400);
  expect((await POST(request(owner.cookie, { ...input, type: "video/mp4", size: 50_000_001 }), scope)).status).toBe(400);
  expect((await POST(request(owner.cookie, input), scope)).status).toBe(200);
  expect((await chunk(other.cookie, input.uploadId, 0, bytes, other.projectId)).status).toBe(404);
  expect((await chunk(owner.cookie, input.uploadId, 0, Buffer.concat([bytes, bytes]), owner.projectId)).status).toBe(413);
  expect(requests).toBe(before);
});

test("resumes after a lost acknowledgement, publishes a revision, and reaps abandoned chunks", async () => {
  const owner = await studio("StorageResume");
  const scope = ctx({ projectId: owner.projectId });
  const source = await png();
  const large = Buffer.concat([source, Buffer.alloc(UPLOAD_CHUNK_BYTES)]);
  const input = meta(large);
  const init = () => POST(request(owner.cookie, input), scope);
  const send = (offset: number, bytes: Buffer) => chunk(owner.cookie, input.uploadId, offset, bytes, owner.projectId);
  expect(await (await init()).json()).toEqual({ offset: 0 });
  loseAck = true;
  expect((await send(0, large.subarray(0, UPLOAD_CHUNK_BYTES))).status).toBe(500);
  expect(await (await init()).json()).toEqual({ offset: 0 });
  expect((await send(0, large.subarray(0, UPLOAD_CHUNK_BYTES))).status).toBe(200);
  expect(await (await init()).json()).toEqual({ offset: UPLOAD_CHUNK_BYTES });
  expect((await send(UPLOAD_CHUNK_BYTES, large.subarray(UPLOAD_CHUNK_BYTES))).status).toBe(200);
  const finish = (uploadId: string) => PUT(request(owner.cookie, { uploadId }, "PUT"), scope);
  const response = await finish(input.uploadId);
  expect(response.status, response.ok ? undefined : await response.clone().text()).toBe(201);
  const version = await response.json();
  expect((await finish(input.uploadId)).status).toBe(200);
  const next = meta(source, version.assetId);
  expect((await POST(request(owner.cookie, next), scope)).status).toBe(200);
  expect((await chunk(owner.cookie, next.uploadId, 0, source, owner.projectId)).status).toBe(200);
  const revised = await (await finish(next.uploadId)).json();
  expect(revised.id).not.toBe(version.id);
  expect(revised.versionNumber).toBe(2);
  const db = await database();
  const rows = await db.select().from(assetVersions).where(eq(assetVersions.assetId, version.assetId));
  expect(rows.map((row) => row.originalStorageKey)).toEqual(expect.arrayContaining([
    expect.stringMatching(/\/supabase\./), expect.stringMatching(/\/supabase\./),
  ]));
  expect(new Set(rows.map((row) => row.originalStorageKey)).size).toBe(2);
  const abandoned = meta(source);
  await POST(request(owner.cookie, abandoned), scope);
  await chunk(owner.cookie, abandoned.uploadId, 0, source, owner.projectId);
  await db.update(storageUploads).set({ expiresAt: new Date(0) }).where(eq(storageUploads.id, abandoned.uploadId));
  expect(await cleanExpiredUploads(owner.workspaceId)).toEqual({ removed: 1, failed: 0 });
  expect(await db.select().from(storageUploads).where(eq(storageUploads.workspaceId, owner.workspaceId))).toEqual([]);
}, 120_000);

test("serves only the watermarked proof until approval and payment, and rechecks live link state", async () => {
  const owner = await studio("StorageDelivery");
  const other = await studio("StorageOtherProject");
  const scope = ctx({ projectId: owner.projectId });
  await useStudioPlan(owner.workspaceId);
  const db = await database();
  const project = and(eq(projects.workspaceId, owner.workspaceId), eq(projects.id, owner.projectId));
  await db.update(projects).set({ paymentRequired: true }).where(project);
  const source = await png();
  const input = meta(source);
  await POST(request(owner.cookie, input), scope);
  await chunk(owner.cookie, input.uploadId, 0, source, owner.projectId);
  const response = await PUT(request(owner.cookie, { uploadId: input.uploadId }, "PUT"), scope);
  expect(response.status, response.ok ? undefined : await response.clone().text()).toBe(201);
  const { id: versionId } = await response.json() as { id: string };
  const version = ctx({ versionId });
  const { id: linkId, token } = await (await issueLink(request(owner.cookie, {}), scope)).json();
  const foreignScope = ctx({ projectId: other.projectId });
  const foreignInput = meta(source);
  expect((await POST(request(other.cookie, foreignInput), foreignScope)).status).toBe(200);
  expect((await chunk(other.cookie, foreignInput.uploadId, 0, source, other.projectId)).status).toBe(200);
  expect((await PUT(request(other.cookie, { uploadId: foreignInput.uploadId }, "PUT"), foreignScope)).status).toBe(201);
  const foreignResponse = await issueLink(request(other.cookie, {}), foreignScope);
  expect(foreignResponse.status).toBe(201);
  const foreign = await foreignResponse.json();
  const url = "/?token=" + token;
  const guest = request("", undefined, "GET", url);
  const before = requests;
  expect((await preview(request(), version)).status).toBe(401);
  expect((await preview(request(other.cookie), version)).status).toBe(404);
  expect((await preview(request("", undefined, "GET", "/?token=" + foreign.token), version)).status).toBe(404);
  expect((await download(guest, version)).status).toBe(403);
  expect(requests).toBe(before);
  const proof = await preview(guest, version);
  expect(proof.headers.get("content-type")).toBe("image/webp");
  expect(proof.headers.get("cache-control")).toContain("no-store");
  const watermarked = Buffer.from(await proof.arrayBuffer());
  const unwatermarked = await sharp(source).webp({ quality: 82 }).toBuffer();
  expect(watermarked.equals(unwatermarked)).toBe(false);
  if (live) {
    const previewPath = [...isolated].find((path) => path.startsWith("proof-previews/") &&
      path.includes(versionId));
    expect(previewPath).toBeDefined();
    const raw = await network(cloudUrl + "/storage/v1/object/public/" + previewPath);
    expect(raw.ok).toBe(false);
    await raw.body?.cancel();
  }
  const range = await preview(new Request(guest.url, { headers: { Range: "bytes=0-7" } }), version);
  expect(range.status).toBe(206);
  expect((await range.arrayBuffer()).byteLength).toBe(8);
  expect((await approve(request("", { approvedByName: "Client", confirm: true, versionIds: [versionId] }), ctx({ token }))).status).toBe(200);
  expect((await download(guest, version)).status).toBe(403);
  await db.update(projects).set({ paymentStatus: "paid" }).where(project);
  const deliverable = await download(guest, version);
  expect(deliverable.status).toBe(200);
  expect(deliverable.headers.get("location")).toBeNull();
  expect(Buffer.from(await deliverable.arrayBuffer())).toEqual(source);
  expect([...isolated].some((path) => path.startsWith("proof-deliverables/"))).toBe(true);
  const ticket = await (await download(request("", undefined, "GET", url + "&grant=1"), version)).json();
  await db.update(reviewLinks).set({ expiresAt: new Date(0) }).where(eq(reviewLinks.id, linkId));
  expect((await preview(guest, version)).status).toBe(401);
  expect((await download(request("", undefined, "GET", ticket.url), version)).status).toBe(403);
  await db.update(reviewLinks).set({ expiresAt: new Date(Date.now() + 60_000) }).where(eq(reviewLinks.id, linkId));
  await editLink(request(owner.cookie, { revoked: true }, "PATCH"), ctx({ projectId: owner.projectId, linkId }));
  expect((await preview(guest, version)).status).toBe(401);
  expect((await download(request("", undefined, "GET", ticket.url), version)).status).toBe(403);
}, 120_000);

test("stores PDF page previews and seekable video previews separately from their originals", async () => {
  const owner = await studio("StorageMixedMedia");
  const scope = ctx({ projectId: owner.projectId });
  const pdf = await PDFDocument.create();
  pdf.addPage([400, 600]).drawText("Page 1");
  pdf.addPage([400, 600]).drawText("Page 2");
  const documents = [
    { fileName: "pages.pdf", mime: "application/pdf", bytes: Buffer.from(await pdf.save()) },
    {
      fileName: "cut.mp4", mime: "video/mp4",
      bytes: execFileSync(ffmpeg!, [
        "-v", "error", "-f", "lavfi", "-i", "color=c=purple:s=320x180:d=2:r=12",
        "-c:v", "libx264", "-threads", "2", "-pix_fmt", "yuv420p",
        "-movflags", "frag_keyframe+empty_moov", "-f", "mp4", "pipe:1",
      ], { windowsHide: true }),
    },
  ];
  for (const document of documents) {
    const { fileName, mime, bytes } = document;
    const input = { ...meta(bytes), name: fileName, type: mime };
    expect((await POST(request(owner.cookie, input), scope)).status).toBe(200);
    for (let offset = 0; offset < bytes.length; offset += UPLOAD_CHUNK_BYTES)
      expect((await chunk(owner.cookie, input.uploadId, offset, bytes.subarray(offset, offset + UPLOAD_CHUNK_BYTES), owner.projectId)).status).toBe(200);
    const result = await PUT(request(owner.cookie, { uploadId: input.uploadId }, "PUT"), scope);
    expect(result.status, result.ok ? undefined : await result.clone().text()).toBe(201);
    const version = await result.json();
    const context = ctx({ versionId: version.id });
    if (mime === "application/pdf") {
      expect(version.pageCount).toBe(2);
      const image = await preview(request(owner.cookie, undefined, "GET", "/?page=2"), context);
      expect(image.headers.get("Content-Type")).toBe("image/webp");
      await image.body?.cancel();
    } else {
      const req = new Request("http://localhost:3000", {
        headers: { cookie: owner.cookie, Range: "bytes=0-15" },
      });
      const partial = await preview(req, context);
      expect(partial.status).toBe(206);
      expect(partial.headers.get("Content-Type")).toBe("video/mp4");
      expect(Buffer.from(await partial.arrayBuffer()).toString("ascii", 4, 8)).toBe("ftyp");
    }
  }
}, 120_000);
