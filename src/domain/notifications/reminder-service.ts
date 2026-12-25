import { and, desc, eq, gt, isNull, lt } from "drizzle-orm";
import { database } from "@/db/runtime";
import { projects, reviewLinks, workspaces } from "@/db/schema";
import { outbox } from "@/adapters/email/outbox";
import { resend } from "@/adapters/email/resend";
import { parseEnv } from "@/lib/env";
import { log } from "@/lib/logger";
import * as notificationRepo from "@/repositories/notification-repo";
import { recordProjectEvent } from "@/repositories/event-repo";
import { emailReviewUrl } from "@/repositories/review-link-repo";
import { template } from "./templates";

export async function dispatchDueReminders(now = new Date()) {
  const db = await database();
  const candidates = await db
    .select({
      id: projects.id,
      workspaceId: projects.workspaceId,
    })
    .from(projects)
    .where(
      and(
        eq(projects.reminderEnabled, true),
        eq(projects.status, "in_review"),
        lt(projects.remindersSentCount, projects.reminderMaxCount),
      ),
    );

  let sent = 0;
  for (const candidate of candidates) {
    const claimed = await db.transaction(async (tx) => {
      const [p] = await tx
        .select()
        .from(projects)
        .where(
          and(
            eq(projects.id, candidate.id),
            eq(projects.workspaceId, candidate.workspaceId),
          ),
        )
        .for("update");
      if (
        !p ||
        !p.reminderEnabled ||
        p.status !== "in_review" ||
        p.remindersSentCount >= p.reminderMaxCount
      ) {
        return null;
      }

      const recipient = p.reminderRecipientEmail ?? p.clientEmail;
      if (!recipient) return null;

      const [activeLink] = await tx
        .select()
        .from(reviewLinks)
        .where(
          and(
            eq(reviewLinks.workspaceId, p.workspaceId),
            eq(reviewLinks.projectId, p.id),
            isNull(reviewLinks.revokedAt),
            gt(reviewLinks.expiresAt, now),
          ),
        )
        .orderBy(desc(reviewLinks.createdAt))
        .limit(1);
      if (!activeLink) return null;

      const baseline = p.lastRemindedAt ?? activeLink.createdAt;
      const elapsedMs = now.getTime() - baseline.getTime();
      if (elapsedMs < p.reminderIntervalDays * 86400000) {
        return null;
      }

      const nextCount = p.remindersSentCount + 1;
      await tx
        .update(projects)
        .set({
          remindersSentCount: nextCount,
          lastRemindedAt: now,
          updatedAt: now,
        })
        .where(eq(projects.id, p.id));

      const [ws] = await tx
        .select({ name: workspaces.name })
        .from(workspaces)
        .where(eq(workspaces.id, p.workspaceId));

      await recordProjectEvent(
        tx,
        { workspaceId: p.workspaceId, projectId: p.id },
        {
          eventType: "reminder_sent",
          actorType: "system",
          actorName: "Proof Portal",
          summary: `Sent client reminder ${nextCount} of ${p.reminderMaxCount} to ${recipient}`,
          metadata: {
            count: nextCount,
            maxCount: p.reminderMaxCount,
            recipientEmail: recipient,
          },
        },
      );

      return {
        workspaceId: p.workspaceId,
        projectId: p.id,
        title: p.title,
        studioName: ws?.name ?? "Proof Portal Studio",
        recipient,
      };
    });

    if (!claimed) continue;

    const url = await emailReviewUrl({
      workspaceId: claimed.workspaceId,
      projectId: claimed.projectId,
    });
    if (!url) continue;

    const env = parseEnv();
    const message = template(
      claimed.title,
      { type: "review_reminder", studioName: claimed.studioName },
      url,
      "Open review link",
    );
    const notifId = await notificationRepo.enqueue({
      workspaceId: claimed.workspaceId,
      projectId: claimed.projectId,
      recipientEmail: claimed.recipient,
      eventType: "review_reminder",
      subject: message.subject,
    });
    const adapter =
      env.EMAIL_PROVIDER === "resend"
        ? resend(env.RESEND_API_KEY!, env.EMAIL_FROM!)
        : outbox();
    let receipt: string | null = null;
    try {
      receipt = await adapter.send({ to: claimed.recipient, ...message });
      sent += 1;
    } catch {
      log("notification.reminder_failed", {
        workspaceId: claimed.workspaceId,
        projectId: claimed.projectId,
      });
    }
    await notificationRepo.finish(claimed.workspaceId, notifId, receipt);
  }

  return { checked: candidates.length, sent };
}
