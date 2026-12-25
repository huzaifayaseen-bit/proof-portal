import { route, id, json } from "@/lib/route";
import { verifyClientReviewToken } from "@/domain/proofing/review-token";
import { canDownloadMaster } from "@/domain/proofing/approval-service";
import { studioSession } from "@/domain/auth/session";
import { masterFor, versionFor } from "@/repositories/asset-repo";
import { storage } from "@/adapters/storage/provider";
import { MissingObject } from "@/adapters/storage";
import { putVerified } from "@/adapters/storage/supabase";
import { createHash } from "node:crypto";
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
  const client =
    token !== null ? await verifyClientReviewToken(token, { req }) : null;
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
  const loc = masterFor(v);
  const store = storage(loc);
  const disposition =
    "attachment; filename*=UTF-8''" +
    encodeURIComponent(v.originalFileName).replace(
      /['()*]/g,
      (c) => "%" + c.charCodeAt(0).toString(16),
    );
  log("master.download", { projectId: v.projectId, versionId });
  if (store.open && loc.backend === "supabase") {
    const final = { ...loc, area: "deliverables" as const };
    const object = await store.open(final).catch(async (error) => {
      if (!(error instanceof MissingObject)) throw error;
      const bytes = await store.read(loc);
      if (BigInt(bytes.length) !== v.originalSizeBytes ||
        (v.originalSha256 && createHash("sha256").update(bytes).digest("hex") !== v.originalSha256))
        throw new Error("Original checksum or size mismatch");
      await putVerified(store, final, bytes, v.originalMimeType);
      return store.open!(final);
    });
    if (!(await canDownloadMaster(scope, v.id, access?.linkId))) {
      await object.body?.cancel();
      locked();
    }
    const length = object.headers.get("content-length");
    return new Response(object.body, {
      headers: {
        "Content-Type": v.originalMimeType,
        "Content-Disposition": disposition,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
        ...(length ? { "Content-Length": length } : {}),
      },
    });
  }
  if (store.presignGet) {
    const signedUrl = await store.presignGet(loc, {
      contentType: v.originalMimeType,
      contentDisposition: disposition,
      expiresInSeconds: 60,
    });
    return new Response(null, {
      status: 302,
      headers: {
        Location: signedUrl,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
      },
    });
  }
  const bytes = await store.read(loc);
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": v.originalMimeType,
      "Content-Disposition": disposition,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    },
  });
});
