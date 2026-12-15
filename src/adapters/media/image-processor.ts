import sharp from "sharp";
import type { MediaProcessor } from "./index";
export function watermark(width: number, height: number, label: string) {
  const size = Math.min(width, height);
  const font = Math.max(1, Math.round(size / 21));
  const text = label
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
  const w = Math.max(
    1,
    Math.round(Math.min(width * 0.87, font * (text.length * 0.75 + 3))),
  );
  const h = Math.max(1, Math.round(size * 0.23));
  return Buffer.from(`<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
 <defs><pattern id="tile" patternUnits="userSpaceOnUse" width="${w}" height="${h}" patternTransform="rotate(-25)">
 <text x="4%" y="${h * 0.7}" font-family="sans-serif" font-weight="bold" font-size="${Math.min(font, w / (label.length * 0.85))}" fill="white" stroke="black" stroke-width="${font * 0.03}" opacity=".56">${text}</text></pattern></defs>
 <rect width="100%" height="100%" fill="url(#tile)"/></svg>`);
}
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
    .composite([{ input: watermark(width, height, label) }])
    .webp({ quality: 82 })
    .toBuffer();
  return { bytes, width, height, mime: "image/webp", durationMs: null };
};
