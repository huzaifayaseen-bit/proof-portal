import { subscription, usage, lockWrite } from "./subscription-repo";
import {
  assertWithinStorageQuota,
  assertWorkspaceWriteActive,
} from "@/domain/billing/entitlements";
import { and, asc, eq, max, inArray } from "drizzle-orm";
import { createHash, randomUUID } from "node:crypto";
import { database } from "@/db/runtime";
import { assets, assetVersions as versions, projects } from "@/db/schema";
import { getProject, projectWhere, type Scope } from "./project-repo";
import { inspectPdf, pdfPreview, processMedia } from "@/adapters/media";
import { captureWebsiteProof } from "@/adapters/media/website-processor";
import { ExistingObject, key, referencedLocation, type Location, type StorageAdapter } from "@/adapters/storage";
import { newLocation, storage } from "@/adapters/storage/provider";
import { parseEnv } from "@/lib/env";
export { storage };
import { effectiveMark, loadMark } from "./watermark-repo";
import { mediaMime } from "@/domain/validation/asset";
import { renderSettings } from "@/domain/validation/watermark";
import sharp from "sharp";
import { found } from "@/lib/route";
import { AppError, Conflict, InvalidInput } from "@/domain/errors";
import { validateFile, upload, websiteProof } from "@/domain/validation/asset";
import { bus } from "@/adapters/realtime";
import { recordProjectEvent, userDisplayName } from "./event-repo";
import type { z } from "zod";

const fields = {
  id: versions.id,
  assetId: versions.assetId,
  versionNumber: versions.versionNumber,
  originalFileName: versions.originalFileName,
  originalSizeBytes: versions.originalSizeBytes,
  width: versions.width,
  height: versions.height,
  durationMs: versions.durationMs,
  pageCount: versions.pageCount,
  pagePreviews: versions.pagePreviews,
  websiteUrl: versions.websiteUrl,
  createdAt: versions.createdAt,
  previewMimeType: versions.previewMimeType,
};
type PagePreviewMeta = {
  pageNumber: number;
  storageKey: string;
  width: number;
  height: number;
};
const scoped = (s: Scope) =>
  and(eq(assets.workspaceId, s.workspaceId), eq(assets.projectId, s.projectId));

async function writeProofFile(store: StorageAdapter, loc: Location, bytes: Uint8Array, mime: string) {
  try {
    await store.put(loc, bytes, mime);
  } catch (error) {
    if (!(error instanceof ExistingObject)) await store.delete(loc).catch(() => undefined);
    throw error;
  }
}

export async function listAssets(s: Scope) {
  const db = await database();
  const list = await db
    .select()
    .from(assets)
    .where(scoped(s))
    .orderBy(asc(assets.sortOrder), asc(assets.createdAt));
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
  return list
    .filter((a) => history.some((v) => v.assetId === a.id))
    .map((a) => ({
      id: a.id,
      title: a.title,
      sortOrder: a.sortOrder,
      approvedVersionId: a.approvedVersionId,
      mediaType: a.mediaType,
      latestVersionNumber: a.latestVersionNumber,
      versions: history
        .filter((v) => v.assetId === a.id)
        .map((v) => {
          const previewBase = "/api/assets/" + v.id + "/preview";
          const rawPages = Array.isArray(v.pagePreviews)
            ? (v.pagePreviews as PagePreviewMeta[])
            : null;
          const pages = rawPages?.map((pg) => ({
            pageNumber: pg.pageNumber,
            width: pg.width,
            height: pg.height,
            previewUrl: previewBase + "?page=" + pg.pageNumber,
          }));
          return {
            id: v.id,
            assetId: v.assetId,
            versionNumber: v.versionNumber,
            fileName: v.originalFileName,
            sizeBytes: Number(v.originalSizeBytes),
            width: v.width,
            height: v.height,
            durationMs: v.durationMs,
            pageCount: v.pageCount ?? 1,
            pages,
            websiteUrl: v.websiteUrl ?? null,
            webFrameUrl:
              a.mediaType === "website"
                ? "/api/assets/" + v.id + "/web-frame"
                : null,
            createdAt: v.createdAt,
            previewMimeType: v.previewMimeType,
            previewUrl: previewBase,
          };
        }),
    }));
}

