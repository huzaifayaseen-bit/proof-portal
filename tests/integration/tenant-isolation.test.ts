import {
  flushMail,
  useStudioPlan,
  setup,
  studio,
  ctx,
  request,
} from "./fixture";
import { GET as list } from "@/app/api/projects/route";
import { POST as invite } from "@/app/api/workspace/invites/route";
import { POST as accept } from "@/app/api/invites/accept/route";
import { POST as forgot } from "@/app/api/auth/forgot-password/route";
import { POST as reset } from "@/app/api/auth/reset-password/route";
import { readFile, readdir } from "node:fs/promises";
import { beforeAll, test, expect } from "vitest";
import { GET, PATCH } from "@/app/api/projects/[projectId]/route";
import { POST as logout } from "@/app/api/auth/logout/route";
import { database } from "@/db/runtime";
import { authSessions } from "@/db/schema";
beforeAll(setup, 30000);
test("session hashes, isolation and logout", async () => {
  const a = await studio("North"),
    b = await studio("South");
  const p = ctx({ projectId: a.projectId });
  const rows = await (await database()).select().from(authSessions);
  expect(rows).toHaveLength(2);
  expect(a.cookie).not.toContain(rows[0]!.tokenHash);
  expect((await GET(request(a.cookie), p)).status).toBe(200);
  expect((await GET(request(b.cookie), p)).status).toBe(404);
  expect(
    (await PATCH(request(b.cookie, { title: "Other" }, "PATCH"), p)).status,
  ).toBe(404);
  expect((await logout(request(a.cookie, {}), ctx())).status).toBe(200);
  expect((await GET(request(a.cookie), p)).status).toBe(401);
}, 20000);

async function emailToken(to: string) {
  for (const name of await readdir(".data/outbox")) {
    const mail = JSON.parse(await readFile(".data/outbox/" + name, "utf8"));
    if (mail.to === to) {
      const url = new URL(mail.text.split("\n").at(-1));
      return url.searchParams.get("token") ?? url.pathname.split("/").at(-1);
    }
  }
  throw Error("No local email");
}
test("an invite is restricted to its recipient and can only be used once", async () => {
  const first = await studio("Paper");
  await useStudioPlan(first.workspaceId);
  const name = "Guest" + crypto.randomUUID().slice(0, 6);
  const guest = await studio(name);
  const email = name.toLowerCase() + "@example.org";
  const res = await invite(
    request(first.cookie, { email, role: "member" }),
    ctx(),
  );
  expect(res.status).toBe(201);
  await flushMail();
  const token = await emailToken(email);
  expect((await accept(request(first.cookie, { token }), ctx())).status).toBe(
    403,
  );
  expect((await accept(request(guest.cookie, { token }), ctx())).status).toBe(
    200,
  );
  expect((await accept(request(guest.cookie, { token }), ctx())).status).toBe(
    403,
  );
  expect(
    (await invite(request(guest.cookie, { email, role: "member" }), ctx()))
      .status,
  ).toBe(403);
  const result = await list(request(guest.cookie), ctx());
  expect(result.status).toBe(200);
  expect(
    (await result.json()).map((r: { project: { id: string } }) => r.project.id),
  ).toEqual([first.projectId]);
});
test("password reset is single-use and closes old sessions", async () => {
  const name = "Reset" + crypto.randomUUID().slice(0, 6);
  const { cookie } = await studio(name);
  const email = name.toLowerCase() + "@example.org";
  expect((await forgot(request("", { email }), ctx())).status).toBe(202);
  const token = await emailToken(email);
  const change = () =>
    reset(request("", { token, newPassword: "replacement-password" }), ctx());
  expect((await change()).status).toBe(200);
  expect((await change()).status).toBe(400);
  expect((await list(request(cookie), ctx())).status).toBe(401);
});
