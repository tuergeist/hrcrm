import type { ScraperRunStatus } from "../../generated/prisma/enums";
import type { ScraperRunModel } from "../../generated/prisma/models/ScraperRun";
import { prisma } from "./client";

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
