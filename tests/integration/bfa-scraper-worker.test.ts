import { Client } from "pg";
import { afterEach, describe, expect, it } from "vitest";
import type { BfaClient, JobDetails, JobSummary } from "../../src/server/bfa/client";
import type { BfaConfig } from "../../src/server/bfa/config";
import { prisma } from "../../src/server/db/client";
import { runScraperOnce } from "../../src/worker/bfa-scraper";
import { resetDb } from "./helpers/reset-db";

const RUN_LOCK_KEY = 918273645; // must match src/server/bfa/import.ts

const config: BfaConfig = {
  apiBaseUrl: "https://bfa.test/jobsuche-service",
  apiKey: "test-key",
  searchRegion: "Hamburg",
  requestDelayMs: 0,
};

function daysAgo(n: number): string {
  const d = new Date(Date.now() - n * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

function summary(overrides: Partial<JobSummary> & { hashId: string }): JobSummary {
  return {
    refnr: `refnr-${overrides.hashId}`,
    arbeitgeber: `Firma ${overrides.hashId}`,
    kundennummerHash: `kh-${overrides.hashId}`,
    aktuelleVeroeffentlichungsdatum: daysAgo(60),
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
          stellenangebote: [summary({ hashId: "young" })],
          maxErgebnisse: 1,
        };
      },
      async getJobDetails(id) {
        return details({
          refnr: `refnr-${id}`,
          ersteVeroeffentlichungsdatum: daysAgo(10),
        });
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
            summary({ hashId: "broken" }),
            summary({ hashId: "ok" }),
          ],
          maxErgebnisse: 2,
        };
      },
      async getJobDetails(id) {
        if (id === "broken") {
          throw new Error("BfA API returned 500");
        }
        return details({ refnr: `refnr-${id}` });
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
          stellenangebote: [summary({ hashId: "nologo" })],
          maxErgebnisse: 1,
        };
      },
      async getJobDetails(id) {
        return details({ refnr: `refnr-${id}` });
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

  it("keeps rows written earlier in the run when the client throws partway through, and marks the run FAILED", async () => {
    const PAGE_SIZE = 50;
    const page1 = Array.from({ length: PAGE_SIZE }, (_, i) =>
      summary({ hashId: `p1-${i}` }),
    );

    const client: BfaClient = {
      async searchJobs(params) {
        if (params.page === 1) {
          return { stellenangebote: page1, maxErgebnisse: PAGE_SIZE + 1 };
        }
        throw new Error("network error on page 2");
      },
      async getJobDetails(id) {
        return details({ refnr: `refnr-${id}` });
      },
      async getEmployerLogo() {
        return null;
      },
    };

    const run = await runScraperOnce(client, config);

    expect(run.status).toBe("FAILED");
    expect(run.errorMessage).toBeTruthy();

    const companies = await prisma.company.findMany();
    expect(companies).toHaveLength(PAGE_SIZE);
    const vacancies = await prisma.vacancy.findMany();
    expect(vacancies).toHaveLength(PAGE_SIZE);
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
});
