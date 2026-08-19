import { Client } from "pg";
import { afterEach, describe, expect, it } from "vitest";
import { prisma } from "../../src/server/db/client";
import {
  finishScraperRun,
  getLatestScraperRun,
  reconcileStaleRun,
  startScraperRun,
} from "../../src/server/db/scraper-run";
import { resetDb } from "./helpers/reset-db";

// Must match RUN_LOCK_KEY in src/server/bfa/import.ts.
const RUN_LOCK_KEY = 918273645;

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

  it("getLatestScraperRun returns null when no ScraperRun row exists", async () => {
    await expect(getLatestScraperRun()).resolves.toBeNull();
  });

  it("getLatestScraperRun returns the most-recently-started row when multiple exist", async () => {
    const older = await startScraperRun({ wo: "Hamburg" });
    // Ensure a distinct startedAt ordering even if the clock resolution is coarse.
    await new Promise((resolve) => setTimeout(resolve, 10));
    const newer = await startScraperRun({ wo: "Berlin" });

    const latest = await getLatestScraperRun();

    expect(latest?.id).toBe(newer.id);
    expect(latest?.id).not.toBe(older.id);
  });

  describe("reconcileStaleRun", () => {
    let lockHolder: Client | undefined;

    afterEach(async () => {
      if (lockHolder) {
        await lockHolder.query("SELECT pg_advisory_unlock($1)", [RUN_LOCK_KEY]);
        await lockHolder.end();
        lockHolder = undefined;
      }
    });

    it("is a no-op when no row exists", async () => {
      await expect(reconcileStaleRun()).resolves.toBeNull();
    });

    it("is a no-op when the latest row is SUCCESS", async () => {
      const run = await startScraperRun({ wo: "Hamburg" });
      await finishScraperRun(run.id, {
        status: "SUCCESS",
        vacanciesFoundCount: 1,
        companiesCreatedCount: 1,
        autoExcludedCount: 0,
        duplicatesSkippedCount: 0,
      });

      await expect(reconcileStaleRun()).resolves.toBeNull();
      const stored = await prisma.scraperRun.findUniqueOrThrow({
        where: { id: run.id },
      });
      expect(stored.status).toBe("SUCCESS");
    });

    it("is a no-op when the latest row is FAILED", async () => {
      const run = await startScraperRun({ wo: "Hamburg" });
      await finishScraperRun(run.id, {
        status: "FAILED",
        errorMessage: "boom",
        vacanciesFoundCount: 0,
        companiesCreatedCount: 0,
        autoExcludedCount: 0,
        duplicatesSkippedCount: 0,
      });

      await expect(reconcileStaleRun()).resolves.toBeNull();
    });

    it("is a no-op when the latest row is RUNNING but a concurrent connection genuinely holds the lock", async () => {
      await startScraperRun({ wo: "Hamburg" });
      lockHolder = new Client({ connectionString: process.env.DATABASE_URL });
      await lockHolder.connect();
      await lockHolder.query("SELECT pg_try_advisory_lock($1)", [RUN_LOCK_KEY]);

      const result = await reconcileStaleRun();

      expect(result).toBeNull();
      const stored = await prisma.scraperRun.findFirst({
        orderBy: { startedAt: "desc" },
      });
      expect(stored?.status).toBe("RUNNING");
    });

    it("is a no-op for a freshly-started RUNNING row even with no lock currently held - a spawned worker needs real boot time (module load, Prisma connect) before it reaches its own acquireRunLock() call, and that startup window must not be mistaken for a crash", async () => {
      const run = await startScraperRun({ wo: "Hamburg" });

      const result = await reconcileStaleRun();

      expect(result).toBeNull();
      const stored = await prisma.scraperRun.findUniqueOrThrow({
        where: { id: run.id },
      });
      expect(stored.status).toBe("RUNNING");
    });

    it("flips a RUNNING row with no active lock-holder to FAILED with the fixed message once it's past the startup grace period, preserving counters/warnings", async () => {
      const run = await startScraperRun({ wo: "Hamburg" });
      await prisma.scraperRun.update({
        where: { id: run.id },
        data: { startedAt: new Date(Date.now() - 60_000) },
      });

      const result = await reconcileStaleRun();

      expect(result?.id).toBe(run.id);
      expect(result?.status).toBe("FAILED");
      expect(result?.errorMessage).toBe(
        "Lauf abgebrochen: Prozess reagiert nicht mehr (Sperre nicht mehr gehalten).",
      );
      expect(result?.vacanciesFoundCount).toBe(0);
      expect(result?.companiesCreatedCount).toBe(0);
      expect(result?.autoExcludedCount).toBe(0);
      expect(result?.duplicatesSkippedCount).toBe(0);
      expect(result?.finishedAt).toBeInstanceOf(Date);
    });
  });
});
