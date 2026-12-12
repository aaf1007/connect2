import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  use: { baseURL: "http://localhost:3000" },
  webServer: [
    { command: "pnpm dev:api", url: "http://localhost:8000/health" },
    { command: "pnpm dev:web", url: "http://localhost:3000" },
  ],
});
