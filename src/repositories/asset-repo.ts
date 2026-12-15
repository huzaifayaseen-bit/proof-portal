import { subscription, usage, lockWrite } from "./subscription-repo";
import {
  assertWithinStorageQuota,
  assertWorkspaceWriteActive,
} from "@/domain/billing/entitlements";
import { and, eq, asc } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { S3Client } from "@aws-sdk/client-s3";
import { database } from "@/db/runtime";
import {
  assets,
  assetVersions as versions,
  projects,
  workspaces,
} from "@/db/schema";
import { getProject, projectWhere, type Scope } from "./project-repo";
import { processMedia } from "@/adapters/media";
import { key, type Location } from "@/adapters/storage";
import { localStorage } from "@/adapters/storage/local";
import { s3Storage } from "@/adapters/storage/s3";
import { parseEnv } from "@/lib/env";
import { found } from "@/lib/route";
import { AppError, Conflict } from "@/domain/errors";
import { validateFile, upload } from "@/domain/validation/asset";
import type { z } from "zod";

export function storage() {
  const env = parseEnv();
  return env.STORAGE_PROVIDER === "local"
    ? localStorage()
    : s3Storage(
        new S3Client({
          region: env.S3_REGION!,
          ...(env.S3_ENDPOINT
            ? { endpoint: env.S3_ENDPOINT, forcePathStyle: true }
            : {}),
        }),
        env.S3_BUCKET!,
      );
}
const fields = {
  id: versions.id,
  assetId: versions.assetId,
  versionNumber: versions.versionNumber,
  width: versions.width,
  height: versions.height,
  durationMs: versions.durationMs,
  createdAt: versions.createdAt,
  previewMimeType: versions.previewMimeType,
};
const scoped = (s: Scope) =>
  and(eq(assets.workspaceId, s.workspaceId), eq(assets.projectId, s.projectId));
