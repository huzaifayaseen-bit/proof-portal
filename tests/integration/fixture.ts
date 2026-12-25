import { subscriptions } from "@/db/schema";
import { eq } from "drizzle-orm";
import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { database, disconnect } from "@/db/runtime";
import { POST as register } from "@/app/api/auth/register/route";
import { POST as onboard } from "@/app/api/onboarding/route";
import { afterAll, afterEach, vi } from "vitest";
// Route tests have no Next request context. Run post-response work explicitly.
const pending = vi.hoisted(() => [] as (() => Promise<void>)[]);
vi.mock("next/server", () => ({
  after: (task: () => Promise<void>) => pending.push(task),
}));
export async function flushMail() {
  for (const task of pending.splice(0)) await task();
}
afterEach(flushMail);
export async function setup() {
  vi.stubEnv("DATABASE_URL", "pglite://memory://");
  vi.stubEnv("TOKEN_SIGNING_SECRET", "ab".repeat(32));
  vi.stubEnv("APP_URL", "http://localhost:3000");
  vi.stubEnv("STORAGE_PROVIDER", "local");
  vi.stubEnv("EMAIL_PROVIDER", "outbox");
  const db = await database();
  // PGlite accepts multi-statement scripts through exec.
  if (!(db.$client instanceof PGlite)) throw Error("Test requires PGlite");
  const dir = "src/db/migrations";
  for (const name of (await readdir(dir)).sort()) {
    if (!/^[\w-]+\.sql$/.test(name)) continue;
    await db.$client.exec(await readFile(dir + "/" + name, "utf8"));
  }
}
afterAll(async () => {
  await disconnect();
  vi.unstubAllEnvs();
});
export function request(
  cookie = "",
  body?: unknown,
  method = body ? "POST" : "GET",
  path = "/",
) {
  const headers = new Headers({ cookie });
  if (body && !(body instanceof FormData))
    headers.set("content-type", "application/json");
  return new Request("http://localhost:3000" + path, {
    method,
    headers,
    body: body instanceof FormData ? body : body ? JSON.stringify(body) : null,
  });
}
export const ctx = (params: Record<string, string> = {}) => ({
  params: Promise.resolve(params),
});
export async function studio(name: string) {
  const r = await register(
    request("", {
      name,
      email: name + "@example.org",
      password: "sample-password",
    }),
    ctx(),
  );
  if (!r.ok) throw Error(await r.text());
  const cookie = r.headers.get("set-cookie")!.split(";")[0]!;
  const result = await onboard(
    request(cookie, {
      studioName: name,
      initialProjectTitle: "Summer",
      clientName: "Sam",
    }),
    ctx(),
  );
  if (!result.ok) throw Error(await result.text());
  const data = await result.json();
  return {
    cookie,
    projectId: String(data.project.id),
    workspaceId: String(data.workspace.id),
  };
}

export async function useStudioPlan(id: string) {
  await (
    await database()
  )
    .update(subscriptions)
    .set({ planTier: "studio", status: "active", billingInterval: "monthly" })
    .where(eq(subscriptions.workspaceId, id));
}
