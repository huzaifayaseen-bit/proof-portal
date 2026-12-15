import type { NextConfig } from "next";
const config: NextConfig = {
  serverExternalPackages: [
    "@electric-sql/pglite",
    "ffmpeg-static",
    "sharp",
    "pg",
  ],
};
export default config;
