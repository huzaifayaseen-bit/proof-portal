import { beforeAll, expect, test, vi } from "vitest";
import {
  useStudioPlan,
  setup,
  request,
  ctx,
  studio,
  flushMail,
} from "./fixture";
import { proof } from "./proof";
import { POST as invite } from "@/app/api/workspace/invites/route";
import { POST as pin } from "@/app/api/review/[token]/annotations/route";
import { POST as reply } from "@/app/api/projects/[projectId]/annotations/[annotationId]/replies/route";
import { POST as revise } from "@/app/api/review/[token]/request-revisions/route";
import { POST as approve } from "@/app/api/review/[token]/approve/route";
import { GET } from "@/app/api/notifications/route";
import type { EmailAdapter } from "@/adapters/email";
const send = vi.hoisted(() => vi.fn<EmailAdapter["send"]>());
vi.mock("@/adapters/email/outbox", () => ({ outbox: () => ({ send }) }));
beforeAll(setup, 60000);
test("five event types, scoped audit, link content, escaping and outage isolation", async () => {
  send.mockResolvedValue("provider-1");
  const s = await proof("Mail");
  await useStudioPlan(s.workspaceId);
  await flushMail();
  await s.patch({ clientEmail: "customer@example.org" });
  const { cookie, projectId, room } = s;
  const audit = async (c = cookie, path = "/") =>
    (await GET(request(c, undefined, "GET", path), ctx())).json();
  const comment = () =>
    pin(
      request("", {
        authorName: "Alex",
        body: "<b>Cooler</b>",
        assetVersionId: s.version.id,
        xPercent: 0.5,
        yPercent: 0.2,
      }),
      room,
    );
  const { id: annotationId } = await (await comment()).json();
  await reply(
    request(cookie, { body: "Agreed" }),
    ctx({ projectId, annotationId }),
  );
  await revise(
    request("", { submittedByName: "Alex", summaryNote: "More blue" }),
    room,
  );
  const latest = await s.publish(s.version.assetId);
  await approve(
    request("", {
      approvedByName: "Alex",
      confirm: true,
      versionIds: [latest.id],
    }),
    room,
  );
  await invite(
    request(cookie, { email: "join@example.org", role: "member" }),
    ctx(),
  );
  expect(send).not.toHaveBeenCalled();
  await flushMail();
  const rows = await audit();
  expect(rows.map((r: { eventType: string }) => r.eventType).sort()).toEqual([
    "comment_added",
    "comment_added",
    "project_approved",
    "project_approved",
    "revision_requested",
    "version_published",
    "workspace_invite",
  ]);
  expect(rows.every((r: { status: string }) => r.status === "sent")).toBe(true);
  const messages = send.mock.calls.map(([m]) => m);
  expect(messages.every((m) => m.html && m.text && m.subject)).toBe(true);
  expect(messages.find((m) => m.text.includes("<b>"))?.html).toContain(
    "&lt;b&gt;",
  );
  expect(
    messages
      .filter((m) => m.to === "customer@example.org")
      .map((m) => m.text)
      .join(" "),
  ).toContain(s.token);
  expect(
    messages.some((m) => m.text.includes("v2") && m.text.includes("1 / 3")),
  ).toBe(true);
  expect(
    messages.some(
      (m) => m.text.includes("/invite/") && m.text.includes("member"),
    ),
  ).toBe(true);
  expect(await audit((await studio("OtherTeam")).cookie)).toEqual([]);
  expect(await audit(cookie, "/?projectId=" + projectId)).toHaveLength(6);
  send.mockRejectedValue(Error("secret " + s.token));
  expect((await comment()).status).toBe(201);
  await flushMail();
  expect(send).toHaveBeenCalledTimes(9);
  const failed = await audit();
  expect(failed[0]).toMatchObject({ status: "failed", sentAt: null });
  expect(JSON.stringify(failed)).not.toContain(s.token);
}, 60000);
