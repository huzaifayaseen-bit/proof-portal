import sharp from "sharp";
import { fallback, type RenderSettings } from "@/domain/validation/watermark";
export type Mark = string | { settings: RenderSettings; logo?: Buffer };
export async function overlay(width: number, height: number, mark: Mark) {
  const s = typeof mark === "string" ? fallback(mark) : mark.settings;
  const edge = Math.min(width, height);
  const alpha = s.opacity / 100;
  if (s.style === "logo") {
    if (typeof mark === "string" || !mark.logo) throw Error("Logo unavailable");
    const limit = Math.max(1, Math.round((edge * s.size) / 100));
    const { data, info } = await sharp(mark.logo)
      .resize(limit, limit, { fit: "inside" })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    for (let i = 3; i < data.length; i += 4)
      data[i] = Math.round(data[i]! * alpha);
    const inset = Math.floor(edge * 0.04);
    const left = s.position.endsWith("left")
      ? inset
      : width - inset - info.width;
    const top = s.position.startsWith("top")
      ? inset
      : height - inset - info.height;
    return sharp({
      create: { width, height, channels: 4, background: "#00000000" },
    })
      .composite([{ input: data, raw: info, left, top }])
      .png()
      .toBuffer();
  }
  const label = s.text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
  const tiled = s.style === "tile";
  const font = Math.min(
    (edge * s.size) / (tiled ? 250 : 125),
    (width * 0.84) / (s.text.length * 0.78),
  );
  const w = Math.max(
    1,
    Math.min(width * 0.95, font * (s.text.length * 0.8 + 3)),
  );
  const h = Math.max(1, font * 4.8);
  const text =
    '<text x="' +
    (tiled ? w : width) / 2 +
    '" y="' +
    ((tiled ? h : height) / 2 + font * 0.34) +
    '" text-anchor="middle" font-family="sans-serif" font-weight="bold" font-size="' +
    font +
    '" fill="white" stroke="black" stroke-width="' +
    font * 0.035 +
    '" opacity="' +
    alpha +
    '">' +
    label +
    "</text>";
  const body = tiled
    ? '<defs><pattern id="tile" patternUnits="userSpaceOnUse" width="' +
      w +
      '" height="' +
      h +
      '" patternTransform="rotate(-25)">' +
      text +
      '</pattern></defs><rect width="100%" height="100%" fill="url(#tile)"/>'
    : text;
  return sharp(
    Buffer.from(
      '<svg width="' +
        width +
        '" height="' +
        height +
        '" xmlns="http://www.w3.org/2000/svg">' +
        body +
        "</svg>",
    ),
  )
    .png()
    .toBuffer();
}
