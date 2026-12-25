import { and, desc, eq, gte } from "drizzle-orm";
import { database } from "@/db/runtime";
import {
  annotations,
  assets,
  projects,
  reviewLinks,
} from "@/db/schema";

const STATUSES = [
  "draft",
  "in_review",
  "changes_requested",
  "revision_limit_reached",
  "approved",
  "archived",
] as const;

const MEDIA_TYPES = ["image", "video", "pdf", "website"] as const;

export async function getWorkspaceInsights(
  workspaceId: string,
  rangeDays: number | null = 30,
) {
  const db = await database();
  const since =
    rangeDays && rangeDays > 0
      ? new Date(Date.now() - rangeDays * 24 * 60 * 60 * 1000)
      : null;

  const [allProjects, allAssets, allAnnotations, activeLinks] =
    await Promise.all([
      db
        .select()
        .from(projects)
        .where(
          and(
            eq(projects.workspaceId, workspaceId),
            since ? gte(projects.createdAt, since) : undefined,
          ),
        )
        .orderBy(desc(projects.updatedAt)),
      db
        .select({
          id: assets.id,
          projectId: assets.projectId,
          mediaType: assets.mediaType,
        })
        .from(assets)
        .where(eq(assets.workspaceId, workspaceId)),
      db
        .select({
          id: annotations.id,
          projectId: annotations.projectId,
          status: annotations.status,
          visibility: annotations.visibility,
          createdAt: annotations.createdAt,
        })
        .from(annotations)
        .where(
          and(
            eq(annotations.workspaceId, workspaceId),
            since ? gte(annotations.createdAt, since) : undefined,
          ),
        ),
      db
        .select({
          id: reviewLinks.id,
          projectId: reviewLinks.projectId,
          expiresAt: reviewLinks.expiresAt,
          revokedAt: reviewLinks.revokedAt,
        })
        .from(reviewLinks)
        .where(eq(reviewLinks.workspaceId, workspaceId)),
    ]);

  const now = Date.now();
  const projectIds = new Set(allProjects.map((p) => p.id));
  const scopedAssets = allAssets.filter((a) => projectIds.has(a.projectId));

  const statusBreakdown = STATUSES.map((status) => ({
    status,
    count: allProjects.filter((p) => p.status === status).length,
  }));

  const mediaMix = MEDIA_TYPES.map((mediaType) => ({
    mediaType,
    count: scopedAssets.filter((a) => a.mediaType === mediaType).length,
  }));

  const approvedProjects = allProjects.filter((p) => p.status === "approved");
  const turnaroundHours = approvedProjects
    .map((p) =>
      p.approvedAt
        ? Math.max(0, (p.approvedAt.getTime() - p.createdAt.getTime()) / 36e5)
        : null,
    )
    .filter((n): n is number => n !== null);

  const avgTurnaroundHours = turnaroundHours.length
    ? Math.round(
        (turnaroundHours.reduce((s, n) => s + n, 0) / turnaroundHours.length) *
          10,
      ) / 10
    : null;

  const avgRevisionRounds = approvedProjects.length
    ? Math.round(
        (approvedProjects.reduce((s, p) => s + p.revisionsUsed, 0) /
          approvedProjects.length) *
          10,
      ) / 10
    : 0;

  const resolvedAnnotations = allAnnotations.filter(
    (a) => a.status === "resolved",
  ).length;
  const openAnnotations = allAnnotations.length - resolvedAnnotations;
  const internalAnnotations = allAnnotations.filter(
    (a) => a.visibility === "internal",
  ).length;

  const openLinksCount = activeLinks.filter(
    (l) => !l.revokedAt && l.expiresAt.getTime() > now,
  ).length;

  const nonArchived = allProjects.filter((p) => p.status !== "archived");
  const approvalRatePercent = nonArchived.length
    ? Math.round((approvedProjects.length / nonArchived.length) * 100)
    : 0;
  const resolutionRatePercent = allAnnotations.length
    ? Math.round((resolvedAnnotations / allAnnotations.length) * 100)
    : 0;

  const attentionProjects = allProjects
    .filter((p) => {
      if (p.status === "approved" || p.status === "archived") return false;
      const overdue = p.dueDate ? p.dueDate.getTime() < now : false;
      const waitingLong =
        p.status === "in_review" && now - p.updatedAt.getTime() > 3 * 864e5;
      return (
        overdue ||
        waitingLong ||
        p.status === "revision_limit_reached" ||
        p.status === "changes_requested"
      );
    })
    .slice(0, 8)
    .map((p) => ({
      id: p.id,
      title: p.title,
      clientName: p.clientName,
      status: p.status,
      dueDate: p.dueDate,
      revisionsUsed: p.revisionsUsed,
      revisionLimit: p.revisionLimit,
      overdue: p.dueDate ? p.dueDate.getTime() < now : false,
    }));

  const recentApprovals = approvedProjects
    .slice()
    .sort(
      (a, b) =>
        (b.approvedAt?.getTime() ?? 0) - (a.approvedAt?.getTime() ?? 0),
    )
    .slice(0, 8)
    .map((p) => ({
      id: p.id,
      title: p.title,
      clientName: p.clientName,
      approvedByName: p.approvedByName,
      approvedAt: p.approvedAt,
      revisionsUsed: p.revisionsUsed,
    }));

  return {
    rangeDays,
    summary: {
      totalProjects: allProjects.length,
      activeProjects: allProjects.filter(
        (p) => !["approved", "archived"].includes(p.status),
      ).length,
      approvedProjects: approvedProjects.length,
      approvalRatePercent,
      avgTurnaroundHours,
      avgRevisionRounds,
      totalAssets: scopedAssets.length,
      totalAnnotations: allAnnotations.length,
      openAnnotations,
      resolvedAnnotations,
      resolutionRatePercent,
      internalAnnotations,
      activeReviewLinks: openLinksCount,
    },
    statusBreakdown,
    mediaMix,
    attentionProjects,
    recentApprovals,
  };
}
