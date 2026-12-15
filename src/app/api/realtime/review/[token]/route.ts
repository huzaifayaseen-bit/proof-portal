import { route } from "@/lib/route";
import { verifyClientReviewToken } from "@/domain/proofing/review-token";
import { stream } from "@/adapters/realtime/stream";
export const GET = route(async (req, p) => {
  const s = await verifyClientReviewToken(p.token);
  return stream(
    req,
    s,
    async () => (await verifyClientReviewToken(p.token)).linkId === s.linkId,
    s,
  );
});
