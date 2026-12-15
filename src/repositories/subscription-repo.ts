import { and, eq, gt, isNull, inArray, sum, count } from "drizzle-orm";
import { database, type Tx, type DB } from "@/db/runtime";
import {
  subscriptions as subs,
  projects,
  workspaceInvites,
  workspaceMembers,
  assetVersions,
  workspaces,
  billingWebhookEvents,
} from "@/db/schema";
import { found } from "@/lib/route";
import {
  assertWorkspaceWriteActive,
  assertWatermark,
} from "@/domain/billing/entitlements";

export type Subscription = typeof subs.$inferSelect;
export async function subscription(workspaceId: string) {
  return found(
    (
      await (
        await database()
      )
        .select()
        .from(subs)
        .where(eq(subs.workspaceId, workspaceId))
    )[0],
  );
}
// Lock the subscription before counting and writing, including on concurrent upgrades.
export async function lockWrite(
  tx: Tx,
  workspaceId: string,
  watermark?: string,
) {
  const s = found(
    (
      await tx
        .select()
        .from(subs)
        .where(eq(subs.workspaceId, workspaceId))
        .for("update")
    )[0],
  );
  assertWorkspaceWriteActive(s);
  if (watermark) {
    const w = found(
      (
        await tx.select().from(workspaces).where(eq(workspaces.id, workspaceId))
      )[0],
    );
    assertWatermark(s.planTier, w.name, watermark);
  }
  return s.planTier;
}
export async function usage(db: DB | Tx, id: string) {
  const [members] = await db
    .select({ n: count() })
    .from(workspaceMembers)
    .where(eq(workspaceMembers.workspaceId, id));
  const [pending] = await db
    .select({ n: count() })
    .from(workspaceInvites)
    .where(
      and(
        eq(workspaceInvites.workspaceId, id),
        isNull(workspaceInvites.acceptedAt),
        gt(workspaceInvites.expiresAt, new Date()),
      ),
    );
  const [active] = await db
    .select({ n: count() })
    .from(projects)
    .where(
      and(
        eq(projects.workspaceId, id),
        inArray(projects.status, [
          "draft",
          "in_review",
          "changes_requested",
          "revision_limit_reached",
        ]),
      ),
    );
  const [storage] = await db
    .select({ bytes: sum(assetVersions.originalSizeBytes) })
    .from(assetVersions)
    .where(eq(assetVersions.workspaceId, id));
  return {
    seats: members!.n + pending!.n,
    pending: pending!.n,
    projects: active!.n,
    storageBytes: Number(storage?.bytes ?? 0),
  };
}
// data-model.md: claim the provider event and persist its result in the same transaction.
export async function recordEvent(
  id: string,
  type: string,
  apply: (tx: Tx) => Promise<string | null>,
) {
  return (await database()).transaction(async (tx) => {
    const [claimed] = await tx
      .insert(billingWebhookEvents)
      .values({ providerEventId: id, eventType: type, payloadSummary: {} })
      .onConflictDoNothing()
      .returning();
    if (!claimed) return { deduplicated: true, workspaceId: null };
    const workspaceId = await apply(tx);
    await tx
      .update(billingWebhookEvents)
      .set({
        workspaceId,
        payloadSummary: { result: workspaceId ? "applied" : "ignored" },
      })
      .where(eq(billingWebhookEvents.id, claimed.id));
    return { deduplicated: false, workspaceId };
  });
}
