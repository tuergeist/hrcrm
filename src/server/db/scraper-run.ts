import type { ScraperRunStatus } from "../../generated/prisma/enums";
import type { ScraperRunModel } from "../../generated/prisma/models/ScraperRun";
import { isRunActive } from "../bfa/import";
import { prisma } from "./client";

const STALE_RUN_ERROR_MESSAGE =
  "Lauf abgebrochen: Prozess reagiert nicht mehr (Sperre nicht mehr gehalten).";

// A freshly spawned worker (tsx transpile, module load, Prisma/pg connect)
// needs real wall-clock time before it reaches its own acquireRunLock()
// call - during that window isRunActive() legitimately reports "not held
// yet" for a run that is not stale, just still starting. Without this
// grace period, reconcileStaleRun() (called at the top of every new start
// attempt, and on every /scraper page load) would flip that row to FAILED
// out from under the still-booting, genuinely-working process - it later
// overwrites that status for real once it finishes, but the row would
// have shown a false "abgebrochen" message in the meantime. 30s is far
// longer than any observed boot time and still short enough that a truly
// crashed process surfaces as failed well within a normal page visit.
const RECONCILE_GRACE_PERIOD_MS = 30_000;

/**
 * Inserts a ScraperRun row with status=RUNNING (FR-009) - so a crashed run
 * is visible as "stuck in RUNNING", not silently missing (data-model.md).
 */
export async function startScraperRun(
  searchParams: unknown,
): Promise<ScraperRunModel> {
  return prisma.scraperRun.create({
    data: {
      status: "RUNNING",
      searchParams: searchParams as object,
    },
  });
}

export type FinishScraperRunResult = {
  status: Extract<ScraperRunStatus, "SUCCESS" | "FAILED">;
  errorMessage?: string;
  vacanciesFoundCount: number;
  companiesCreatedCount: number;
  autoExcludedCount: number;
  duplicatesSkippedCount: number;
  warnings?: string[];
};

/**
 * Sets finishedAt and the given counters/status/errorMessage/warnings on the
 * existing ScraperRun row (FR-009/FR-010). Called from the worker's finally
 * block so a thrown error still produces a FAILED row with the counters
 * accumulated up to the failure point.
 */
export async function finishScraperRun(
  runId: string,
  result: FinishScraperRunResult,
): Promise<ScraperRunModel> {
  return prisma.scraperRun.update({
    where: { id: runId },
    data: {
      finishedAt: new Date(),
      status: result.status,
      errorMessage: result.errorMessage ?? null,
      vacanciesFoundCount: result.vacanciesFoundCount,
      companiesCreatedCount: result.companiesCreatedCount,
      autoExcludedCount: result.autoExcludedCount,
      duplicatesSkippedCount: result.duplicatesSkippedCount,
      warnings: result.warnings ?? undefined,
    },
  });
}

/**
 * Reads the most-recently-started ScraperRun row, or null when the feature
 * has never been run yet (contracts/scraper-service-layer.md). Thin wrapper
 * used by /scraper's page render.
 */
export async function getLatestScraperRun(): Promise<ScraperRunModel | null> {
  return prisma.scraperRun.findFirst({ orderBy: { startedAt: "desc" } });
}

/**
 * Self-healing for a crashed worker: if the latest ScraperRun row is stuck
 * at RUNNING but no session actually holds the run lock anymore (per
 * isRunActive), flips it to FAILED with a fixed message, preserving its
 * pre-existing counters/warnings (specs/005 research.md §3). No-op (null)
 * when there's no row, the latest row isn't RUNNING, or a run is genuinely
 * still active. Idempotent - safe to call on every page view and before
 * every start attempt.
 */
export async function reconcileStaleRun(): Promise<ScraperRunModel | null> {
  const latest = await prisma.scraperRun.findFirst({
    orderBy: { startedAt: "desc" },
  });
  if (!latest || latest.status !== "RUNNING") return null;

  const age = Date.now() - latest.startedAt.getTime();
  if (age < RECONCILE_GRACE_PERIOD_MS) return null;

  if (await isRunActive()) return null;

  return finishScraperRun(latest.id, {
    status: "FAILED",
    errorMessage: STALE_RUN_ERROR_MESSAGE,
    vacanciesFoundCount: latest.vacanciesFoundCount,
    companiesCreatedCount: latest.companiesCreatedCount,
    autoExcludedCount: latest.autoExcludedCount,
    duplicatesSkippedCount: latest.duplicatesSkippedCount,
    warnings: (latest.warnings as string[] | null) ?? undefined,
  });
}
