import { and, eq, gt, isNull } from "drizzle-orm";
import { projects, reviewLinks, revisionRounds } from "@/db/schema";
import { database, type Tx } from "@/db/runtime";
import { projectWhere, type Scope } from "./project-repo";
import { found } from "@/lib/route";
import { Unauthorized } from "@/domain/errors";
import type { verifyClientReviewToken } from "@/domain/proofing/review-token";
export type Reviewer = Awaited<ReturnType<typeof verifyClientReviewToken>>;
export async function lockProject(tx: Tx, s: Scope) {
  return found(
    (await tx.select().from(projects).where(projectWhere(s)).for("update"))[0],
  );
}
// data-model.md: serialize every decision against publication and recheck the link under lock.
export async function reviewTransaction<T>(
  s: Reviewer,
  run: (tx: Tx, p: typeof projects.$inferSelect) => Promise<T>,
) {
  return (await database()).transaction(async (tx) => {
    const project = await lockProject(tx, s);
    const [link] = await tx
      .select()
      .from(reviewLinks)
      .where(
        and(
          eq(reviewLinks.workspaceId, s.workspaceId),
          eq(reviewLinks.projectId, s.projectId),
          eq(reviewLinks.id, s.linkId),
          isNull(reviewLinks.revokedAt),
          gt(reviewLinks.expiresAt, new Date()),
        ),
      )
      .for("share");
    if (!link || Math.min(link.expiresAt.getTime(), s.expiresAt) <= Date.now())
      throw new Unauthorized();
    return run(tx, project);
  });
}
export async function recordRound(
  tx: Tx,
  s: Reviewer,
  roundNumber: number,
  submittedByName: string,
  summaryNote?: string,
) {
  return found(
    (
      await tx
        .insert(revisionRounds)
        .values({
          workspaceId: s.workspaceId,
          projectId: s.projectId,
          reviewLinkId: s.linkId,
          roundNumber,
          submittedByName,
          summaryNote: summaryNote ?? null,
        })
        .returning()
    )[0],
  );
}
