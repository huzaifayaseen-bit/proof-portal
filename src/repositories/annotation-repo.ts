import { and, eq, max, gt, inArray, isNull } from "drizzle-orm";
import { database, type Tx } from "@/db/runtime";
import {
  annotations as notes,
  annotationReplies as replies,
  assetVersions,
  reviewLinks,
  users,
  workspaceMembers,
} from "@/db/schema";
import { bus } from "@/adapters/realtime";
import { found } from "@/lib/route";
import { InvalidInput, Unauthorized } from "@/domain/errors";
import type { Scope } from "./project-repo";
import { recordProjectEvent } from "./event-repo";
import { lockWrite } from "./subscription-repo";
import { assertInternalNotes } from "@/domain/billing/entitlements";
import type { pin, reply, studioPin } from "@/domain/validation/review";
import type { z } from "zod";
import { createHmac } from "node:crypto";
import { parseEnv } from "@/lib/env";
type Author = Scope & ({ userId: string } | { linkId: string });
const scoped = (s: Scope) =>
  and(eq(notes.projectId, s.projectId), eq(notes.workspaceId, s.workspaceId));
function parseDueDate(value: string | null | undefined) {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(`${value}T12:00:00.000Z`);
  }
  return new Date(value);
}

function publicNote(
  n: typeof notes.$inferSelect,
  assigneeName: string | null = null,
) {
  const {
    id,
    assetVersionId,
    authorType,
    authorName,
    pinNumber,
    xPercent,
    yPercent,
    timestampMs,
    pageNumber,
    markupKind,
    markupData,
    visibility,
    assigneeUserId,
    dueDate,
    viewport,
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
    pageNumber,
    markupKind,
    markupData,
    visibility,
    assigneeUserId,
    assigneeName,
    dueDate,
    viewport,
    body,
    status,
    createdAt,
  };
}
function publicReply(r: typeof replies.$inferSelect) {
  const { id, annotationId, authorName, authorType, body, createdAt } = r;
  return { id, annotationId, authorName, authorType, body, createdAt };
}
export async function threads(
  s: Scope,
  options: { includeInternal?: boolean } = {},
) {
  const db = await database();
  const includeInternal = options.includeInternal ?? false;
  const list = await db
    .select()
    .from(notes)
    .where(
      and(
        scoped(s),
        includeInternal ? undefined : eq(notes.visibility, "public"),
      ),
    )
    .orderBy(notes.pinNumber);
  const responses = await db
    .select({ reply: replies })
    .from(replies)
    .innerJoin(notes, eq(replies.annotationId, notes.id))
    .where(
      and(
        scoped(s),
        eq(replies.workspaceId, s.workspaceId),
        includeInternal ? undefined : eq(notes.visibility, "public"),
      ),
    )
    .orderBy(replies.createdAt);
  const assigneeIds = Array.from(
    new Set(
      list
        .map((n) => n.assigneeUserId)
        .filter((id): id is string => Boolean(id)),
    ),
  );
  const assigneeRows = assigneeIds.length
    ? await db
        .select({ id: users.id, name: users.name })
        .from(users)
        .where(inArray(users.id, assigneeIds))
    : [];
  const assigneeMap = new Map(assigneeRows.map((u) => [u.id, u.name]));
  return list.map((n) => ({
    ...publicNote(
      n,
      n.assigneeUserId ? (assigneeMap.get(n.assigneeUserId) ?? null) : null,
    ),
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
export async function addPin(
  s: Author,
  v: z.infer<typeof pin> | (z.infer<typeof studioPin> & { authorName: string }),
) {
  const { workspaceId, projectId } = s;
  const { assetVersionId, operation } = v;
  // A retry shares a primary key only for the same actor and exact draft.
  // Existing version row locking serializes the lookup with pin allocation.
  const digest =
    operation &&
    createHmac("sha256", parseEnv().TOKEN_SIGNING_SECRET)
      .update(
        JSON.stringify([
          workspaceId,
          projectId,
          "userId" in s ? s.userId : s.linkId,
          operation,
          v,
        ]),
      )
      .digest("hex");
  const pinId = digest
    ? [
        digest.slice(0, 8),
        digest.slice(8, 12),
        "4" + digest.slice(13, 16),
        "a" + digest.slice(17, 20),
        digest.slice(20, 32),
      ].join("-")
    : undefined;
  const visibility =
    "userId" in s && "visibility" in v && v.visibility === "internal"
      ? ("internal" as const)
      : ("public" as const);
  const annotation = await (
    await database()
  ).transaction(async (tx) => {
    const who = await author(tx, s);
    if (visibility === "internal") {
      const tier = await lockWrite(tx, workspaceId);
      assertInternalNotes(tier);
    }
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
    if ((v.pageNumber ?? 1) > (version.pageCount ?? 1))
      throw new InvalidInput();
    if (pinId) {
      const [existing] = await tx
        .select()
        .from(notes)
        .where(
          and(
            scoped(s),
            eq(notes.id, pinId),
            eq(notes.assetVersionId, assetVersionId),
          ),
        );
      if (existing) return { ...publicNote(existing), duplicate: true };
    }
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
            ...(pinId ? { id: pinId } : {}),
            visibility,
            viewport: v.viewport ?? null,
            markupData: v.markupData ?? null,
            ...who,
            workspaceId,
            projectId,
            pinNumber: (last?.n ?? 0) + 1,
          })
          .returning()
      )[0],
    );
    await recordProjectEvent(tx, s, {
      eventType: "comment_added",
      actorType: who.authorType,
      actorName: v.authorName,
      summary:
        visibility === "internal"
          ? `${v.authorName} added internal note #${row.pinNumber} on v${version.versionNumber}`
          : `${v.authorName} pinned comment #${row.pinNumber} on v${version.versionNumber}: ${v.body.slice(0, 120)}`,
      metadata: {
        assetId: version.assetId,
        assetVersionId,
        versionNumber: version.versionNumber,
        pinNumber: row.pinNumber,
        visibility,
      },
    });
    return publicNote(row);
  });
  if ("duplicate" in annotation) return annotation;
  bus.publish(s, {
    type: "annotation.created",
    data: { projectId, assetVersionId, annotation, visibility },
  });
  return annotation;
}
export async function addReply(
  s: Author,
  annotationId: string,
  v: z.infer<typeof reply>,
) {
  const { result, visibility } = await (
    await database()
  ).transaction(async (tx) => {
    const who = await author(tx, s);
    const parentNote = found(
      (
        await tx
          .select()
          .from(notes)
          .where(
            and(
              scoped(s),
              eq(notes.id, annotationId),
              "userId" in s ? undefined : eq(notes.visibility, "public"),
            ),
          )
      )[0],
    );
    const inserted = publicReply(
      found(
        (
          await tx
            .insert(replies)
            .values({ ...v, ...who, workspaceId: s.workspaceId, annotationId })
            .returning()
        )[0],
      ),
    );
    return { result: inserted, visibility: parentNote.visibility };
  });
  bus.publish(s, {
    type: "annotation.replied",
    data: { projectId: s.projectId, annotationId, reply: result, visibility },
  });
  return { ...result, visibility };
}
export type NoteUpdate =
  | "open"
  | "resolved"
  | {
      status?: "open" | "resolved" | undefined;
      assigneeUserId?: string | null | undefined;
      dueDate?: string | null | undefined;
    };

