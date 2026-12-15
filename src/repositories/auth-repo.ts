import { and, eq, gt, isNull } from "drizzle-orm";
import { database } from "@/db/runtime";
import {
  users,
  authSessions,
  passwordResetTokens,
  workspaceMembers,
  workspaces,
  subscriptions,
} from "@/db/schema";
import {
  hashPassword,
  verifyPassword,
  hashToken,
  sessionToken,
} from "@/domain/auth/crypto";
import { AppError, Unauthorized } from "@/domain/errors";
import { parseEnv } from "@/lib/env";
import { resend } from "@/adapters/email/resend";
import { outbox } from "@/adapters/email/outbox";
import { log } from "@/lib/logger";
export const identity = { id: users.id, name: users.name, email: users.email };
export async function deliver(to: string, subject: string, url: string) {
  const env = parseEnv();
  const adapter =
    env.EMAIL_PROVIDER === "resend"
      ? resend(env.RESEND_API_KEY!, env.EMAIL_FROM!)
      : outbox();
  await adapter.send({
    to,
    subject,
    text: subject + "\n" + url,
    html: '<a href="' + url + '">' + subject + "</a>",
  });
}
export async function authenticate(input: {
  email: string;
  password: string;
  name?: string;
}) {
  const db = await database();
  const { email, password, name } = input;
  const token = sessionToken();
  const passwordHash = name ? await hashPassword(password) : undefined;
  return db.transaction(async (tx) => {
    let user;
    if (name && passwordHash) {
      const [created] = await tx
        .insert(users)
        .values({ name, email, passwordHash })
        .returning();
      if (created)
        user = { id: created.id, name: created.name, email: created.email };
    } else {
      const [row] = await tx
        .select()
        .from(users)
        .where(eq(users.email, email))
        .for("update");
      if (!row || !(await verifyPassword(password, row.passwordHash)))
        throw new AppError(
          401,
          "BAD_CREDENTIALS",
          "Check your email and password.",
        );
      user = { id: row.id, email, name: row.name };
    }
    if (!user) throw new Unauthorized();
    const [membership] = await tx
      .select({ id: workspaces.id, name: workspaces.name })
      .from(workspaceMembers)
      .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
      .where(eq(workspaceMembers.userId, user.id))
      .orderBy(workspaceMembers.createdAt)
      .limit(1);
    await tx
      .insert(authSessions)
      .values({
        tokenHash: hashToken(token),
        userId: user.id,
        activeWorkspaceId: membership?.id ?? null,
        expiresAt: new Date(Date.now() + 604800000),
      });
    return { token, user, workspace: membership ?? null };
  });
}
export async function memberships(userId: string) {
  return (await database())
    .select({
      id: workspaces.id,
      name: workspaces.name,
      role: workspaceMembers.role,
      planTier: subscriptions.planTier,
      status: subscriptions.status,
    })
    .from(workspaceMembers)
    .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
    .leftJoin(subscriptions, eq(subscriptions.workspaceId, workspaces.id))
    .where(eq(workspaceMembers.userId, userId));
}
export async function forgotPassword(email: string) {
  const db = await database();
  const [user] = await db
    .select(identity)
    .from(users)
    .where(eq(users.email, email));
  if (!user) return;
  const token = sessionToken();
  await db
    .insert(passwordResetTokens)
    .values({
      userId: user.id,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + 3600000),
    });
  await deliver(
    email,
    "Reset your Proof Portal password",
    new URL("/reset-password?token=" + token, parseEnv().APP_URL).href,
  ).catch(() => log("reset_delivery_failed"));
}
export async function resetPassword(token: string, password: string) {
  const db = await database(),
    passwordHash = await hashPassword(password);
  await db.transaction(async (tx) => {
    const [row] = await tx
      .update(passwordResetTokens)
      .set({ consumedAt: new Date() })
      .where(
        and(
          eq(passwordResetTokens.tokenHash, hashToken(token)),
          isNull(passwordResetTokens.consumedAt),
          gt(passwordResetTokens.expiresAt, new Date()),
        ),
      )
      .returning();
    if (!row)
      throw new AppError(
        400,
        "INVALID_RESET",
        "Request a new password reset link.",
      );
    await tx
      .update(users)
      .set({ passwordHash, updatedAt: new Date() })
      .where(eq(users.id, row.userId));
    await tx.delete(authSessions).where(eq(authSessions.userId, row.userId));
    await tx
      .delete(passwordResetTokens)
      .where(eq(passwordResetTokens.userId, row.userId));
  });
}
export async function logout(id: string) {
  await (await database()).delete(authSessions).where(eq(authSessions.id, id));
}
