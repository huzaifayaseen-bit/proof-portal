import next from "eslint-config-next/core-web-vitals";
import ts from "eslint-config-next/typescript";
const config = [
  ...next,
  ...ts,
  {
    ignores: [
      "node_modules/**",
      ".next/**",
      ".data/**",
      ".agents/skills/**",
      "coverage/**",
      "dist/**",
      "build/**",
      "**/*.min.js",
      "next-env.d.ts",
      "playwright-report/**",
      "test-results/**",
    ],
  },
];

export default config;
