import { createHash } from "node:crypto";
import { and, count, eq, gt, lte } from "drizzle-orm";
import type { z } from "zod";
import { ExistingObject, UPLOAD_CHUNK_BYTES, type Location } from "@/adapters/storage";
import { storage } from "@/adapters/storage/provider";
import { database } from "@/db/runtime";
import { storageUploads as uploads } from "@/db/schema";
import { AppError, Conflict, InvalidInput, TooLarge } from "@/domain/errors";
import { uploadSession, validateFile } from "@/domain/validation/asset";
import { found } from "@/lib/route";
import { checkUpload, publish, publishedUpload } from "./asset-repo";
import type { Scope } from "./project-repo";
import { lockWrite } from "./subscription-repo";

type Session = typeof uploads.$inferSelect;
type Input = z.infer<typeof uploadSession>;
const expiration = () => new Date(Date.now() + 2 * 60 * 60 * 1000);
const sessionScope = (scope: Scope, userId: string, uploadId: string) => and(
  eq(uploads.id, uploadId), eq(uploads.workspaceId, scope.workspaceId),
  eq(uploads.projectId, scope.projectId), eq(uploads.userId, userId),
);
const chunkLocation = (session: Session, offset: number): Location => ({
  backend: "supabase",
  area: "staging",
  workspaceId: session.workspaceId,
  projectId: session.projectId,
  file: session.id + "-" + offset,
});

export async function beginUpload(scope: Scope, userId: string, input: Input) {
  validateFile(input, true);
  const published = await publishedUpload(scope, input.uploadId);
  if (published) return { published };
  await checkUpload(scope, input.size, input.type, input.assetId);
  await cleanExpiredUploads(scope.workspaceId);
  return (await database()).transaction(async (tx) => {
    await lockWrite(tx, scope.workspaceId);
    const where = sessionScope(scope, userId, input.uploadId);
    const [session] = await tx.select().from(uploads).where(where).for("update");
    if (session) {
      if (session.sha256 !== input.sha256 || session.assetId !== (input.assetId ?? null) ||
        session.size !== input.size || session.fileName !== input.name ||
        session.mimeType !== input.type || session.expiresAt <= new Date())
        throw new Conflict();
      await tx.update(uploads).set({ expiresAt: expiration() }).where(where);
      return { offset: session.receivedBytes };
    }
    const [active] = await tx.select({ total: count() }).from(uploads).where(and(
      eq(uploads.workspaceId, scope.workspaceId), gt(uploads.expiresAt, new Date()),
    ));
    if (active && active.total >= 3)
      throw new AppError(429, "UPLOAD_LIMIT", "Finish an existing upload before starting another.");
    await tx.insert(uploads).values({
      ...scope, id: input.uploadId, userId, assetId: input.assetId,
      fileName: input.name, mimeType: input.type, size: input.size,
      sha256: input.sha256, expiresAt: expiration(),
    });
    return { offset: 0 };
  });
}

async function readChunk(request: Request, size: number) {
  if (Number(request.headers.get("content-length")) > size) throw new TooLarge();
  if (!request.body) throw new InvalidInput();
  const reader = request.body.getReader();
  const bytes = Buffer.alloc(size);
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (length + value.length > size) throw new TooLarge();
      bytes.set(value, length);
      length += value.length;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  if (length !== size) throw new InvalidInput();
  return bytes;
}

export async function appendUpload(
  scope: Scope, userId: string, uploadId: string, offset: number, request: Request,
) {
  const db = await database();
  const where = sessionScope(scope, userId, uploadId);
  const session = found((await db.select().from(uploads).where(where))[0]);
  if (session.expiresAt <= new Date() || offset > session.receivedBytes || offset >= session.size)
    throw new Conflict();
  if (offset < session.receivedBytes) return { offset: session.receivedBytes };
  const body = await readChunk(request, Math.min(UPLOAD_CHUNK_BYTES, session.size - offset));
  return db.transaction(async (tx) => {
    const current = found((await tx.select().from(uploads).where(where).for("update"))[0]);
    if (current.expiresAt <= new Date() || current.sha256 !== session.sha256) throw new Conflict();
    if (offset !== current.receivedBytes) return { offset: current.receivedBytes };
    const loc = chunkLocation(current, offset);
    const store = storage(loc);
    try {
      await store.put(loc, body, "application/octet-stream");
    } catch (error) {
      if (!(error instanceof ExistingObject)) throw error;
      // An acknowledgement can be lost after Storage accepted the chunk.
      if (!body.equals(await store.read(loc))) throw new Conflict();
    }
    const next = offset + body.length;
    await tx.update(uploads).set({ receivedBytes: next, expiresAt: expiration() }).where(where);
    return { offset: next };
  });
}

