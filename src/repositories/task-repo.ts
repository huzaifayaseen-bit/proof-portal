import { asc, desc, eq, inArray } from "drizzle-orm";
import { database } from "@/db/runtime";
import {
  annotations,
  assets,
  assetVersions,
  projects,
  users,
  workspaceMembers,
} from "@/db/schema";
import type { Studio } from "@/domain/auth/session";

export async function listWorkspaceTasks(s: Studio) {
  const db = await database();
  const [rows, members, projectRows] = await Promise.all([
    db
      .select({
        id: annotations.id,
        projectId: annotations.projectId,
        projectTitle: projects.title,
        clientName: projects.clientName,
        projectStatus: projects.status,
        projectDueDate: projects.dueDate,
        assetId: assets.id,
        assetTitle: assets.title,
        mediaType: assets.mediaType,
        assetVersionId: annotations.assetVersionId,
        versionNumber: assetVersions.versionNumber,
        fileName: assetVersions.originalFileName,
        pinNumber: annotations.pinNumber,
        body: annotations.body,
        status: annotations.status,
        visibility: annotations.visibility,
        authorName: annotations.authorName,
        authorType: annotations.authorType,
        assigneeUserId: annotations.assigneeUserId,
        dueDate: annotations.dueDate,
        pageNumber: annotations.pageNumber,
        viewport: annotations.viewport,
        createdAt: annotations.createdAt,
        updatedAt: annotations.updatedAt,
      })
      .from(annotations)
      .innerJoin(projects, eq(annotations.projectId, projects.id))
      .innerJoin(
        assetVersions,
        eq(annotations.assetVersionId, assetVersions.id),
      )
      .innerJoin(assets, eq(assetVersions.assetId, assets.id))
      .where(eq(annotations.workspaceId, s.workspaceId))
      .orderBy(desc(annotations.createdAt)),
    db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        role: workspaceMembers.role,
      })
      .from(workspaceMembers)
      .innerJoin(users, eq(workspaceMembers.userId, users.id))
      .where(eq(workspaceMembers.workspaceId, s.workspaceId))
      .orderBy(asc(users.name)),
    db
      .select({
        id: projects.id,
        title: projects.title,
        clientName: projects.clientName,
        status: projects.status,
      })
      .from(projects)
      .where(eq(projects.workspaceId, s.workspaceId))
      .orderBy(desc(projects.updatedAt)),
  ]);

  const memberIds = Array.from(
    new Set(
      rows
        .map((r) => r.assigneeUserId)
        .filter((id): id is string => Boolean(id)),
    ),
  );
  const assigneeRows = memberIds.length
    ? await db
        .select({ id: users.id, name: users.name })
        .from(users)
        .where(inArray(users.id, memberIds))
    : [];
  const assigneeNames = new Map(assigneeRows.map((u) => [u.id, u.name]));

  return {
    currentUserId: s.userId,
    tasks: rows.map((row) => ({
      ...row,
      assigneeName: row.assigneeUserId
        ? (assigneeNames.get(row.assigneeUserId) ?? null)
        : null,
    })),
    members,
    projects: projectRows,
  };
}
