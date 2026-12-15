import { notifyProject } from "@/domain/notifications/notification-service";
import { parseEnv } from "@/lib/env";
import { route, json, body } from "@/lib/route";
import { verifyClientReviewToken } from "@/domain/proofing/review-token";
import { approve, approvalInput } from "@/domain/proofing/approval-service";
export const POST = route(async (req, p) => {
  const s = await verifyClientReviewToken(p.token);
  const result = await approve(s, await body(req, approvalInput));
  notifyProject(s, {
    type: "project_approved",
    versions: result.versions.map((r) => "v" + r.number).join(", "),
    at: result.approvedAt,
    by: result.approvedByName,
    url: new URL("/review/" + p.token, parseEnv().APP_URL).href,
  });
  return json(result);
});
