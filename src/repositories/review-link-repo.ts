import { lockWrite } from "./subscription-repo";
import { assertPassphraseLinks } from "@/domain/billing/entitlements";
import { and, eq, gt, isNull, desc } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import type { z } from "zod";
import { database } from "@/db/runtime";
import { reviewLinks as links, assets } from "@/db/schema";
import type { Scope } from "./project-repo";
import { getProject } from "./project-repo";
import { hashPassword, hashToken, signToken } from "@/domain/auth/crypto";
import { parseEnv } from "@/lib/env";
import type { link, change } from "@/domain/validation/review";
import { found } from "@/lib/route";
import { AppError } from "@/domain/errors";
import { bus } from "@/adapters/realtime";
import {
  logProjectEvent,
  recordProjectEvent,
  userDisplayName,
} from "./event-repo";
import { dispatchWorkspaceWebhook } from "@/domain/notifications/webhook-service";

const scope = (s: Scope) =>
  and(eq(links.workspaceId, s.workspaceId), eq(links.projectId, s.projectId));

function deriveReviewUrl(
  row: {
    id: string;
    tokenHash: string;
    expiresAt: Date;
    createdAt: Date;
    revokedAt: Date | null;
  },
  projectId: string,
) {
  if (row.revokedAt || row.expiresAt.getTime() <= Date.now()) return null;
  const env = parseEnv();
  const exp = Math.floor(row.expiresAt.getTime() / 1000);
  const days = Math.round((exp - row.createdAt.getTime() / 1000) / 86400);
  const token = signToken(
    {
      kind: "review",
      linkId: row.id,
      projectId,
      iat: exp - days * 86400,
      exp,
    },
    env.TOKEN_SIGNING_SECRET,
  );
  return hashToken(token) === row.tokenHash
    ? new URL("/review/" + token, env.APP_URL).href
    : null;
}

export async function listLinks(s: Scope) {
  const rows = await (await database())
    .select({
      id: links.id,
      tokenPreview: links.tokenPreview,
      tokenHash: links.tokenHash,
      label: links.label,
      expiresAt: links.expiresAt,
      createdAt: links.createdAt,
      revokedAt: links.revokedAt,
      downloadsLocked: links.downloadsLocked,
      firstAccessedAt: links.firstAccessedAt,
      lastAccessedAt: links.lastAccessedAt,
      passphraseHash: links.passphraseHash,
    })
    .from(links)
    .where(scope(s))
    .orderBy(desc(links.createdAt));

  return rows.map((row) => ({
    id: row.id,
    tokenPreview: row.tokenPreview,
    label: row.label,
    expiresAt: row.expiresAt,
    revokedAt: row.revokedAt,
    downloadsLocked: row.downloadsLocked,
    passphraseProtected: Boolean(row.passphraseHash),
    firstAccessedAt: row.firstAccessedAt,
    lastAccessedAt: row.lastAccessedAt,
    url: deriveReviewUrl(row, s.projectId),
  }));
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
  const passphraseHash = v.passphrase
    ? await hashPassword(v.passphrase)
    : null;
  const actorName = await userDisplayName(userId);
  await db.transaction(async (tx) => {
    const tier = await lockWrite(tx, s.workspaceId);
    if (passphraseHash) assertPassphraseLinks(tier);
    await tx.insert(links).values({
      ...info,
      workspaceId: s.workspaceId,
      projectId: s.projectId,
      tokenHash: hashToken(token),
      passphraseHash,
      createdByUserId: userId,
      createdAt: new Date(iat * 1000),
    });
    await recordProjectEvent(tx, s, {
      eventType: "review_link_created",
      actorType: "studio",
      actorName,
      summary: `Created review link "${v.label}"`,
      metadata: {
        linkId: id,
        label: v.label,
        passphraseProtected: Boolean(passphraseHash),
      },
    });
  });
  bus.publish(s, { type: "project.updated", data: { projectId: s.projectId } });
  return {
    ...info,
    passphraseProtected: Boolean(passphraseHash),
    token,
    url: new URL("/review/" + token, env.APP_URL).href,
  };
}

export async function updateLink(
  s: Scope,
  id: string,
  v: z.infer<typeof change>,
) {
  const passphraseHash =
    v.passphrase === undefined
      ? undefined
      : v.passphrase === null
        ? null
        : await hashPassword(v.passphrase);
  const row = found(
    await (await database()).transaction(async (tx) => {
      if (passphraseHash) {
        const tier = await lockWrite(tx, s.workspaceId);
        assertPassphraseLinks(tier);
      }
      return (
        await tx
          .update(links)
          .set({
            ...(v.revoked ? { revokedAt: new Date() } : {}),
            downloadsLocked: v.downloadsLocked,
            ...(passphraseHash !== undefined ? { passphraseHash } : {}),
          })
          .where(and(scope(s), eq(links.id, id), isNull(links.revokedAt)))
          .returning()
      )[0];
    }),
  );
  if (v.revoked || v.downloadsLocked !== undefined || passphraseHash !== undefined)
    bus.publish(s, {
      type: "link.revoked",
      data: { projectId: s.projectId, reviewLinkId: id },
    });
  return {
    id,
    revokedAt: row.revokedAt,
    downloadsLocked: row.downloadsLocked,
    passphraseProtected: Boolean(row.passphraseHash),
  };
}

export async function liveLink(
  id: string,
  projectId: string,
  token: string,
  markOpened = false,
) {
  const db = await database();
  const whereClause = and(
    eq(links.id, id),
    eq(links.projectId, projectId),
    eq(links.tokenHash, hashToken(token)),
    gt(links.expiresAt, new Date()),
    isNull(links.revokedAt),
  );

  if (!markOpened) return (await db.select().from(links).where(whereClause))[0];
  let wasFirstOpen = false;
  if (markOpened) {
    const [existing] = await db
      .select({ firstAccessedAt: links.firstAccessedAt })
      .from(links)
      .where(whereClause);
    if (!existing) return undefined;
    wasFirstOpen = existing.firstAccessedAt === null;
  }

  const now = new Date();
  const updated = (
    await db
      .update(links)
      .set({
        lastAccessedAt: now,
        ...(markOpened && wasFirstOpen ? { firstAccessedAt: now } : {}),
      })
      .where(whereClause)
      .returning()
  )[0];

  if (updated && markOpened && wasFirstOpen) {
    const scopeVal = {
      workspaceId: updated.workspaceId,
      projectId: updated.projectId,
    };
    await logProjectEvent(scopeVal, {
      eventType: "review_link_opened",
      actorType: "client",
      actorName: "Client",
      summary: `Client opened review link "${updated.label}"`,
      metadata: { linkId: updated.id, label: updated.label },
    });
    bus.publish(scopeVal, {
      type: "project.updated",
      data: { projectId: updated.projectId },
    });
    dispatchWorkspaceWebhook(
      scopeVal,
      "review.opened",
      `Client opened review link "${updated.label}"`,
    );
  }

  return updated;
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
  return deriveReviewUrl(row, s.projectId);
}
