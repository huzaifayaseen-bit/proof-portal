import { route, id } from "@/lib/route";
import { studioSession } from "@/domain/auth/session";
import { getProject } from "@/repositories/project-repo";
import { stream } from "@/adapters/realtime/stream";
export const GET = route(async (req, p) => {
  const s = { ...(await studioSession(req)), projectId: id(p.projectId) };
  await getProject(s);
  return stream(
    req,
    s,
    async () => (await studioSession(req)).workspaceId === s.workspaceId,
  );
});
