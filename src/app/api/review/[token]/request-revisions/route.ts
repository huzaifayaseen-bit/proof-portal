import { notifyProject } from "@/domain/notifications/notification-service";
import { dispatchWorkspaceWebhook } from "@/domain/notifications/webhook-service";
import { route, json, body } from "@/lib/route";
import { verifyClientReviewToken } from "@/domain/proofing/review-token";
import {
  requestRevisions,
  revisionInput,
} from "@/domain/proofing/revision-service";
import { checkRateLimit, requestClientIp } from "@/lib/rate-limit";
export const POST = route(async (req, p) => {
  const s = await verifyClientReviewToken(p.token, { req });
  checkRateLimit(
    `guest-action:${s.linkId}:${requestClientIp(req)}`,
    60,
    5 * 60 * 1000,
  );
  const result = await requestRevisions(s, await body(req, revisionInput));
  notifyProject(s, {
    type: "revision_requested",
    counter: result.revisionsUsed + " / " + result.revisionLimit,
    summary: result.round.summaryNote ?? "",
  });
  dispatchWorkspaceWebhook(
    s,
    "revision.requested",
    `${result.round.submittedByName} requested revision round ${result.revisionsUsed} of ${result.revisionLimit}`,
  );
  return json(result);
});