export async function publish(
  s: Scope,
  userId: string,
  input: z.infer<typeof upload>,
) {
  const { projectId, workspaceId } = s;
  const db = await database();
  await getProject(s);
  const { file, assetId } = input;
  const mime = validateFile(file, parseEnv().STORAGE_PROVIDER === "supabase"),
    mediaType = mime.startsWith("video/")
      ? ("video" as const)
      : mime === "application/pdf"
        ? ("pdf" as const)
        : ("image" as const);
  const billing = await subscription(workspaceId);
  assertWorkspaceWriteActive(billing);
  if (input.uploadId) {
    const [previous] = await db
      .select()
      .from(versions)
      .where(
        and(
          eq(versions.workspaceId, workspaceId),
          eq(versions.projectId, projectId),
          eq(versions.uploadId, input.uploadId),
        ),
      );
    if (previous) return duplicateUpload(previous);
  }
  assertWithinStorageQuota(
    billing.planTier,
    (await usage(db, workspaceId)).storageBytes,
    file.size,
  );

  const source = Buffer.from(await file.arrayBuffer());
  const originalSha256 = createHash("sha256").update(source).digest("hex");
  let pdfPages: number | null = null;
  if (mediaType === "image") {
    const info = await sharp(source, { limitInputPixels: 60000000 })
      .metadata()
      .catch(() => null);
    if (!info?.width || !info.height || "image/" + info.format !== mime)
      throw new AppError(
        400,
        "FORMAT",
        "Choose a valid image up to 60 megapixels.",
      );
  } else if (mediaType === "pdf") {
    pdfPages = (await inspectPdf(source)).pageCount;
  } else if (source.toString("ascii", 4, 8) !== "ftyp")
    throw new AppError(400, "FORMAT", "Choose a valid H.264 MP4.");
  const id = randomUUID();
  const master = newLocation({
    workspaceId,
    projectId,
    area: "masters",
    file: id,
  });
  const store = storage(master);
  const proof: Location = {
    ...master,
    area: "previews",
    file: id + (mediaType === "video" ? ".mp4" : ".webp"),
  };

  await writeProofFile(store, master, source, mime);
  let reserved;
  try {
    reserved = await db.transaction(async (tx) => {
      const tier = await lockWrite(tx, workspaceId);
      if (input.uploadId) {
        const [existing] = await tx
          .select()
          .from(versions)
          .where(
            and(
              eq(versions.workspaceId, workspaceId),
              eq(versions.projectId, projectId),
              eq(versions.uploadId, input.uploadId),
            ),
          );
        if (existing) return { version: existing, duplicate: true };
      }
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
        if (mediaType === "video") {
          const [pending] = await tx
            .select()
            .from(versions)
            .where(
              and(
                eq(versions.workspaceId, workspaceId),
                eq(versions.assetId, assetId),
                eq(versions.versionNumber, current.latestVersionNumber),
              ),
            );
          if (pending?.processingStatus !== "ready")
            throw new AppError(
              409,
              "PENDING",
              "Retry or discard the pending cut first.",
            );
        }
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
        const [last] = await tx
          .select({ maxOrder: max(assets.sortOrder) })
          .from(assets)
          .where(scoped(s));
        asset = found(
          (
            await tx
              .insert(assets)
              .values({
                workspaceId,
                projectId,
                mediaType,
                sortOrder: (last?.maxOrder ?? 0) + 1,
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
              originalSha256,
              pageCount: pdfPages,
              previewMimeType:
                mediaType === "video" ? "video/mp4" : "image/webp",
              renderSettings: await effectiveMark(tx, row, tier),
              uploadId: input.uploadId,
              processingStartedAt: new Date(),
              processingStatus: "processing",
              uploadedByUserId: userId,
            })
            .returning()
        )[0],
      );
      return { version: result, duplicate: false };
    });
  } catch (e) {
    await store.delete(master);
    throw e;
  }
  if (reserved.duplicate) {
    await store.delete(master);
    return duplicateUpload(reserved.version);
  }
  return finishPreview(s, userId, reserved.version, source);
}

