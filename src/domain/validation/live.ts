import { z } from "zod";
import { markupDataSchema } from "./review";

const unit = z.number().min(0).max(1);
const position = z.strictObject({ x: unit, y: unit });
export const liveState = z.strictObject({
  tab: z.uuid(),
  seq: z.int().positive(),
  name: z.string().trim().max(80),
  status: z.enum(["active", "idle", "disconnected"]),
  typing: z.boolean(),
  cursor: position.nullable(),
  preview: z
    .union([markupDataSchema, position.extend({ kind: z.literal("pin") })])
    .nullable(),
  view: z.strictObject({
    page: z.int().min(1).max(50),
    time: z.int().min(0).max(3600000),
    playing: z.boolean(),
    zoom: z.number().min(0.5).max(2),
    rotation: z.union([
      z.literal(0),
      z.literal(90),
      z.literal(180),
      z.literal(270),
    ]),
    pan: position,
    flow: z.enum(["paged", "continuous"]),
    spread: z.enum(["single", "double", "cover"]),
  }),
});
export type LiveState = z.infer<typeof liveState>;
export type Peer = Omit<LiveState, "tab"> & {
  id: string;
  participant: string;
  version: string;
  studio: boolean;
};
