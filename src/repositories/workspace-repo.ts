import { lockWrite, usage } from "./subscription-repo";
import {
  assertCanInviteSeat,
  assertWatermark,
} from "@/domain/billing/entitlements";
import { and, eq, gt, isNull, ne } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import type { z } from "zod";
import { database } from "@/db/runtime";
import {
  users,
  authSessions,
  workspaceMembers as members,
  workspaceInvites as invites,
  workspaces,
  projects,
  subscriptions,
} from "@/db/schema";
import type { Session, Studio } from "@/domain/auth/session";
import type {
  onboarding,
  invite,
  profile,
} from "@/domain/validation/workspace";
import { verifyToken, signToken, hashToken } from "@/domain/auth/crypto";
import { requireWorkspaceRole } from "@/domain/rbac/permissions";
import { parseEnv } from "@/lib/env";
import { found } from "@/lib/route";
import { Conflict, Unauthorized, AppError } from "@/domain/errors";
import { notifyInvite } from "@/domain/notifications/notification-service";
export async function onboard(s: Session, v: z.infer<typeof onboarding>) {
  return (await database()).transaction(async (tx) => {
    const [locked] = await tx
      .select()
      .from(authSessions)
      .where(eq(authSessions.id, s.sessionId))
      .for("update");
    if (!locked || locked.activeWorkspaceId) throw new Conflict();
    assertWatermark("trial", v.studioName, v.defaultWatermarkText);
    const workspace = found(
      (
        await tx
          .insert(workspaces)
          .values({
            name: v.studioName,
            slug: "studio-" + randomUUID(),
            defaultWatermarkText:
              v.defaultWatermarkText ?? v.studioName.slice(0, 60),
            onboardingCompletedAt: new Date(),
          })
          .returning()
      )[0],
    );
    const workspaceId = workspace.id;
    await tx
      .insert(members)
      .values({ workspaceId, userId: s.user.id, role: "owner" });
    await tx.insert(subscriptions).values({
      workspaceId,
      planTier: "trial",
      status: "trialing",
      currentPeriodEnd: new Date(Date.now() + 14 * 86400000),
    });
    await tx
      .update(authSessions)
      .set({ activeWorkspaceId: workspaceId })
      .where(eq(authSessions.id, s.sessionId));
    const project =
      v.initialProjectTitle && v.clientName
        ? (
            await tx
              .insert(projects)
              .values({
                workspaceId,
                title: v.initialProjectTitle,
                clientName: v.clientName,
                status: "draft",
                createdByUserId: s.user.id,
              })
              .returning()
          )[0]
        : null;
    return { workspace, project };
  });
}
export async function switchWorkspace(s: Session, workspaceId: string) {
  const db = await database();
  found(
    (
      await db
        .select()
        .from(members)
        .where(
          and(
            eq(members.workspaceId, workspaceId),
            eq(members.userId, s.user.id),
          ),
        )
    )[0],
  );
  await db
    .update(authSessions)
    .set({ activeWorkspaceId: workspaceId })
    .where(eq(authSessions.id, s.sessionId));
  return { workspaceId };
}
export async function workspace(s: Studio) {
  const db = await database(),
    wid = s.workspaceId;
  const row = found(
    (
      await db
        .select({
          workspace: workspaces,
          planTier: subscriptions.planTier,
          status: subscriptions.status,
          currentPeriodEnd: subscriptions.currentPeriodEnd,
        })
        .from(workspaces)
        .innerJoin(subscriptions, eq(subscriptions.workspaceId, workspaces.id))
        .where(eq(workspaces.id, wid))
    )[0],
  );
  return { ...row, role: s.role, usage: await usage(db, wid) };
}
export async function editWorkspace(s: Studio, v: z.infer<typeof profile>) {
  requireWorkspaceRole(s.role, "editWorkspace");
  return (await database()).transaction(async (tx) => {
    const tier = await lockWrite(
      tx,
      s.workspaceId,
      v.name ? undefined : v.defaultWatermarkText,
    );
    if (v.name) assertWatermark(tier, v.name, v.defaultWatermarkText);
    return found(
      (
        await tx
          .update(workspaces)
          .set({ ...v, updatedAt: new Date() })
          .where(eq(workspaces.id, s.workspaceId))
          .returning()
      )[0],
    );
  });
}
export async function team(s: Studio) {
  const db = await database();
  return {
    role: s.role,
    members: await db
      .select({
        id: members.id,
        name: users.name,
        email: users.email,
        role: members.role,
      })
      .from(members)
      .innerJoin(users, eq(users.id, members.userId))
      .where(eq(members.workspaceId, s.workspaceId)),
    invites: await db
      .select({
        id: invites.id,
        email: invites.email,
        role: invites.role,
        expiresAt: invites.expiresAt,
      })
      .from(invites)
      .where(
        and(
          eq(invites.workspaceId, s.workspaceId),
          isNull(invites.acceptedAt),
          gt(invites.expiresAt, new Date()),
        ),
      ),
  };
}
export async function changeMember(
  s: Studio,
  id: string,
  role?: "admin" | "member",
) {
  requireWorkspaceRole(s.role, role ? "changeRoles" : "manageTeam");
  const db = await database();
  const filter = and(
    eq(members.workspaceId, s.workspaceId),
    eq(members.id, id),
    ne(members.role, "owner"),
  );
  const rows = role
    ? await db.update(members).set({ role }).where(filter).returning()
    : await db.delete(members).where(filter).returning();
  return found(rows[0]);
}
export async function sendInvite(s: Studio, v: z.infer<typeof invite>) {
  requireWorkspaceRole(s.role, "manageTeam");
  const db = await database(),
    env = parseEnv(),
    id = randomUUID(),
    iat = Math.floor(Date.now() / 1000),
    exp = iat + 604800;
  const token = signToken(
    { kind: "invite", workspaceId: s.workspaceId, inviteId: id, iat, exp },
    env.TOKEN_SIGNING_SECRET,
  );
  const expiresAt = new Date(exp * 1000);
  await db.transaction(async (tx) => {
    const tier = await lockWrite(tx, s.workspaceId);
    assertCanInviteSeat(tier, (await usage(tx, s.workspaceId)).seats);
    await tx.insert(invites).values({
      ...v,
      id,
      workspaceId: s.workspaceId,
      tokenHash: hashToken(token),
      invitedByUserId: s.userId,
      expiresAt,
    });
  });
  notifyInvite(
    s.workspaceId,
    v.email,
    v.role,
    s.user.name,
    new URL("/invite/" + token, env.APP_URL).href,
  );
  return { id, ...v, expiresAt };
}
export async function accept(s: Session, token: string) {
  const claim = verifyToken(token, "invite", parseEnv().TOKEN_SIGNING_SECRET);
  if (claim?.kind !== "invite") throw new Unauthorized();
  return (await database()).transaction(async (tx) => {
    const tier = await lockWrite(tx, claim.workspaceId);
    const [row] = await tx
      .update(invites)
      .set({ acceptedAt: new Date() })
      .where(
        and(
          eq(invites.workspaceId, claim.workspaceId),
          eq(invites.id, claim.inviteId),
          eq(invites.email, s.user.email),
          eq(invites.tokenHash, hashToken(token)),
          isNull(invites.acceptedAt),
          gt(invites.expiresAt, new Date()),
        ),
      )
      .returning();
    if (!row)
      throw new AppError(
        403,
        "INVALID_INVITE",
        "Sign in with the invited email or request a new invitation.",
      );
    assertCanInviteSeat(tier, (await usage(tx, claim.workspaceId)).seats);
    await tx
      .insert(members)
      .values({
        workspaceId: row.workspaceId,
        userId: s.user.id,
        role: row.role,
      })
      .onConflictDoNothing();
    await tx
      .update(authSessions)
      .set({ activeWorkspaceId: row.workspaceId })
      .where(eq(authSessions.id, s.sessionId));
    return { workspaceId: row.workspaceId };
  });
}
