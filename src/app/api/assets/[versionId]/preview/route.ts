import { route, id } from "@/lib/route";
import { accessibleVersion } from "@/domain/proofing/review-token";
import { streamPreview } from "@/repositories/asset-repo";
export const GET = route(async (req, p) =>
  streamPreview(
    await accessibleVersion(req, id(p.versionId)),
    req.headers.get("range"),
  ),
);
