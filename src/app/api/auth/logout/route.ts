import { route } from "@/lib/route";
import { withSession, getCurrentSession } from "@/domain/auth/session";
import * as auth from "@/repositories/auth-repo";

export const POST = route(async (req) => {
  await auth.logout((await getCurrentSession(req)).sessionId);
  return withSession({ ok: true }, "");
});
