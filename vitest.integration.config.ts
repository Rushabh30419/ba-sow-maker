import { defineConfig } from "vitest/config";
import path from "node:path";

// Integration tests talk to a real Postgres. They are a separate project from
// the unit suite because they need a database, take seconds rather than
// milliseconds, and must not run in parallel against one schema.
export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/__integration__/**/*.test.ts"],
    globals: false,
    globalSetup: ["src/lib/__integration__/setup.ts"],
    // One file at a time: these share a database and truncate between tests.
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
});
