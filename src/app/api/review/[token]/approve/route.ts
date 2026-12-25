import { createHash } from "node:crypto";
import { notifyProject } from "@/domain/notifications/notification-service";
import { dispatchWorkspaceWebhook } from "@/domain/notifications/webhook-service";
import { parseEnv } from "@/lib/env";
import { route, json, body } from "@/lib/route";
import { verifyClientReviewToken } from "@/domain/proofing/review-token";
import { approve, approvalInput } from "@/domain/proofing/approval-service";
import { checkRateLimit, requestClientIp } from "@/lib/rate-limit";

const sha = (value: string | null) =>
  value ? createHash("sha256").update(value).digest("hex") : null;

export const POST = route(async (req, p) => {
  const s = await verifyClientReviewToken(p.token, { req });
  checkRateLimit(
    `guest-action:${s.linkId}:${requestClientIp(req)}`,
    60,
    5 * 60 * 1000,
  );
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip");
  const ua = req.headers.get("user-agent");
  const result = await approve(s, await body(req, approvalInput), {
    ipHash: sha(ip),
    uaHash: sha(ua),
  });
  notifyProject(s, {
    type: "project_approved",
    versions: result.versions.map((r) => "v" + r.number).join(", "),
    at: result.approvedAt,
    by: result.approvedByName,
    url: new URL("/review/" + p.token, parseEnv().APP_URL).href,
  });
  dispatchWorkspaceWebhook(
    s,
    "project.approved",
    `${result.approvedByName} approved ${result.versions.length} deliverable(s)`,
  );
  return json(result);
});
