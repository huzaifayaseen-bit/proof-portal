import { z } from "zod";
import { eq } from "drizzle-orm";
import { provider, priceIds } from "@/adapters/billing/provider";
import { subscriptions as subs } from "@/db/schema";
import { recordEvent } from "@/repositories/subscription-repo";
import { parseEnv } from "@/lib/env";
import { log } from "@/lib/logger";
import { Conflict, InvalidInput } from "@/domain/errors";
export const selection = z.strictObject({
  planTier: z.enum(["solo", "studio"]),
  billingInterval: z.enum(["monthly", "annual"]),
});
const metadata = z.object({ ...selection.shape, workspaceId: z.uuid() });
const identifier = z.string().min(1).max(255);
const reference = z.union([
  identifier,
  z.object({ id: identifier }).transform((x) => x.id),
]);
const seconds = z
  .int()
  .positive()
  .max(8640000000000)
  .transform((n) => new Date(n * 1000));
const item = z.object({
  price: reference.optional(),
  current_period_end: seconds.optional(),
});
const update = z.object({
  status: z.enum([
    "active",
    "past_due",
    "trialing",
    "canceled",
    "unpaid",
    "paused",
    "incomplete",
    "incomplete_expired",
  ]),
  cancel_at_period_end: z.boolean().optional(),
  items: z.object({ data: z.array(item) }).optional(),
  current_period_end: seconds.optional(),
});
function planForPrice(id: string) {
  const prices = priceIds(parseEnv());
  for (const planTier of ["solo", "studio"] as const)
    for (const billingInterval of ["monthly", "annual"] as const)
      if (prices[planTier][billingInterval] === id)
        return { planTier, billingInterval };
  throw new InvalidInput();
}
const invoiceSchema = z.object({
  subscription: reference.nullish(),
  parent: z
    .object({
      subscription_details: z.object({ subscription: reference }).nullish(),
    })
    .nullish(),
  period_end: seconds.optional(),
  lines: z
    .object({
      data: z.array(
        z.object({ period: z.object({ end: seconds }).optional() }),
      ),
    })
    .optional(),
});
export async function processWebhook(raw: string, signature: string) {
  const adapter = provider();
  let event;
  try {
    event = adapter.verify(raw, signature);
  } catch {
    throw new InvalidInput();
  }
  const {
    type,
    id,
    data: { object: o },
  } = event;
  const result = await recordEvent(id, type, async (tx) => {
    if (type === "checkout.session.completed") {
      if (o.payment_status === "unpaid") return null;
      const { workspaceId, ...plan } = metadata.parse(o.metadata);
      const values = {
        ...plan,
        status: "active" as const,
        providerCustomerId: reference.parse(o.customer),
        providerSubscriptionId: reference.parse(o.subscription),
        currentPeriodEnd: seconds.nullish().parse(o.current_period_end) ?? null,
        graceEndsAt: null,
        cancelAtPeriodEnd: false,
        updatedAt: new Date(),
      };
      await tx
        .insert(subs)
        .values({ workspaceId, ...values })
        .onConflictDoUpdate({ target: subs.workspaceId, set: values });
      return workspaceId;
    }
    const invoice =
      type === "invoice.paid" || type === "invoice.payment_failed"
        ? invoiceSchema.parse(o)
        : null;
    if (
      !invoice &&
      type !== "customer.subscription.updated" &&
      type !== "customer.subscription.deleted"
    )
      return null;
    const subscriptionId = invoice
      ? (invoice.subscription ??
        invoice.parent?.subscription_details?.subscription)
      : reference.parse(o.id);
    if (!subscriptionId) return null;
    const [s] = await tx
      .select()
      .from(subs)
      .where(eq(subs.providerSubscriptionId, subscriptionId))
      .for("update");
    if (!s) {
      // Retry early invoices until the checkout event has mapped the subscription.
      if (invoice && o.customer) {
        const [existing] = await tx
          .select()
          .from(subs)
          .where(eq(subs.providerCustomerId, reference.parse(o.customer)));
        if (!existing) throw new Conflict();
      }
      return null;
    }
    if (o.customer && reference.parse(o.customer) !== s.providerCustomerId)
      throw new InvalidInput();
    if (s.status === "canceled") return null;
    const grace = s.graceEndsAt ?? new Date(Date.now() + 7 * 86400000);
    let patch: Partial<typeof subs.$inferInsert>;
    if (type === "customer.subscription.deleted")
      patch = {
        status: "canceled",
        graceEndsAt: null,
        cancelAtPeriodEnd: false,
      };
    else if (invoice) {
      patch =
        type === "invoice.payment_failed"
          ? { status: "past_due", graceEndsAt: grace }
          : {
              status: "active",
              graceEndsAt: null,
              currentPeriodEnd:
                invoice.lines?.data[0]?.period?.end ??
                invoice.period_end ??
                s.currentPeriodEnd,
            };
    } else {
      const change = update.parse(o),
        first = change.items?.data[0];
      const status = ["active", "past_due", "trialing"].includes(change.status)
        ? z.enum(["active", "past_due", "trialing"]).parse(change.status)
        : "canceled";
      const plan = first?.price
        ? planForPrice(first.price)
        : o.metadata
          ? z.object(selection.shape).parse(o.metadata)
          : {};
      patch = {
        ...plan,
        status,
        graceEndsAt: status === "past_due" ? grace : null,
        cancelAtPeriodEnd: change.cancel_at_period_end ?? s.cancelAtPeriodEnd,
        currentPeriodEnd:
          change.current_period_end ??
          first?.current_period_end ??
          s.currentPeriodEnd,
      };
    }
    await tx
      .update(subs)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(subs.id, s.id));
    return s.workspaceId;
  });
  log("billing.webhook", {
    providerEventId: id,
    eventType: type,
    workspaceId: result.workspaceId,
    result: result.deduplicated
      ? "duplicate"
      : result.workspaceId
        ? "applied"
        : "ignored",
  });
  return { received: true, deduplicated: result.deduplicated };
}
