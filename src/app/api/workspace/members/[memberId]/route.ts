import { route, json, body, id } from "@/lib/route";
import { studioSession } from "@/domain/auth/session";
import * as repo from "@/repositories/workspace-repo";
import * as v from "@/domain/validation/workspace";
export const PATCH = route(async (req, p) =>
  json(
    await repo.changeMember(
      await studioSession(req),
      id(p.memberId),
      (await body(req, v.role)).role,
    ),
  ),
);
export const DELETE = route(async (req, p) =>
  json(await repo.changeMember(await studioSession(req), id(p.memberId))),
);
