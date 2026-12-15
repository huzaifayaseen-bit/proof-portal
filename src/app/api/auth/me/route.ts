import { plans } from "@/domain/billing/entitlements";
import { route, json } from "@/lib/route";
import { getCurrentSession } from "@/domain/auth/session";
import * as auth from "@/repositories/auth-repo";

export const GET = route(async (req) => {
  const s = await getCurrentSession(req);
  const list = await auth.memberships(s.user.id);
  const active = list.find((m) => m.id === s.workspaceId);
  return json({
    entitlements: active?.planTier ? plans[active.planTier] : null,
    user: s.user,
    memberships: list,
    workspace: active ?? null,
  });
});
