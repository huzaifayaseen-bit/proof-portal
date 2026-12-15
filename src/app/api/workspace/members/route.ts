import { route, json } from "@/lib/route";
import { studioSession } from "@/domain/auth/session";
import * as repo from "@/repositories/workspace-repo";

export const GET = route(async (req) =>
  json(await repo.team(await studioSession(req))),
);
