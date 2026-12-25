import { spawn, execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import type { FullConfig } from "@playwright/test";

// Own the Node process directly so teardown never needs to kill a shell process tree.
export default async function setup(config: FullConfig) {
  const base = new URL(config.projects[0]!.use.baseURL!);
  const secret = randomBytes(32).toString("hex");
  process.env.E2E_WEBHOOK_SECRET = secret;
  const env = {
    ...process.env,
    APP_URL: base.origin,
    DATABASE_URL: "pglite://.data/e2e/" + randomUUID(),
    DATABASE_MIGRATION_URL: "",
    TOKEN_SIGNING_SECRET: randomBytes(32).toString("hex"),
    BILLING_PROVIDER: "stripe",
    STRIPE_SECRET_KEY: "sk_test_offline",
    STRIPE_WEBHOOK_SECRET: secret,
    STRIPE_PRICE_STUDIO_ANNUAL: "price_studio_annual",
    EMAIL_PROVIDER: "outbox",
    STORAGE_PROVIDER: "local",
    REALTIME_PROVIDER: "memory",
    NEXT_TELEMETRY_DISABLED: "1",
  };
  const next = "node_modules/next/dist/bin/next";
  const options = { env, stdio: "inherit", windowsHide: true } as const;
  execFileSync(
    process.execPath,
    ["--import", "tsx", "src/db/migrate.ts"],
    options,
  );
  if (process.env.PP_REUSE_BUILD !== "1")
    execFileSync(process.execPath, [next, "build", "--webpack"], options);
  const server = spawn(
    process.execPath,
    [next, "start", "-H", base.hostname, "-p", base.port],
    options,
  );
  const exited = once(server, "exit");
  async function stop() {
    if (server.exitCode === null && server.signalCode === null) server.kill();
    await exited;
  }
  try {
    for (let i = 0; i < 120; i++) {
      if (server.exitCode !== null)
        throw Error("Test server exited before it was ready");
      const response = await fetch(base, {
        signal: AbortSignal.timeout(1500),
      }).catch(() => null);
      if (response?.ok) {
        await response.body?.cancel();
        return stop;
      }
      await delay(250);
    }
    throw Error("Production server did not start");
  } catch (error) {
    await stop();
    throw error;
  }
}