export async function resolveNote(
  s: Scope,
  annotationId: string,
  input: NoteUpdate,
) {
  const patch = typeof input === "string" ? { status: input } : input;
  const db = await database();
  let assigneeName: string | null = null;
  if (patch.assigneeUserId) {
    const [member] = await db
      .select({ id: users.id, name: users.name })
      .from(workspaceMembers)
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(
        and(
          eq(workspaceMembers.workspaceId, s.workspaceId),
          eq(workspaceMembers.userId, patch.assigneeUserId),
        ),
      );
    if (!member) throw new InvalidInput();
    assigneeName = member.name;
  }
  const dueDate = parseDueDate(patch.dueDate);
  const row = found(
    (
      await db
        .update(notes)
        .set({
          ...(patch.status !== undefined ? { status: patch.status } : {}),
          ...(patch.assigneeUserId !== undefined
            ? { assigneeUserId: patch.assigneeUserId }
            : {}),
          ...(dueDate !== undefined ? { dueDate } : {}),
          updatedAt: new Date(),
        })
        .where(and(scoped(s), eq(notes.id, annotationId)))
        .returning()
    )[0],
  );
  if (row.assigneeUserId && !assigneeName) {
    const [u] = await db
      .select({ name: users.name })
      .from(users)
      .where(eq(users.id, row.assigneeUserId));
    assigneeName = u?.name ?? null;
  }
  bus.publish(s, {
    type: "annotation.updated",
    data: {
      projectId: s.projectId,
      annotationId,
      status: row.status,
      visibility: row.visibility,
    },
  });
  return publicNote(row, assigneeName);
}
