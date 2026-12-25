import { body, json, route } from "@/lib/route";
import { unlockInput } from "@/domain/validation/review";
import { unlockReviewLink } from "@/domain/proofing/review-token";

export const POST = route(async (req, p) => {
  const input = await body(req, unlockInput);
  const { cookieHeader, unlocked } = await unlockReviewLink(
    p.token,
    input.passphrase,
    req,
  );
  const response = json({ unlocked });
  if (cookieHeader) {
    response.headers.set("set-cookie", cookieHeader);
  }
  return response;
});
