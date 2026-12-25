import { drizzle as pg } from "drizzle-orm/node-postgres";
import { drizzle as local } from "drizzle-orm/pglite";
import { PGlite } from "@electric-sql/pglite";
import { connect } from "./client";
import * as schema from "./schema";
export async function openDatabase(url: string, max: number) {
  const client = await connect(url, max);
  return client instanceof PGlite
    ? { db: local(client, { schema }), close: () => client.close() }
    : { db: pg(client, { schema }), close: () => client.end() };
}
