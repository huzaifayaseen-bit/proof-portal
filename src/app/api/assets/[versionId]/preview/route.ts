import { InvalidInput } from "@/domain/errors";
import { route, id } from "@/lib/route";
import { accessibleVersion } from "@/domain/proofing/review-token";
import { streamPreview } from "@/repositories/asset-repo";
export const GET = route(async (req, p) => {
  const rawPage = new URL(req.url).searchParams.get("page");
  let page = 1;
  if (rawPage !== null) {
    if (!/^\d+$/.test(rawPage)) throw new InvalidInput();
    page = Number(rawPage);
    if (!Number.isSafeInteger(page) || page < 1) throw new InvalidInput();
  }
  return streamPreview(
    await accessibleVersion(req, id(p.versionId)),
    req.headers.get("range"),
    page,
  );
});