export async function checkUpload(s: Scope, size: number, mime: string, assetId?: string) {
  const project = await getProject(s);
  if (project.status === "approved" || project.status === "archived") throw new Conflict();
  const db = await database();
  const plan = await subscription(s.workspaceId);
  assertWorkspaceWriteActive(plan);
  assertWithinStorageQuota(plan.planTier, (await usage(db, s.workspaceId)).storageBytes, size);
  if (assetId) {
    const [asset] = await db.select({ mediaType: assets.mediaType }).from(assets)
      .where(and(scoped(s), eq(assets.id, assetId)));
    const type = mime === "application/pdf" ? "pdf" : mime.split("/")[0];
    if (found(asset).mediaType !== type)
      throw new AppError(400, "WRONG_MEDIA", "Use the same media type for each version.");
  }
}

export async function publishedUpload(s: Scope, uploadId: string) {
  const db = await database();
  const [version] = await db.select().from(versions).where(and(
    eq(versions.workspaceId, s.workspaceId), eq(versions.projectId, s.projectId),
    eq(versions.uploadId, uploadId),
  ));
  return version ? duplicateUpload(version) : null;
}

export async function publishWebsite(
  s: Scope,
  userId: string,
  input: z.infer<typeof websiteProof>,
) {
  const { projectId, workspaceId } = s;
  const db = await database();
  const projectRow = await getProject(s);
  const billing = await subscription(workspaceId);
  assertWorkspaceWriteActive(billing);
  if (input.uploadId) {
    const [previous] = await db
      .select()
      .from(versions)
      .where(
        and(
          eq(versions.workspaceId, workspaceId),
          eq(versions.projectId, projectId),
          eq(versions.uploadId, input.uploadId),
        ),
      );
    if (previous) return duplicateUpload(previous);
  }
  const settings = await db.transaction((tx) =>
    effectiveMark(tx, projectRow, billing.planTier),
  );
  const mark = await loadMark(workspaceId, renderSettings.parse(settings));
  const captured = await captureWebsiteProof(
    input.websiteUrl,
    input.title,
    mark,
  );
  assertWithinStorageQuota(
    billing.planTier,
    (await usage(db, workspaceId)).storageBytes,
    captured.masterPngBytes.length,
  );
  const id = randomUUID();
  const master = newLocation({
    workspaceId,
    projectId,
    area: "masters",
    file: id,
  });
  const store = storage(master);
  const proof: Location = {
    ...master,
    area: "previews",
    file: id + ".webp",
  };
  const originalSha256 = createHash("sha256")
    .update(captured.masterPngBytes)
    .digest("hex");
  const fileName =
    captured.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || "website-proof";

  await writeProofFile(store, master, captured.masterPngBytes, "image/png");
  try {
    await writeProofFile(store, proof, captured.previewBytes, "image/webp");
  } catch (error) {
    await store.delete(master).catch(() => undefined);
    throw error;
  }
  const actorName = await userDisplayName(userId);

  let outcome;
  try {
    outcome = await db.transaction(async (tx) => {
      const tier = await lockWrite(tx, workspaceId);
      if (input.uploadId) {
        const [existing] = await tx
          .select()
          .from(versions)
          .where(
            and(
              eq(versions.workspaceId, workspaceId),
              eq(versions.projectId, projectId),
              eq(versions.uploadId, input.uploadId),
            ),
          );
        if (existing) return { version: existing, duplicate: true };
      }
      assertWithinStorageQuota(
        tier,
        (await usage(tx, workspaceId)).storageBytes,
        captured.masterPngBytes.length,
      );
      const row = found(
        (
          await tx.select().from(projects).where(projectWhere(s)).for("update")
        )[0],
      );
      if (row.status === "approved" || row.status === "archived")
        throw new Conflict();

      let asset;
      if (input.assetId) {
        const current = found(
          (
            await tx
              .select()
              .from(assets)
              .where(and(scoped(s), eq(assets.id, input.assetId)))
              .for("update")
          )[0],
        );
        if (current.mediaType !== "website") {
          throw new AppError(
            400,
            "WRONG_MEDIA",
            "Use the same media type for each version.",
          );
        }
        asset = found(
          (
            await tx
              .update(assets)
              .set({
                latestVersionNumber: current.latestVersionNumber + 1,
                updatedAt: new Date(),
              })
              .where(and(scoped(s), eq(assets.id, input.assetId)))
              .returning()
          )[0],
        );
      } else {
        const [last] = await tx
          .select({ maxOrder: max(assets.sortOrder) })
          .from(assets)
          .where(scoped(s));
        asset = found(
          (
            await tx
              .insert(assets)
              .values({
                workspaceId,
                projectId,
                mediaType: "website",
                sortOrder: (last?.maxOrder ?? 0) + 1,
                title: captured.title,
              })
              .returning()
          )[0],
        );
      }

      const versionRow = found(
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
              originalFileName: fileName + ".png",
              originalMimeType: "image/png",
              originalSizeBytes: BigInt(captured.masterPngBytes.length),
              originalSha256,
              width: captured.width,
              height: captured.height,
              websiteUrl: input.websiteUrl,
              previewMimeType: "image/webp",
              renderSettings: await effectiveMark(tx, row, tier),
              uploadId: input.uploadId,
              processingStartedAt: new Date(),
              processingStatus: "ready",
              uploadedByUserId: userId,
            })
            .returning()
        )[0],
      );

      await recordProjectEvent(tx, s, {
        eventType: "version_published",
        actorType: "studio",
        actorName,
        summary: `Added website proof "${asset.title}" v${versionRow.versionNumber} (${input.websiteUrl})`,
        metadata: {
          assetId: asset.id,
          versionId: versionRow.id,
          versionNumber: versionRow.versionNumber,
          websiteUrl: input.websiteUrl,
        },
      });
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
      return { version: versionRow, duplicate: false };
    });
  } catch (e) {
    await Promise.all([store.delete(master), store.delete(proof)]);
    throw e;
  }

  if (outcome.duplicate) {
    await Promise.all([store.delete(master), store.delete(proof)]);
    return duplicateUpload(outcome.version);
  }
  return { ...publicVersion(outcome.version), duplicate: false as const };
}

