import { route, json, body } from "@/lib/route";
import {} from "@/domain/auth/session";
import * as auth from "@/repositories/auth-repo";
import * as v from "@/domain/validation/workspace";
export const POST = route(async (req) => {
  await auth.forgotPassword((await body(req, v.forgot)).email);
  return json({ ok: true }, 202);
});
