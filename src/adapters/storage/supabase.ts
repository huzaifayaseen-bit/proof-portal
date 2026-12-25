import { createHash } from "node:crypto";
import {
  ExistingObject,
  MissingObject,
  objectPath,
  SUPABASE_OBJECT_BYTES,
  type Area,
  type Location,
  type StorageAdapter,
} from "./index";
import { TooLarge } from "@/domain/errors";

export const buckets: Record<Area, string> = {
  masters: "proof-originals",
  staging: "proof-originals",
  previews: "proof-previews",
  logos: "proof-previews",
  deliverables: "proof-deliverables",
};

export function supabaseStorage(url: string, secret: string): StorageAdapter {
  const origin = new URL(url).origin;
  if (!secret?.startsWith("sb_secret_") || !origin.startsWith("https://"))
    throw new Error("Supabase Storage requires HTTPS and a server secret key");

  async function request(path: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    headers.set("apikey", secret);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 45_000);
    try {
      return await fetch(origin + "/storage/v1" + path, {
        ...init,
        headers,
        redirect: "error",
        cache: "no-store",
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }
  }
  const pathFor = (loc: Location) => buckets[loc.area] + "/" + objectPath(loc);
  async function open(loc: Location, range?: string) {
    const response = await request("/object/authenticated/" + pathFor(loc), range ? {
      headers: { Range: range },
    } : {});
    if (response.ok || (range && response.status === 416)) return response;
    const error = await response.json().catch(() => null);
    if (response.status === 404 || String(error?.statusCode) === "404")
      throw new MissingObject();
    throw new Error("Supabase Storage read failed (" + response.status + ")");
  }
  return {
    open,
    async read(loc) {
      const response = await open(loc);
      return new Uint8Array(await response.arrayBuffer());
    },
    async put(loc, bytes, mime) {
      if (bytes.length > SUPABASE_OBJECT_BYTES) throw new TooLarge();
      const response = await request("/object/" + pathFor(loc), {
        method: "POST",
        headers: {
          "Content-Type": mime,
          "Cache-Control": "no-cache",
          "x-upsert": "false",
        },
        body: Buffer.from(bytes),
      });
      if (!response.ok) {
        const error = await response.json().catch(() => null);
        if (response.status === 409 || String(error?.statusCode) === "409" || error?.error === "Duplicate")
          throw new ExistingObject();
        if (response.status === 413) throw new TooLarge();
        throw new Error("Supabase Storage write failed (" + response.status + ")");
      }
      await response.body?.cancel();
    },
    async delete(loc) {
      const response = await request("/object/" + buckets[loc.area], {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prefixes: [objectPath(loc)] }),
      });
      await response.body?.cancel();
      if (!response.ok) throw new Error("Supabase Storage delete failed (" + response.status + ")");
    },
  };
}

export async function putVerified(
  store: StorageAdapter,
  location: Location,
  source: Uint8Array,
  mime: string,
) {
  try {
    await store.put(location, source, mime);
  } catch (error) {
    if (!(error instanceof ExistingObject)) throw error;
  }
  const stored = await store.read(location);
  const hash = (value: Uint8Array) => createHash("sha256").update(value).digest("hex");
  if (stored.length !== source.length || hash(stored) !== hash(source))
    throw new Error("Storage checksum or size mismatch");
}
