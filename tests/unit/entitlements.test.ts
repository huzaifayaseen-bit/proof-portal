import { expect, test } from "vitest";
import {
  plans,
  assertWithinStorageQuota,
  assertCanInviteSeat,
  assertCanCreateProject,
  assertWorkspaceWriteActive,
  assertWatermark,
  assertWhiteLabel,
  assertInternalNotes,
  assertPassphraseLinks,
} from "@/domain/billing/entitlements";

test("inclusive storage, seat and project limits and branding across free, trial, solo, studio", () => {
  expect(plans.solo.monthly).toBe(19);
  expect(plans.solo.annual).toBe(180);
  expect(plans.studio.monthly).toBe(49);
  expect(plans.studio.annual).toBe(468);
  expect(plans.free.monthly).toBe(0);
  expect(plans.free.annual).toBe(0);

  for (const tier of ["free", "trial", "solo", "studio"] as const) {
    const p = plans[tier];
    assertWithinStorageQuota(tier, p.storageBytes - 1, 1);
    expect(() => assertWithinStorageQuota(tier, p.storageBytes, 1)).toThrow();
    expect(() => assertCanInviteSeat(tier, p.seats)).toThrow();
    if (p.projects)
      expect(() => assertCanCreateProject(tier, p.projects!)).toThrow();
    else assertCanCreateProject(tier, 1000);
  }

  assertWatermark("free", "Design", "Design");
  assertWatermark("solo", "Design", "Design");
  expect(() => assertWatermark("free", "Design", "Custom")).toThrow();
  expect(() => assertWatermark("trial", "Design", "Custom")).toThrow();
  assertWatermark("studio", "Design", "Custom");

  expect(() => assertWhiteLabel("free")).toThrow();
  expect(() => assertWhiteLabel("solo")).toThrow();
  assertWhiteLabel("studio");

  expect(() => assertInternalNotes("free")).toThrow();
  expect(() => assertInternalNotes("solo")).toThrow();
  assertInternalNotes("trial");
  assertInternalNotes("studio");

  expect(() => assertPassphraseLinks("free")).toThrow();
  expect(() => assertPassphraseLinks("solo")).toThrow();
  assertPassphraseLinks("trial");
  assertPassphraseLinks("studio");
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
