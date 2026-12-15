import { route, body, json, id } from "@/lib/route";
import { studioSession } from "@/domain/auth/session";
import { resolveNote } from "@/repositories/annotation-repo";
import { resolution } from "@/domain/validation/review";
export const PATCH = route(async (req, p) =>
  json(
    await resolveNote(
      { ...(await studioSession(req)), projectId: id(p.projectId) },
      id(p.annotationId),
      (await body(req, resolution)).status,
    ),
  ),
);
