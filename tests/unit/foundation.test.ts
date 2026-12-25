import { test, expect } from "vitest";
import { parseEnv } from "@/lib/env";
import { logLine } from "@/lib/logger";
import { errorResponse } from "@/lib/http";
import {
  hashPassword,
  verifyPassword,
  signToken,
  verifyToken,
} from "@/domain/auth/crypto";
import { randomUUID } from "node:crypto";
const secret = "ab".repeat(32);
test("configuration and safe errors", async () => {
  expect(() => parseEnv({})).toThrow();
  expect(() => parseEnv({ TOKEN_SIGNING_SECRET: secret })).toThrow();
  expect(parseEnv({
    TOKEN_SIGNING_SECRET: secret,
    DATABASE_URL: "postgresql://localhost:5432/postgres",
  }).DATABASE_POOL_MAX).toBe(3);
  expect(
    logLine("failed", {
      nested: { password: "hidden", webhookSecret: "hidden", token: "hidden" },
      path: "/review/hidden",
    }),
  ).not.toContain("hidden");
  expect(await errorResponse(new Error(secret)).text()).not.toContain(secret);
});
test("password and scoped expiring links", async () => {
  const hash = await hashPassword("example");
  expect(await verifyPassword("example", hash)).toBe(true);
  expect(await verifyPassword("wrong", hash)).toBe(false);
  const now = Math.floor(Date.now() / 1000);
  const claims = {
    kind: "review" as const,
    projectId: randomUUID(),
    linkId: randomUUID(),
    iat: now,
    exp: now + 60,
  };
  const token = signToken(claims, secret);
  expect(verifyToken(token, "review", secret)).toEqual(claims);
  expect(verifyToken(token + "x", "review", secret)).toBeNull();
  expect(verifyToken(token, "invite", secret)).toBeNull();
  expect(verifyToken(token, "review", secret, now + 60)).toBeNull();
});
