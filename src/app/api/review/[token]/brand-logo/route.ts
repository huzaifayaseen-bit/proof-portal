import { eq } from "drizzle-orm";
import { database } from "@/db/runtime";
import { subscriptions, workspaces } from "@/db/schema";
import { NotFound } from "@/domain/errors";
import { verifyClientReviewToken } from "@/domain/proofing/review-token";
import { route } from "@/lib/route";
import { readWorkspaceLogo } from "@/repositories/workspace-repo";

export const GET = route(async (req, p) => {
  const s = await verifyClientReviewToken(p.token, {
    req,
    allowLockedPassphrase: true,
  });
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
      "Referrer-Policy": "no-referrer",
    },
  });
});
