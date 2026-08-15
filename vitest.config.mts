import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts", "tests/integration/**/*.test.ts"],
    // Loads .env.test (DATABASE_URL for the hrcrm_test database) into
    // process.env for integration tests; unit tests ignore it.
    env: loadEnv("test", process.cwd(), ""),
    // Setup phase (T001-T004) has no test files yet; keep `npm test` green
    // until the first test lands in Phase 3.
    passWithNoTests: true,
    // Integration tests share one physical hrcrm_test database and truncate
    // tables in afterEach (research.md §2) - running test files in parallel
    // would let one file's truncation race another file's writes. Run test
    // files sequentially; still fine at this suite's size.
    fileParallelism: false,
  },
});
