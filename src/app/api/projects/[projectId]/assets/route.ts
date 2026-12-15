import { notifyProject } from "@/domain/notifications/notification-service";
import { bus } from "@/adapters/realtime";
import { route, id, json } from "@/lib/route";
import { studioSession } from "@/domain/auth/session";
import { upload } from "@/domain/validation/asset";
import { InvalidInput, TooLarge } from "@/domain/errors";
import { publish } from "@/repositories/asset-repo";
export const POST = route(async (req, p) => {
  const { workspaceId, userId } = await studioSession(req);
  const projectId = id(p.projectId);
  if (Number(req.headers.get("content-length")) > 251 * 1024 ** 2)
    throw new TooLarge();
  const form = await req.formData().catch(() => {
    throw new InvalidInput();
  });
  const result = await publish(
    { workspaceId, projectId },
    userId,
    upload.parse(Object.fromEntries(form)),
  );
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
