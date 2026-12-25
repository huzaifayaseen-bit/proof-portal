import { createHash } from "node:crypto";
import { readdir } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { and, eq } from "drizzle-orm";
import { assetVersions, watermarkPresets, workspaces } from "./schema";
import { database, disconnect } from "./runtime";
import { key, MissingObject, objectPath, referencedLocation, type Location } from "@/adapters/storage";
import { localStorage } from "@/adapters/storage/local";
import { storage } from "@/adapters/storage/provider";
import { putVerified } from "@/adapters/storage/supabase";
import { recoverPreview } from "@/repositories/asset-repo";
import { cleanExpiredUploads } from "@/repositories/storage-upload-repo";
import { renderSettings } from "@/domain/validation/watermark";

const apply = process.argv.includes("--apply");
const repairLocal = process.argv.includes("--repair-local");
const root = ".data/storage";
const local = localStorage(root);
const stats = { referenced: 0, verified: 0, absent: 0, failed: 0, updatedVersions: 0, repaired: 0, unreferenced: 0 };
const referenced = new Set<string>();
const validLocal = new Set<string>();

async function transfer(
  loc: Location, mime: string, expected?: { size: bigint; sha256: string | null },
): Promise<string | null> {
  const path = objectPath(loc);
  if (referenced.has(path)) return null;
  referenced.add(path);
  stats.referenced++;
  if (loc.backend) return null;
  let bytes: Uint8Array;
  try {
    bytes = await local.read(loc);
  } catch (error) {
    if (!(error instanceof MissingObject)) throw error;
    stats.absent++;
    return null;
  }
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  if (expected && (BigInt(bytes.length) !== expected.size || (expected.sha256 && sha256 !== expected.sha256)))
    throw new Error("Local original does not match its database size or checksum");
  validLocal.add(path);
  if (apply) {
    const cloud = { ...loc, backend: "supabase" as const };
    await putVerified(storage(cloud), cloud, bytes, mime);
    stats.verified++;
    return key(cloud);
  }
  return null;
}

async function run() {
  if (process.argv.includes("--cleanup")) {
    console.log(await cleanExpiredUploads());
    return;
  }
  if (apply && repairLocal) throw new Error("Choose cloud migration or local repair");
  if (apply || repairLocal) process.env.STORAGE_PROVIDER = apply ? "supabase" : "local";
  const db = await database();
  const versions = await db.select().from(assetVersions);

  for (const workspace of await db.select().from(workspaces)) {
    if (workspace.brandLogoId) {
      await transfer({
        area: "logos", workspaceId: workspace.id, projectId: workspace.brandLogoId, file: "brand.png",
      }, "image/png");
    }
  }
  const marks = [
    ...(await db.select({ workspaceId: watermarkPresets.workspaceId, settings: watermarkPresets.settings }).from(watermarkPresets)),
    ...versions.map((v) => ({ workspaceId: v.workspaceId, settings: v.renderSettings })),
  ];
  for (const mark of marks) {
    const settings = renderSettings.safeParse(mark.settings);
    if (settings.success && settings.data.style === "logo") {
      await transfer({
        area: "logos", workspaceId: mark.workspaceId, projectId: settings.data.logoId, file: "logo.png",
      }, "image/png");
    }
  }

  for (const version of versions) {
    const { id, workspaceId, projectId } = version;
    if (version.processingStatus === "processing") continue;
    const scope = { workspaceId, projectId };
    const master = referencedLocation(version.originalStorageKey, { ...scope, area: "masters" }, id);
    const proofScope = { ...scope, area: "previews" as const };
    try {
      const source = await transfer(master, version.originalMimeType, {
        size: version.originalSizeBytes, sha256: version.originalSha256,
      });
      const previews = new Map<string, string>();
      const pages = Array.isArray(version.pagePreviews)
        ? version.pagePreviews as { pageNumber: number; storageKey: string; width: number; height: number }[]
        : [];
      for (const reference of new Set([version.previewStorageKey, ...pages.map((page) => page.storageKey)])) {
        const cloud = await transfer(referencedLocation(reference, proofScope), version.previewMimeType);
        if (cloud) previews.set(reference, cloud);
      }
      if (source || previews.size) {
        const [updated] = await db.update(assetVersions).set({
          originalStorageKey: source ?? version.originalStorageKey,
          previewStorageKey: previews.get(version.previewStorageKey) ?? version.previewStorageKey,
          ...(pages.length ? {
            pagePreviews: pages.map((page) => ({ ...page, storageKey: previews.get(page.storageKey) ?? page.storageKey })),
          } : {}),
        }).where(and(
          eq(assetVersions.id, id), eq(assetVersions.workspaceId, workspaceId),
          eq(assetVersions.projectId, projectId), eq(assetVersions.processingStatus, version.processingStatus),
          eq(assetVersions.originalStorageKey, version.originalStorageKey),
          eq(assetVersions.previewStorageKey, version.previewStorageKey),
        )).returning();
        if (!updated) throw new Error("Version changed concurrently. Rerun the migration.");
        stats.updatedVersions++;
      }
      const shouldRepair = (apply && (source || master.backend)) ||
        (repairLocal && !master.backend && validLocal.has(objectPath(master)));
      if (shouldRepair && version.processingStatus === "failed") {
        await recoverPreview(scope, version.uploadedByUserId, id, false, true);
        stats.repaired++;
      }
    } catch (error) {
      stats.failed++;
      console.error("Version", id, error instanceof Error ? error.message : "migration failed");
    }
  }
  for (const entry of await readdir(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const path = relative(root, join(entry.parentPath, entry.name)).split(sep).join("/");
    if (!referenced.has(path)) stats.unreferenced++;
  }
  console.log({ apply, repairLocal, localValidated: validLocal.size, ...stats });
  if (stats.failed) process.exitCode = 1;
}

run().catch((error: unknown) => {
  console.error("Storage migration could not finish", error instanceof Error ? error.name : "Error");
  process.exitCode = 1;
}).finally(disconnect);
