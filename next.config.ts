import type { NextConfig } from "next";
const config: NextConfig = {
  serverExternalPackages: [
    "@electric-sql/pglite",
    "ffmpeg-static",
    "sharp",
    "pg",
    "@napi-rs/canvas",
    "pdfjs-dist",
  ],
};
export default config;
