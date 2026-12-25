import { timingSafeEqual } from "node:crypto";
import { parseEnv } from "@/lib/env";
import { AppError, Unauthorized } from "@/domain/errors";
import { json, route } from "@/lib/route";
import { dispatchDueReminders } from "@/domain/notifications/reminder-service";
import { cleanExpiredUploads } from "@/repositories/storage-upload-repo";
import {
  assertRateLimit,
  clearRateLimit,
  recordRateLimitHit,
  requestClientIp,
} from "@/lib/rate-limit";

export const POST = route(async (req) => {
  const rateKey = `cron-reminders:${requestClientIp(req)}`;
  assertRateLimit(rateKey, 10, 15 * 60 * 1000);
  const expected = parseEnv().CRON_SECRET;
  if (!expected) {
    throw new AppError(403, "CRON_DISABLED", "Cron reminders are not configured.");
  }
  const auth = req.headers.get("authorization");
  const headerSecret = auth?.startsWith("Bearer ")
    ? auth.slice(7).trim()
    : (req.headers.get("x-cron-secret")?.trim() ?? "");
  if (
    headerSecret.length !== expected.length ||
    !timingSafeEqual(Buffer.from(headerSecret), Buffer.from(expected))
  ) {
    recordRateLimitHit(rateKey, 15 * 60 * 1000);
    throw new Unauthorized();
  }
  clearRateLimit(rateKey);
  const reminders = await dispatchDueReminders();
  if (parseEnv().STORAGE_PROVIDER === "supabase") await cleanExpiredUploads();
  return json(reminders);
});
