import { test, expect, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { readFile, rm } from "node:fs/promises";
import { S3Client } from "@aws-sdk/client-s3";
import { localStorage } from "@/adapters/storage/local";
import { s3Storage } from "@/adapters/storage/s3";
import { MAX_STORAGE_OBJECT_BYTES } from "@/adapters/storage";
import { outbox } from "@/adapters/email/outbox";
import { resend } from "@/adapters/email/resend";
import { simulator } from "@/adapters/billing/simulator";
import { memoryBus } from "@/adapters/realtime";
import { parseEnv } from "@/lib/env";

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

test("Cloudflare R2 / S3 storage presigned upload & download URLs and size limits", async () => {
  const client = new S3Client({
    region: "auto",
    endpoint: "https://exampleaccount.r2.cloudflarestorage.com",
    forcePathStyle: true,
    credentials: { accessKeyId: "R2_KEY_TEST", secretAccessKey: "R2_SECRET_TEST" },
  });
  const r2 = s3Storage(client, "proof-bucket");
  const l = {
    area: "masters" as const,
    workspaceId: randomUUID(),
    projectId: randomUUID(),
    file: randomUUID(),
  };

  const putUrl = await r2.presignPut!(l, "application/pdf", 1024 * 1024, 300);
  expect(putUrl).toContain("https://exampleaccount.r2.cloudflarestorage.com/proof-bucket/");
  expect(putUrl).toContain("X-Amz-Signature=");

  const getUrl = await r2.presignGet!(l, {
    contentType: "application/pdf",
    contentDisposition: "attachment; filename*=UTF-8''poster.pdf",
    expiresInSeconds: 60,
  });
  expect(getUrl).toContain("response-content-disposition=");
  expect(getUrl).toContain("X-Amz-Expires=60");

  await expect(
    r2.presignPut!(l, "video/mp4", MAX_STORAGE_OBJECT_BYTES + 1),
  ).rejects.toThrow(/exceeds maximum upload size/);
  await expect(r2.presignPut!(l, "video/mp4", 0)).rejects.toThrow();
});

test("email outbox/resend adapters and env validation", async () => {
  const mailDir = ".data/test-mail-" + randomUUID();
  const localMail = outbox(mailDir);
  const id = await localMail.send({
    to: "client@example.org",
    subject: "Proof ready",
    text: "Open link",
    html: "<p>Open link</p>",
  });
  expect(id).toBeTruthy();
  const written = JSON.parse(await readFile(`${mailDir}/${id}.json`, "utf8")) as {
    subject: string;
  };
  expect(written.subject).toBe("Proof ready");
  await rm(mailDir, { recursive: true, force: true });

  const fetchMock = vi.fn(async () =>
    new Response(JSON.stringify({ id: "re_msg_123" }), { status: 200 }),
  );
  vi.stubGlobal("fetch", fetchMock);
  try {
    const adapter = resend("re_test_key", "studio@example.org");
    const msgId = await adapter.send({
      to: "client@example.org",
      subject: "Approved",
      text: "Done",
      html: "<p>Done</p>",
    });
    expect(msgId).toBe("re_msg_123");
    expect(fetchMock).toHaveBeenCalledOnce();
  } finally {
    vi.unstubAllGlobals();
  }

  expect(() =>
    parseEnv({
      TOKEN_SIGNING_SECRET: "ab".repeat(32),
      STORAGE_PROVIDER: "s3",
      S3_BUCKET: "r2",
      S3_REGION: "auto",
      S3_ACCESS_KEY_ID: "only-id",
    }),
  ).toThrow();

  expect(() =>
    parseEnv({
      TOKEN_SIGNING_SECRET: "ab".repeat(32),
      NODE_ENV: "production",
    }),
  ).toThrow();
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
