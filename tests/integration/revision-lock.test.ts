import { test, expect, beforeAll } from "vitest";
import { setup, request } from "./fixture";
import { proof } from "./proof";
import { POST } from "@/app/api/review/[token]/request-revisions/route";
import { database } from "@/db/runtime";
import { projects, revisionRounds } from "@/db/schema";
beforeAll(setup, 60000);
test("one round per review, cap survives publication, extra round and approval guards", async () => {
  const s = await proof("Rounds");
  await s.patch({ revisionLimit: 2 });
  const submit = () =>
    POST(
      request("", { submittedByName: "Sam", summaryNote: "More contrast" }),
      s.room,
    );
  expect(
    (await Promise.all([submit(), submit()])).map((r) => r.status).sort(),
  ).toEqual([200, 409]);
  await s.publish(s.version.assetId);
  expect(await (await submit()).json()).toMatchObject({
    status: "revision_limit_reached",
    revisionsUsed: 2,
  });
  await s.publish(s.version.assetId);
  expect((await submit()).status).toBe(409);
  expect((await s.patch({ revisionLimit: 1 })).status).toBe(409);
  expect(await (await s.patch({ revisionLimit: 3 })).json()).toMatchObject({
    status: "in_review",
  });
  expect((await submit()).status).toBe(200);
  const db = await database();
  expect(
    (
      await db.select().from(revisionRounds).orderBy(revisionRounds.roundNumber)
    ).map((r) => r.roundNumber),
  ).toEqual([1, 2, 3]);
  await db.update(projects).set({
    status: "approved",
    approvedAt: new Date(),
    approvedByName: "Sam",
    revisionLimit: 4,
  });
  expect((await submit()).status).toBe(409);
}, 60000);
