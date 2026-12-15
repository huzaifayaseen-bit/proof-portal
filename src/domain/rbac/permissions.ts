import { AppError } from "@/domain/errors";
export type Role = "owner" | "admin" | "member";
const permissions = {
  owner: [
    "manageTeam",
    "changeRoles",
    "billing",
    "deleteWorkspace",
    "editWorkspace",
    "manageProjects",
    "proof",
  ],
  admin: ["manageTeam", "editWorkspace", "manageProjects", "proof"],
  member: ["proof"],
} as const;
export function requireWorkspaceRole(
  role: Role,
  action: (typeof permissions.owner)[number],
) {
  if (!permissions[role].some((p) => p === action))
    throw new AppError(
      403,
      "ROLE_REQUIRED",
      "Ask your workspace owner for permission.",
    );
}
