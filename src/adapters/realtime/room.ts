import { createHmac } from "node:crypto";
import { liveState } from "@/domain/validation/live";
import { verifyClientReviewToken } from "@/domain/proofing/review-token";
import { studioSession } from "@/domain/auth/session";
import { versionFor } from "@/repositories/asset-repo";
import { getProject } from "@/repositories/project-repo";
import { body, id, route } from "@/lib/route";
import { InvalidInput, Forbidden } from "@/domain/errors";
import { checkRateLimit, requestClientIp } from "@/lib/rate-limit";
import { parseEnv } from "@/lib/env";
import { bus } from "./index";
import { stream } from "./stream";

export function roomRoute(guest: boolean, write = false) {
  return route(async (req, params) => {
    const query = new URL(req.url).searchParams;
    const ip = requestClientIp(req);
    checkRateLimit(
      "room:" + ip + ":" + write,
      write ? 300 : 60,
      write ? 1000 : 60000,
    );
    const authenticate = async () =>
      guest
        ? verifyClientReviewToken(params.token, { req })
        : { ...(await studioSession(req)), projectId: id(params.projectId) };
    const s = await authenticate();
    const principal = "linkId" in s ? s.linkId : s.sessionId;
    const version =
      write || query.has("version") ? id(query.get("version")) : null;
    const tab = version ? id(query.get("tab")) : "";
    const identify = (kind: string, nonce: string) =>
      createHmac("sha256", parseEnv().TOKEN_SIGNING_SECRET)
        .update([kind, principal, version, nonce].join("/"))
        .digest("hex")
        .slice(0, 24);
    const peer = identify("peer", tab);
    const browser = query.has("browser") ? id(query.get("browser")) : tab;
    const participant = identify(
      "participant",
      "userId" in s ? s.userId : browser,
    );
    const defaultName =
      "userId" in s
        ? s.user.name.slice(0, 80)
        : "Guest " + participant.slice(0, 4);
    if (write) {
      checkRateLimit("live:" + peer, 16, 1000);
      checkRateLimit("sender:" + principal + ":" + ip, 100, 1000);
      if (Number(req.headers.get("content-length") ?? Infinity) > 24576)
        throw new InvalidInput();
      const { tab: submitted, name, ...state } = await body(req, liveState);
      if (!version || tab !== submitted) throw new InvalidInput();
      const v = await versionFor(s.workspaceId, version, s.projectId);
      if (
        state.view.page > (v.pageCount ?? 1) ||
        state.view.time > (v.durationMs ?? 0) ||
        (state.view.playing && !v.durationMs)
      )
        throw new InvalidInput();
      if (state.preview || state.typing) {
        const project = await getProject(s);
        if (project.status === "approved" || project.status === "archived")
          throw new Forbidden();
      }
      bus.publish(s, {
        type: "live",
        data: {
          ...state,
          projectId: s.projectId,
          version,
          id: peer,
          participant,
          studio: "userId" in s,
          name: guest && name ? name : defaultName,
        },
      });
      return new Response(null, { status: 204 });
    }
    if (version) await versionFor(s.workspaceId, version, s.projectId);
    else await getProject(s);
    return stream(
      req,
      s,
      async () => {
        const current = await authenticate();
        return (
          current.workspaceId === s.workspaceId &&
          ("linkId" in current ? current.linkId : current.sessionId) ===
            principal
        );
      },
      "linkId" in s ? s : undefined,
      (event) => {
        if (event.type === "live")
          return (
            event.data.version === version &&
            event.data.participant !== participant
          );
        return (
          !guest ||
          !("visibility" in event.data && event.data.visibility === "internal")
        );
      },
      version ? { name: defaultName } : undefined,
    );
  });
}
