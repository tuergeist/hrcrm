import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadBfaConfig } from "../../src/server/bfa/config";

const ENV_KEYS = [
  "BFA_API_BASE_URL",
  "BFA_API_KEY",
  "BFA_SEARCH_REGION",
  "BFA_REQUEST_DELAY_MS",
  "BFA_SEARCH_RADIUS_KM",
  "BFA_EXCLUDE_STAFFING",
  "BFA_ONLY_REGULAR_JOBS",
  "BFA_WORKING_TIME",
  "BFA_MIN_AGE_DAYS",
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
      searchRadiusKm: null,
      excludeStaffingAgencies: true,
      onlyRegularJobs: true,
      workingTime: "ANY",
      minAgeDays: 45,
    });
  });

  it("uses explicitly set values over defaults", () => {
    process.env.BFA_SEARCH_REGION = "München";
    process.env.BFA_API_BASE_URL = "https://example.test/api";
    process.env.BFA_API_KEY = "custom-key";
    process.env.BFA_REQUEST_DELAY_MS = "500";

    const config = loadBfaConfig();

    expect(config).toMatchObject({
      apiBaseUrl: "https://example.test/api",
      apiKey: "custom-key",
      searchRegion: "München",
      requestDelayMs: 500,
    });
  });
});

describe("loadBfaConfig — search filters", () => {
  const KEYS = [
    "BFA_SEARCH_REGION",
    "BFA_SEARCH_RADIUS_KM",
    "BFA_EXCLUDE_STAFFING",
    "BFA_ONLY_REGULAR_JOBS",
    "BFA_WORKING_TIME",
    "BFA_MIN_AGE_DAYS",
  ] as const;
  let saved: Record<string, string | undefined>;

  beforeEach(() => {
    saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
    for (const k of KEYS) delete process.env[k];
    process.env.BFA_SEARCH_REGION = "Hamburg";
  });

  afterEach(() => {
    for (const k of KEYS) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  });

  it("reads the radius as a number and leaves it null when unset", () => {
    expect(loadBfaConfig().searchRadiusKm).toBeNull();
    process.env.BFA_SEARCH_RADIUS_KM = "50";
    expect(loadBfaConfig().searchRadiusKm).toBe(50);
  });

  it("treats a non-numeric or non-positive radius as unset", () => {
    process.env.BFA_SEARCH_RADIUS_KM = "weit";
    expect(loadBfaConfig().searchRadiusKm).toBeNull();
    process.env.BFA_SEARCH_RADIUS_KM = "0";
    expect(loadBfaConfig().searchRadiusKm).toBeNull();
  });

  it("lets the staffing and job-type filters be switched off explicitly", () => {
    process.env.BFA_EXCLUDE_STAFFING = "false";
    process.env.BFA_ONLY_REGULAR_JOBS = "false";
    const config = loadBfaConfig();
    expect(config.excludeStaffingAgencies).toBe(false);
    expect(config.onlyRegularJobs).toBe(false);
  });

  it("accepts the two working-time values and falls back to ANY", () => {
    process.env.BFA_WORKING_TIME = "VOLLZEIT";
    expect(loadBfaConfig().workingTime).toBe("VOLLZEIT");
    process.env.BFA_WORKING_TIME = "TEILZEIT";
    expect(loadBfaConfig().workingTime).toBe("TEILZEIT");
    process.env.BFA_WORKING_TIME = "irgendwas";
    expect(loadBfaConfig().workingTime).toBe("ANY");
  });

  it("reads the minimum posting age, defaulting to 45 days", () => {
    expect(loadBfaConfig().minAgeDays).toBe(45);
    process.env.BFA_MIN_AGE_DAYS = "30";
    expect(loadBfaConfig().minAgeDays).toBe(30);
    process.env.BFA_MIN_AGE_DAYS = "-5";
    expect(loadBfaConfig().minAgeDays).toBe(45);
  });
});
