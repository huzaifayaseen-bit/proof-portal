// data-model.md: notification_events stores delivery metadata only.
import { and, desc, eq } from "drizzle-orm";
import { database } from "@/db/runtime";
import {
  notificationEvents as events,
  workspaceMembers,
  workspaces,
  users,
  annotations,
  assetVersions,
} from "@/db/schema";
import { found } from "@/lib/route";
import type { Scope } from "./project-repo";
export type EventType = typeof events.$inferSelect.eventType;
export async function enqueue(
  input: Pick<
    typeof events.$inferInsert,
    "workspaceId" | "projectId" | "recipientEmail" | "eventType" | "subject"
  >,
) {
  return found(
    (
      await (
        await database()
      )
        .insert(events)
        .values({ ...input, status: "queued" })
        .returning()
    )[0],
  ).id;
}
export async function finish(
  workspaceId: string,
  id: string,
  providerMessageId: string | null,
) {
  await (
    await database()
  )
    .update(events)
    .set(
      providerMessageId === null
        ? {
            status: "failed",
            errorMessage: "Email delivery failed after retry.",
          }
        : { status: "sent", providerMessageId, sentAt: new Date() },
    )
    .where(
      and(
        eq(events.workspaceId, workspaceId),
        eq(events.id, id),
        eq(events.status, "queued"),
      ),
    );
}
export async function recent(workspaceId: string, projectId?: string) {
  return (await database())
    .select()
    .from(events)
    .where(
      and(
        eq(events.workspaceId, workspaceId),
        projectId ? eq(events.projectId, projectId) : undefined,
      ),
    )
    .orderBy(desc(events.createdAt))
    .limit(100);
}
export async function team(workspaceId: string) {
  const rows = await (
    await database()
  )
    .select({ email: users.email })
    .from(workspaceMembers)
    .innerJoin(users, eq(workspaceMembers.userId, users.id))
    .where(eq(workspaceMembers.workspaceId, workspaceId));
  return rows.map((r) => r.email);
}
export async function workspaceName(id: string) {
  return found(
    (
      await (
        await database()
      )
        .select({ name: workspaces.name })
        .from(workspaces)
        .where(eq(workspaces.id, id))
    )[0],
  ).name;
}
export async function commentVersion(s: Scope, id: string) {
  return found(
    (
      await (
        await database()
      )
        .select({ version: assetVersions.versionNumber })
        .from(annotations)
        .innerJoin(
          assetVersions,
          and(
            eq(assetVersions.id, annotations.assetVersionId),
            eq(assetVersions.workspaceId, annotations.workspaceId),
            eq(assetVersions.projectId, annotations.projectId),
          ),
        )
        .where(
          and(
            eq(annotations.workspaceId, s.workspaceId),
            eq(annotations.projectId, s.projectId),
            eq(annotations.id, id),
          ),
        )
    )[0],
  ).version;
}
