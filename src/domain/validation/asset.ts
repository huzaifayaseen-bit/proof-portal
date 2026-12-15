import { z } from "zod";
import { AppError } from "@/domain/errors";
export const mediaMime = z.enum([
  "image/png",
  "image/jpeg",
  "image/webp",
  "video/mp4",
  "video/quicktime",
  "video/webm",
]);
export type Mime = z.infer<typeof mediaMime>;
export const upload = z.strictObject({
  file: z.file(),
  assetId: z.uuid().optional(),
  title: z.string().trim().min(1).max(160).optional(),
  notifyClient: z.enum(["true", "false"]).optional(),
});
export function validateFile(file: File) {
  const mime = mediaMime.safeParse(file.type);
  if (!mime.success)
    throw new AppError(
      400,
      "FORMAT",
      "Choose PNG, JPEG, WebP, MP4, MOV or WebM.",
    );
  const limit = file.type.startsWith("video/") ? 250 : 25;
  if (!file.size || file.size > limit * 1024 * 1024)
    throw new AppError(
      400,
      "SIZE",
      "Choose a non-empty file up to " + limit + " MB.",
    );
  return mime.data;
}