type Stored = typeof versions.$inferSelect;
const publicVersion = (v: Stored) => ({
  id: v.id,
  assetId: v.assetId,
  versionNumber: v.versionNumber,
  width: v.width,
  height: v.height,
  previewMimeType: v.previewMimeType,
  durationMs: v.durationMs,
  createdAt: v.createdAt,
});
function duplicateUpload(v: Stored) {
  if (v.processingStatus === "ready")
    return { ...publicVersion(v), duplicate: true };
  throw new AppError(
    409,
    "PENDING",
    "Original saved. Check preview status in Proofs.",
  );
}
const versionScope = (s: Scope, id: string) =>
  and(
    eq(versions.workspaceId, s.workspaceId),
    eq(versions.projectId, s.projectId),
    eq(versions.id, id),
  );
export const masterFor = (v: Pick<Stored, "workspaceId" | "projectId" | "id" | "originalStorageKey">): Location =>
  referencedLocation(v.originalStorageKey, {
    workspaceId: v.workspaceId, projectId: v.projectId, area: "masters",
  }, v.id);
const stale = (v: Stored) =>
  !v.processingStartedAt ||
  Date.now() - v.processingStartedAt.getTime() > 12 * 60 * 1000;
export async function pendingPreviews(s: Scope) {
  const rows = await (
    await database()
  )
    .select()
    .from(versions)
    .where(
      and(
        eq(versions.workspaceId, s.workspaceId),
        eq(versions.projectId, s.projectId),
        inArray(versions.processingStatus, ["processing", "failed"]),
      ),
    )
    .orderBy(asc(versions.createdAt));
  return rows.map((v) => ({
    id: v.id,
    fileName: v.originalFileName,
    versionNumber: v.versionNumber,
    error: v.processingError ?? (stale(v) ? "Preview interrupted." : null),
  }));
}
async function finishPreview(
  s: Scope,
  userId: string,
  v: Stored,
  buffer?: Buffer,
  preserveProjectState = false,
) {
  const db = await database();
  const master = masterFor(v);
  const loc = newLocation({
    ...masterFor(v),
    area: "previews",
    file: v.id + "-" + randomUUID() + (v.previewMimeType === "video/mp4" ? ".mp4" : ".webp"),
  });
  const store = storage(loc);
  const attempt = and(
    versionScope(s, v.id),
    eq(versions.processingStatus, "processing"),
    v.processingStartedAt
      ? eq(versions.processingStartedAt, v.processingStartedAt)
      : undefined,
  );
  const writtenLocations: Location[] = [];
  try {
    const settings = renderSettings.parse(v.renderSettings);
    const source = buffer ?? Buffer.from(await storage(master).read(master));
    const mark = await loadMark(s.workspaceId, settings);
    let primaryKey = key(loc);
    let primaryWidth: number;
    let primaryHeight: number;
    let durationMs: number | null = null;
    let pageCount: number | null = v.pageCount;
    let pagePreviews: PagePreviewMeta[] | null = null;

    if (v.originalMimeType === "application/pdf") {
      const pages = await pdfPreview(source, mark);
      pageCount = pages.length;
      const metas: PagePreviewMeta[] = [];
      for (const page of pages) {
        const pageLoc: Location = {
          ...loc,
          file: `${v.id}-${randomUUID()}-page-${page.pageNumber}.webp`,
        };
        await writeProofFile(store, pageLoc, page.bytes, "image/webp");
        writtenLocations.push(pageLoc);
        metas.push({
          pageNumber: page.pageNumber,
          storageKey: key(pageLoc),
          width: page.width,
          height: page.height,
        });
      }
      primaryKey = metas[0]!.storageKey;
      primaryWidth = metas[0]!.width;
      primaryHeight = metas[0]!.height;
      pagePreviews = metas;
    } else {
      const preview = await processMedia(
        source,
        mediaMime.parse(v.originalMimeType),
        mark,
      );
      await writeProofFile(store, loc, preview.bytes, preview.mime);
      writtenLocations.push(loc);
      primaryWidth = preview.width;
      primaryHeight = preview.height;
      durationMs = preview.durationMs;
    }

    const actorName = await userDisplayName(userId);
    return await db.transaction(async (tx) => {
      if (!preserveProjectState) await lockWrite(tx, s.workspaceId);
      const row = found(
        (
          await tx.select().from(projects).where(projectWhere(s)).for("update")
        )[0],
      );
      if (!preserveProjectState && (row.status === "approved" || row.status === "archived"))
        throw new Conflict();
      const asset = found(
        (
          await tx
            .select()
            .from(assets)
            .where(and(scoped(s), eq(assets.id, v.assetId)))
        )[0],
      );
      const result = found(
        (
          await tx
            .update(versions)
            .set({
              processingStatus: "ready",
              processingError: null,
              processingStartedAt: null,
              previewStorageKey: primaryKey,
              width: primaryWidth,
              height: primaryHeight,
              durationMs,
              pageCount,
              pagePreviews,
            })
            .where(attempt)
            .returning()
        )[0],
      );
      if (preserveProjectState)
        return { ...publicVersion(result), pageCount: result.pageCount ?? 1, sortOrder: asset.sortOrder, duplicate: false };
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
      await recordProjectEvent(tx, s, {
        eventType: "version_published",
        actorType: "studio",
        actorName,
        summary: `Uploaded ${asset.title} (v${result.versionNumber})`,
        metadata: {
          assetId: asset.id,
          versionId: result.id,
          versionNumber: result.versionNumber,
        },
      });
      return {
        ...publicVersion(result),
        pageCount: result.pageCount ?? 1,
        sortOrder: asset.sortOrder,
        duplicate: false,
      };
    });
  } catch (err) {
    for (const writtenLoc of writtenLocations) {
      await store.delete(writtenLoc).catch(() => undefined);
    }
    const message =
      err instanceof AppError
        ? err.message
        : "Preview processing was interrupted.";
    await db
      .update(versions)
      .set({ processingStatus: "failed", processingError: message })
      .where(attempt);
    // Rejected media is not a recoverable processor failure. Release its reservation.
    if (
      buffer &&
      err instanceof AppError &&
      ["FORMAT", "DURATION"].includes(err.code)
    ) {
      await recoverPreview(s, userId, v.id, true);
      throw err;
    }
    throw new AppError(
      400,
      "PREVIEW_FAILED",
      message +
        " Original saved. Retry the preview or discard it and upload another file.",
    );
  }
}

