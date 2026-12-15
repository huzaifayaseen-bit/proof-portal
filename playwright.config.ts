import { defineConfig } from "@playwright/test";
const baseURL = "http://127.0.0.1:3157";
export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  globalSetup: "./tests/e2e/setup.ts",
  use: {
    baseURL,
    browserName: "chromium",
    launchOptions: process.env.CHROMIUM_PATH
      ? { executablePath: process.env.CHROMIUM_PATH }
      : {},
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
    {
      name: "mobile",
      use: {
        viewport: { width: 375, height: 812 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
});
