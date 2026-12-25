import { requireWorkspaceRole } from "@/domain/rbac/permissions";
import { parseEnv } from "@/lib/env";
import { awaitingProof, readProof } from "@/domain/proofing/payment-proof";
import { plans } from "@/domain/billing/entitlements";
import { subscription } from "@/repositories/subscription-repo";
import { listWorkspaceMembers } from "@/repositories/workspace-repo";
import { library } from "@/repositories/watermark-repo";
import { listAssets, pendingPreviews } from "@/repositories/asset-repo";
import { threads } from "@/repositories/annotation-repo";
import { listLinks } from "@/repositories/review-link-repo";
import { route, json, body, id } from "@/lib/route";
import { studioSession } from "@/domain/auth/session";
import { deriveProjectWorkflowState } from "@/domain/proofing/project-workflow";
import * as repo from "@/repositories/project-repo";
import * as v from "@/domain/validation/workspace";

export const GET = route(async (req, p) => {
  const session = await studioSession(req);
  const scope = {
    workspaceId: session.workspaceId,
    projectId: id(p.projectId),
  };
  const [detail, assets, annotations, links, sub, members] = await Promise.all([
    repo.details(scope),
    listAssets(scope),
    threads(scope, { includeInternal: true }),
    listLinks(scope),
    subscription(session.workspaceId),
    listWorkspaceMembers(session.workspaceId),
  ]);

  const latestVersionIds = new Set(
    assets
      .map((a) => a.versions.at(-1)?.id)
      .filter((x): x is string => Boolean(x)),
  );
  const openLatestCount = annotations.filter(
    (a) => a.status === "open" && latestVersionIds.has(a.assetVersionId),
  ).length;
  const openAllCount = annotations.filter((a) => a.status === "open").length;
  const openFeedbackCount =
    detail.project.status === "approved" || detail.project.status === "archived"
      ? 0
      : detail.project.status === "changes_requested"
        ? openAllCount
        : openLatestCount;

  const now = Date.now();
  const activeLinks = links.filter(
    (l) => !l.revokedAt && new Date(l.expiresAt).getTime() > now,
  );
  const nextAction = deriveProjectWorkflowState({
    status: detail.project.status,
    assetCount: assets.length,
    hasActiveLink: activeLinks.length > 0,
    clientOpenedLink: activeLinks.some(
      (l) => l.firstAccessedAt !== null || l.lastAccessedAt !== null,
    ),
    openFeedbackCount,
    revisionsUsed: detail.project.revisionsUsed,
    revisionLimit: detail.project.revisionLimit,
    releaseMode: detail.project.releaseMode,
    releasedAt: detail.project.releasedAt,
    paymentRequired: detail.project.paymentRequired,
    paymentStatus: detail.project.paymentStatus,
    downloadsLocked: detail.project.downloadsLocked,
  });

  return json({
    ...detail,
    project: {
      ...detail.project,
      proofDigest: session.role !== "member" && awaitingProof(detail.project) ? (await readProof(scope))?.digest : undefined,
    },
    pending: await pendingPreviews(scope),
    watermarks: await library(session),
    videoSeconds: parseEnv().VIDEO_MAX_SECONDS,
    assets,
    annotations,
    links,
    members,
    planTier: sub.planTier,
    entitlements: {
      internalNotes: plans[sub.planTier].internalNotes,
      passphraseLinks: plans[sub.planTier].passphraseLinks,
      whiteLabel: plans[sub.planTier].whiteLabel,
    },
    userRole: session.role,
    nextAction,
  });
});

export const PATCH = route(async (req, p) => {
  const session = await studioSession(req);
  const input = await body(req, v.update);
  if (Object.keys(input).some((key) => key.startsWith("payment") || key === "releaseMode"))
    requireWorkspaceRole(session.role, "manageProjects");
  return json(
    await repo.editProject(
      { workspaceId: session.workspaceId, projectId: id(p.projectId) },
      input,
      session.userId,
    ),
  );
});