export async function listAssets(s: Scope) {
  const db = await database();
  const list = await db
    .select()
    .from(assets)
    .where(scoped(s))
    .orderBy(assets.createdAt);
  const history = await db
    .select(fields)
    .from(versions)
    .where(
      and(
        eq(versions.workspaceId, s.workspaceId),
        eq(versions.projectId, s.projectId),
        eq(versions.processingStatus, "ready"),
      ),
    )
    .orderBy(asc(versions.versionNumber));
  return list.map((a) => ({
    id: a.id,
    title: a.title,
    approvedVersionId: a.approvedVersionId,
    mediaType: a.mediaType,
    latestVersionNumber: a.latestVersionNumber,
    versions: history
      .filter((v) => v.assetId === a.id)
      .map((v) => ({ ...v, previewUrl: "/api/assets/" + v.id + "/preview" })),
  }));
}
export async function publish(
  s: Scope,
  userId: string,
  input: z.infer<typeof upload>,
) {
  const { projectId, workspaceId } = s;
  const db = await database(),
    project = await getProject(s);
  const { file, assetId } = input;
  const mime = validateFile(file),
    mediaType = mime.startsWith("video/") ? "video" : "image";
  const billing = await subscription(workspaceId);
  assertWorkspaceWriteActive(billing);
  assertWithinStorageQuota(
    billing.planTier,
    (await usage(db, workspaceId)).storageBytes,
    file.size,
  );
  const workspace = found(
    (
      await db.select().from(workspaces).where(eq(workspaces.id, workspaceId))
    )[0],
  );
  const label =
    billing.planTier === "studio"
      ? (project.watermarkText ?? workspace.defaultWatermarkText)
      : workspace.name.slice(0, 60);
  const source = Buffer.from(await file.arrayBuffer());
  const preview = await processMedia(source, mime, label);
  const id = randomUUID(),
    store = storage();
  const master: Location = {
    workspaceId,
    projectId,
    area: "masters",
    file: id,
  };
  const proof: Location = {
    ...master,
    area: "previews",
    file: id + (mediaType === "image" ? ".webp" : ".mp4"),
  };
  const written: Location[] = [];
  try {
    await store.put(master, source, mime);
    written.push(master);
    await store.put(proof, preview.bytes, preview.mime);
    written.push(proof);
    return await db.transaction(async (tx) => {
      const tier = await lockWrite(tx, workspaceId, label);
      assertWithinStorageQuota(
        tier,
        (await usage(tx, workspaceId)).storageBytes,
        file.size,
      );
      const row = found(
        (
          await tx.select().from(projects).where(projectWhere(s)).for("update")
        )[0],
      );
      if (row.status === "approved" || row.status === "archived")
        throw new Conflict();
      let asset;
      if (assetId) {
        const current = found(
          (
            await tx
              .select()
              .from(assets)
              .where(and(scoped(s), eq(assets.id, assetId)))
              .for("update")
          )[0],
        );
        if (current.mediaType !== mediaType)
          throw new AppError(
            400,
            "WRONG_MEDIA",
            "Use the same media type for each version.",
          );
        asset = found(
          (
            await tx
              .update(assets)
              .set({
                latestVersionNumber: current.latestVersionNumber + 1,
                updatedAt: new Date(),
              })
              .where(and(scoped(s), eq(assets.id, assetId)))
              .returning()
          )[0],
        );
      } else {
        asset = found(
          (
            await tx
              .insert(assets)
              .values({
                workspaceId,
                projectId,
                mediaType,
                title: input.title ?? (file.name.slice(0, 160) || "Untitled"),
              })
              .returning()
          )[0],
        );
      }
      const result = found(
        (
          await tx
            .insert(versions)
            .values({
              id,
              workspaceId,
              projectId,
              assetId: asset.id,
              versionNumber: asset.latestVersionNumber,
              originalStorageKey: key(master),
              previewStorageKey: key(proof),
              originalFileName: file.name,
              originalMimeType: mime,
              originalSizeBytes: BigInt(file.size),
              previewMimeType: preview.mime,
              width: preview.width,
              height: preview.height,
              durationMs: preview.durationMs,
              processingStatus: "ready",
              uploadedByUserId: userId,
            })
            .returning()
        )[0],
      );
      await tx
        .update(projects)
        .set({
          status:
            row.revisionsUsed >= row.revisionLimit
              ? "revision_limit_reached"
              : "in_review",
          updatedAt: new Date(),
        })
        .where(projectWhere(s));
      return {
        id: result.id,
        assetId: result.assetId,
        versionNumber: result.versionNumber,
        width: result.width,
        height: result.height,
        previewMimeType: result.previewMimeType,
        durationMs: result.durationMs,
        createdAt: result.createdAt,
      };
    });
  } catch (err) {
    await Promise.allSettled(written.map((l) => store.delete(l)));
    throw err;
  }
}
export async function versionFor(
  workspaceId: string,
  id: string,
  projectId?: string,
) {
  return found(
    (
      await (
        await database()
      )
        .select()
        .from(versions)
        .where(
          and(
            eq(versions.id, id),
            eq(versions.workspaceId, workspaceId),
            projectId ? eq(versions.projectId, projectId) : undefined,
            eq(versions.processingStatus, "ready"),
          ),
        )
    )[0],
  );
}
export async function streamPreview(
  v: typeof versions.$inferSelect,
  range: string | null,
) {
  const loc: Location = {
    workspaceId: v.workspaceId,
    projectId: v.projectId,
    area: "previews",
    file: v.previewStorageKey.split("/").at(-1)!,
  };
  if (key(loc) !== v.previewStorageKey) throw new Conflict();
  const bytes = await storage().read(loc);
  const size = bytes.length;
  let start = 0,
    end = size - 1;
  const headers = new Headers({
    "Content-Type": v.previewMimeType,
    "Accept-Ranges": "bytes",
    "Cache-Control": "no-store, private",
    "X-Content-Type-Options": "nosniff",
  });
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (match?.[1]) {
      start = Number(match[1]);
      if (match[2]) end = Math.min(end, Number(match[2]));
    } else if (match?.[2]) start = Math.max(0, size - Number(match[2]));
    else start = size;
    if (start > end)
      return new Response(null, {
        status: 416,
        headers: { "Content-Range": "bytes */" + size },
      });
    headers.set("Content-Range", "bytes " + start + "-" + end + "/" + size);
  }
  headers.set("Content-Length", String(end - start + 1));
  return new Response(new Uint8Array(bytes.subarray(start, end + 1)), {
    status: range ? 206 : 200,
    headers,
  });
}
