import { z } from "zod";
import { route, json } from "@/lib/route";
import { studioSession } from "@/domain/auth/session";
import { getWorkspaceInsights } from "@/repositories/insights-repo";

const querySchema = z.strictObject({
  days: z.enum(["7", "30", "90", "all"]).default("30"),
});

export const GET = route(async (req) => {
  const session = await studioSession(req);
  const { days } = querySchema.parse(
    Object.fromEntries(new URL(req.url).searchParams),
  );
  const rangeDays = days === "all" ? null : Number(days);
  return json(await getWorkspaceInsights(session.workspaceId, rangeDays));
});
