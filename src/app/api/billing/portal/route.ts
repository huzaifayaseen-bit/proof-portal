import { z } from "zod";
import { route, json, body } from "@/lib/route";
import { studioSession } from "@/domain/auth/session";
import { requireWorkspaceRole } from "@/domain/rbac/permissions";
import { subscription } from "@/repositories/subscription-repo";
import { provider } from "@/adapters/billing/provider";
import { Conflict } from "@/domain/errors";
export const POST = route(async (req) => {
  const { role, workspaceId } = await studioSession(req);
  requireWorkspaceRole(role, "billing");
  await body(req, z.strictObject({}));
  const s = await subscription(workspaceId);
  if (!s.providerCustomerId) throw new Conflict();
  return json({ portalUrl: await provider().portal(s.providerCustomerId) });
});
