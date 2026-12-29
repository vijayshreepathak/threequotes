import { defineConfig } from "vitest/config";
import path from "node:path";
export default defineConfig({
  resolve: { alias: { "server-only": path.resolve(__dirname, "tests/empty.ts"), "@": path.resolve(__dirname, "src") } },
  test: { include: ["tests/*.test.ts"], env: { PGLITE_DIR: "memory://" }, testTimeout: 60000, hookTimeout: 60000 },
});
