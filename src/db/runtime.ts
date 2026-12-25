import { openDatabase } from "./index";
import { parseEnv } from "@/lib/env";
const state = globalThis as typeof globalThis & {
  portalDb?: ReturnType<typeof openDatabase>;
};

function openFromEnv() {
  const { DATABASE_URL, DATABASE_POOL_MAX } = parseEnv();
  return openDatabase(DATABASE_URL, DATABASE_POOL_MAX);
}

export async function database() {
  const pending = (state.portalDb ??= openFromEnv());
  try {
    return (await pending).db;
  } catch (error) {
    delete state.portalDb;
    throw error;
  }
}
export async function disconnect() {
  await (await state.portalDb)?.close();
  delete state.portalDb;
}
export type DB = Awaited<ReturnType<typeof database>>;
export type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];
