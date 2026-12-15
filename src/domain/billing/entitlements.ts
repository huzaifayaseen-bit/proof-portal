import type { subscriptions } from "@/db/schema";
import { AppError } from "@/domain/errors";

// data-model.md §2. null means unlimited. Count originals across all versions.
const GB = 1024 ** 3;
export const plans = {
  trial: {
    seats: 1,
    projects: 2,
    storageBytes: 2 * GB,
    customWatermark: false,
    monthly: 0,
    annual: 0,
  },
  solo: {
    seats: 1,
    projects: 5,
    storageBytes: 15 * GB,
    customWatermark: false,
    monthly: 19,
    annual: 180,
  },
  studio: {
    seats: 5,
    projects: null,
    storageBytes: 150 * GB,
    customWatermark: true,
    monthly: 49,
    annual: 468,
  },
} as const;
export type Tier = keyof typeof plans;
type Lifecycle = Pick<
  typeof subscriptions.$inferSelect,
  "status" | "graceEndsAt" | "currentPeriodEnd" | "cancelAtPeriodEnd"
>;
export function writable(s: Lifecycle, now = Date.now()) {
  if (
    s.status === "canceled" ||
    (s.cancelAtPeriodEnd && (s.currentPeriodEnd?.getTime() ?? 0) <= now)
  )
    return false;
  if (s.status === "trialing")
    return (s.currentPeriodEnd?.getTime() ?? 0) > now;
  if (s.status === "past_due") return (s.graceEndsAt?.getTime() ?? 0) > now;
  return s.status === "active";
}
export function assertWorkspaceWriteActive(s: Lifecycle, now = Date.now()) {
  if (!writable(s, now))
    throw new AppError(403, "BILLING_LOCKED", "Update billing to resume work.");
}
function limit(message: string, status: 403 | 413 = 403): never {
  throw new AppError(status, "PLAN_LIMIT", message);
}
export function assertCanInviteSeat(tier: Tier, seats: number) {
  if (seats >= plans[tier].seats)
    limit("All team seats are in use. Pending invitations reserve seats.");
}
export function assertCanCreateProject(tier: Tier, active: number) {
  const cap = plans[tier].projects;
  if (cap !== null && active >= cap)
    limit("Active project limit reached. Archive a project or upgrade.");
}
export function assertWithinStorageQuota(
  tier: Tier,
  bytes: number,
  added: number,
) {
  if (bytes + added > plans[tier].storageBytes)
    limit("This upload exceeds your storage limit.", 413);
}
export function assertWatermark(tier: Tier, studio: string, text?: string) {
  if (text && !plans[tier].customWatermark && text !== studio.slice(0, 60))
    limit("Custom watermark text requires Studio.");
}
