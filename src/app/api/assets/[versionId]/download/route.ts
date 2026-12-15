import { route, id, json } from "@/lib/route";
import { verifyClientReviewToken } from "@/domain/proofing/review-token";
import { canDownloadMaster } from "@/domain/proofing/approval-service";
import { studioSession } from "@/domain/auth/session";
import { versionFor, storage } from "@/repositories/asset-repo";
import { key } from "@/adapters/storage";
import { signToken, verifyToken } from "@/domain/auth/crypto";
import { parseEnv } from "@/lib/env";
import { AppError } from "@/domain/errors";
import { log } from "@/lib/logger";
function locked(): never {
  throw new AppError(403, "DOWNLOAD_LOCKED", "Original files are locked.");
}
export const GET = route(async (req, p) => {
  const versionId = id(p.versionId),
    query = new URL(req.url).searchParams;
  const token = query.get("token") ?? req.headers.get("x-review-token"),
    ticket = query.get("ticket");
  const secret = parseEnv().TOKEN_SIGNING_SECRET;
  const grant =
    ticket !== null ? verifyToken(ticket, "download", secret) : null;
  if (
    ticket !== null &&
    (grant?.kind !== "download" || grant.versionId !== versionId)
  )
    locked();
  const client = token !== null ? await verifyClientReviewToken(token) : null;
  const access = grant?.kind === "download" ? grant : client;
  const workspaceId =
    access?.workspaceId ?? (await studioSession(req)).workspaceId;
  const v = await versionFor(workspaceId, versionId, access?.projectId);
  const scope = { workspaceId, projectId: v.projectId };
  if (!(await canDownloadMaster(scope, v.id, access?.linkId))) locked();
  if (query.get("grant") === "1") {
    if (!client || ticket !== null) locked();
    const iat = Math.floor(Date.now() / 1000);
    const signed = signToken(
      {
        kind: "download",
        ...scope,
        versionId,
        linkId: client.linkId,
        iat,
        exp: Math.min(iat + 60, Math.floor(client.expiresAt / 1000)),
      },
      secret,
    );
    return json({
      url: "/api/assets/" + versionId + "/download?ticket=" + signed,
    });
  }
  const loc = { ...scope, area: "masters" as const, file: v.id };
  if (key(loc) !== v.originalStorageKey) locked();
  const bytes = await storage().read(loc);
  log("master.download", { projectId: v.projectId, versionId });
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": v.originalMimeType,
      "Content-Disposition":
        "attachment; filename*=UTF-8''" +
        encodeURIComponent(v.originalFileName).replace(
          /['()*]/g,
          (c) => "%" + c.charCodeAt(0).toString(16),
        ),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    },
  });
});
