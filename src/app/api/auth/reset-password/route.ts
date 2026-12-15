import { route, json, body } from "@/lib/route";
import {} from "@/domain/auth/session";
import * as auth from "@/repositories/auth-repo";
import * as v from "@/domain/validation/workspace";
export const POST = route(async (req) => {
  const input = await body(req, v.reset);
  await auth.resetPassword(input.token, input.newPassword);
  return json({ ok: true });
});
