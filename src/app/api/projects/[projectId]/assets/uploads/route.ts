import { z } from "zod";
import { studioSession } from "@/domain/auth/session";
import { Conflict, InvalidInput, NotFound } from "@/domain/errors";
import { uploadSession } from "@/domain/validation/asset";
import { parseEnv } from "@/lib/env";
import { uploadResponse } from "@/lib/proof-upload";
import { body, id, json, route } from "@/lib/route";
import { getProject } from "@/repositories/project-repo";
import { appendUpload, beginUpload, completeUpload } from "@/repositories/storage-upload-repo";
import { SUPABASE_OBJECT_BYTES } from "@/adapters/storage";

async function authorize(req: Request, projectId: string | undefined) {
  const { workspaceId, userId } = await studioSession(req);
  if (parseEnv().STORAGE_PROVIDER !== "supabase") throw new NotFound();
  const scope = { workspaceId, projectId: id(projectId) };
  const project = await getProject(scope);
  return { scope, userId, project };
}

export const POST = route(async (req, p) => {
  const { scope, userId } = await authorize(req, p.projectId);
  return json(await beginUpload(scope, userId, await body(req, uploadSession)));
});

export const PATCH = route(async (req, p) => {
  const { scope, userId, project } = await authorize(req, p.projectId);
  if (project.status === "approved" || project.status === "archived") throw new Conflict();
  const query = new URL(req.url).searchParams;
  const offset = query.get("offset");
  if (!offset || !/^\d{1,8}$/.test(offset) || Number(offset) >= SUPABASE_OBJECT_BYTES)
    throw new InvalidInput();
  return json(await appendUpload(scope, userId, id(query.get("id")), Number(offset), req));
});

export const PUT = route(async (req, p) => {
  const { scope, userId } = await authorize(req, p.projectId);
  const { uploadId } = await body(req, z.strictObject({ uploadId: z.uuid() }));
  return uploadResponse(scope, await completeUpload(scope, userId, uploadId));
});
