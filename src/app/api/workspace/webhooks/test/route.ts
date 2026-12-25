import { studioSession } from "@/domain/auth/session";
import { sendTestWorkspaceWebhook } from "@/domain/notifications/webhook-service";
import { json, route } from "@/lib/route";

export const POST = route(async (req) => {
  const s = await studioSession(req);
  return json(await sendTestWorkspaceWebhook(s));
});
