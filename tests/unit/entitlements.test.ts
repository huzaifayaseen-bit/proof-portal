import { expect, test } from "vitest";
import {
  plans,
  assertWithinStorageQuota,
  assertCanInviteSeat,
  assertCanCreateProject,
  assertWorkspaceWriteActive,
  assertWatermark,
} from "@/domain/billing/entitlements";
test("inclusive storage, seat and project limits and branding", () => {
  for (const tier of ["trial", "solo", "studio"] as const) {
    const p = plans[tier];
    assertWithinStorageQuota(tier, p.storageBytes - 1, 1);
    expect(() => assertWithinStorageQuota(tier, p.storageBytes, 1)).toThrow();
    expect(() => assertCanInviteSeat(tier, p.seats)).toThrow();
    if (p.projects)
      expect(() => assertCanCreateProject(tier, p.projects!)).toThrow();
    else assertCanCreateProject(tier, 1000);
  }
  assertWatermark("solo", "Design", "Design");
  expect(() => assertWatermark("trial", "Design", "Custom")).toThrow();
  assertWatermark("studio", "Design", "Custom");
});
test("grace, trial and scheduled cancellation boundaries", () => {
  const base = {
    currentPeriodEnd: new Date(10),
    graceEndsAt: new Date(10),
    cancelAtPeriodEnd: false,
  };
  for (const status of ["trialing", "past_due"] as const) {
    assertWorkspaceWriteActive({ ...base, status }, 9);
    expect(() => assertWorkspaceWriteActive({ ...base, status }, 10)).toThrow();
  }
  assertWorkspaceWriteActive({ ...base, status: "active" }, 11);
  expect(() =>
    assertWorkspaceWriteActive(
      { ...base, status: "active", cancelAtPeriodEnd: true },
      10,
    ),
  ).toThrow();
  expect(() =>
    assertWorkspaceWriteActive({ ...base, status: "canceled" }, 1),
  ).toThrow();
});
