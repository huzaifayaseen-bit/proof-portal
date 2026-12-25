import { route, json, body } from "@/lib/route";
import {} from "@/domain/auth/session";
import * as auth from "@/repositories/auth-repo";
import * as v from "@/domain/validation/workspace";
import { checkRateLimit, requestClientIp } from "@/lib/rate-limit";

export const POST = route(async (req) => {
  const input = await body(req, v.forgot);
  const ip = requestClientIp(req);
  checkRateLimit(`auth-forgot:ip:${ip}`, 15, 15 * 60 * 1000);
  checkRateLimit(`auth-forgot:email:${input.email}`, 5, 15 * 60 * 1000);
  await auth.forgotPassword(input.email);
  return json({ ok: true }, 202);
});