export async function recoverPreview(
  s: Scope,
  userId: string,
  id: string,
  discard: boolean,
  preserveProjectState = false,
) {
  const db = await database();
  const version = await db.transaction(async (tx) => {
    if (!preserveProjectState) await lockWrite(tx, s.workspaceId);
    const p = found(
      (
        await tx.select().from(projects).where(projectWhere(s)).for("update")
      )[0],
    );
    if (!preserveProjectState && (p.status === "approved" || p.status === "archived"))
      throw new Conflict();
    const v = found(
      (
        await tx
          .select()
          .from(versions)
          .where(versionScope(s, id))
          .for("update")
      )[0],
    );
    if (
      v.processingStatus === "ready" ||
      (v.processingStatus === "processing" && !stale(v))
    )
      throw new Conflict();
    if (discard) {
      const where = and(
        scoped(s),
        eq(assets.id, v.assetId),
        eq(assets.latestVersionNumber, v.versionNumber),
      );
      found((await tx.select().from(assets).where(where))[0]);
      await tx.delete(versions).where(versionScope(s, id));
      if (v.versionNumber === 1) await tx.delete(assets).where(where);
      else
        await tx
          .update(assets)
          .set({ latestVersionNumber: v.versionNumber - 1 })
          .where(where);
      return v;
    }
    return found(
      (
        await tx
          .update(versions)
          .set({
            processingStatus: "processing",
            processingError: null,
            processingStartedAt: new Date(),
          })
          .where(versionScope(s, id))
          .returning()
      )[0],
    );
  });
  if (discard) {
    const master = masterFor(version);
    if (master.backend || parseEnv().STORAGE_PROVIDER !== "supabase")
      await storage(master).delete(master);
    return null;
  }
  return finishPreview(s, userId, version, undefined, preserveProjectState);
}

