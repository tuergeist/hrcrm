/** Working-time filter; maps to the API's `arbeitszeit` values vz/tz. */
export type WorkingTimeFilter = "ANY" | "VOLLZEIT" | "TEILZEIT";

export type BfaConfig = {
  apiBaseUrl: string;
  apiKey: string;
  searchRegion: string;
  requestDelayMs: number;
  /** `umkreis` in km around the region; `null` = the place itself only. */
  searchRadiusKm: number | null;
  /** Drops Zeitarbeit and private Arbeitsvermittlung (`zeitarbeit`/`pav`). */
  excludeStaffingAgencies: boolean;
  /** `angebotsart=1` - no Ausbildung, Praktikum or duales Studium. */
  onlyRegularJobs: boolean;
  workingTime: WorkingTimeFilter;
  /**
   * Minimum age of a posting in days. Filtered client-side: the API only
   * knows `veroeffentlichtseit` ("published within the last N days"), which
   * is the opposite direction (research.md §3).
   */
  minAgeDays: number;
};

const DEFAULT_API_BASE_URL =
  "https://rest.arbeitsagentur.de/jobboerse/jobsuche-service";
const DEFAULT_API_KEY = "jobboerse-jobsuche";
const DEFAULT_REQUEST_DELAY_MS = 200;
const DEFAULT_MIN_AGE_DAYS = 45;

/** A positive integer from an env var, else `null`. */
function positiveInt(value: string | undefined): number | null {
  if (!value) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : null;
}

/** Defaults to `true`; only an explicit "false"/"0" switches a filter off. */
function boolWithDefaultTrue(value: string | undefined): boolean {
  return !(value === "false" || value === "0");
}

function workingTime(value: string | undefined): WorkingTimeFilter {
  return value === "VOLLZEIT" || value === "TEILZEIT" ? value : "ANY";
}

/**
 * Reads the BfA env vars (quickstart.md §1). BFA_SEARCH_REGION has no
 * default and this throws when it's unset - the worker must fail fast
 * rather than silently search an empty/wrong region. Every other var is
 * optional; the search filters default to what the outbound workflow wants
 * (readme.md §1/§3: regular jobs, no staffing agencies, older than 45 days)
 * and `/scraper` overrides them per run.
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
    searchRadiusKm: positiveInt(process.env.BFA_SEARCH_RADIUS_KM),
    excludeStaffingAgencies: boolWithDefaultTrue(
      process.env.BFA_EXCLUDE_STAFFING,
    ),
    onlyRegularJobs: boolWithDefaultTrue(process.env.BFA_ONLY_REGULAR_JOBS),
    workingTime: workingTime(process.env.BFA_WORKING_TIME),
    minAgeDays: positiveInt(process.env.BFA_MIN_AGE_DAYS) ?? DEFAULT_MIN_AGE_DAYS,
  };
}
