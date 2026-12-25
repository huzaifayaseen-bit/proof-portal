import { eq } from "drizzle-orm";
import { database } from "@/db/runtime";
import { subscriptions, workspaces } from "@/db/schema";
import { studioSession } from "@/domain/auth/session";
import { AppError, NotFound } from "@/domain/errors";
import { json, route } from "@/lib/route";
import {
  readWorkspaceLogo,
  removeWorkspaceLogo,
  saveWorkspaceLogo,
} from "@/repositories/workspace-repo";

export const GET = route(async (req) => {
  const s = await studioSession(req);
  const db = await database();
  const [ws] = await db
    .select({ brandLogoId: workspaces.brandLogoId })
    .from(workspaces)
    .where(eq(workspaces.id, s.workspaceId));
  const [sub] = await db
    .select({ planTier: subscriptions.planTier })
    .from(subscriptions)
    .where(eq(subscriptions.workspaceId, s.workspaceId));
  if (!ws?.brandLogoId || sub?.planTier !== "studio") throw new NotFound();
  const bytes = await readWorkspaceLogo(s.workspaceId, ws.brandLogoId);
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
});

export const POST = route(async (req) => {
  const s = await studioSession(req);
  const form = await req.formData();
  const file = form.get("logo");
  if (!(file instanceof File)) {
    throw new AppError(400, "LOGO", "Select a logo file.");
  }
  return json(await saveWorkspaceLogo(s, file));
});

export const DELETE = route(async (req) => {
  const s = await studioSession(req);
  await removeWorkspaceLogo(s);
  return json({ ok: true });
});
