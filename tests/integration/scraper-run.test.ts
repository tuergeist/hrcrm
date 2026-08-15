import { afterEach, describe, expect, it } from "vitest";
import { prisma } from "../../src/server/db/client";
import {
  finishScraperRun,
  startScraperRun,
} from "../../src/server/db/scraper-run";
import { resetDb } from "./helpers/reset-db";

describe("scraper-run", () => {
  afterEach(async () => {
    await resetDb("ScraperRun");
  });

  it("startScraperRun inserts a RUNNING row with the given searchParams", async () => {
    const searchParams = { wo: "Hamburg", veroeffentlichtseit: 100 };

    const run = await startScraperRun(searchParams);

    expect(run.status).toBe("RUNNING");
    expect(run.startedAt).toBeInstanceOf(Date);
    expect(run.searchParams).toEqual(searchParams);
    expect(run.finishedAt).toBeNull();

    const stored = await prisma.scraperRun.findUniqueOrThrow({
      where: { id: run.id },
    });
    expect(stored.status).toBe("RUNNING");
  });

  it("finishScraperRun sets finishedAt, status, counters, errorMessage, and warnings on the same row", async () => {
    const run = await startScraperRun({ wo: "Hamburg" });

    const finished = await finishScraperRun(run.id, {
      status: "SUCCESS",
      vacanciesFoundCount: 12,
      companiesCreatedCount: 3,
      autoExcludedCount: 1,
      duplicatesSkippedCount: 5,
      warnings: ["logo fetch failed for X"],
    });

    expect(finished.id).toBe(run.id);
    expect(finished.status).toBe("SUCCESS");
    expect(finished.finishedAt).toBeInstanceOf(Date);
    expect(finished.vacanciesFoundCount).toBe(12);
    expect(finished.companiesCreatedCount).toBe(3);
    expect(finished.autoExcludedCount).toBe(1);
    expect(finished.duplicatesSkippedCount).toBe(5);
    expect(finished.warnings).toEqual(["logo fetch failed for X"]);
    expect(finished.errorMessage).toBeNull();
  });

  it("finishScraperRun records a FAILED status with an errorMessage", async () => {
    const run = await startScraperRun({ wo: "Hamburg" });

    const finished = await finishScraperRun(run.id, {
      status: "FAILED",
      errorMessage: "another run is already in progress",
      vacanciesFoundCount: 0,
      companiesCreatedCount: 0,
      autoExcludedCount: 0,
      duplicatesSkippedCount: 0,
    });

    expect(finished.status).toBe("FAILED");
    expect(finished.errorMessage).toBe("another run is already in progress");
  });
});
