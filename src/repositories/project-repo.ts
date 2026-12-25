import { lockWrite, usage } from "./subscription-repo";
import { assertCanCreateProject } from "@/domain/billing/entitlements";
import { AppError, Conflict } from "@/domain/errors";
import { bus } from "@/adapters/realtime";
import { and, eq, desc, ilike, inArray, or, sql } from "drizzle-orm";
import type { z } from "zod";
import { database } from "@/db/runtime";
import {
  projects,
  assets,
  assetVersions,
  annotations,
  reviewLinks,
  revisionRounds,
} from "@/db/schema";
import type { Studio } from "@/domain/auth/session";
import type { project, filters, update } from "@/domain/validation/workspace";
import { found } from "@/lib/route";
import { deriveProjectWorkflowState } from "@/domain/proofing/project-workflow";
import {
  listProjectEvents,
  recordProjectEvent,
  userDisplayName,
} from "./event-repo";

export type Scope = { workspaceId: string; projectId: string };
export const projectWhere = (s: Scope) =>
  and(eq(projects.workspaceId, s.workspaceId), eq(projects.id, s.projectId));

function parseDueDate(value: string | null | undefined) {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(`${value}T12:00:00.000Z`);
  }
  return new Date(value);
}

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
  const db = await database();
  const projectRows = await db
    .select()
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

  if (projectRows.length === 0) return [];
  const projectIds = projectRows.map((p) => p.id);

  const [assetStats, openFeedbackStats, activeLinks] = await Promise.all([
    db
      .select({
        projectId: assets.projectId,
        coverId: sql<
          string | null
        >`(array_agg(${assetVersions.id} order by ${assets.sortOrder}, ${assets.createdAt}) filter (where ${assets.mediaType} in ('image', 'pdf', 'website')))[1]`,
        assetCount: sql<number>`count(*)::int`,
        latestVersion: sql<number | null>`max(${assets.latestVersionNumber})`,
      })
      .from(assets)
      .leftJoin(
        assetVersions,
        and(
          eq(assetVersions.assetId, assets.id),
          eq(assetVersions.versionNumber, assets.latestVersionNumber),
        ),
      )
      .where(
        and(
          eq(assets.workspaceId, s.workspaceId),
          inArray(assets.projectId, projectIds),
        ),
      )
      .groupBy(assets.projectId),
    db
      .select({
        projectId: annotations.projectId,
        totalOpen: sql<number>`count(*)::int`,
        latestOpen: sql<number>`count(*) FILTER (WHERE ${assetVersions.versionNumber} = ${assets.latestVersionNumber})::int`,
      })
      .from(annotations)
      .innerJoin(
        assetVersions,
        eq(annotations.assetVersionId, assetVersions.id),
      )
      .innerJoin(assets, eq(assetVersions.assetId, assets.id))
      .where(
        and(
          eq(annotations.workspaceId, s.workspaceId),
          inArray(annotations.projectId, projectIds),
          eq(annotations.status, "open"),
        ),
      )
      .groupBy(annotations.projectId),
    db
      .select({
        projectId: reviewLinks.projectId,
        firstAccessedAt: reviewLinks.firstAccessedAt,
        lastAccessedAt: reviewLinks.lastAccessedAt,
        expiresAt: reviewLinks.expiresAt,
        revokedAt: reviewLinks.revokedAt,
      })
      .from(reviewLinks)
      .where(
        and(
          eq(reviewLinks.workspaceId, s.workspaceId),
          inArray(reviewLinks.projectId, projectIds),
        ),
      ),
  ]);

  const assetMap = new Map(assetStats.map((r) => [r.projectId, r]));
  const feedbackMap = new Map(openFeedbackStats.map((r) => [r.projectId, r]));
  const now = Date.now();

  return projectRows.map((project) => {
    const stats = assetMap.get(project.id);
    const assetCount = Number(stats?.assetCount ?? 0);
    const latestVersion = stats?.latestVersion ?? null;
    const fb = feedbackMap.get(project.id);
    const openFeedbackCount =
      project.status === "approved" || project.status === "archived"
        ? 0
        : project.status === "changes_requested"
          ? Number(fb?.totalOpen ?? 0)
          : Number(fb?.latestOpen ?? 0);
    const liveLinks = activeLinks.filter(
      (l) =>
        l.projectId === project.id &&
        !l.revokedAt &&
        l.expiresAt.getTime() > now,
    );
    const hasLink = liveLinks.length > 0;
    const clientOpenedLink = liveLinks.some(
      (l) => l.firstAccessedAt !== null || l.lastAccessedAt !== null,
    );

    return {
      project,
      latestVersion,
      coverId: stats?.coverId ?? null,
      assetCount,
      openFeedbackCount,
      hasLink,
      clientOpenedLink,
      nextAction: deriveProjectWorkflowState({
        status: project.status,
        assetCount,
        hasActiveLink: hasLink,
        clientOpenedLink,
        openFeedbackCount,
        revisionsUsed: project.revisionsUsed,
        revisionLimit: project.revisionLimit,
        releaseMode: project.releaseMode,
        releasedAt: project.releasedAt,
        paymentRequired: project.paymentRequired,
        paymentStatus: project.paymentStatus,
        downloadsLocked: project.downloadsLocked,
      }),
    };
  });
}

