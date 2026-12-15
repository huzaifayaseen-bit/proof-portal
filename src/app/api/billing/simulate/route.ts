import { z } from "zod";
import { randomUUID } from "node:crypto";
import { route, json, body } from "@/lib/route";
import { studioSession } from "@/domain/auth/session";
import { requireWorkspaceRole } from "@/domain/rbac/permissions";
import { subscription } from "@/repositories/subscription-repo";
import { localBilling } from "@/adapters/billing/provider";
import { Conflict } from "@/domain/errors";
import { processWebhook, selection } from "@/domain/billing/webhook-service";
const input = z.discriminatedUnion("action", [
  selection.extend({ action: z.literal("checkout") }),
  z.strictObject({
    action: z.enum([
      "invoice.paid",
      "invoice.payment_failed",
      "customer.subscription.deleted",
    ]),
  }),
]);
export const POST = route(async (req) => {
  const { role, workspaceId } = await studioSession(req);
  requireWorkspaceRole(role, "billing");
  const adapter = localBilling();
  const v = await body(req, input),
    s = await subscription(workspaceId);
  if (v.action !== "checkout" && !s.providerSubscriptionId)
    throw new Conflict();
  const customer = s.providerCustomerId ?? "cus_" + workspaceId;
  const end = new Date();
  if (v.action === "checkout" && v.billingInterval === "annual")
    end.setUTCFullYear(end.getUTCFullYear() + 1);
  else end.setUTCMonth(end.getUTCMonth() + 1);
  const event =
    v.action === "checkout"
      ? adapter.event("checkout.session.completed", {
          customer,
          subscription: "sub_" + randomUUID(),
          current_period_end: Math.floor(end.getTime() / 1000),
          payment_status: "paid",
          metadata: {
            workspaceId,
            planTier: v.planTier,
            billingInterval: v.billingInterval,
          },
        })
      : adapter.event(v.action, {
          customer,
          id: s.providerSubscriptionId,
          subscription: s.providerSubscriptionId,
        });
  return json(await processWebhook(event.raw, event.signature));
});
