import { z } from "zod";
import { isSafeWebhookUrl } from "./url";

export const WEBHOOK_EVENTS = [
  "review.opened",
  "feedback.submitted",
  "revision.requested",
  "project.approved",
] as const;

export type WebhookEventType = (typeof WEBHOOK_EVENTS)[number];

export const webhookUpsertSchema = z
  .strictObject({
    provider: z.enum(["slack", "discord"]),
    webhookUrl: z.string().trim().max(2000).optional(),
    events: z.array(z.enum(WEBHOOK_EVENTS)).max(4),
    enabled: z.boolean().default(true),
  })
  .superRefine((v, ctx) => {
    if (v.webhookUrl !== undefined && v.webhookUrl !== "") {
      if (!isSafeWebhookUrl(v.webhookUrl, v.provider)) {
        ctx.addIssue({
          code: "custom",
          path: ["webhookUrl"],
          message:
            v.provider === "slack"
              ? "Enter a valid https://hooks.slack.com/services/... webhook URL."
              : "Enter a valid https://discord.com/api/webhooks/... URL.",
        });
      }
    }
  });
