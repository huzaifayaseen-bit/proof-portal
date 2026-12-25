import { z } from "zod";
import { and, eq, isNull } from "drizzle-orm";
import { annotations, projects } from "@/db/schema";
import { bus } from "@/adapters/realtime";
import { Conflict } from "@/domain/errors";
import { projectWhere } from "@/repositories/project-repo";
import {
  reviewTransaction,
  recordRound,
  type Reviewer,
} from "@/repositories/revision-repo";
import { recordProjectEvent } from "@/repositories/event-repo";
export const revisionInput = z.strictObject({
  submittedByName: z.string().trim().min(1).max(80),
  summaryNote: z.string().trim().max(2000).optional(),
});
export function nextRound(status: string, used: number, limit: number) {
  if (status !== "in_review" || used >= limit) throw new Conflict();
  return {
    revisionsUsed: used + 1,
    status:
      used + 1 === limit
        ? ("revision_limit_reached" as const)
        : ("changes_requested" as const),
  };
}
export async function requestRevisions(
  s: Reviewer,
  input: z.infer<typeof revisionInput>,
) {
  const data = await reviewTransaction(s, async (tx, p) => {
    const next = nextRound(p.status, p.revisionsUsed, p.revisionLimit);
    await tx
      .update(projects)
      .set({ ...next, updatedAt: new Date() })
      .where(projectWhere(s));
    const round = await recordRound(
      tx,
      s,
      next.revisionsUsed,
      input.submittedByName,
      input.summaryNote,
    );
    await tx
      .update(annotations)
      .set({ revisionRoundId: round.id })
      .where(
        and(
          eq(annotations.workspaceId, s.workspaceId),
          eq(annotations.projectId, s.projectId),
          eq(annotations.authorType, "client"),
          isNull(annotations.revisionRoundId),
        ),
      );
    await recordProjectEvent(tx, s, {
      eventType: "revision_requested",
      actorType: "client",
      actorName: input.submittedByName,
      summary: input.summaryNote
        ? `${input.submittedByName} submitted revision round ${round.roundNumber}: ${input.summaryNote.slice(0, 140)}`
        : `${input.submittedByName} submitted revision round ${round.roundNumber}`,
      metadata: { roundNumber: round.roundNumber },
    });
    const { roundNumber, submittedByName, summaryNote, createdAt } = round;
    return {
      ...next,
      projectId: p.id,
      revisionLimit: p.revisionLimit,
      round: { roundNumber, submittedByName, summaryNote, createdAt },
    };
  });
  bus.publish(s, { type: "revision.requested", data });
  return data;
}
