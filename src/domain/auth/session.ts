import { and, eq, gt } from "drizzle-orm";
import { database } from "@/db/runtime";
import { authSessions, users, workspaceMembers } from "@/db/schema";
import { identity } from "@/repositories/auth-repo";
import { hashToken } from "./crypto";
import { Forbidden, Unauthorized } from "../errors";
import { parseEnv } from "@/lib/env";
import { json } from "@/lib/route";
export function withSession(payload: unknown, token: string, status = 200) {
  const response = json(payload, status);
  const secure =
    parseEnv().APP_URL.startsWith("https:") ||
    process.env.NODE_ENV === "production";
  response.headers.set(
    "Set-Cookie",
    "portal=" +
      token +
      "; HttpOnly; Path=/; SameSite=Lax; Max-Age=" +
      (token ? 604800 : 0) +
      (secure ? "; Secure" : ""),
  );
  return response;
}
export async function getCurrentSession(req: Request) {
  const token = req.headers
    .get("cookie")
    ?.match(/(?:^|;\s*)portal=([\w-]{43})(?:;|$)/)?.[1];
  if (!token) throw new Unauthorized();
  const [s] = await (
    await database()
  )
    .select({
      sessionId: authSessions.id,
      user: identity,
      workspaceId: authSessions.activeWorkspaceId,
      role: workspaceMembers.role,
    })
    .from(authSessions)
    .innerJoin(users, eq(users.id, authSessions.userId))
    .leftJoin(
      workspaceMembers,
      and(
        eq(workspaceMembers.workspaceId, authSessions.activeWorkspaceId),
        eq(workspaceMembers.userId, users.id),
      ),
    )
    .where(
      and(
        eq(authSessions.tokenHash, hashToken(token)),
        gt(authSessions.expiresAt, new Date()),
      ),
    );
  if (!s) throw new Unauthorized();
  return s;
}
export async function studioSession(req: Request) {
  const session = await getCurrentSession(req);
  if (!session.workspaceId || !session.role) throw new Forbidden();
  return {
    ...session,
    workspaceId: session.workspaceId,
    role: session.role,
    userId: session.user.id,
  };
}
export type Session = Awaited<ReturnType<typeof getCurrentSession>>;
export type Studio = Awaited<ReturnType<typeof studioSession>>;
