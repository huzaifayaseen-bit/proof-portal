import { route, body } from "@/lib/route";
import { withSession } from "@/domain/auth/session";
import * as auth from "@/repositories/auth-repo";
import * as v from "@/domain/validation/workspace";
export const POST = route(async (req) => {
  const { token, ...data } = await auth.authenticate(
    await body(req, v.register),
  );
  return withSession(data, token, 201);
});
