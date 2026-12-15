import { route, id } from "@/lib/route";
import { accessibleVersion } from "@/domain/proofing/review-token";

import { AppError } from "@/domain/errors";
export const GET = route(async (req, p) => {
  await accessibleVersion(req, id(p.versionId));
  throw new AppError(
    403,
    "DOWNLOAD_LOCKED",
    "Original files are locked until approval.",
  );
});
