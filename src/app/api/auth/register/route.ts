import { route, body } from "@/lib/route";
import { withSession } from "@/domain/auth/session";
import * as auth from "@/repositories/auth-repo";
import * as v from "@/domain/validation/workspace";
import { checkRateLimit, requestClientIp } from "@/lib/rate-limit";

export const POST = route(async (req) => {
  checkRateLimit(`auth-register:${requestClientIp(req)}`, 60, 15 * 60 * 1000);
  const { token, ...data } = await auth.authenticate(
    await body(req, v.register),
  );
  return withSession(data, token, 201);
});
