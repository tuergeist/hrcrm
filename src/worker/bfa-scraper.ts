import {
  createBfaClient,
  type BfaClient,
  type JobSummary,
  type SearchJobsParams,
} from "../server/bfa/client";
import { loadBfaConfig, type BfaConfig } from "../server/bfa/config";
import { checkAge, employerKey, groupPostingsByEmployer } from "../server/bfa/qualify";
import {
  acquireRunLock,
  findOrCreateCompany,
  importVacancyIfNew,
  releaseRunLock,
} from "../server/bfa/import";
import { setQualification } from "../server/db/company";
import type { ScraperRunModel } from "../generated/prisma/models/ScraperRun";
import {
  finishScraperRun,
  startScraperRun,
} from "../server/db/scraper-run";

const PAGE_SIZE = 50;
const VEROEFFENTLICHTSEIT = 100;
const MAX_PAGES = 40;

function sleep(ms: number): Promise<void> {
  return ms > 0 ? new Promise((resolve) => setTimeout(resolve, ms)) : Promise.resolve();
}

/**
 * The search filters of this run, identical for every page and for both
 * passes - built once so the grouping pass and the processing pass can
 * never drift apart. `minAgeDays` is not among them: the API has no
 * "older than" filter, that one is applied client-side per posting.
 */
function searchFiltersOf(config: BfaConfig): Omit<SearchJobsParams, "page"> {
  return {
    wo: config.searchRegion,
    veroeffentlichtseit: VEROEFFENTLICHTSEIT,
    size: PAGE_SIZE,
    umkreis: config.searchRadiusKm,
    excludeStaffingAgencies: config.excludeStaffingAgencies,
    onlyRegularJobs: config.onlyRegularJobs,
    arbeitszeit:
      config.workingTime === "VOLLZEIT"
        ? "vz"
        : config.workingTime === "TEILZEIT"
          ? "tz"
          : null,
  };
}

/**
 * Paginates client.searchJobs until a short page or the safety cap
 * (research.md §4), collecting every fetched JobSummary. Used both for the
 * employer-grouping pre-pass (T031) and, again, for the actual per-posting
 * processing pass below - two full paginations rather than one so that (a)
 * grouping (research.md §6) sees every posting in the run before any
 * Company/Vacancy is written, per T031, and (b) the processing pass can
 * still be interleaved page-by-page, so a later-page failure leaves
 * earlier pages' writes in place (FR-010) - a single fetch-all-then-process
 * pass could not satisfy both at once.
 */
async function fetchAllPostings(
  client: BfaClient,
  config: BfaConfig,
  delayMs: number,
): Promise<JobSummary[]> {
  const all: JobSummary[] = [];
  const filters = searchFiltersOf(config);
  let page = 1;
  while (page <= MAX_PAGES) {
    const result = await client.searchJobs({ ...filters, page });
    all.push(...result.stellenangebote);
    if (result.stellenangebote.length < PAGE_SIZE) {
      break;
    }
    page++;
    await sleep(delayMs);
  }
  return all;
}

/**
 * Runs the scraper once: paginate the BfA job search, fetch details per
 * candidate (skip + warn on a per-item failure, Edge Case 3), apply the
 * client-side minimum-age filter (import when "old enough" or "undetermined",
 * Story 1 Acceptance #2/#4), resolve/create the Company + Vacancy, and
 * best-effort fetch the employer logo (never blocks the import, Acceptance
 * #3). No whole-run transaction (FR-010) - each page's postings are
 * processed (and written) before the next page is fetched, so a later
 * failure leaves earlier writes in place.
 */
export type RunScraperOnceOptions = {
  // Reuse an existing ScraperRun row (created synchronously by the web UI's
  // trigger action, specs/005) instead of creating a new one - avoids a
  // second, duplicate row for the same triggered run. Lock acquisition is
  // NOT delegated to the caller even then - this process always acquires
  // its own advisory lock (below, unchanged), so the lock's lifetime stays
  // tied to the actual scraping process's lifetime rather than to the web
  // request that triggered it. A prior design had the triggering Server
  // Action acquire and hold the lock itself instead; that broke the moment
  // the Next.js server process restarted mid-run (e.g. during a deploy) -
  // Postgres releases a session-scoped advisory lock as soon as its
  // connection drops, which would silently unprotect a still-running scrape.
  existingRunId?: string;
};

export async function runScraperOnce(
  client: BfaClient,
  config: BfaConfig,
  options?: RunScraperOnceOptions,
): Promise<ScraperRunModel> {
  const filters = searchFiltersOf(config);
  // Recorded on the ScraperRun so a run's result can be read back against
  // the filters that produced it.
  const searchParams = { ...filters, minAgeDays: config.minAgeDays };

  const run = options?.existingRunId
    ? { id: options.existingRunId }
    : await startScraperRun(searchParams);

  const warnings: string[] = [];
  let vacanciesFoundCount = 0;
  let companiesCreatedCount = 0;
  let autoExcludedCount = 0;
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

    // Pass 1: fetch every matching posting for the run and group by
    // employer identity (research.md §6) before any Company/Vacancy is
    // written - "5+ parallele Vakanzen" must reflect the whole run, not a
    // partial page-by-page count (FR-003, T031).
    const allPostings = await fetchAllPostings(client, config, config.requestDelayMs);
    vacanciesFoundCount = allPostings.length;
    const groups = groupPostingsByEmployer(allPostings);
    const excludedEmployerKeys = new Set(
      groups.filter((g) => g.autoExcluded).map((g) => g.key),
    );
    const autoExcludedCompanyIds = new Set<string>();

    // Pass 2: re-paginate and process page-by-page, writing as each page
    // is processed - so a later-page (or later-item) failure leaves
    // earlier pages'/items' writes in place (FR-010, no whole-run
    // transaction).
    {
      let page = 1;
      while (page <= MAX_PAGES) {
        const result = await client.searchJobs({ ...filters, page });

        for (const posting of result.stellenangebote) {
          let jobDetails;
          try {
            jobDetails = await client.getJobDetails(posting.refnr);
          } catch (err) {
            warnings.push(
              `getJobDetails failed for ${posting.refnr}: ${err instanceof Error ? err.message : String(err)}`,
            );
            continue;
          }

          const age = checkAge(
            jobDetails.ersteVeroeffentlichungsdatum,
            new Date(),
            config.minAgeDays,
          );
          if (age === "TOO_RECENT") {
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

          if (
            excludedEmployerKeys.has(employerKey(posting)) &&
            !autoExcludedCompanyIds.has(company.id)
          ) {
            await setQualification(
              company.id,
              false,
              "FUENF_PLUS_VAKANZEN",
              "5+ parallele Vakanzen im selben Lauf gefunden (Scraper)",
            );
            autoExcludedCompanyIds.add(company.id);
            autoExcludedCount++;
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
          // A found-not-created Company whose posting still gets a new
          // Vacancy is a legitimate FR-007 addition, not a duplicate - only
          // count postings where the Vacancy itself was already known
          // (FR-006, cross-run or same-run repeat of the same listing).
          if (!vacancyWasCreated) {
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
        await sleep(config.requestDelayMs);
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

  // Set by the web UI's trigger action (specs/005) when it already created
  // the ScraperRun row for immediate UI feedback - a plain CLI invocation
  // (npm run scraper:bfa without it) is unaffected and creates its own row
  // as before. Lock acquisition always happens here, in this process,
  // either way.
  const run = await runScraperOnce(client, config, {
    existingRunId: process.env.SCRAPER_RUN_ID,
  });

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
