import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadBfaConfig } from "../../src/server/bfa/config";

const ENV_KEYS = [
  "BFA_API_BASE_URL",
  "BFA_API_KEY",
  "BFA_SEARCH_REGION",
  "BFA_REQUEST_DELAY_MS",
] as const;

describe("loadBfaConfig", () => {
  let savedEnv: Record<string, string | undefined>;

  beforeEach(() => {
    savedEnv = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
    for (const k of ENV_KEYS) delete process.env[k];
  });

  afterEach(() => {
    for (const k of ENV_KEYS) {
      if (savedEnv[k] === undefined) delete process.env[k];
      else process.env[k] = savedEnv[k];
    }
  });

  it("throws a clear error when BFA_SEARCH_REGION is unset", () => {
    expect(() => loadBfaConfig()).toThrow(/BFA_SEARCH_REGION/);
  });

  it("returns documented defaults when optional vars are unset", () => {
    process.env.BFA_SEARCH_REGION = "Hamburg";

    const config = loadBfaConfig();

    expect(config).toEqual({
      apiBaseUrl: "https://rest.arbeitsagentur.de/jobboerse/jobsuche-service",
      apiKey: "jobboerse-jobsuche",
      searchRegion: "Hamburg",
      requestDelayMs: 200,
    });
  });

  it("uses explicitly set values over defaults", () => {
    process.env.BFA_SEARCH_REGION = "München";
    process.env.BFA_API_BASE_URL = "https://example.test/api";
    process.env.BFA_API_KEY = "custom-key";
    process.env.BFA_REQUEST_DELAY_MS = "500";

    const config = loadBfaConfig();

    expect(config).toEqual({
      apiBaseUrl: "https://example.test/api",
      apiKey: "custom-key",
      searchRegion: "München",
      requestDelayMs: 500,
    });
  });
});
