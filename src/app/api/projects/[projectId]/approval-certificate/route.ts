import { route, id } from "@/lib/route";
import { studioSession } from "@/domain/auth/session";
import { buildApprovalCertificatePdf } from "@/domain/proofing/approval-service";

export const GET = route(async (req, p) => {
  const session = await studioSession(req);
  const { pdf, fileName } = await buildApprovalCertificatePdf({
    workspaceId: session.workspaceId,
    projectId: id(p.projectId),
  });
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
});
