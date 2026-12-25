import { createHash } from "node:crypto";
import { awaitingProof, proofLocation, requireProof } from "./payment-proof";
import { and, asc, eq, exists, gt, isNotNull, isNull, or } from "drizzle-orm";
import { z } from "zod";
import { database } from "@/db/runtime";
import {
  approvalCertificates,
  assets,
  assetVersions as versions,
  projects,
  reviewLinks,
  workspaces,
} from "@/db/schema";
import { storage } from "@/adapters/storage/provider";
import { referencedLocation } from "@/adapters/storage";
import { renderApprovalCertificatePdf } from "@/adapters/media/certificate-pdf";
import { bus } from "@/adapters/realtime";
import { AppError, Conflict } from "@/domain/errors";
import { found } from "@/lib/route";
import { projectWhere, type Scope } from "@/repositories/project-repo";
import {
  lockProject,
  reviewTransaction,
  type Reviewer,
} from "@/repositories/revision-repo";
import { recordProjectEvent, userDisplayName } from "@/repositories/event-repo";
import { log } from "@/lib/logger";

export const approvalInput = z.strictObject({
  approvedByName: z.string().trim().min(1).max(80),
  confirm: z.literal(true),
  versionIds: z.array(z.uuid()).min(1),
});

// data-model.md: freeze the latest ready version of each ordered deliverable under the publication lock.
export async function approve(
  s: Reviewer,
  { approvedByName, versionIds }: z.infer<typeof approvalInput>,
  meta?: { ipHash?: string | null; uaHash?: string | null },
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
        sortOrder: assets.sortOrder,
        title: assets.title,
        mediaType: assets.mediaType,
        fileName: versions.originalFileName,
        sizeBytes: versions.originalSizeBytes,
        sha256: versions.originalSha256,
        originalStorageKey: versions.originalStorageKey,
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
      .where(scope)
      .orderBy(asc(assets.sortOrder), asc(assets.createdAt));

    if (!rows.length) throw new Conflict();

    const exactMatch =
      versionIds.length === rows.length &&
      rows.every((row, index) => row.id && row.id === versionIds[index]);
    if (!exactMatch) {
      throw new AppError(
        409,
        "STALE_REVIEW_SET",
        "The proof set changed since you loaded this page. Refresh to review and confirm the current pages and versions.",
      );
    }

    const certificateItems = [];
    for (let idx = 0; idx < rows.length; idx++) {
      const row = rows[idx]!;
      if (!row.id) throw new Conflict();
      await tx
        .update(assets)
        .set({ approvedVersionId: row.id })
        .where(and(scope, eq(assets.id, row.asset)));
      let sha = row.sha256;
      if (!sha && row.originalStorageKey) {
        const location = referencedLocation(row.originalStorageKey, {
            workspaceId: s.workspaceId,
            projectId: p.id,
            area: "masters",
          }, row.id);
        const bytes = await storage(location).read(location).catch(() => null);
        sha = bytes
          ? createHash("sha256").update(bytes).digest("hex")
          : "0".repeat(64);
      }
      certificateItems.push({
        sortOrder: idx + 1,
        title: row.title,
        fileName: row.fileName ?? row.title,
        versionNumber: row.number ?? 1,
        mediaType: row.mediaType,
        sha256: sha,
        sizeBytes: Number(row.sizeBytes ?? 0),
      });
    }

    const [ws] = await tx
      .select({ name: workspaces.name })
      .from(workspaces)
      .where(eq(workspaces.id, s.workspaceId));

    const approvedAt = new Date(),
      status = "approved" as const;
    await tx
      .update(projects)
      .set({ status, approvedAt, approvedByName, updatedAt: approvedAt })
      .where(projectWhere(s));

    await tx
      .insert(approvalCertificates)
      .values({
        workspaceId: s.workspaceId,
        projectId: p.id,
        workspaceName: ws?.name ?? "Proof Portal Studio",
        projectTitle: p.title,
        clientName: p.clientName,
        clientEmail: p.clientEmail,
        agreedDeliverables: p.agreedDeliverables,
        approvedByName,
        approvedAt,
        reviewerIpHash: meta?.ipHash ?? null,
        reviewerUaHash: meta?.uaHash ?? null,
        items: certificateItems,
      })
      .onConflictDoNothing();

    await recordProjectEvent(tx, s, {
      eventType: "project_approved",
      actorType: "client",
      actorName: approvedByName,
      summary: `${approvedByName} approved ${rows.length} ${rows.length === 1 ? "deliverable" : "pages"}`,
      metadata: {
        versionIds: rows.map((r) => r.id),
        versions: rows.map((r) => ({ title: r.title, version: r.number })),
      },
    });

    return {
      projectId: p.id,
      status,
      approvedByName,
      approvedAt: approvedAt.toISOString(),
      versions: rows.map(({ asset, id, number }) => ({ asset, id, number })),
    };
  });
  bus.publish(s, { type: "project.approved", data: result });
  log("project.approved", { projectId: s.projectId });
  return result;
}

