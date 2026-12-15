import { and, eq, gt, isNull, exists } from "drizzle-orm";
import { z } from "zod";
import { database } from "@/db/runtime";
import {
  assets,
  assetVersions as versions,
  projects,
  reviewLinks,
} from "@/db/schema";
import { bus } from "@/adapters/realtime";
import { Conflict } from "@/domain/errors";
import { projectWhere, type Scope } from "@/repositories/project-repo";
import { reviewTransaction, type Reviewer } from "@/repositories/revision-repo";
import { log } from "@/lib/logger";

export const approvalInput = z.strictObject({
  approvedByName: z.string().trim().min(1).max(80),
  confirm: z.literal(true),
  versionIds: z.array(z.uuid()).optional(),
});
// data-model.md: freeze the latest ready version of each deliverable under the publication lock.
export async function approve(
  s: Reviewer,
  { approvedByName, versionIds }: z.infer<typeof approvalInput>,
) {
  const result = await reviewTransaction(s, async (tx, p) => {
    if (
      !["in_review", "changes_requested", "revision_limit_reached"].includes(
        p.status,
      )
    )
      throw new Conflict();
    const scope = and(
      eq(assets.workspaceId, s.workspaceId),
      eq(assets.projectId, p.id),
    );
    const rows = await tx
      .select({
        asset: assets.id,
        id: versions.id,
        number: versions.versionNumber,
      })
      .from(assets)
      .leftJoin(
        versions,
        and(
          eq(versions.workspaceId, assets.workspaceId),
          eq(versions.projectId, assets.projectId),
          eq(versions.assetId, assets.id),
          eq(versions.versionNumber, assets.latestVersionNumber),
          eq(versions.processingStatus, "ready"),
        ),
      )
      .where(scope);
    if (!rows.length || (versionIds && versionIds.length !== rows.length))
      throw new Conflict();
    for (const row of rows) {
      if (!row.id || (versionIds && !versionIds.includes(row.id)))
        throw new Conflict();
      await tx
        .update(assets)
        .set({ approvedVersionId: row.id })
        .where(and(scope, eq(assets.id, row.asset)));
    }
    const approvedAt = new Date(),
      status = "approved" as const;
    await tx
      .update(projects)
      .set({ status, approvedAt, approvedByName, updatedAt: approvedAt })
      .where(projectWhere(s));
    return {
      projectId: p.id,
      status,
      approvedByName,
      approvedAt: approvedAt.toISOString(),
      versions: rows,
    };
  });
  bus.publish(s, { type: "project.approved", data: result });
  log("project.approved", { projectId: s.projectId });
  return result;
}
export async function canDownloadMaster(
  s: Scope,
  versionId: string,
  linkId?: string,
) {
  const db = await database();
  const [row] = await db
    .select({ id: assets.id })
    .from(assets)
    .innerJoin(
      projects,
      and(
        eq(projects.workspaceId, assets.workspaceId),
        eq(projects.id, assets.projectId),
      ),
    )
    .where(
      and(
        projectWhere(s),
        eq(projects.status, "approved"),
        eq(projects.downloadsLocked, false),
        eq(assets.approvedVersionId, versionId),
        linkId
          ? exists(
              db
                .select({ id: reviewLinks.id })
                .from(reviewLinks)
                .where(
                  and(
                    eq(reviewLinks.workspaceId, s.workspaceId),
                    eq(reviewLinks.projectId, s.projectId),
                    eq(reviewLinks.id, linkId),
                    isNull(reviewLinks.revokedAt),
                    gt(reviewLinks.expiresAt, new Date()),
                    eq(reviewLinks.downloadsLocked, false),
                  ),
                ),
            )
          : undefined,
      ),
    );
  return !!row;
}
