import { lockWrite, usage } from "./subscription-repo";
import { assertCanCreateProject } from "@/domain/billing/entitlements";
import { Conflict } from "@/domain/errors";
import { bus } from "@/adapters/realtime";
import { and, eq, desc, ilike, or, sql } from "drizzle-orm";
import type { z } from "zod";
import { database } from "@/db/runtime";
import { projects, assets, reviewLinks, revisionRounds } from "@/db/schema";
import type { Studio } from "@/domain/auth/session";
import type { project, filters, update } from "@/domain/validation/workspace";
import { found } from "@/lib/route";
export type Scope = { workspaceId: string; projectId: string };
export const projectWhere = (s: Scope) =>
  and(eq(projects.workspaceId, s.workspaceId), eq(projects.id, s.projectId));
export async function getProject(s: Scope) {
  return found(
    (
      await (await database()).select().from(projects).where(projectWhere(s))
    )[0],
  );
}
export async function listProjects(
  s: Studio,
  { status, search }: z.infer<typeof filters>,
) {
  return (await database())
    .select({
      project: projects,
      latestVersion: sql<
        number | null
      >`(select max(${assets.latestVersionNumber}) from ${assets} where ${assets.projectId}=${projects.id} and ${assets.workspaceId}=${s.workspaceId})`,
      hasLink: sql<boolean>`exists (select 1 from ${reviewLinks} where ${reviewLinks.projectId}=${projects.id} and ${reviewLinks.workspaceId}=${s.workspaceId} and revoked_at is null and expires_at>now())`,
    })
    .from(projects)
    .where(
      and(
        eq(projects.workspaceId, s.workspaceId),
        status && eq(projects.status, status),
        search
          ? or(
              ilike(projects.title, "%" + search + "%"),
              ilike(projects.clientName, "%" + search + "%"),
            )
          : undefined,
      ),
    )
    .orderBy(desc(projects.updatedAt));
}
export async function createProject(s: Studio, input: z.infer<typeof project>) {
  return (await database()).transaction(async (tx) => {
    const tier = await lockWrite(tx, s.workspaceId, input.watermarkText);
    assertCanCreateProject(tier, (await usage(tx, s.workspaceId)).projects);
    return found(
      (
        await tx
          .insert(projects)
          .values({
            workspaceId: s.workspaceId,
            createdByUserId: s.userId,
            status: "draft",
            title: input.title,
            clientName: input.clientName,
            clientEmail: input.clientEmail ?? null,
            revisionLimit: input.revisionLimit ?? 3,
            watermarkText: input.watermarkText ?? null,
          })
          .returning()
      )[0],
    );
  });
}
export async function editProject(s: Scope, input: z.infer<typeof update>) {
  const result = await (
    await database()
  ).transaction(async (tx) => {
    const tier = Object.keys(input).every((k) => k === "downloadsLocked")
      ? null
      : await lockWrite(tx, s.workspaceId, input.watermarkText);
    const p = found(
      (
        await tx.select().from(projects).where(projectWhere(s)).for("update")
      )[0],
    );
    if (
      (p.status === "approved" &&
        Object.keys(input).some((k) => k !== "downloadsLocked")) ||
      (input.revisionLimit !== undefined &&
        input.revisionLimit < p.revisionsUsed)
    )
      throw new Conflict();
    if (tier && p.status === "archived" && input.status === "draft")
      assertCanCreateProject(tier, (await usage(tx, s.workspaceId)).projects);
    let status = input.status ?? p.status;
    if (
      input.revisionLimit !== undefined &&
      status !== "draft" &&
      status !== "archived"
    ) {
      if (input.revisionLimit === p.revisionsUsed)
        status = "revision_limit_reached";
      else if (status === "revision_limit_reached") status = "in_review";
    }
    return found(
      (
        await tx
          .update(projects)
          .set({ ...input, status, updatedAt: new Date() })
          .where(projectWhere(s))
          .returning()
      )[0],
    );
  });
  bus.publish(s, { type: "project.updated", data: { projectId: s.projectId } });
  return result;
}
export async function details(s: Scope) {
  const project = await getProject(s);
  const rounds = await (
    await database()
  )
    .select()
    .from(revisionRounds)
    .where(
      and(
        eq(revisionRounds.workspaceId, s.workspaceId),
        eq(revisionRounds.projectId, s.projectId),
      ),
    )
    .orderBy(desc(revisionRounds.roundNumber));
  return { project, rounds };
}
