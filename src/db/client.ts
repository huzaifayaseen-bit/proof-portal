import { Pool } from "pg";
import { PGlite } from "@electric-sql/pglite";
import { mkdir } from "node:fs/promises";
export async function connect(url: string) {
  if (!url.startsWith("pglite://")) return new Pool({ connectionString: url });
  const dir = url.slice("pglite://".length);
  if (dir !== "memory://") await mkdir(dir, { recursive: true });
  return new PGlite(dir);
}
