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

export type EmployerIdentifiable = {
  kundennummerHash?: string | null;
  arbeitgeber: string;
};

export type EmployerGroup<T> = {
  key: string;
  postings: T[];
  autoExcluded: boolean;
};

const AUTO_EXCLUDE_THRESHOLD = 5;

/**
 * The employer-identity key used for grouping (research.md §6):
 * kundennummerHash when present (stable, BA-internal ID), else the
 * normalized (trim + collapse whitespace + casefold) arbeitgeber name.
 */
export function employerKey(posting: EmployerIdentifiable): string {
  if (posting.kundennummerHash) {
    return `hash:${posting.kundennummerHash}`;
  }
  const normalized = posting.arbeitgeber.trim().replace(/\s+/g, " ").toLowerCase();
  return `name:${normalized}`;
}

/**
 * Groups postings by employer identity (research.md §6), computed once per
 * run over every fetched posting - independent of the per-vacancy age
 * filter. A group is auto-excluded ("5+ parallele Vakanzen", FR-003) when
 * it has 5 or more postings.
 */
export function groupPostingsByEmployer<T extends EmployerIdentifiable>(
  postings: T[],
): EmployerGroup<T>[] {
  const groups = new Map<string, T[]>();
  for (const posting of postings) {
    const key = employerKey(posting);
    const existing = groups.get(key);
    if (existing) {
      existing.push(posting);
    } else {
      groups.set(key, [posting]);
    }
  }

  return Array.from(groups.entries()).map(([key, groupPostings]) => ({
    key,
    postings: groupPostings,
    autoExcluded: groupPostings.length >= AUTO_EXCLUDE_THRESHOLD,
  }));
}
