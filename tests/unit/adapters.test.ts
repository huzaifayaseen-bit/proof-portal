import { test, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { localStorage } from "@/adapters/storage/local";
import { simulator } from "@/adapters/billing/simulator";
import { memoryBus } from "@/adapters/realtime";
test("private namespaces and traversal", async () => {
  const storage = localStorage(".data/test");
  const l = {
    area: "masters" as const,
    workspaceId: randomUUID(),
    projectId: randomUUID(),
    file: "original.jpg",
  };
  await storage.put(l, Buffer.from("master"), "image/jpeg");
  try {
    expect(String(await storage.read(l))).toBe("master");
    await expect(storage.read({ ...l, area: "previews" })).rejects.toThrow();
    expect(() => storage.read({ ...l, file: "../bad" })).toThrow();
  } finally {
    await storage.delete(l);
  }
});
test("simulator verifies exact bytes and bus isolates workspaces", () => {
  const s = simulator("test", "http://localhost");
  const e = s.event("invoice.paid", {});
  expect(s.verify(e.raw, e.signature).type).toBe("invoice.paid");
  expect(() => s.verify(e.raw + " ", e.signature)).toThrow();
  const bus = memoryBus(),
    scope = { workspaceId: "A", projectId: "P" };
  let count = 0;
  const off = bus.subscribe(scope, () => count++);
  const m = {
    type: "link.revoked" as const,
    data: { projectId: "P", reviewLinkId: "L" },
  };
  bus.publish({ ...scope, workspaceId: "B" }, m);
  bus.publish(scope, m);
  off();
  bus.publish(scope, m);
  expect(count).toBe(1);
});