export async function createProject(s: Studio, input: z.infer<typeof project>) {
  const actorName = await userDisplayName(s.userId);
  return (await database()).transaction(async (tx) => {
    const tier = await lockWrite(tx, s.workspaceId, input.watermarkText);
    assertCanCreateProject(tier, (await usage(tx, s.workspaceId)).projects);
    const paymentRequired = input.paymentRequired ?? false;
    const dueDate = parseDueDate(input.dueDate) ?? null;
    const created = found(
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
            brief: input.brief ?? null,
            agreedDeliverables: input.agreedDeliverables ?? null,
            dueDate,
            revisionLimit: input.revisionLimit ?? 3,
            watermarkText: input.watermarkText ?? null,
            releaseMode: input.releaseMode ?? "auto",
            paymentRequired,
            paymentUrl: input.paymentUrl,
            paymentAmountLabel: input.paymentAmountLabel,
            paymentInstructions: input.paymentInstructions,
            paymentStatus: paymentRequired ? "pending" : "not_required",
          })
          .returning()
      )[0],
    );
    await recordProjectEvent(
      tx,
      { workspaceId: s.workspaceId, projectId: created.id },
      {
        eventType: "project_created",
        actorType: "studio",
        actorName,
        summary: `Created project "${created.title}" for ${created.clientName}`,
      },
    );
    return created;
  });
}

export async function editProject(
  s: Scope,
  input: z.infer<typeof update>,
  userId?: string,
) {
  const actorName = userId ? await userDisplayName(userId) : "Studio";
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
    const nonLockKeys = Object.keys(input).filter(
      (k) =>
        k !== "downloadsLocked" &&
        k !== "releaseMode" &&
        k !== "paymentRequired" &&
        k !== "paymentUrl" &&
        k !== "paymentAmountLabel" &&
        k !== "paymentInstructions",
    );
    if (
      (p.status === "approved" && nonLockKeys.length > 0) ||
      (input.revisionLimit !== undefined &&
        input.revisionLimit < p.revisionsUsed)
    )
      throw new Conflict();
    const nextReminderEnabled = input.reminderEnabled ?? p.reminderEnabled;
    const nextRecipient =
      input.reminderRecipientEmail !== undefined
        ? input.reminderRecipientEmail
        : (p.reminderRecipientEmail ?? input.clientEmail ?? p.clientEmail);
    if (nextReminderEnabled && !nextRecipient) {
      throw new AppError(
        400,
        "INVALID_INPUT",
        "Add a client or reminder email before enabling reminders.",
      );
    }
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
    let paymentStatus = p.paymentStatus;
    if (input.paymentRequired !== undefined && p.paymentStatus !== "paid") {
      paymentStatus = input.paymentRequired ? "pending" : "not_required";
    }
    const { dueDate: rawDueDate, ...rest } = input;
    const dueDate = parseDueDate(rawDueDate);
    const updated = found(
      (
        await tx
          .update(projects)
          .set({
            ...rest,
            ...(dueDate !== undefined ? { dueDate } : {}),
            paymentStatus,
            status,
            updatedAt: new Date(),
          })
          .where(projectWhere(s))
          .returning()
      )[0],
    );
    if (
      input.downloadsLocked !== undefined &&
      input.downloadsLocked !== p.downloadsLocked
    ) {
      await recordProjectEvent(tx, s, {
        eventType: "downloads_lock_changed",
        actorType: "studio",
        actorName,
        summary: input.downloadsLocked
          ? "Locked original downloads for all links"
          : "Removed project-wide download lock",
      });
    }
    return updated;
  });
  bus.publish(s, { type: "project.updated", data: { projectId: s.projectId } });
  return result;
}

export async function details(s: Scope) {
  const db = await database();
  const project = await getProject(s);
  const rounds = await db
    .select()
    .from(revisionRounds)
    .where(
      and(
        eq(revisionRounds.workspaceId, s.workspaceId),
        eq(revisionRounds.projectId, s.projectId),
      ),
    )
    .orderBy(desc(revisionRounds.roundNumber));
  const events = await listProjectEvents(s);
  return { project, rounds, events };
}
