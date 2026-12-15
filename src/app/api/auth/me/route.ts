import { route, json } from "@/lib/route";
import { getCurrentSession } from "@/domain/auth/session";
import * as auth from "@/repositories/auth-repo";

export const GET = route(async (req) => {
  const s = await getCurrentSession(req);
  const list = await auth.memberships(s.user.id);
  return json({
    user: s.user,
    memberships: list,
    workspace: list.find((m) => m.id === s.workspaceId) ?? null,
  });
});
