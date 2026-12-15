import { studioSession } from "@/domain/auth/session";
import { recent } from "@/repositories/notification-repo";
import { route, id, json } from "@/lib/route";
export const GET = route(async (req) => {
  const { workspaceId } = await studioSession(req);
  const projectId = new URL(req.url).searchParams.get("projectId");
  return json(
    await recent(workspaceId, projectId === null ? undefined : id(projectId)),
  );
});
