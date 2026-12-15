import { route, body, json, id } from "@/lib/route";
import { studioSession } from "@/domain/auth/session";
import { issue } from "@/repositories/review-link-repo";
import { link } from "@/domain/validation/review";
export const POST = route(async (req, p) => {
  const s = await studioSession(req);
  return json(
    await issue(
      { ...s, projectId: id(p.projectId) },
      s.userId,
      await body(req, link),
    ),
    201,
  );
});
