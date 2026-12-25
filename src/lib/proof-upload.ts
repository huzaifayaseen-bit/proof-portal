import { bus } from "@/adapters/realtime";
import { notifyProject } from "@/domain/notifications/notification-service";
import type { publish } from "@/repositories/asset-repo";
import type { Scope } from "@/repositories/project-repo";
import { json } from "./route";

export function uploadResponse(scope: Scope, result: Awaited<ReturnType<typeof publish>>) {
  if (result.duplicate) return json(result);
  bus.publish(scope, {
    type: "version.published",
    data: { projectId: scope.projectId, assetId: result.assetId, version: result },
  });
  notifyProject(scope, { type: "version_published", version: result.versionNumber });
  return json(result, 201);
}
