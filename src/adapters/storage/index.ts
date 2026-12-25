import { z } from "zod";
export type Area = "masters" | "previews" | "logos" | "deliverables" | "staging";
export const MAX_STORAGE_OBJECT_BYTES = 250 * 1024 * 1024;
export const SUPABASE_OBJECT_BYTES = 50_000_000;
export const UPLOAD_CHUNK_BYTES = 4 * 1024 * 1024;
export type Location = {
  area: Area;
  workspaceId: string;
  projectId: string;
  file: string;
  backend?: "supabase";
};
export function objectPath({ area, workspaceId, projectId, file }: Location) {
  return [
    z.enum(["masters", "previews", "logos", "deliverables", "staging"]).parse(area),
    z.uuid().parse(workspaceId),
    z.uuid().parse(projectId),
    z
      .string()
      .regex(/^[\w-]+(?:\.[\w-]+)*$/)
      .parse(file),
  ].join("/");
}
export function key(location: Location) {
  return objectPath(location.backend === "supabase"
    ? { ...location, file: "supabase." + location.file }
    : location);
}

export function referencedLocation(
  reference: string,
  scope: Omit<Location, "file" | "backend">,
  expectedFile?: string,
): Location {
  const name = reference.split("/").at(-1)!;
  const cloud = name.startsWith("supabase.");
  const location: Location = {
    ...scope,
    file: expectedFile ?? (cloud ? name.slice("supabase.".length) : name),
    ...(cloud ? { backend: "supabase" } : {}),
  };
  if (key(location) !== reference) throw new Error("Invalid storage reference");
  return location;
}

export class MissingObject extends Error {}
export class ExistingObject extends Error {}

export interface StorageAdapter {
  put(location: Location, body: Uint8Array, mime: string): Promise<void>;
  read(location: Location): Promise<Uint8Array>;
  delete(location: Location): Promise<void>;
  open?(location: Location, range?: string): Promise<Response>;
  presignPut?(
    location: Location,
    mime: string,
    contentLength: number,
    expiresInSeconds?: number,
  ): Promise<string>;
  presignGet?(
    location: Location,
    options?: {
      contentType?: string;
      contentDisposition?: string;
      expiresInSeconds?: number;
    },
  ): Promise<string>;
}
