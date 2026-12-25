import { route, json } from "@/lib/route";
import { studioSession } from "@/domain/auth/session";
import { listWorkspaceTasks } from "@/repositories/task-repo";

export const GET = route(async (req) =>
  json(await listWorkspaceTasks(await studioSession(req))),
);
