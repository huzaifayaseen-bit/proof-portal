import { expect, test } from "vitest";
import { requireWorkspaceRole } from "@/domain/rbac/permissions";
test("administrators can invite but only owners change roles", () => {
  expect(() => requireWorkspaceRole("member", "manageTeam")).toThrow();
  expect(() => requireWorkspaceRole("admin", "changeRoles")).toThrow();
  expect(() => requireWorkspaceRole("admin", "manageTeam")).not.toThrow();
  expect(() => requireWorkspaceRole("owner", "changeRoles")).not.toThrow();
});
