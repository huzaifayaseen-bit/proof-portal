import { notifyProject } from "@/domain/notifications/notification-service";
import { bus } from "@/adapters/realtime";
import { route, id, json, body } from "@/lib/route";
import { studioSession } from "@/domain/auth/session";
import { websiteProof } from "@/domain/validation/asset";
import { publishWebsite } from "@/repositories/asset-repo";

export const POST = route(async (req, p) => {
  const { workspaceId, userId } = await studioSession(req);
  const projectId = id(p.projectId);
  const input = await body(req, websiteProof);
  const result = await publishWebsite({ workspaceId, projectId }, userId, input);
  if (result.duplicate) return json(result);
  bus.publish(
    { workspaceId, projectId },
    {
      type: "version.published",
      data: { projectId, assetId: result.assetId, version: result },
    },
  );
  notifyProject(
    { workspaceId, projectId },
    { type: "version_published", version: result.versionNumber },
  );
  return json(result, 201);
});
