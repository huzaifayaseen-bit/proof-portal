import { route, json } from "@/lib/route";
import { awaitingProof, hasProof } from "@/domain/proofing/payment-proof";
import { verifyClientReviewToken } from "@/domain/proofing/review-token";
import { getProject } from "@/repositories/project-repo";
import { listAssets } from "@/repositories/asset-repo";
import { threads } from "@/repositories/annotation-repo";
import { isDeliveryUnlocked } from "@/domain/proofing/project-workflow";
import { database } from "@/db/runtime";
import { revisionRounds, subscriptions, workspaces } from "@/db/schema";
import { and, desc, eq } from "drizzle-orm";
import { AppError } from "@/domain/errors";
import { checkRateLimit, requestClientIp } from "@/lib/rate-limit";

export const GET = route(async (req, p) => {
  checkRateLimit(`guest-read:${requestClientIp(req)}`, 600, 60 * 1000);
  try {
    const s = await verifyClientReviewToken(p.token, { markOpened: true, req });
    const project = await getProject(s);
    const assets = await listAssets(s);
    for (const a of assets)
      for (const v of a.versions) {
        const encoded = encodeURIComponent(p.token!);
        v.previewUrl += "?token=" + encoded;
        if (v.webFrameUrl) {
          v.webFrameUrl += "?token=" + encoded;
        }
        if (v.pages) {
          for (const pg of v.pages) {
            pg.previewUrl += "&token=" + encoded;
          }
        }
      }

    const db = await database();
    const rounds = await db
      .select({
        roundNumber: revisionRounds.roundNumber,
        submittedByName: revisionRounds.submittedByName,
        summaryNote: revisionRounds.summaryNote,
        createdAt: revisionRounds.createdAt,
      })
      .from(revisionRounds)
      .where(
        and(
          eq(revisionRounds.workspaceId, s.workspaceId),
          eq(revisionRounds.projectId, s.projectId),
        ),
      )
      .orderBy(desc(revisionRounds.roundNumber));

    const downloadOverride = project.downloadsLocked || s.downloadsLocked;
    const deliveryUnlocked =
      !s.downloadsLocked &&
      isDeliveryUnlocked({
        status: project.status,
        downloadsLocked: project.downloadsLocked,
        releaseMode: project.releaseMode,
        releasedAt: project.releasedAt,
        paymentRequired: project.paymentRequired,
        paymentStatus: project.paymentStatus,
      });

    const [ws] = await db
      .select({
        name: workspaces.name,
        brandLogoId: workspaces.brandLogoId,
        brandAccentColor: workspaces.brandAccentColor,
        hidePoweredByBadge: workspaces.hidePoweredByBadge,
      })
      .from(workspaces)
      .where(eq(workspaces.id, s.workspaceId));
    const [sub] = await db
      .select({ planTier: subscriptions.planTier })
      .from(subscriptions)
      .where(eq(subscriptions.workspaceId, s.workspaceId));
    const studioPlan = sub?.planTier === "studio";

    return json({
      branding: {
        workspaceName: ws?.name ?? "Proof Portal",
        logoUrl:
          studioPlan && ws?.brandLogoId
            ? `/api/review/${encodeURIComponent(p.token!)}/brand-logo`
            : null,
        accentColor: studioPlan ? (ws?.brandAccentColor ?? null) : null,
        hidePoweredByBadge: studioPlan ? Boolean(ws?.hidePoweredByBadge) : false,
      },
      project: {
        title: project.title,
        clientName: project.clientName,
        agreedDeliverables: project.agreedDeliverables,
        dueDate: project.dueDate,
        status: project.status,
        revisionsUsed: project.revisionsUsed,
        revisionLimit: project.revisionLimit,
        releaseMode: project.releaseMode,
        releasedAt: project.releasedAt,
        paymentRequired: project.paymentRequired,
        paymentStatus: project.paymentStatus,
        proofSubmitted: awaitingProof(project) && (await hasProof(s)),
        paymentUrl: project.paymentRequired ? project.paymentUrl : null,
        paymentAmountLabel: project.paymentRequired
          ? project.paymentAmountLabel
          : null,
        paymentInstructions: project.paymentRequired
          ? project.paymentInstructions
          : null,
        downloadOverride,
        downloadsLocked: !deliveryUnlocked,
        approvedAt: project.approvedAt,
        approvedByName: project.approvedByName,
      },
      assets,
      annotations: await threads(s, { includeInternal: false }),
      rounds,
    });
  } catch (err) {
    if (err instanceof AppError && err.code === "PASSPHRASE_REQUIRED") {
      const s = await verifyClientReviewToken(p.token, {
        req,
        allowLockedPassphrase: true,
      });
      const db = await database();
      const [ws] = await db
        .select({
          name: workspaces.name,
          brandLogoId: workspaces.brandLogoId,
          brandAccentColor: workspaces.brandAccentColor,
        })
        .from(workspaces)
        .where(eq(workspaces.id, s.workspaceId));
      const [sub] = await db
        .select({ planTier: subscriptions.planTier })
        .from(subscriptions)
        .where(eq(subscriptions.workspaceId, s.workspaceId));
      const studioPlan = sub?.planTier === "studio";
      return json(
        {
          error: {
            code: "PASSPHRASE_REQUIRED",
            message: err.message,
          },
          passphraseRequired: true,
          workspace: {
            name: ws?.name ?? "Proof Portal",
            logoUrl:
              studioPlan && ws?.brandLogoId
                ? `/api/review/${encodeURIComponent(p.token!)}/brand-logo`
                : null,
            accentColor: studioPlan ? (ws?.brandAccentColor ?? null) : null,
          },
        },
        401,
      );
    }
    throw err;
  }
});
