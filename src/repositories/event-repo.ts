import { and, desc, eq } from "drizzle-orm";
import { database, type Tx } from "@/db/runtime";
import { projectEvents, users } from "@/db/schema";
import type { Scope } from "./project-repo";

export type ProjectEventType = typeof projectEvents.$inferSelect.eventType;
export type ProjectEventActorType = typeof projectEvents.$inferSelect.actorType;

export type RecordEventInput = {
  eventType: ProjectEventType;
  actorType: ProjectEventActorType;
  actorName: string;
  summary: string;
  metadata?: Record<string, unknown>;
};

export async function recordProjectEvent(
  tx: Tx,
  s: Scope,
  input: RecordEventInput,
) {
  await tx.insert(projectEvents).values({
    workspaceId: s.workspaceId,
    projectId: s.projectId,
    eventType: input.eventType,
    actorType: input.actorType,
    actorName: input.actorName.slice(0, 120),
    summary: input.summary.slice(0, 500),
    metadata: input.metadata ?? null,
  });
}

export async function logProjectEvent(s: Scope, input: RecordEventInput) {
  const db = await database();
  await db.insert(projectEvents).values({
    workspaceId: s.workspaceId,
    projectId: s.projectId,
    eventType: input.eventType,
    actorType: input.actorType,
    actorName: input.actorName.slice(0, 120),
    summary: input.summary.slice(0, 500),
    metadata: input.metadata ?? null,
  });
}

export async function listProjectEvents(s: Scope) {
  const db = await database();
  return db
    .select({
      id: projectEvents.id,
      eventType: projectEvents.eventType,
      actorType: projectEvents.actorType,
      actorName: projectEvents.actorName,
      summary: projectEvents.summary,
      metadata: projectEvents.metadata,
      createdAt: projectEvents.createdAt,
    })
    .from(projectEvents)
    .where(
      and(
        eq(projectEvents.workspaceId, s.workspaceId),
        eq(projectEvents.projectId, s.projectId),
      ),
    )
    .orderBy(desc(projectEvents.createdAt))
    .limit(60);
}

export async function userDisplayName(userId: string) {
  const db = await database();
  const [row] = await db
    .select({ name: users.name })
    .from(users)
    .where(eq(users.id, userId));
  return row?.name ?? "Studio member";
}
