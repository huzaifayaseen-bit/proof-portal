import { z } from "zod";
const base = {
  opacity: z.int().min(10).max(100),
  size: z.int().min(5).max(50),
};
const text = z.strictObject({
  ...base,
  style: z.enum(["center", "tile"]),
  text: z.string().trim().min(1).max(60),
});
const logo = z.strictObject({
  ...base,
  style: z.literal("logo"),
  position: z.enum(["top-left", "top-right", "bottom-left", "bottom-right"]),
});
export const styleInput = z.union([text, logo]);
export const renderSettings = z.union([
  text,
  logo.extend({ logoId: z.uuid() }),
]);
export const presetInput = z.strictObject({
  id: z.uuid().optional(),
  name: z.string().trim().min(1).max(60),
  settings: styleInput,
});
export const selection = z.strictObject({
  presetId: z.uuid().nullable(),
  projectId: z.uuid().optional(),
});
export type RenderSettings = z.infer<typeof renderSettings>;
export type StyleInput = z.infer<typeof styleInput>;
export type Preset = { id: string; name: string; settings: RenderSettings };
export type WatermarkLibrary = {
  presets: Preset[];
  defaultId: string | null;
  enabled: boolean;
  canManage: boolean;
  label: string;
};
export function fallback(text: string): RenderSettings {
  return { style: "tile", text, opacity: 56, size: 12 };
}
