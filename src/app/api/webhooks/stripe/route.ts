import { route, json } from "@/lib/route";
import { processWebhook } from "@/domain/billing/webhook-service";
export const POST = route(async (req) =>
  json(
    await processWebhook(
      await req.text(),
      req.headers.get("stripe-signature") ?? "",
    ),
  ),
);
