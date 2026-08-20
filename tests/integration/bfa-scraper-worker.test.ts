import { Client } from "pg";
import { afterEach, describe, expect, it } from "vitest";
import type { BfaClient, JobDetails, JobSummary } from "../../src/server/bfa/client";
import type { BfaConfig } from "../../src/server/bfa/config";
import { prisma } from "../../src/server/db/client";
import { startScraperRun } from "../../src/server/db/scraper-run";
import { runScraperOnce } from "../../src/worker/bfa-scraper";
import { resetDb } from "./helpers/reset-db";

const RUN_LOCK_KEY = 918273645; // must match src/server/bfa/import.ts

const config: BfaConfig = {
  apiBaseUrl: "https://bfa.test/jobsuche-service",
  apiKey: "test-key",
  searchRegion: "Hamburg",
  requestDelayMs: 0,
  searchRadiusKm: null,
  excludeStaffingAgencies: false,
  onlyRegularJobs: false,
  workingTime: "ANY",
  minAgeDays: 45,
};

function daysAgo(n: number): string {
  const d = new Date(Date.now() - n * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

// `refnr` doubles as the fixture's identifier - getJobDetails is called
// with client.searchJobs' returned refnr (the live API has no separate
// hash id in the search result, see src/server/bfa/client.ts's header
// note).
function summary(overrides: Partial<JobSummary> & { refnr: string }): JobSummary {
  return {
    arbeitgeber: `Firma ${overrides.refnr}`,
    kundennummerHash: `kh-${overrides.refnr}`,
    arbeitsort: { ort: "Hamburg" },
    ...overrides,
  };
}

function details(overrides: Partial<JobDetails> & { refnr: string }): JobDetails {
  return {
    stellenangebotsTitel: `Titel ${overrides.refnr}`,
    ersteVeroeffentlichungsdatum: daysAgo(60),
    arbeitgeberKundennummerHash: `kh-${overrides.refnr}`,
    listingUrl: `https://www.arbeitsagentur.de/jobsuche/jobdetail/${overrides.refnr}`,
    ...overrides,
  };
}

describe("bfa-scraper worker", () => {
  afterEach(async () => {
    await resetDb(
      "ScraperRun",
      "PipelineStageChange",
      "OutreachSequence",
      "Vacancy",
      "Company",
    );
  });

  it("excludes a posting whose ersteVeroeffentlichungsdatum is <=45 days old - no Vacancy row", async () => {
    const client: BfaClient = {
      async searchJobs() {
        return {
          stellenangebote: [summary({ refnr: "young" })],
          maxErgebnisse: 1,
        };
      },
      async getJobDetails(refnr) {
        return details({ refnr, ersteVeroeffentlichungsdatum: daysAgo(10) });
      },
      async getEmployerLogo() {
        return null;
      },
    };

    const run = await runScraperOnce(client, config);

    expect(run.status).toBe("SUCCESS");
    const vacancies = await prisma.vacancy.findMany();
    expect(vacancies).toHaveLength(0);
    const companies = await prisma.company.findMany();
    expect(companies).toHaveLength(0);
  });

  it("skips a posting whose getJobDetails throws, logs a warning, and still imports the rest", async () => {
    const client: BfaClient = {
      async searchJobs() {
        return {
          stellenangebote: [
            summary({ refnr: "broken" }),
            summary({ refnr: "ok" }),
          ],
          maxErgebnisse: 2,
        };
      },
      async getJobDetails(refnr) {
        if (refnr === "broken") {
          throw new Error("BfA API returned 500");
        }
        return details({ refnr });
      },
      async getEmployerLogo() {
        return null;
      },
    };

    const run = await runScraperOnce(client, config);

    expect(run.status).toBe("SUCCESS");
    expect(Array.isArray(run.warnings) ? run.warnings.length : 0).toBeGreaterThan(
      0,
    );

    const companies = await prisma.company.findMany();
    expect(companies).toHaveLength(1);
    expect(companies[0].name).toBe("Firma ok");

    const vacancies = await prisma.vacancy.findMany();
    expect(vacancies).toHaveLength(1);
  });

  it("still creates the company when getEmployerLogo throws or returns a non-404 failure", async () => {
    const client: BfaClient = {
      async searchJobs() {
        return {
          stellenangebote: [summary({ refnr: "nologo" })],
          maxErgebnisse: 1,
        };
      },
      async getJobDetails(refnr) {
        return details({ refnr });
      },
      async getEmployerLogo() {
        throw new Error("logo service unavailable");
      },
    };

    const run = await runScraperOnce(client, config);

    expect(run.status).toBe("SUCCESS");
    const companies = await prisma.company.findMany();
    expect(companies).toHaveLength(1);
    const vacancies = await prisma.vacancy.findMany();
    expect(vacancies).toHaveLength(1);
  });

  it("keeps rows written earlier in the run when a later item's data crashes the write, and marks the run FAILED", async () => {
    const ITEM_COUNT = 10;
    const POISON_INDEX = 6;
    const postings = Array.from({ length: ITEM_COUNT }, (_, i) =>
      summary({ refnr: `item-${i}` }),
    );

    const client: BfaClient = {
      async searchJobs() {
        return { stellenangebote: postings, maxErgebnisse: ITEM_COUNT };
      },
      async getJobDetails(refnr) {
        const index = Number(refnr.split("-")[1]);
        if (index === POISON_INDEX) {
          // Not a fetch failure (Edge Case 3's tolerated case) - the fetch
          // itself succeeds, but the returned data is invalid (missing
          // required title), which crashes the write and is not caught
          // per-item. This is the realistic "no whole-run transaction"
          // scenario (FR-010/SC-004): a later, unexpected write failure
          // must not roll back the writes already made for earlier items.
          return details({
            refnr,
            stellenangebotsTitel: undefined as unknown as string,
          });
        }
        return details({ refnr });
      },
      async getEmployerLogo() {
        return null;
      },
    };

    const run = await runScraperOnce(client, config);

    expect(run.status).toBe("FAILED");
    expect(run.errorMessage).toBeTruthy();

    // Items 0..POISON_INDEX-1 got a full Company+Vacancy pair written.
    // The poisoned item's own Company is resolved (findOrCreateCompany
    // succeeds) before its Vacancy write throws, so it exists without a
    // Vacancy - still evidence that nothing already written was rolled
    // back (FR-010/SC-004), just not a full pair for that one item.
    const companies = await prisma.company.findMany();
    expect(companies).toHaveLength(POISON_INDEX + 1);
    const vacancies = await prisma.vacancy.findMany();
    expect(vacancies).toHaveLength(POISON_INDEX);
  });

  it("exits as a controlled no-op when another run already holds the advisory lock", async () => {
    const lockHolder = new Client({ connectionString: process.env.DATABASE_URL });
    await lockHolder.connect();
    await lockHolder.query("SELECT pg_try_advisory_lock($1)", [RUN_LOCK_KEY]);

    try {
      const client: BfaClient = {
        async searchJobs() {
          throw new Error("searchJobs should never be called while locked");
        },
        async getJobDetails() {
          throw new Error("getJobDetails should never be called while locked");
        },
        async getEmployerLogo() {
          return null;
        },
      };

      const run = await runScraperOnce(client, config);

      expect(run.status).toBe("FAILED");
      expect(run.errorMessage).toBe("another run is already in progress");

      const companies = await prisma.company.findMany();
      expect(companies).toHaveLength(0);
      const vacancies = await prisma.vacancy.findMany();
      expect(vacancies).toHaveLength(0);
    } finally {
      await lockHolder.query("SELECT pg_advisory_unlock($1)", [RUN_LOCK_KEY]);
      await lockHolder.end();
    }
  });

  it("auto-excludes an employer with 5+ postings as a real worker outcome, leaves a <=4 employer undecided", async () => {
    const bigEmployerPostings = Array.from({ length: 5 }, (_, i) =>
      summary({
        refnr: `big-${i}`,
        arbeitgeber: "Grossrecruiter GmbH",
        kundennummerHash: "kh-big",
      }),
    );
    const smallEmployerPostings = Array.from({ length: 3 }, (_, i) =>
      summary({
        refnr: `small-${i}`,
        arbeitgeber: "Kleinbetrieb GmbH",
        kundennummerHash: "kh-small",
      }),
    );

    const client: BfaClient = {
      async searchJobs() {
        return {
          stellenangebote: [...bigEmployerPostings, ...smallEmployerPostings],
          maxErgebnisse: 8,
        };
      },
      async getJobDetails(refnr) {
        return details({
          refnr,
          arbeitgeberKundennummerHash: refnr.startsWith("big-")
            ? "kh-big"
            : "kh-small",
        });
      },
      async getEmployerLogo() {
        return null;
      },
    };

    const run = await runScraperOnce(client, config);

    expect(run.status).toBe("SUCCESS");
    expect(run.autoExcludedCount).toBe(1);

    const bigCompany = await prisma.company.findFirstOrThrow({
      where: { name: "Grossrecruiter GmbH" },
    });
    expect(bigCompany.qualified).toBe(false);
    expect(bigCompany.exclusionReason).toBe("FUENF_PLUS_VAKANZEN");

    const smallCompany = await prisma.company.findFirstOrThrow({
      where: { name: "Kleinbetrieb GmbH" },
    });
    expect(smallCompany.qualified).toBeNull();

    const bigVacancies = await prisma.vacancy.findMany({
      where: { companyId: bigCompany.id },
    });
    expect(bigVacancies).toHaveLength(5);
    const smallVacancies = await prisma.vacancy.findMany({
      where: { companyId: smallCompany.id },
    });
    expect(smallVacancies).toHaveLength(3);
  });

  it("reuses options.existingRunId instead of creating a second ScraperRun row", async () => {
    const preCreated = await startScraperRun({ triggeredBy: "web-ui" });

    const client: BfaClient = {
      async searchJobs() {
        return { stellenangebote: [summary({ refnr: "reuse" })], maxErgebnisse: 1 };
      },
      async getJobDetails(refnr) {
        return details({ refnr });
      },
      async getEmployerLogo() {
        return null;
      },
    };

    const run = await runScraperOnce(client, config, {
      existingRunId: preCreated.id,
    });

    expect(run.id).toBe(preCreated.id);
    expect(run.status).toBe("SUCCESS");
    const allRuns = await prisma.scraperRun.findMany();
    expect(allRuns).toHaveLength(1);
  });

  it("still acquires and enforces its own advisory lock when options.existingRunId is given - reusing a pre-created row must not bypass concurrency protection", async () => {
    const preCreated = await startScraperRun({ triggeredBy: "web-ui" });

    const lockHolder = new Client({ connectionString: process.env.DATABASE_URL });
    await lockHolder.connect();
    await lockHolder.query("SELECT pg_try_advisory_lock($1)", [RUN_LOCK_KEY]);

    try {
      const client: BfaClient = {
        async searchJobs() {
          throw new Error("searchJobs should never be called while locked");
        },
        async getJobDetails() {
          throw new Error("getJobDetails should never be called while locked");
        },
        async getEmployerLogo() {
          return null;
        },
      };

      const run = await runScraperOnce(client, config, {
        existingRunId: preCreated.id,
      });

      expect(run.id).toBe(preCreated.id);
      expect(run.status).toBe("FAILED");
      expect(run.errorMessage).toBe("another run is already in progress");
    } finally {
      await lockHolder.query("SELECT pg_advisory_unlock($1)", [RUN_LOCK_KEY]);
      await lockHolder.end();
    }
  });
});
