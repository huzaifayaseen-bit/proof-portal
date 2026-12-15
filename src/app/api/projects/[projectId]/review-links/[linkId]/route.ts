import { route, body, json, id } from "@/lib/route";
import { studioSession } from "@/domain/auth/session";
import { updateLink } from "@/repositories/review-link-repo";
import { change } from "@/domain/validation/review";
export const PATCH = route(async (req, p) =>
  json(
    await updateLink(
      { ...(await studioSession(req)), projectId: id(p.projectId) },
      id(p.linkId),
      await body(req, change),
    ),
  ),
);
