import { route, json, body } from "@/lib/route";
import { studioSession } from "@/domain/auth/session";
import * as repo from "@/repositories/project-repo";
import * as v from "@/domain/validation/workspace";
export const GET = route(async (req) =>
  json(
    await repo.listProjects(
      await studioSession(req),
      v.filters.parse(Object.fromEntries(new URL(req.url).searchParams)),
    ),
  ),
);
export const POST = route(async (req) =>
  json(
    await repo.createProject(
      await studioSession(req),
      await body(req, v.project),
    ),
    201,
  ),
);