export async function reorderProjectAssets(
  s: Scope,
  userId: string,
  assetIds: string[],
) {
  const actorName = await userDisplayName(userId);
  const reordered = await (
    await database()
  ).transaction(async (tx) => {
    await lockWrite(tx, s.workspaceId);
    const project = found(
      (
        await tx.select().from(projects).where(projectWhere(s)).for("update")
      )[0],
    );
    if (project.status === "approved" || project.status === "archived") {
      throw new Conflict();
    }
    const current = await tx
      .select({ id: assets.id })
      .from(assets)
      .where(scoped(s))
      .orderBy(asc(assets.sortOrder), asc(assets.createdAt));

    const unique = new Set(assetIds);
    if (
      unique.size !== assetIds.length ||
      assetIds.length !== current.length ||
      !current.every((row) => unique.has(row.id))
    ) {
      throw new InvalidInput();
    }

    const now = new Date();
    for (let i = 0; i < assetIds.length; i++) {
      await tx
        .update(assets)
        .set({ sortOrder: i + 1, updatedAt: now })
        .where(and(scoped(s), eq(assets.id, assetIds[i]!)));
    }
    await tx.update(projects).set({ updatedAt: now }).where(projectWhere(s));

    await recordProjectEvent(tx, s, {
      eventType: "pages_reordered",
      actorType: "studio",
      actorName,
      summary: `Reordered ${assetIds.length} ${assetIds.length === 1 ? "page" : "pages"}`,
      metadata: { assetIds },
    });

    return assetIds;
  });

  bus.publish(s, {
    type: "pages.reordered",
    data: { projectId: s.projectId, assetIds: reordered },
  });
  return { assetIds: reordered };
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
  pageNumber = 1,
) {
  let targetKey = v.previewStorageKey;
  if (v.originalMimeType === "application/pdf") {
    const pages = Array.isArray(v.pagePreviews)
      ? (v.pagePreviews as PagePreviewMeta[])
      : [];
    const match = pages.find((p) => p.pageNumber === pageNumber);
    if (!match) throw new InvalidInput();
    targetKey = match.storageKey;
  } else if (pageNumber !== 1) {
    throw new InvalidInput();
  }
  const loc = referencedLocation(targetKey, {
    workspaceId: v.workspaceId,
    projectId: v.projectId,
    area: "previews",
  });
  const store = storage(loc);
  if (store.open) {
    const safeRange = range && /^bytes=(?:\d+-\d*|-\d+)$/.test(range) ? range : undefined;
    const response = await store.open(loc, safeRange);
    const headers = new Headers({
      "Content-Type": v.previewMimeType,
      "Accept-Ranges": "bytes",
      "Cache-Control": "no-store, private",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    });
    for (const name of ["Content-Length", "Content-Range"]) {
      const value = response.headers.get(name);
      if (value !== null) headers.set(name, value);
    }
    if (response.status === 416) {
      await response.body?.cancel();
      headers.delete("Content-Length");
      return new Response(null, { status: 416, headers });
    }
    return new Response(response.body, { status: response.status, headers });
  }
  const bytes = await store.read(loc);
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
