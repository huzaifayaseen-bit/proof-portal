import { execFileSync } from "node:child_process";
import ffmpeg from "ffmpeg-static";
import { mkdirSync, copyFileSync } from "node:fs";
export function sampleMovie(cut: 1 | 2) {
  return execFileSync(
    ffmpeg!,
    [
      "-v",
      "error",
      "-i",
      "public/amalfi-v" + cut + ".webp",
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=" + (cut === 1 ? 330 : 440) + ":duration=24",
      "-vf",
      "zoompan=z='1+on/2200':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=288:s=800x500:fps=12",
      "-pix_fmt",
      "yuv420p",
      "-c:v",
      "libx264",
      "-threads",
      "2",
      "-preset",
      "veryfast",
      "-c:a",
      "aac",
      "-movflags",
      "frag_keyframe+empty_moov",
      "-f",
      "mp4",
      "pipe:1",
    ],
    { windowsHide: true, maxBuffer: 16 * 1024 ** 2 },
  );
}
if (process.argv[2] === "--demo") {
  const directory = ".data/motion-demo";
  mkdirSync(directory, { recursive: true });
  copyFileSync("public/amalfi-v2.webp", directory + "/cover.webp");
  for (const cut of [1, 2] as const) {
    const input = sampleMovie(cut);
    execFileSync(
      ffmpeg!,
      [
        "-v",
        "error",
        "-y",
        "-i",
        "pipe:0",
        "-c",
        "copy",
        directory + "/cut-" + cut + ".mp4",
      ],
      { input, windowsHide: true },
    );
  }
}
