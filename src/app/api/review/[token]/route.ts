import { route, json } from "@/lib/route";
import { verifyClientReviewToken } from "@/domain/proofing/review-token";
import { getProject } from "@/repositories/project-repo";
import { listAssets } from "@/repositories/asset-repo";
import { threads } from "@/repositories/annotation-repo";
export const GET = route(async (req, p) => {
  const s = await verifyClientReviewToken(p.token);
  const { title, status, revisionsUsed, revisionLimit, downloadsLocked } =
    await getProject(s);
  const assets = await listAssets(s);
  for (const a of assets)
    for (const v of a.versions)
      v.previewUrl += "?token=" + encodeURIComponent(p.token!);
  return json({
    project: {
      title,
      status,
      revisionsUsed,
      revisionLimit,
      downloadOverride: downloadsLocked || s.downloadsLocked,
      downloadsLocked:
        downloadsLocked || s.downloadsLocked || status !== "approved",
    },
    assets,
    annotations: await threads(s),
  });
});
