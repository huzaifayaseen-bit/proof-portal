import { expect, test } from "vitest";
import {
  deriveProjectWorkflowState,
  isDeliveryUnlocked,
} from "@/domain/proofing/project-workflow";

test("deriveProjectWorkflowState maps lifecycle states consistently", () => {
  const base = {
    status: "draft",
    assetCount: 0,
    hasActiveLink: false,
    clientOpenedLink: false,
    openFeedbackCount: 0,
    revisionsUsed: 0,
    revisionLimit: 2,
    releaseMode: "auto" as const,
    releasedAt: null,
    paymentRequired: false,
    paymentStatus: "not_required" as const,
    downloadsLocked: false,
  };

  expect(deriveProjectWorkflowState(base).label).toBe("Upload Drafts");
  expect(
    deriveProjectWorkflowState({ ...base, assetCount: 6, status: "in_review" })
      .label,
  ).toBe("Share Review Link");
  expect(
    deriveProjectWorkflowState({
      ...base,
      assetCount: 6,
      status: "in_review",
      hasActiveLink: true,
      clientOpenedLink: true,
    }).label,
  ).toBe("Awaiting Client");
  expect(
    deriveProjectWorkflowState({
      ...base,
      assetCount: 6,
      status: "changes_requested",
      hasActiveLink: true,
      openFeedbackCount: 2,
    }).label,
  ).toBe("Review Feedback");
  expect(
    deriveProjectWorkflowState({
      ...base,
      assetCount: 6,
      status: "in_review",
      hasActiveLink: true,
      openFeedbackCount: 1,
    }).label,
  ).toBe("Review Feedback");
  expect(
    deriveProjectWorkflowState({
      ...base,
      assetCount: 6,
      status: "revision_limit_reached",
      revisionsUsed: 2,
    }).label,
  ).toBe("Manage Revisions");
  expect(
    deriveProjectWorkflowState({
      ...base,
      assetCount: 6,
      status: "approved",
      paymentRequired: true,
      paymentStatus: "pending",
      releaseMode: "manual",
    }).label,
  ).toBe("Record Payment");
  expect(
    deriveProjectWorkflowState({
      ...base,
      assetCount: 6,
      status: "approved",
      paymentRequired: true,
      paymentStatus: "paid",
      releaseMode: "manual",
    }).label,
  ).toBe("Release Files");
  expect(
    deriveProjectWorkflowState({
      ...base,
      assetCount: 6,
      status: "approved",
      releaseMode: "manual",
      releasedAt: new Date().toISOString(),
    }).label,
  ).toBe("View Delivery");
});

test("isDeliveryUnlocked enforces approval, lock, payment, and release mode", () => {
  expect(
    isDeliveryUnlocked({
      status: "in_review",
      downloadsLocked: false,
      releaseMode: "auto",
      releasedAt: null,
      paymentRequired: false,
      paymentStatus: "not_required",
    }),
  ).toBe(false);

  expect(
    isDeliveryUnlocked({
      status: "approved",
      downloadsLocked: false,
      releaseMode: "auto",
      releasedAt: null,
      paymentRequired: false,
      paymentStatus: "not_required",
    }),
  ).toBe(true);

  expect(
    isDeliveryUnlocked({
      status: "approved",
      downloadsLocked: false,
      releaseMode: "manual",
      releasedAt: null,
      paymentRequired: false,
      paymentStatus: "not_required",
    }),
  ).toBe(false);

  expect(
    isDeliveryUnlocked({
      status: "approved",
      downloadsLocked: false,
      releaseMode: "manual",
      releasedAt: new Date().toISOString(),
      paymentRequired: true,
      paymentStatus: "pending",
    }),
  ).toBe(false);

  expect(
    isDeliveryUnlocked({
      status: "approved",
      downloadsLocked: false,
      releaseMode: "manual",
      releasedAt: new Date().toISOString(),
      paymentRequired: true,
      paymentStatus: "paid",
    }),
  ).toBe(true);
});
