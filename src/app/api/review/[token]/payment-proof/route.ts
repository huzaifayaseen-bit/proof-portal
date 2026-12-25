import { bus } from "@/adapters/realtime";
import { Conflict } from "@/domain/errors";
import { verifyClientReviewToken } from "@/domain/proofing/review-token";
import { awaitingProof, saveProof, screenshot } from "@/domain/proofing/payment-proof";
import { checkRateLimit } from "@/lib/rate-limit";
import { json, route } from "@/lib/route";
import { reviewTransaction } from "@/repositories/revision-repo";
import { getProject } from "@/repositories/project-repo";

export const POST = route(async (req, p) => {
  const s = await verifyClientReviewToken(p.token, { req });
  checkRateLimit("payment-proof:" + s.projectId, 8, 5 * 60 * 1000);
  if (!awaitingProof(await getProject(s))) throw new Conflict();
  const bytes = await screenshot(req);
  await reviewTransaction(s, async (_, project) => {
    if (!awaitingProof(project)) throw new Conflict();
    await saveProof(s, bytes);
  });
  bus.publish(s, { type: "project.updated", data: { projectId: s.projectId } });
  return json({ submitted: true }, 201);
});
