import { defineConfig } from "vitest/config";

// Backend tests: `npm test`. They run against a MongoDB started in memory on this machine
// (test/global-setup.ts) and never read .env: test/setup.ts sets every value they need.
export default defineConfig({
  // Do not load any .env file into the test run.
  envDir: false,
  test: {
    include: ["test/**/*.test.ts"],
    globalSetup: ["test/global-setup.ts"],
    setupFiles: ["test/setup.ts"],
    // One test file at a time: they share the in-memory database, which is emptied before every test.
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 60_000
  }
});
