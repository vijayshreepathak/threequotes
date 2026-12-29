import { defineConfig } from "@playwright/test";

/** Runs against a production build with a throwaway in-memory database. The server is in UTC on purpose, like Vercel. */
const port = 3123;
export default defineConfig({
  testDir: "tests/e2e", workers: 1, timeout: 60_000, retries: 0, reporter: [["list"]],
  use: { baseURL: `http://localhost:${port}`, viewport: { width: 1360, height: 900 }, trace: "retain-on-failure", launchOptions: process.env.CHROME ? { executablePath: process.env.CHROME } : {} },
  webServer: { command: `npx next start -p ${port}`, port, reuseExistingServer: false, env: { TZ: "UTC", PGLITE_DIR: "memory://", APP_URL: `http://localhost:${port}`, ...(process.env.E2E_DATABASE_URL ? { DATABASE_URL: process.env.E2E_DATABASE_URL } : {}) } },
});
