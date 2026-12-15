import { verifyToken } from "@/domain/auth/crypto";
import { liveLink } from "@/repositories/review-link-repo";
import { Unauthorized } from "@/domain/errors";
import { parseEnv } from "@/lib/env";
import { studioSession } from "@/domain/auth/session";
import { versionFor } from "@/repositories/asset-repo";
export async function verifyClientReviewToken(token?: string) {
  if (!token) throw new Unauthorized();
  const c = verifyToken(token, "review", parseEnv().TOKEN_SIGNING_SECRET);
  if (c?.kind !== "review") throw new Unauthorized();
  const link = await liveLink(c.linkId, c.projectId, token);
  if (!link) throw new Unauthorized();
  return {
    workspaceId: link.workspaceId,
    projectId: link.projectId,
    linkId: link.id,
    downloadsLocked: link.downloadsLocked,
    expiresAt: Math.min(link.expiresAt.getTime(), c.exp * 1000),
  };
}
export async function accessibleVersion(req: Request, id: string) {
  const token =
    new URL(req.url).searchParams.get("token") ??
    req.headers.get("x-review-token");
  if (token !== null) {
    const s = await verifyClientReviewToken(token);
    return versionFor(s.workspaceId, id, s.projectId);
  }
  return versionFor((await studioSession(req)).workspaceId, id);
}
