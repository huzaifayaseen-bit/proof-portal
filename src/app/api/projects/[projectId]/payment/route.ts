import { route, body, json, id } from "@/lib/route";
import { bus } from "@/adapters/realtime";
import { storage } from "@/adapters/storage/provider";
import { database } from "@/db/runtime";
import { Conflict } from "@/domain/errors";
import { awaitingProof, proofLocation, requireProof } from "@/domain/proofing/payment-proof";
import { getProject } from "@/repositories/project-repo";
import { lockProject } from "@/repositories/revision-repo";
import { studioSession } from "@/domain/auth/session";
import { requireWorkspaceRole } from "@/domain/rbac/permissions";
import { paymentRecord } from "@/domain/validation/workspace";
import { recordExternalPayment } from "@/domain/proofing/approval-service";

export const POST = route(async (req, p) => {
  const session = await studioSession(req);
  requireWorkspaceRole(session.role, "manageProjects");
  const input = await body(req, paymentRecord);
  return json(
    await recordExternalPayment(
      { workspaceId: session.workspaceId, projectId: id(p.projectId) },
      session.userId,
      input.note,
      input.proofDigest,
    ),
  );
});

export const GET = route(async (req, p) => {
  const session = await studioSession(req);
  requireWorkspaceRole(session.role, "manageProjects");
  const scope = { workspaceId: session.workspaceId, projectId: id(p.projectId) };
  if (!awaitingProof(await getProject(scope))) throw new Conflict();
  const digest = new URL(req.url).searchParams.get("proof") ?? undefined;
  return new Response(new Uint8Array(await requireProof(scope, digest)), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    },
  });
});

export const DELETE = route(async (req, p) => {
  const session = await studioSession(req);
  requireWorkspaceRole(session.role, "manageProjects");
  const scope = { workspaceId: session.workspaceId, projectId: id(p.projectId) };
  const input = await body(req, paymentRecord);
  await (await database()).transaction(async (tx) => {
    if (!awaitingProof(await lockProject(tx, scope))) throw new Conflict();
    await requireProof(scope, input.proofDigest);
    await storage().delete(proofLocation(scope));
  });
  bus.publish(scope, { type: "project.updated", data: { projectId: scope.projectId } });
  return json({ removed: true });
});
