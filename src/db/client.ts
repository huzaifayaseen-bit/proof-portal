import { Pool } from "pg";
import { PGlite } from "@electric-sql/pglite";
import { mkdir, readFile } from "node:fs/promises";

export async function connect(url: string, max = 3) {
  if (!url.startsWith("pglite://")) {
    const config = URL.parse(url);
    if (!config?.hostname || !["postgres:", "postgresql:"].includes(config.protocol))
      throw Error("Invalid PostgreSQL connection URL");

    const host = config.hostname.replace(/^\[(.*)\]$/, "$1");
    const local = ["localhost", "127.0.0.1", "::1"].includes(host);
    const caFile = config.searchParams.get("sslrootcert");
    const sslMode = config.searchParams.get("sslmode") ?? (local ? "disable" : "verify-full");
    if (sslMode !== "verify-full" && !(local && sslMode === "disable"))
      throw Error("Use sslmode=verify-full for PostgreSQL outside localhost");
    for (const option of config.searchParams.keys()) {
      if (option !== "sslmode" && option !== "sslrootcert")
        throw Error("Unsupported PostgreSQL connection URL option");
    }

    const pool = new Pool({
      host,
      port: Number(config.port || "5432"),
      database: decodeURIComponent(config.pathname.slice(1)),
      user: decodeURIComponent(config.username),
      password: decodeURIComponent(config.password),
      ssl: sslMode === "verify-full"
        ? { rejectUnauthorized: true, ca: caFile ? await readFile(caFile, "utf8") : undefined }
        : false,
      max,
      connectionTimeoutMillis: 10_000,
      idleTimeoutMillis: 10_000,
    });
    pool.on("error", () => console.error("An idle PostgreSQL connection was closed unexpectedly"));
    return pool;
  }
  const dir = url.slice("pglite://".length);
  if (dir !== "memory://") await mkdir(dir, { recursive: true });
  return new PGlite(dir);
}
