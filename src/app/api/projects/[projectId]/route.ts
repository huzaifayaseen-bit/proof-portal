import { listAssets } from "@/repositories/asset-repo";
import { threads } from "@/repositories/annotation-repo";
import { listLinks } from "@/repositories/review-link-repo";
import { route, json, body, id } from "@/lib/route";
import { studioSession } from "@/domain/auth/session";
import * as repo from "@/repositories/project-repo";
import * as v from "@/domain/validation/workspace";
export const GET = route(async (req, p) => {
  const scope = { ...(await studioSession(req)), projectId: id(p.projectId) };
  return json({
    ...(await repo.details(scope)),
    assets: await listAssets(scope),
    annotations: await threads(scope),
    links: await listLinks(scope),
  });
});
export const PATCH = route(async (req, p) =>
  json(
    await repo.editProject(
      { ...(await studioSession(req)), projectId: id(p.projectId) },
      await body(req, v.update),
    ),
  ),
);
