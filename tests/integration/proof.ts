import { studio, request, ctx } from "./fixture";
import { POST as upload } from "@/app/api/projects/[projectId]/assets/route";
import { POST as issue } from "@/app/api/projects/[projectId]/review-links/route";
import { PATCH } from "@/app/api/projects/[projectId]/route";
import sharp from "sharp";
export async function proof(name: string) {
  const s = await studio(name),
    project = ctx({ projectId: s.projectId });
  const patch = (changes: object) =>
    PATCH(request(s.cookie, changes, "PATCH"), project);
  const bytes = await sharp({
    create: { width: 360, height: 180, channels: 3, background: "green" },
  })
    .png()
    .toBuffer();
  async function publish(assetId?: string) {
    const form = new FormData();
    form.set(
      "file",
      new File([new Uint8Array(bytes)], "test.png", { type: "image/png" }),
    );
    if (assetId) form.set("assetId", assetId);
    const result = await upload(request(s.cookie, form), project);
    if (!result.ok) throw Error(await result.text());
    return (await result.json()) as { id: string; assetId: string };
  }
  const version = await publish();
  const { id: linkId, token } = (await (
    await issue(request(s.cookie, {}), project)
  ).json()) as { id: string; token: string };
  return {
    ...s,
    patch,
    publish,
    bytes,
    version,
    linkId,
    token,
    room: ctx({ token }),
  };
}
