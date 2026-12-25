import { studioSession } from "@/domain/auth/session";
import { webhookUpsertSchema } from "@/domain/validation/webhook";
import {
  deleteWorkspaceWebhook,
  getWorkspaceWebhook,
  saveWorkspaceWebhook,
} from "@/domain/notifications/webhook-service";
import { body, json, route } from "@/lib/route";

export const GET = route(async (req) => {
  const s = await studioSession(req);
  return json({
    role: s.role,
    webhook: await getWorkspaceWebhook(s.workspaceId),
  });
});

export const PUT = route(async (req) => {
  const s = await studioSession(req);
  return json({
    webhook: await saveWorkspaceWebhook(s, await body(req, webhookUpsertSchema)),
  });
});

export const DELETE = route(async (req) => {
  const s = await studioSession(req);
  await deleteWorkspaceWebhook(s);
  return json({ ok: true });
});
