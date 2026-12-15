import { route, json, body } from "@/lib/route";
import { studioSession } from "@/domain/auth/session";
import { requireWorkspaceRole } from "@/domain/rbac/permissions";
import { subscription } from "@/repositories/subscription-repo";
import { selection } from "@/domain/billing/webhook-service";
import { provider } from "@/adapters/billing/provider";
import { parseEnv } from "@/lib/env";
import { AppError } from "@/domain/errors";
export const POST = route(async (req) => {
  const { role, workspaceId } = await studioSession(req);
  requireWorkspaceRole(role, "billing");
  const { planTier: plan, billingInterval: interval } = await body(
    req,
    selection,
  );
  const s = await subscription(workspaceId);
  if (
    s.providerSubscriptionId &&
    s.status !== "canceled" &&
    parseEnv().BILLING_PROVIDER === "stripe"
  )
    throw new AppError(
      409,
      "ALREADY_SUBSCRIBED",
      "Change your existing plan in the billing portal.",
    );
  const checkoutUrl = await provider().checkout({
    workspaceId,
    plan,
    interval,
    ...(s.providerCustomerId ? { customerId: s.providerCustomerId } : {}),
  });
  return json({ checkoutUrl });
});
