import { studioSession } from "@/domain/auth/session";
import { verifyClientReviewToken } from "@/domain/proofing/review-token";
import { addPin, addReply } from "@/repositories/annotation-repo";
import { pin, reply, studioPin, studioReply } from "@/domain/validation/review";
import { body, id, route, json } from "./route";
import { notifyProject } from "@/domain/notifications/notification-service";
async function author(
  req: Request,
  p: Record<string, string>,
  client: boolean,
) {
  if (client) return verifyClientReviewToken(p.token);
  const session = await studioSession(req);
  return {
    workspaceId: session.workspaceId,
    projectId: id(p.projectId),
    userId: session.userId,
    authorName: session.user.name.slice(0, 80),
  };
}
export const postPin = (client: boolean) =>
  route(async (req, p) => {
    const s = await author(req, p, client);
    const result = await addPin(
      s,
      "authorName" in s
        ? { ...(await body(req, studioPin)), authorName: s.authorName }
        : await body(req, pin),
    );
    notifyProject(s, {
      type: "comment_added",
      annotationId: result.id,
      author: result.authorName,
      body: result.body,
      studio: !client,
    });
    return json(result, 201);
  });
export const postReply = (client: boolean) =>
  route(async (req, p) => {
    const s = await author(req, p, client);
    const result = await addReply(
      s,
      id(p.annotationId),
      "authorName" in s
        ? { ...(await body(req, studioReply)), authorName: s.authorName }
        : await body(req, reply),
    );
    notifyProject(s, {
      type: "comment_added",
      annotationId: result.annotationId,
      author: result.authorName,
      body: result.body,
      studio: !client,
    });
    return json(result, 201);
  });
