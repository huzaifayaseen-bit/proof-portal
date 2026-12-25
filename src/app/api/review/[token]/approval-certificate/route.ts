import { route } from "@/lib/route";
import { verifyClientReviewToken } from "@/domain/proofing/review-token";
import { buildApprovalCertificatePdf } from "@/domain/proofing/approval-service";

export const GET = route(async (req, p) => {
  const s = await verifyClientReviewToken(p.token, { req });
  const { pdf, fileName } = await buildApprovalCertificatePdf(s);
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    },
  });
});
