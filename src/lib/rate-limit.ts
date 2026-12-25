import { AppError } from "@/domain/errors";

type Bucket = { count: number; resetAt: number };

const state = globalThis as typeof globalThis & {
  ppRateLimits?: Map<string, Bucket>;
};
const buckets = (state.ppRateLimits ??= new Map<string, Bucket>());

function pruneExpired(now: number) {
  if (buckets.size <= 5000) return;
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

export function assertRateLimit(
  key: string,
  maxAttempts: number,
  windowMs: number,
  now = Date.now(),
) {
  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    return;
  }
  if (existing.count >= maxAttempts) {
    const retrySeconds = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
    throw new AppError(
      429,
      "RATE_LIMITED",
      `Too many attempts. Try again in ${retrySeconds} seconds.`,
    );
  }
}

export function recordRateLimitHit(
  key: string,
  windowMs: number,
  now = Date.now(),
) {
  pruneExpired(now);
  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }
  existing.count += 1;
}

export function checkRateLimit(
  key: string,
  maxAttempts: number,
  windowMs: number,
  now = Date.now(),
) {
  assertRateLimit(key, maxAttempts, windowMs, now);
  recordRateLimitHit(key, windowMs, now);
}

export function clearRateLimit(key: string) {
  buckets.delete(key);
}

export function requestClientIp(req: Request) {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "local"
  );
}
