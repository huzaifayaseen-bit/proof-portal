import { route, body } from "@/lib/route";
import { withSession } from "@/domain/auth/session";
import * as auth from "@/repositories/auth-repo";
import * as v from "@/domain/validation/workspace";
import {
  assertRateLimit,
  clearRateLimit,
  recordRateLimitHit,
  requestClientIp,
} from "@/lib/rate-limit";

export const POST = route(async (req) => {
  const input = await body(req, v.login);
  const ip = requestClientIp(req);
  const ipKey = `auth-login:ip:${ip}`;
  const emailKey = `auth-login:email:${input.email}`;
  assertRateLimit(ipKey, 30, 15 * 60 * 1000);
  assertRateLimit(emailKey, 10, 15 * 60 * 1000);
  try {
    const { token, ...data } = await auth.authenticate(input);
    clearRateLimit(ipKey);
    clearRateLimit(emailKey);
    return withSession(data, token);
  } catch (err) {
    recordRateLimitHit(ipKey, 15 * 60 * 1000);
    recordRateLimitHit(emailKey, 15 * 60 * 1000);
    throw err;
  }
});
