import { route, json, id } from "@/lib/route";
import { studioSession } from "@/domain/auth/session";
import { requireWorkspaceRole } from "@/domain/rbac/permissions";
import { releaseApprovedFiles } from "@/domain/proofing/approval-service";

export const POST = route(async (req, p) => {
  const session = await studioSession(req);
  requireWorkspaceRole(session.role, "manageProjects");
  return json(
    await releaseApprovedFiles(
      { workspaceId: session.workspaceId, projectId: id(p.projectId) },
      session.userId,
    ),
  );
});
