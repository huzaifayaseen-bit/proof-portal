import ffmpeg from "ffmpeg-static";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { watermark } from "./image-processor";
import type { MediaProcessor } from "./index";
export const videoPreview: MediaProcessor = async (input, mime, label) => {
  const webm = mime === "video/webm";
  if (
    webm
      ? input.readUInt32BE(0) !== 0x1a45dfa3
      : input.toString("ascii", 4, 8) !== "ftyp"
  )
    throw Error("format");
  const dir = await mkdtemp(join(tmpdir(), "portal-"));
  try {
    await writeFile(join(dir, "source"), input);
    const run = (args: string[]) =>
      promisify(execFile)(
        ffmpeg ?? "ffmpeg",
        [
          "-nostdin",
          "-hide_banner",
          "-loglevel",
          "error",
          "-protocol_whitelist",
          "file",
          "-f",
          webm ? "matroska" : "mov",
          "-i",
          "source",
          ...args,
        ],
        { cwd: dir, timeout: 180000, windowsHide: true },
      );
    const scale =
      "scale=1280:720:force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1";
    await run(["-frames:v", "1", "-vf", scale, "frame.png"]);
    const { width, height } = await sharp(join(dir, "frame.png")).metadata();
    if (!width || !height) throw Error("frame");
    await sharp(watermark(width, height, label))
      .png()
      .toFile(join(dir, "mark.png"));
    await run([
      "-i",
      "mark.png",
      "-filter_complex",
      "[0:v:0]" + scale + "[base];[base][1:v]overlay=0:0[v]",
      "-map",
      "[v]",
      "-map",
      "0:a:0?",
      "-map_metadata",
      "-1",
      "-c:v",
      "libx264",
      "-threads",
      "2",
      "-preset",
      "veryfast",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-movflags",
      "+faststart",
      "preview.mp4",
    ]);
    // Read the final MP4 movie header. Encoder progress ends at the last packet's decode timestamp.
    const bytes = await readFile(join(dir, "preview.mp4"));
    const header = bytes.indexOf("mvhd");
    if (header < 0) throw Error("Missing movie header");
    const extended = bytes[header + 4] === 1;
    const scaleOffset = header + (extended ? 24 : 16);
    const ticks = extended
      ? Number(bytes.readBigUInt64BE(scaleOffset + 4))
      : bytes.readUInt32BE(scaleOffset + 4);
    const durationMs = Math.round(
      (1000 * ticks) / bytes.readUInt32BE(scaleOffset),
    );
    if (!(durationMs > 0)) throw Error("duration");
    return { bytes, mime: "video/mp4", width, height, durationMs };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
};
