import { test, expect } from "vitest";
import { nextRound } from "@/domain/proofing/revision-service";
test("only a live review with remaining allowance can consume a round", () => {
  expect(nextRound("in_review", 0, 2)).toEqual({
    status: "changes_requested",
    revisionsUsed: 1,
  });
  expect(nextRound("in_review", 1, 2).status).toBe("revision_limit_reached");
  expect(() => nextRound("in_review", 2, 2)).toThrow();
  for (const status of [
    "approved",
    "archived",
    "draft",
    "revision_limit_reached",
    "changes_requested",
  ])
    expect(() => nextRound(status, 0, 3)).toThrow();
});
