import { createBfaClient, type BfaClient } from "../server/bfa/client";
import { loadBfaConfig, type BfaConfig } from "../server/bfa/config";
import { checkAge } from "../server/bfa/qualify";
import {
  acquireRunLock,
  findOrCreateCompany,
  importVacancyIfNew,
  releaseRunLock,
} from "../server/bfa/import";
import type { ScraperRunModel } from "../generated/prisma/models/ScraperRun";
import {
  finishScraperRun,
  startScraperRun,
} from "../server/db/scraper-run";

const PAGE_SIZE = 50;
const VEROEFFENTLICHTSEIT = 100;
const MAX_PAGES = 40;

/**
 * Runs the scraper once: paginate the BfA job search, fetch details per
 * candidate (skip + warn on a per-item failure, Edge Case 3), apply the
 * client-side >45-day age filter (import when "older" or "undetermined",
 * Story 1 Acceptance #2/#4), resolve/create the Company + Vacancy, and
 * best-effort fetch the employer logo (never blocks the import, Acceptance
 * #3). No whole-run transaction (FR-010) - each page's postings are
 * processed (and written) before the next page is fetched, so a later
 * failure leaves earlier writes in place.
 */
export async function runScraperOnce(
  client: BfaClient,
  config: BfaConfig,
): Promise<ScraperRunModel> {
  const searchParams = {
    wo: config.searchRegion,
    veroeffentlichtseit: VEROEFFENTLICHTSEIT,
    size: PAGE_SIZE,
  };

  const run = await startScraperRun(searchParams);

  const warnings: string[] = [];
  let vacanciesFoundCount = 0;
  let companiesCreatedCount = 0;
  const autoExcludedCount = 0;
  let duplicatesSkippedCount = 0;

  try {
    const locked = await acquireRunLock();
    if (!locked) {
      return await finishScraperRun(run.id, {
        status: "FAILED",
        errorMessage: "another run is already in progress",
        vacanciesFoundCount,
        companiesCreatedCount,
        autoExcludedCount,
        duplicatesSkippedCount,
        warnings,
      });
    }

    {
      let page = 1;
      while (page <= MAX_PAGES) {
        const result = await client.searchJobs({
          wo: config.searchRegion,
          veroeffentlichtseit: VEROEFFENTLICHTSEIT,
          page,
          size: PAGE_SIZE,
        });
        vacanciesFoundCount += result.stellenangebote.length;

        for (const posting of result.stellenangebote) {
          let jobDetails;
          try {
            jobDetails = await client.getJobDetails(posting.hashId);
          } catch (err) {
            warnings.push(
              `getJobDetails failed for ${posting.hashId}: ${err instanceof Error ? err.message : String(err)}`,
            );
            continue;
          }

          const age = checkAge(jobDetails.ersteVeroeffentlichungsdatum);
          if (age === "NOT_OLDER_THAN_45_DAYS") {
            continue;
          }

          const { company, wasCreated } = await findOrCreateCompany({
            name: posting.arbeitgeber,
            location: posting.arbeitsort?.ort ?? "",
            source: "BA",
          });
          if (wasCreated) {
            companiesCreatedCount++;
          }

          const { wasCreated: vacancyWasCreated } = await importVacancyIfNew({
            companyId: company.id,
            title: jobDetails.stellenangebotsTitel,
            onlineSince:
              jobDetails.ersteVeroeffentlichungsdatum != null
                ? new Date(jobDetails.ersteVeroeffentlichungsdatum)
                : null,
            listingUrl: jobDetails.listingUrl,
          });
          if (!wasCreated || !vacancyWasCreated) {
            duplicatesSkippedCount++;
          }

          const logoHash = jobDetails.arbeitgeberKundennummerHash;
          if (logoHash) {
            try {
              await client.getEmployerLogo(logoHash);
            } catch (err) {
              warnings.push(
                `getEmployerLogo failed for ${logoHash}: ${err instanceof Error ? err.message : String(err)}`,
              );
            }
          }
        }

        if (result.stellenangebote.length < PAGE_SIZE) {
          break;
        }
        page++;
      }
    }

    return await finishScraperRun(run.id, {
      status: "SUCCESS",
      vacanciesFoundCount,
      companiesCreatedCount,
      autoExcludedCount,
      duplicatesSkippedCount,
      warnings,
    });
  } catch (err) {
    return finishScraperRun(run.id, {
      status: "FAILED",
      errorMessage: err instanceof Error ? err.message : String(err),
      vacanciesFoundCount,
      companiesCreatedCount,
      autoExcludedCount,
      duplicatesSkippedCount,
      warnings,
    });
  } finally {
    await releaseRunLock();
  }
}

async function main(): Promise<void> {
  const config = loadBfaConfig();
  const client = createBfaClient(config);

  const run = await runScraperOnce(client, config);

  console.log(
    `ScraperRun ${run.id}: status=${run.status} found=${run.vacanciesFoundCount} created=${run.companiesCreatedCount} autoExcluded=${run.autoExcludedCount} duplicatesSkipped=${run.duplicatesSkippedCount}`,
  );

  process.exit(run.status === "SUCCESS" ? 0 : 1);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
