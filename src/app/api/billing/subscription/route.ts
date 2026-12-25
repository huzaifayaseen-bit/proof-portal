import { route, json } from "@/lib/route";
import { studioSession } from "@/domain/auth/session";
import { requireWorkspaceRole } from "@/domain/rbac/permissions";
import { subscription, usage } from "@/repositories/subscription-repo";
import { database } from "@/db/runtime";
import { plans, writable } from "@/domain/billing/entitlements";
import { parseEnv } from "@/lib/env";
export const GET = route(async (req) => {
  const { role, workspaceId } = await studioSession(req);
  requireWorkspaceRole(role, "editWorkspace");
  const s = await subscription(workspaceId);
  const billingProvider = parseEnv().BILLING_PROVIDER;
  const {
    planTier,
    billingInterval,
    status,
    currentPeriodEnd,
    graceEndsAt,
    cancelAtPeriodEnd,
  } = s;
  return json({
    workspaceId,
    role,
    planTier,
    billingInterval,
    status,
    currentPeriodEnd,
    graceEndsAt,
    cancelAtPeriodEnd,
    writable: writable(s),
    limits: plans[planTier],
    usage: await usage(await database(), workspaceId),
    billingConfigured: billingProvider !== undefined,
    simulator: billingProvider === "simulator",
    hasCustomer: !!s.providerCustomerId,
  });
});
