export type BfaConfig = {
  apiBaseUrl: string;
  apiKey: string;
  searchRegion: string;
  requestDelayMs: number;
};

const DEFAULT_API_BASE_URL =
  "https://rest.arbeitsagentur.de/jobboerse/jobsuche-service";
const DEFAULT_API_KEY = "jobboerse-jobsuche";
const DEFAULT_REQUEST_DELAY_MS = 200;

/**
 * Reads the four BfA env vars (quickstart.md §1). BFA_SEARCH_REGION has no
 * default and this throws when it's unset - the worker must fail fast
 * rather than silently search an empty/wrong region.
 */
export function loadBfaConfig(): BfaConfig {
  const searchRegion = process.env.BFA_SEARCH_REGION;
  if (!searchRegion) {
    throw new Error(
      "loadBfaConfig: BFA_SEARCH_REGION is required and not set",
    );
  }

  return {
    apiBaseUrl: process.env.BFA_API_BASE_URL || DEFAULT_API_BASE_URL,
    apiKey: process.env.BFA_API_KEY || DEFAULT_API_KEY,
    searchRegion,
    requestDelayMs: process.env.BFA_REQUEST_DELAY_MS
      ? Number(process.env.BFA_REQUEST_DELAY_MS)
      : DEFAULT_REQUEST_DELAY_MS,
  };
}
