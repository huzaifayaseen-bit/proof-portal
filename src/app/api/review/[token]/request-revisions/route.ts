import { notifyProject } from "@/domain/notifications/notification-service";
import { route, json, body } from "@/lib/route";
import { verifyClientReviewToken } from "@/domain/proofing/review-token";
import {
  requestRevisions,
  revisionInput,
} from "@/domain/proofing/revision-service";
export const POST = route(async (req, p) => {
  const s = await verifyClientReviewToken(p.token);
  const result = await requestRevisions(s, await body(req, revisionInput));
  notifyProject(s, {
    type: "revision_requested",
    counter: result.revisionsUsed + " / " + result.revisionLimit,
    summary: result.round.summaryNote ?? "",
  });
  return json(result);
});
