import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { connect } from "./client";
import { parseEnv } from "../lib/env";

let currentMigration: string | undefined;
async function migrate() {
  if (existsSync(".env.local")) process.loadEnvFile?.(".env.local");
  const db = await connect(
    process.env.DATABASE_MIGRATION_URL || parseEnv().DATABASE_URL,
    1,
  );
  const dir = "src/db/migrations";
  const setup =
    "CREATE TABLE IF NOT EXISTS public.schema_migrations(name text PRIMARY KEY)";
  const record =
    "INSERT INTO public.schema_migrations VALUES ($1) ON CONFLICT DO NOTHING RETURNING name";
  try {
    for (const name of (await readdir(dir)).sort()) {
      if (!/^[\w-]+\.sql$/.test(name)) continue;
      currentMigration = name;
      const source = await readFile(dir + "/" + name, "utf8");
      if (db instanceof PGlite) {
        await db.transaction(async (tx) => {
          await tx.exec(setup);
          if ((await tx.query(record, [name])).rows.length)
            await tx.exec(source);
        });
      } else {
        const client = await db.connect();
        try {
          await client.query("BEGIN");
          await client.query("SELECT pg_advisory_xact_lock(403281, 1)");
          await client.query("SET LOCAL search_path = public");
          await client.query(setup);
          if ((await client.query(record, [name])).rowCount)
            await client.query(source);
          await client.query("COMMIT");
        } catch (error) {
          await client.query("ROLLBACK");
          throw error;
        } finally {
          client.release();
        }
      }
    }
  } finally {
    if (db instanceof PGlite) await db.close();
    else await db.end();
  }
}
migrate().catch((error) => {
  const code =
    typeof error?.code === "string" && /^[A-Z0-9_]+$/.test(error.code)
      ? ` (${error.code})`
      : "";
  const file = currentMigration ? ` while processing ${currentMigration}` : "";
  console.error(`Migration failed${file}${code}. Check the database URL, TLS and migration role permissions.`);
  process.exitCode = 1;
});
