/**
 * Löschfrist (retention period) in months, used to compute the auto-proposed
 * Closure.deletionDate for ABSAGE/KEINE_REAKTION outcomes (FR-012).
 *
 * PENDING: this value has not been signed off by whoever owns the
 * Löschkonzept document (research.md §9) - 24 months is a placeholder.
 * Update this constant once the real retention period is confirmed; no
 * other code needs to change.
 */
export const DELETION_RETENTION_MONTHS = 24;

/** Adds `months` calendar months to `date`, returning a new Date. */
export function addMonths(date: Date, months: number): Date {
  const result = new Date(date);
  result.setUTCMonth(result.getUTCMonth() + months);
  return result;
}

export function computeDeletionDate(closedAt: Date): Date {
  return addMonths(closedAt, DELETION_RETENTION_MONTHS);
}