export async function buildApprovalCertificatePdf(s: Scope) {
  const db = await database();
  const [cert] = await db
    .select()
    .from(approvalCertificates)
    .where(
      and(
        eq(approvalCertificates.workspaceId, s.workspaceId),
        eq(approvalCertificates.projectId, s.projectId),
      ),
    );
  if (cert) {
    const pdf = await renderApprovalCertificatePdf({
      workspaceName: cert.workspaceName,
      projectTitle: cert.projectTitle,
      clientName: cert.clientName,
      clientEmail: cert.clientEmail,
      agreedDeliverables: cert.agreedDeliverables,
      approvedByName: cert.approvedByName,
      approvedAt: cert.approvedAt,
      reviewerIpHash: cert.reviewerIpHash,
      reviewerUaHash: cert.reviewerUaHash,
      items: cert.items as Parameters<
        typeof renderApprovalCertificatePdf
      >[0]["items"],
    });
    return {
      pdf,
      fileName: `approval-certificate-${s.projectId.slice(0, 8)}.pdf`,
    };
  }
  const p = found(
    (await db.select().from(projects).where(projectWhere(s)))[0],
  );
  if (p.status !== "approved" || !p.approvedAt || !p.approvedByName) {
    throw new AppError(
      409,
      "NOT_APPROVED",
      "Approval certificate is available after client approval.",
    );
  }
  const [ws] = await db
    .select({ name: workspaces.name })
    .from(workspaces)
    .where(eq(workspaces.id, s.workspaceId));
  const approvedRows = await db
    .select({
      title: assets.title,
      mediaType: assets.mediaType,
      fileName: versions.originalFileName,
      versionNumber: versions.versionNumber,
      sha256: versions.originalSha256,
      sizeBytes: versions.originalSizeBytes,
    })
    .from(assets)
    .innerJoin(versions, eq(versions.id, assets.approvedVersionId))
    .where(and(eq(assets.workspaceId, s.workspaceId), eq(assets.projectId, s.projectId)))
    .orderBy(asc(assets.sortOrder), asc(assets.createdAt));

  const pdf = await renderApprovalCertificatePdf({
    workspaceName: ws?.name ?? "Proof Portal Studio",
    projectTitle: p.title,
    clientName: p.clientName,
    clientEmail: p.clientEmail,
    agreedDeliverables: p.agreedDeliverables,
    approvedByName: p.approvedByName,
    approvedAt: p.approvedAt,
    reviewerIpHash: null,
    reviewerUaHash: null,
    items: approvedRows.map((r, i) => ({
      sortOrder: i + 1,
      title: r.title,
      fileName: r.fileName,
      versionNumber: r.versionNumber,
      mediaType: r.mediaType,
      sha256: r.sha256 ?? "0".repeat(64),
      sizeBytes: Number(r.sizeBytes),
    })),
  });
  return {
    pdf,
    fileName: `approval-certificate-${s.projectId.slice(0, 8)}.pdf`,
  };
}

export async function recordExternalPayment(
  s: Scope,
  userId: string,
  note?: string,
  proofDigest?: string,
) {
  const actorName = await userDisplayName(userId);
  const updated = await (
    await database()
  ).transaction(async (tx) => {
    const p = await lockProject(tx, s);
    if (!p.paymentRequired) {
      throw new AppError(
        409,
        "PAYMENT_NOT_REQUIRED",
        "This project does not require payment before release.",
      );
    }
    if (p.paymentStatus === "paid") {
      throw new AppError(
        409,
        "ALREADY_PAID",
        "External payment has already been recorded for this project.",
      );
    }
    if (!awaitingProof(p)) throw new Conflict();
    await requireProof(s, proofDigest);
    const now = new Date();
    const [row] = await tx
      .update(projects)
      .set({
        paymentStatus: "paid",
        paymentRecordedAt: now,
        paymentRecordedByUserId: userId,
        paymentNote: note ?? null,
        updatedAt: now,
      })
      .where(projectWhere(s))
      .returning();

    await recordProjectEvent(tx, s, {
      eventType: "payment_recorded",
      metadata: { proofDigest },
      actorType: "studio",
      actorName,
      summary: note
        ? `Recorded external payment (${note})`
        : "Recorded external payment received",
    });

    return row!;
  });
  bus.publish(s, { type: "project.updated", data: { projectId: s.projectId } });
  // Once payment is committed, retain the receipt fingerprint only.
  await storage().delete(proofLocation(s)).catch(() => {
    log("project.payment_proof_cleanup_failed", { projectId: s.projectId });
  });
  log("project.payment_recorded", { projectId: s.projectId });
  return updated;
}

export async function releaseApprovedFiles(s: Scope, userId: string) {
  const actorName = await userDisplayName(userId);
  const updated = await (
    await database()
  ).transaction(async (tx) => {
    const p = await lockProject(tx, s);
    if (p.status !== "approved") {
      throw new AppError(
        409,
        "NOT_APPROVED",
        "Client approval is required before releasing final files.",
      );
    }
    if (p.paymentRequired && p.paymentStatus !== "paid") {
      throw new AppError(
        409,
        "PAYMENT_REQUIRED",
        "Record external payment received before releasing files.",
      );
    }
    if (p.releasedAt) {
      throw new AppError(
        409,
        "ALREADY_RELEASED",
        "Approved files have already been released.",
      );
    }
    const now = new Date();
    const [row] = await tx
      .update(projects)
      .set({
        releasedAt: now,
        releasedByUserId: userId,
        updatedAt: now,
      })
      .where(projectWhere(s))
      .returning();

    await recordProjectEvent(tx, s, {
      eventType: "files_released",
      actorType: "studio",
      actorName,
      summary: "Released approved originals to client",
    });

    return row!;
  });
  bus.publish(s, { type: "project.updated", data: { projectId: s.projectId } });
  log("project.files_released", { projectId: s.projectId });
  return updated;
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
        or(
          eq(projects.paymentRequired, false),
          eq(projects.paymentStatus, "paid"),
        ),
        or(eq(projects.releaseMode, "auto"), isNotNull(projects.releasedAt)),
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
