import ffmpeg from "ffmpeg-static";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { overlay } from "./overlay";
import { parseEnv } from "@/lib/env";
import { AppError } from "@/domain/errors";
import type { MediaProcessor } from "./index";
export const videoPreview: MediaProcessor = async (input, mime, label) => {
  if (
    input.toString("ascii", 4, 8) !== "ftyp" ||
    !/^(isom|iso[2-9]|mp4[12]|avc1|M4V )$/.test(input.toString("ascii", 8, 12))
  )
    throw new AppError(400, "FORMAT", "Export an H.264 MP4 and try again.");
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
          "mov",
          "-i",
          "source",
          ...args,
        ],
        { cwd: dir, timeout: 180000, windowsHide: true },
      );
    const limit = parseEnv().VIDEO_MAX_SECONDS;
    // Inspect the first real video stream before decoding the whole movie.
    const { stderr } = await run([
      "-loglevel",
      "info",
      "-map",
      "0:v:0",
      "-frames:v",
      "1",
      "-c:v",
      "copy",
      "-f",
      "null",
      "-",
    ]);
    const stream = stderr.match(
      /Stream #0:\d+[^\n]*?Video: (\w+)[^\n]*? (\d+)x(\d+)[, ]/,
    );
    const time = stderr.match(/Duration: (\d+):(\d+):([\d.]+)/);
    if (
      !stream ||
      stream[1] !== "h264" ||
      Number(stream[2]) * Number(stream[3]) > 3840 * 2160 ||
      !time
    )
      throw new AppError(
        400,
        "FORMAT",
        "Use an H.264 MP4 up to 8.3 megapixels with a readable duration.",
      );
    if (Number(time[1]) * 3600 + Number(time[2]) * 60 + Number(time[3]) > limit)
      throw new AppError(
        400,
        "DURATION",
        "Trim the video to " + limit + " seconds or less.",
      );
    const scale =
      "scale=1280:720:force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1";
    await run(["-frames:v", "1", "-vf", scale, "frame.png"]);
    const { width, height } = await sharp(join(dir, "frame.png")).metadata();
    if (!width || !height) throw Error("frame");
    await writeFile(join(dir, "mark.png"), await overlay(width, height, label));
    await run([
      "-i",
      "mark.png",
      "-filter_complex",
      "[0:v:0]" + scale + "[base];[base][1:v]overlay=0:0[v]",
      "-map",
      "[v]",
      "-map",
      "0:a:0?",
      "-t",
      String(limit + 1),
      "-fpsmax",
      "60",
      "-g",
      "48",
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
    if (
      !Number.isSafeInteger(durationMs) ||
      durationMs <= 0 ||
      durationMs > limit * 1000
    )
      throw new AppError(
        400,
        "DURATION",
        "Use a video up to " + limit + " seconds.",
      );
    return { bytes, mime: "video/mp4", width, height, durationMs };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
};
