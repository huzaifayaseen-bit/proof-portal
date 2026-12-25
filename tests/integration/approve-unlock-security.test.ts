import { beforeAll, test, expect, vi } from "vitest";
import { setup, request, ctx } from "./fixture";
import { proof } from "./proof";
import { POST } from "@/app/api/review/[token]/approve/route";
import { GET } from "@/app/api/assets/[versionId]/download/route";
import { PATCH } from "@/app/api/projects/[projectId]/review-links/[linkId]/route";
import { POST as revisions } from "@/app/api/review/[token]/request-revisions/route";
beforeAll(setup, 60000);
test("only confirmed current versions unlock, with live project and link guards", async () => {
  const s = await proof("Print");
  const v = await s.publish(s.version.assetId),
    another = await s.publish();
  const get = (versionId = v.id, path = "/?token=" + s.token, cookie = "") =>
    GET(request(cookie, undefined, "GET", path), ctx({ versionId }));
  const change = (input: object) =>
    PATCH(
      request(s.cookie, input, "PATCH"),
      ctx({ projectId: s.projectId, linkId: s.linkId }),
    );
  const approve = (confirm = true) =>
    POST(
      request("", {
        approvedByName: "Jo",
        confirm,
        versionIds: [v.id, another.id],
      }),
      s.room,
    );
  expect((await get()).status).toBe(403);
  expect((await approve(false)).status).toBe(400);
  expect(
    (await POST(request("", { approvedByName: "Jo", confirm: true }), s.room))
      .status,
  ).toBe(400);
  expect(
    (
      await POST(
        request("", {
          approvedByName: "Jo",
          confirm: true,
          versionIds: [s.version.id, another.id],
        }),
        s.room,
      )
    ).status,
  ).toBe(409);
  expect((await get()).status).toBe(403);
  expect(
    (await Promise.all([approve(), approve()])).map((r) => r.status).sort(),
  ).toEqual([200, 409]);
  expect(
    (await revisions(request("", { submittedByName: "Jo" }), s.room)).status,
  ).toBe(409);
  expect((await get(s.version.id)).status).toBe(403);
  expect((await get(another.id)).status).toBe(200);
  expect(Buffer.from(await (await get()).arrayBuffer())).toEqual(s.bytes);
  const { url } = await (await get(v.id, "/?grant=1&token=" + s.token)).json();
  expect((await get(v.id, url)).status).toBe(200);
  const now = Date.now();
  const clock = vi.spyOn(Date, "now").mockReturnValue(now + 61000);
  try {
    expect((await get(v.id, url)).status).toBe(403);
  } finally {
    clock.mockRestore();
  }
  expect((await get(another.id, url)).status).toBe(403);
  expect((await s.patch({ downloadsLocked: true })).status).toBe(200);
  expect((await get()).status).toBe(403);
  expect((await get(v.id, url)).status).toBe(403);
  expect((await get(v.id, "/", s.cookie)).status).toBe(403);
  await s.patch({ downloadsLocked: false });
  await change({ downloadsLocked: true });
  expect((await get()).status).toBe(403);
  await change({ downloadsLocked: false });
  expect((await get()).status).toBe(200);
  await change({ revoked: true });
  expect((await get()).status).toBe(401);
  expect((await get(v.id, url)).status).toBe(403);
}, 60000);
