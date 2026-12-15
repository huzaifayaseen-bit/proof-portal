import { route, json, body } from "@/lib/route";
import { studioSession } from "@/domain/auth/session";
import * as repo from "@/repositories/workspace-repo";
import * as v from "@/domain/validation/workspace";
export const POST = route(async (req) =>
  json(
    await repo.sendInvite(await studioSession(req), await body(req, v.invite)),
    201,
  ),
);
