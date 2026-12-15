import { lockWrite } from "./subscription-repo";
import { and, eq, gt, isNull, desc } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import type { z } from "zod";
import { database } from "@/db/runtime";
import { reviewLinks as links, assets } from "@/db/schema";
import type { Scope } from "./project-repo";
import { getProject } from "./project-repo";
import { hashToken, signToken } from "@/domain/auth/crypto";
import { parseEnv } from "@/lib/env";
import type { link, change } from "@/domain/validation/review";
import { found } from "@/lib/route";
import { AppError } from "@/domain/errors";
import { bus } from "@/adapters/realtime";
const scope = (s: Scope) =>
  and(eq(links.workspaceId, s.workspaceId), eq(links.projectId, s.projectId));
export async function listLinks(s: Scope) {
  return (await database())
    .select({
      id: links.id,
      tokenPreview: links.tokenPreview,
      label: links.label,
      expiresAt: links.expiresAt,
      revokedAt: links.revokedAt,
      downloadsLocked: links.downloadsLocked,
    })
    .from(links)
    .where(scope(s))
    .orderBy(links.createdAt);
}
export async function issue(s: Scope, userId: string, v: z.infer<typeof link>) {
  const db = await database();
  await getProject(s);
  if (
    !(await db.$count(
      assets,
      and(
        eq(assets.workspaceId, s.workspaceId),
        eq(assets.projectId, s.projectId),
      ),
    ))
  )
    throw new AppError(409, "NO_PROOF", "Upload a proof before sharing.");
  const id = randomUUID(),
    iat = Math.floor(Date.now() / 1000),
    exp = iat + 86400 * v.expiresInDays;
  const env = parseEnv(),
    token = signToken(
      { kind: "review", linkId: id, projectId: s.projectId, iat, exp },
      env.TOKEN_SIGNING_SECRET,
    );
  const info = {
    id,
    label: v.label,
    tokenPreview: token.slice(-6),
    expiresAt: new Date(exp * 1000),
  };
  await db.transaction(async (tx) => {
    await lockWrite(tx, s.workspaceId);
    await tx.insert(links).values({
      ...info,
      workspaceId: s.workspaceId,
      projectId: s.projectId,
      tokenHash: hashToken(token),
      createdByUserId: userId,
    });
  });
  return { ...info, token, url: new URL("/review/" + token, env.APP_URL).href };
}
export async function updateLink(
  s: Scope,
  id: string,
  v: z.infer<typeof change>,
) {
  const row = found(
    (
      await (
        await database()
      )
        .update(links)
        .set({
          ...(v.revoked ? { revokedAt: new Date() } : {}),
          downloadsLocked: v.downloadsLocked,
        })
        .where(and(scope(s), eq(links.id, id), isNull(links.revokedAt)))
        .returning()
    )[0],
  );
  if (v.revoked || v.downloadsLocked !== undefined)
    bus.publish(s, {
      type: "link.revoked",
      data: { projectId: s.projectId, reviewLinkId: id },
    });
  return { id, revokedAt: row.revokedAt, downloadsLocked: row.downloadsLocked };
}
export async function liveLink(id: string, projectId: string, token: string) {
  return (
    await (
      await database()
    )
      .update(links)
      .set({ lastAccessedAt: new Date() })
      .where(
        and(
          eq(links.id, id),
          eq(links.projectId, projectId),
          eq(links.tokenHash, hashToken(token)),
          gt(links.expiresAt, new Date()),
          isNull(links.revokedAt),
        ),
      )
      .returning()
  )[0];
}

// Only reuse an existing live link. Never bypass a revocation by issuing a replacement.
export async function emailReviewUrl(s: Scope) {
  const [row] = await (
    await database()
  )
    .select()
    .from(links)
    .where(
      and(scope(s), isNull(links.revokedAt), gt(links.expiresAt, new Date())),
    )
    .orderBy(desc(links.createdAt))
    .limit(1);
  if (!row) return null;
  const env = parseEnv();
  // issue() uses whole-day lifetimes and stores only a hash of the signed token.
  const exp = row.expiresAt.getTime() / 1000;
  const days = Math.round((exp - row.createdAt.getTime() / 1000) / 86400);
  const token = signToken(
    {
      kind: "review",
      linkId: row.id,
      projectId: s.projectId,
      iat: exp - days * 86400,
      exp,
    },
    env.TOKEN_SIGNING_SECRET,
  );
  return hashToken(token) === row.tokenHash
    ? new URL("/review/" + token, env.APP_URL).href
    : null;
}
