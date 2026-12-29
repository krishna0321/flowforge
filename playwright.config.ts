import { defineConfig } from "@playwright/test";
export default defineConfig({
  testMatch: "**/*.spec.ts",
  use: {
    baseURL: "http://127.0.0.1:4897",
    launchOptions: { executablePath: process.env.CHROMIUM },
  },
  webServer: [
    {
      command: "node server/api.ts",
      env: { PORT: "4897", DB: ":memory:" },
      url: "http://127.0.0.1:4897/api/health",
    },
    {
      command: "node server/api.ts",
      env: { PORT: "4898", DB: ":memory:", DEMO: "1" },
      url: "http://127.0.0.1:4898/api/health",
    },
  ],
});
