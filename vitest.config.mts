import { readFileSync } from "node:fs";
import { parse } from "dotenv";
import { defineConfig } from "vitest/config";

// dotenv.parse (not vite's loadEnv) is deliberate: loadEnv lets an existing
// process.env value win over the .env file, which is exactly wrong here -
// docker-compose.yml always sets DATABASE_URL to the dev "hrcrm" database
// for the app container, and that must NOT leak into the test run (it
// would make every afterEach's resetDb() truncate the real dev database).
const testEnv = {
  ...parse(readFileSync(".env.test")),
  // CI has no compose network, so `db:5432` doesn't resolve there. An
  // explicit opt-in variable overrides the file without reintroducing the
  // "whatever is in process.env wins" behaviour ruled out above.
  ...(process.env.TEST_DATABASE_URL
    ? { DATABASE_URL: process.env.TEST_DATABASE_URL }
    : {}),
};

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts", "tests/integration/**/*.test.ts"],
    // Forces DATABASE_URL (hrcrm_test) for integration tests regardless of
    // what's already in process.env; unit tests ignore it.
    env: testEnv,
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
