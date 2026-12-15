import { openDatabase } from "./index";
import { parseEnv } from "@/lib/env";
const state = globalThis as typeof globalThis & {
  portalDb?: ReturnType<typeof openDatabase>;
};
export async function database() {
  const pending = (state.portalDb ??= openDatabase(parseEnv().DATABASE_URL));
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
