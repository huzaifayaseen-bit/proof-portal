import { studioSession } from "@/domain/auth/session";
import { verifyClientReviewToken } from "@/domain/proofing/review-token";
import { addPin, addReply } from "@/repositories/annotation-repo";
import { pin, reply, studioPin, studioReply } from "@/domain/validation/review";
import { body, id, route, json } from "./route";

export const postPin = (client: boolean) =>
  route(async (req, p) => {
    if (client)
      return json(
        await addPin(
          await verifyClientReviewToken(p.token),
          await body(req, pin),
        ),
        201,
      );
    const s = await studioSession(req);
    return json(
      await addPin(
        { ...s, projectId: id(p.projectId) },
        {
          ...(await body(req, studioPin)),
          authorName: s.user.name.slice(0, 80),
        },
      ),
      201,
    );
  });
export const postReply = (client: boolean) =>
  route(async (req, p) => {
    const note = id(p.annotationId);
    if (client)
      return json(
        await addReply(
          await verifyClientReviewToken(p.token),
          note,
          await body(req, reply),
        ),
        201,
      );
    const s = await studioSession(req);
    return json(
      await addReply({ ...s, projectId: id(p.projectId) }, note, {
        ...(await body(req, studioReply)),
        authorName: s.user.name.slice(0, 80),
      }),
      201,
    );
  });
