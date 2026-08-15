const FORTY_FIVE_DAYS_MS = 45 * 24 * 60 * 60 * 1000;

export type AgeCheckResult =
  | "OLDER_THAN_45_DAYS"
  | "NOT_OLDER_THAN_45_DAYS"
  | "UNDETERMINED";

/**
 * Client-side age filter (research.md §3 - the BfA API has no server-side
 * "published more than N days ago" parameter). Returns an explicit
 * UNDETERMINED (not a hard false) when the date is missing/unparseable, so
 * the caller can still import the vacancy per Story 1 Acceptance #2.
 */
export function checkAge(
  ersteVeroeffentlichungsdatum: string | null | undefined,
  today: Date = new Date(),
): AgeCheckResult {
  if (!ersteVeroeffentlichungsdatum) {
    return "UNDETERMINED";
  }

  const published = new Date(ersteVeroeffentlichungsdatum);
  if (Number.isNaN(published.getTime())) {
    return "UNDETERMINED";
  }

  const ageMs = today.getTime() - published.getTime();
  return ageMs > FORTY_FIVE_DAYS_MS
    ? "OLDER_THAN_45_DAYS"
    : "NOT_OLDER_THAN_45_DAYS";
}
