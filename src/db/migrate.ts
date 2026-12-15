import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { connect } from "./client";
import { parseEnv } from "../lib/env";
async function migrate() {
  if (existsSync(".env.local")) process.loadEnvFile?.(".env.local");
  const db = await connect(parseEnv().DATABASE_URL);
  const dir = "src/db/migrations";
  try {
    for (const name of (await readdir(dir)).sort()) {
      if (!/^[\w-]+\.sql$/.test(name)) continue;
      const source = await readFile(dir + "/" + name, "utf8");
      const setup =
        "CREATE TABLE IF NOT EXISTS schema_migrations(name text PRIMARY KEY)";
      const record =
        "INSERT INTO schema_migrations VALUES ($1) ON CONFLICT DO NOTHING RETURNING name";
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
migrate().catch(() => {
  console.error(
    "Migration failed. Check environment settings, database connectivity and SQL.",
  );
  process.exitCode = 1;
});
