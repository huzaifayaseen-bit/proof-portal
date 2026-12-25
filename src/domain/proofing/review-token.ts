import { hashToken, signToken, verifyPassword, verifyToken } from "@/domain/auth/crypto";
import { liveLink } from "@/repositories/review-link-repo";
import { AppError, Unauthorized } from "@/domain/errors";
import { parseEnv } from "@/lib/env";
import { studioSession } from "@/domain/auth/session";
import { versionFor } from "@/repositories/asset-repo";
import {
  assertRateLimit,
  clearRateLimit,
  recordRateLimitHit,
  requestClientIp,
} from "@/lib/rate-limit";

export const unlockCookieName = (linkId: string) =>
  `pp_review_unlock_${linkId.replaceAll("-", "")}`;

function readCookie(req: Request, name: string) {
  const header = req.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx < 0) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

export async function verifyClientReviewToken(
  token?: string,
  options?: {
    markOpened?: boolean;
    req?: Request;
    allowLockedPassphrase?: boolean;
  },
) {
  if (!token) throw new Unauthorized();
  const secret = parseEnv().TOKEN_SIGNING_SECRET;
  const c = verifyToken(token, "review", secret);
  if (c?.kind !== "review") throw new Unauthorized();

  // Check link existence/validity without marking opened when passphrase might be locked
  const link = await liveLink(
    c.linkId,
    c.projectId,
    token,
    false,
  );
  if (!link) throw new Unauthorized();

  if (link.passphraseHash && !options?.allowLockedPassphrase) {
    const cookieVal = options?.req
      ? readCookie(options.req, unlockCookieName(link.id))
      : null;
    const unlockClaims = cookieVal
      ? verifyToken(cookieVal, "review_unlock", secret)
      : null;
    const expectedDigest = hashToken(link.passphraseHash).slice(0, 16);
    if (
      unlockClaims?.kind !== "review_unlock" ||
      unlockClaims.linkId !== link.id ||
      unlockClaims.projectId !== link.projectId ||
      unlockClaims.passDigest !== expectedDigest
    ) {
      throw new AppError(
        401,
        "PASSPHRASE_REQUIRED",
        "Enter the review passphrase to continue.",
      );
    }
  }

  if (options?.markOpened) {
    await liveLink(c.linkId, c.projectId, token, true);
  }

  return {
    workspaceId: link.workspaceId,
    projectId: link.projectId,
    linkId: link.id,
    downloadsLocked: link.downloadsLocked,
    passphraseProtected: Boolean(link.passphraseHash),
    expiresAt: Math.min(link.expiresAt.getTime(), c.exp * 1000),
  };
}

export async function unlockReviewLink(
  token: string | undefined,
  passphrase: string,
  req: Request,
) {
  if (!token) throw new Unauthorized();
  const secret = parseEnv().TOKEN_SIGNING_SECRET;
  const c = verifyToken(token, "review", secret);
  if (c?.kind !== "review") throw new Unauthorized();
  const link = await liveLink(c.linkId, c.projectId, token, false);
  if (!link) throw new Unauthorized();
  if (!link.passphraseHash) {
    return { cookieHeader: null, unlocked: true };
  }

  const rateKey = `unlock:${link.id}:${requestClientIp(req)}`;
  assertRateLimit(rateKey, 8, 10 * 60 * 1000);
  const ok = await verifyPassword(passphrase, link.passphraseHash);
  if (!ok) {
    recordRateLimitHit(rateKey, 10 * 60 * 1000);
    throw new AppError(
      401,
      "INVALID_PASSPHRASE",
      "Incorrect passphrase. Please try again.",
    );
  }
  clearRateLimit(rateKey);

  const iat = Math.floor(Date.now() / 1000);
  const maxExp = Math.min(iat + 43200, Math.floor(link.expiresAt.getTime() / 1000));
  const unlockToken = signToken(
    {
      kind: "review_unlock",
      linkId: link.id,
      projectId: link.projectId,
      passDigest: hashToken(link.passphraseHash).slice(0, 16),
      iat,
      exp: Math.max(iat + 60, maxExp),
    },
    secret,
  );
  const name = unlockCookieName(link.id);
  const secure = parseEnv().APP_URL.startsWith("https://") ? "; Secure" : "";
  const cookieHeader = `${name}=${encodeURIComponent(unlockToken)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=43200${secure}`;
  return { cookieHeader, unlocked: true };
}

export async function accessibleVersion(req: Request, id: string) {
  const token =
    new URL(req.url).searchParams.get("token") ??
    req.headers.get("x-review-token");
  if (token !== null) {
    const s = await verifyClientReviewToken(token, { req });
    return versionFor(s.workspaceId, id, s.projectId);
  }
  return versionFor((await studioSession(req)).workspaceId, id);
}
