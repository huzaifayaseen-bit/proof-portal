import { route, json, body } from "@/lib/route";
import { getCurrentSession } from "@/domain/auth/session";
import * as repo from "@/repositories/workspace-repo";
import * as v from "@/domain/validation/workspace";
export const POST = route(async (req) =>
  json(
    await repo.onboard(
      await getCurrentSession(req),
      await body(req, v.onboarding),
    ),
    201,
  ),
);
