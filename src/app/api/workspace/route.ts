import { route, json, body } from "@/lib/route";
import { studioSession } from "@/domain/auth/session";
import * as repo from "@/repositories/workspace-repo";
import * as v from "@/domain/validation/workspace";
export const GET = route(async (req) =>
  json(await repo.workspace(await studioSession(req))),
);
export const PATCH = route(async (req) =>
  json(
    await repo.editWorkspace(
      await studioSession(req),
      await body(req, v.profile),
    ),
  ),
);
