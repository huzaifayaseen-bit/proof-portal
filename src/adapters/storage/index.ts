import { z } from "zod";
export type Area = "masters" | "previews";
export type Location = {
  area: Area;
  workspaceId: string;
  projectId: string;
  file: string;
};
export function key({ area, workspaceId, projectId, file }: Location) {
  return [
    z.enum(["masters", "previews"]).parse(area),
    z.uuid().parse(workspaceId),
    z.uuid().parse(projectId),
    z
      .string()
      .regex(/^[\w-]+(?:\.[\w-]+)*$/)
      .parse(file),
  ].join("/");
}
export interface StorageAdapter {
  put(location: Location, body: Uint8Array, mime: string): Promise<void>;
  read(location: Location): Promise<Uint8Array>;
  delete(location: Location): Promise<void>;
}
