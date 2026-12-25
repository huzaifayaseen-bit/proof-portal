import { route, json, body } from "@/lib/route";
import {} from "@/domain/auth/session";
import * as auth from "@/repositories/auth-repo";
import * as v from "@/domain/validation/workspace";
import { checkRateLimit, requestClientIp } from "@/lib/rate-limit";

export const POST = route(async (req) => {
  checkRateLimit(`auth-reset:${requestClientIp(req)}`, 15, 15 * 60 * 1000);
  const input = await body(req, v.reset);
  await auth.resetPassword(input.token, input.newPassword);
  return json({ ok: true });
});