async function removeChunks(session: Session) {
  // Include the first unacknowledged chunk in case the server stopped after writing it.
  for (let offset = 0; offset <= session.receivedBytes && offset < session.size; offset += UPLOAD_CHUNK_BYTES) {
    const loc = chunkLocation(session, offset);
    await storage(loc).delete(loc);
  }
}

export async function cleanExpiredUploads(workspaceId?: string) {
  const db = await database();
  const eligible = and(
    lte(uploads.expiresAt, new Date()),
    workspaceId ? eq(uploads.workspaceId, workspaceId) : undefined,
  );
  const entries = await db.select({ id: uploads.id }).from(uploads).where(eligible)
    .orderBy(uploads.expiresAt).limit(10);
  let removed = 0;
  let failed = 0;
  for (const entry of entries) {
    try {
      removed += await db.transaction(async (tx) => {
        const match = and(eq(uploads.id, entry.id), eligible);
        const [row] = await tx.select().from(uploads).where(match).for("update");
        if (!row) return 0;
        await removeChunks(row);
        await tx.delete(uploads).where(match);
        return 1;
      });
    } catch {
      // Leave the row for the next cleanup pass if Storage is temporarily unavailable.
      failed++;
    }
  }
  return { removed, failed };
}

async function closeUpload(scope: Scope, userId: string, uploadId: string) {
  const db = await database();
  const where = sessionScope(scope, userId, uploadId);
  // Persist expiry independently so a failed deletion can be retried.
  await db.update(uploads).set({ expiresAt: new Date() }).where(where);
  await cleanExpiredUploads(scope.workspaceId);
}

export async function completeUpload(scope: Scope, userId: string, uploadId: string) {
  const existing = await publishedUpload(scope, uploadId);
  if (existing) return existing;
  const db = await database();
  const where = sessionScope(scope, userId, uploadId);
  const session = found((await db.select().from(uploads).where(where))[0]);
  if (session.expiresAt <= new Date() || session.receivedBytes !== session.size) throw new Conflict();
  await checkUpload(scope, session.size, session.mimeType, session.assetId ?? undefined);
  const [renewed] = await db.update(uploads).set({ expiresAt: expiration() })
    .where(and(where, gt(uploads.expiresAt, new Date()))).returning();
  if (!renewed) throw new Conflict();
  const bytes = Buffer.alloc(renewed.size);
  for (let offset = 0; offset < renewed.size; offset += UPLOAD_CHUNK_BYTES) {
    const loc = chunkLocation(renewed, offset);
    const chunk = await storage(loc).read(loc);
    if (chunk.length !== Math.min(UPLOAD_CHUNK_BYTES, renewed.size - offset))
      throw new Conflict();
    bytes.set(chunk, offset);
  }
  if (createHash("sha256").update(bytes).digest("hex") !== renewed.sha256) {
    await closeUpload(scope, userId, uploadId);
    throw new AppError(400, "CHECKSUM", "The file changed during upload. Select it again.");
  }
  try {
    const result = await publish(scope, userId, {
      file: new File([bytes], renewed.fileName, { type: renewed.mimeType }),
      uploadId, assetId: renewed.assetId ?? undefined,
    });
    await closeUpload(scope, userId, uploadId);
    return result;
  } catch (error) {
    if (error instanceof AppError && error.status < 500)
      await closeUpload(scope, userId, uploadId);
    throw error;
  }
}
