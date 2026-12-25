import { z } from "zod";
import { AppError } from "@/domain/errors";
import { isSafePublicHttpsUrl } from "./url";
import { SUPABASE_OBJECT_BYTES } from "@/adapters/storage";
export const mediaMime = z.enum([
  "image/png",
  "image/jpeg",
  "image/webp",
  "video/mp4",
  "application/pdf",
]);
export type Mime = z.infer<typeof mediaMime>;
export const PDF_MAX_PAGES = 50;
export const upload = z.strictObject({
  file: z.file(),
  uploadId: z.uuid().optional(),
  assetId: z.uuid().optional(),
  title: z.string().trim().min(1).max(160).optional(),
  notifyClient: z.enum(["true", "false"]).optional(),
});
export const websiteProof = z.strictObject({
  websiteUrl: z
    .string()
    .trim()
    .max(2000)
    .refine(isSafePublicHttpsUrl, "Enter a public https:// website URL."),
  title: z.string().trim().min(1).max(160).optional(),
  assetId: z.uuid().optional(),
  uploadId: z.uuid().optional(),
});
export const reorderAssets = z.strictObject({
  assetIds: z.array(z.uuid()).min(1).max(200),
});
export const uploadSession = z.strictObject({
  uploadId: z.uuid(),
  assetId: z.uuid().optional(),
  name: z.string().min(1).max(255),
  type: mediaMime,
  size: z.number().int().positive(),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
});

export function validateFile(file: Pick<File, "type" | "size">, cloud = false) {
  const mime = mediaMime.safeParse(file.type);
  if (!mime.success)
    throw new AppError(
      400,
      "FORMAT",
      "Choose PNG, JPEG, WebP, PDF, or H.264 MP4.",
    );
  const limit = file.type.startsWith("video/")
    ? 250
    : file.type === "application/pdf"
      ? 50
      : 25;
  const max = Math.min(limit * 1024 * 1024, cloud ? SUPABASE_OBJECT_BYTES : Infinity);
  if (!file.size || file.size > max)
    throw new AppError(
      400,
      "SIZE",
      "Choose a non-empty file up to " + (cloud ? Math.min(limit, 50) : limit) + " MB.",
    );
  return mime.data;
}
