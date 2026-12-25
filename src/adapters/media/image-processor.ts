import sharp from "sharp";
import type { MediaProcessor } from "./index";
import { overlay } from "./overlay";
export const imagePreview: MediaProcessor = async (input, mime, label) => {
  const source = sharp(input, { limitInputPixels: 60000000, failOn: "error" });
  const metadata = await source.metadata();
  if ("image/" + metadata.format !== mime) throw Error("format");
  const {
    data,
    info: { width, height },
  } = await source
    .rotate()
    .resize(1920, 1920, { fit: "inside", withoutEnlargement: true })
    .png()
    .toBuffer({ resolveWithObject: true });
  const bytes = await sharp(data)
    .composite([{ input: await overlay(width, height, label) }])
    .webp({ quality: 82 })
    .toBuffer();
  return { bytes, width, height, mime: "image/webp", durationMs: null };
};
