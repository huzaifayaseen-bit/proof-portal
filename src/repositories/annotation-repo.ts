import { and, eq, max, gt, isNull } from "drizzle-orm";
import { database, type Tx } from "@/db/runtime";
import {
  annotations as notes,
  annotationReplies as replies,
  assetVersions,
  reviewLinks,
} from "@/db/schema";
import { bus } from "@/adapters/realtime";
import { found } from "@/lib/route";
import { InvalidInput, Unauthorized } from "@/domain/errors";
import type { Scope } from "./project-repo";
import type { pin, reply } from "@/domain/validation/review";
import type { z } from "zod";
type Author = Scope & ({ userId: string } | { linkId: string });
const scoped = (s: Scope) =>
  and(eq(notes.projectId, s.projectId), eq(notes.workspaceId, s.workspaceId));
function publicNote(n: typeof notes.$inferSelect) {
  const {
    id,
    assetVersionId,
    authorType,
    authorName,
    pinNumber,
    xPercent,
    yPercent,
    timestampMs,
    body,
    status,
    createdAt,
  } = n;
  return {
    id,
    assetVersionId,
    authorType,
    authorName,
    pinNumber,
    xPercent,
    yPercent,
    timestampMs,
    body,
    status,
    createdAt,
  };
}
function publicReply(r: typeof replies.$inferSelect) {
  const { id, annotationId, authorName, authorType, body, createdAt } = r;
  return { id, annotationId, authorName, authorType, body, createdAt };
}
export async function threads(s: Scope) {
  const db = await database();
  const list = await db
    .select()
    .from(notes)
    .where(scoped(s))
    .orderBy(notes.pinNumber);
  const responses = await db
    .select({ reply: replies })
    .from(replies)
    .innerJoin(notes, eq(replies.annotationId, notes.id))
    .where(and(scoped(s), eq(replies.workspaceId, s.workspaceId)))
    .orderBy(replies.createdAt);
  return list.map((n) => ({
    ...publicNote(n),
    replies: responses
      .filter((r) => r.reply.annotationId === n.id)
      .map((r) => publicReply(r.reply)),
  }));
}
async function author(tx: Tx, s: Author) {
  if ("userId" in s)
    return { authorType: "studio" as const, authorUserId: s.userId };
  const [row] = await tx
    .select({ id: reviewLinks.id })
    .from(reviewLinks)
    .where(
      and(
        eq(reviewLinks.id, s.linkId),
        eq(reviewLinks.workspaceId, s.workspaceId),
        eq(reviewLinks.projectId, s.projectId),
        isNull(reviewLinks.revokedAt),
        gt(reviewLinks.expiresAt, new Date()),
      ),
    )
    .for("share");
  if (!row) throw new Unauthorized();
  return { authorType: "client" as const, authorUserId: null };
}
export async function addPin(s: Author, v: z.infer<typeof pin>) {
  const { workspaceId, projectId } = s;
  const { assetVersionId } = v;
  const annotation = await (
    await database()
  ).transaction(async (tx) => {
    const who = await author(tx, s);
    const version = found(
      (
        await tx
          .select()
          .from(assetVersions)
          .where(
            and(
              eq(assetVersions.id, assetVersionId),
              eq(assetVersions.projectId, projectId),
              eq(assetVersions.workspaceId, workspaceId),
              eq(assetVersions.processingStatus, "ready"),
            ),
          )
          .for("update")
      )[0],
    );
    if (
      version.durationMs === null
        ? v.timestampMs !== undefined || v.xPercent === undefined
        : v.timestampMs === undefined || v.timestampMs > version.durationMs
    )
      throw new InvalidInput();
    const [last] = await tx
      .select({ n: max(notes.pinNumber) })
      .from(notes)
      .where(and(scoped(s), eq(notes.assetVersionId, assetVersionId)));
    const row = found(
      (
        await tx
          .insert(notes)
          .values({
            ...v,
            ...who,
            workspaceId,
            projectId,
            pinNumber: (last?.n ?? 0) + 1,
          })
          .returning()
      )[0],
    );
    return publicNote(row);
  });
  bus.publish(s, {
    type: "annotation.created",
    data: { projectId, assetVersionId, annotation },
  });
  return annotation;
}
export async function addReply(
  s: Author,
  annotationId: string,
  v: z.infer<typeof reply>,
) {
  const result = await (
    await database()
  ).transaction(async (tx) => {
    const who = await author(tx, s);
    found(
      (
        await tx
          .select()
          .from(notes)
          .where(and(scoped(s), eq(notes.id, annotationId)))
      )[0],
    );
    return publicReply(
      found(
        (
          await tx
            .insert(replies)
            .values({ ...v, ...who, workspaceId: s.workspaceId, annotationId })
            .returning()
        )[0],
      ),
    );
  });
  bus.publish(s, {
    type: "annotation.replied",
    data: { projectId: s.projectId, annotationId, reply: result },
  });
  return result;
}
export async function resolveNote(
  s: Scope,
  annotationId: string,
  status: "open" | "resolved",
) {
  const row = found(
    (
      await (
        await database()
      )
        .update(notes)
        .set({ status, updatedAt: new Date() })
        .where(and(scoped(s), eq(notes.id, annotationId)))
        .returning()
    )[0],
  );
  bus.publish(s, {
    type: "annotation.updated",
    data: { projectId: s.projectId, annotationId, status },
  });
  return publicNote(row);
}
