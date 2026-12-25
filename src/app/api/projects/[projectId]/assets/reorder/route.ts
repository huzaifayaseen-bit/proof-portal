import { route, body, json, id } from "@/lib/route";
import { studioSession } from "@/domain/auth/session";
import { reorderAssets } from "@/domain/validation/asset";
import { reorderProjectAssets } from "@/repositories/asset-repo";

export const PATCH = route(async (req, p) => {
  const session = await studioSession(req);
  const { assetIds } = await body(req, reorderAssets);
  return json(
    await reorderProjectAssets(
      { workspaceId: session.workspaceId, projectId: id(p.projectId) },
      session.userId,
      assetIds,
    ),
  );
});
