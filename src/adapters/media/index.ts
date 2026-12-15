import type { Mime } from "@/domain/validation/asset";
import { AppError } from "@/domain/errors";
import { imagePreview } from "./image-processor";
import { videoPreview } from "./video-processor";
export type MediaProcessor = (
  input: Buffer,
  mime: Mime,
  label: string,
) => Promise<{
  bytes: Buffer;
  mime: "image/webp" | "video/mp4";
  width: number;
  height: number;
  durationMs: number | null;
}>;
export const processMedia: MediaProcessor = async (input, mime, label) => {
  try {
    return await (mime.startsWith("video/") ? videoPreview : imagePreview)(
      input,
      mime,
      label,
    );
  } catch {
    throw new AppError(
      400,
      "MEDIA_FAILED",
      "Could not process this file. Check its format or export it again.",
    );
  }
};
