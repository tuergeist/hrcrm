import type { BfaConfig } from "./config";

// NOTE on field names: research.md/contracts/bfa-client.md were written
// against the community-documented (bundesAPI/jobsuche-api) openapi.yaml,
// which turned out to be stale relative to the live API as observed during
// implementation (2026-08-15) - confirmed via a live request, matching
// quickstart.md T005's "confirm exact host/shape against the live API"
// caveat. The live response uses `ergebnisliste` (not `stellenangebote`),
// `firma` (not `arbeitgeber`), `referenznummer` (not `refnr`+`hashId` -
// there is no separate hash id in the search result), and
// `stellenlokationen[0].adresse.ort` (not a flat `arbeitsort.ort`). The
// live API also has no `kundennummerHash`/`arbeitgeberKundennummerHash`
// field anywhere, so employer grouping always falls back to the normalized
// name (research.md §6's documented fallback path, not a new behavior) and
// the employer-logo fetch is never attempted (Acceptance #3's "missing
// logo doesn't block import" still holds - it's simply never reached).

export type JobSummary = {
  refnr: string;
  arbeitgeber: string;
  kundennummerHash: string | null;
  arbeitsort: { ort?: string } | null;
};

export type JobSearchResult = {
  stellenangebote: JobSummary[];
  maxErgebnisse: number;
};

export type JobDetails = {
  stellenangebotsTitel: string;
  ersteVeroeffentlichungsdatum: string | null;
  arbeitgeberKundennummerHash: string | null;
  refnr: string;
  /** Deterministic listing URL built from refnr (research.md §8) - stable
   * across runs, not the API's own (nullable) externeUrl. */
  listingUrl: string;
};

export type SearchJobsParams = {
  wo: string;
  veroeffentlichtseit: number;
  page: number;
  size: number;
  /** `umkreis` in km around `wo`; omitted when null. */
  umkreis?: number | null;
  /** Sends `zeitarbeit=false` and `pav=false` when true. */
  excludeStaffingAgencies?: boolean;
  /** Sends `angebotsart=1` when true. */
  onlyRegularJobs?: boolean;
  /** Sends `arbeitszeit=vz|tz`; omitted for "ANY". */
  arbeitszeit?: "vz" | "tz" | null;
};

export type BfaClient = {
  searchJobs(params: SearchJobsParams): Promise<JobSearchResult>;
  getJobDetails(encryptedJobCode: string): Promise<JobDetails>;
  getEmployerLogo(kundennummerHash: string): Promise<Buffer | null>;
};

export type BfaClientDeps = {
  /** Injectable for tests (research.md §12) - defaults to global fetch. */
  fetch?: typeof fetch;
  /** Called for non-fatal failures the client itself swallows (currently
   * only getEmployerLogo's non-404 failures) so the caller can surface them
   * as ScraperRun.warnings without changing the method's Buffer|null
   * contract. */
  onWarning?: (message: string) => void;
};

function buildListingUrl(refnr: string): string {
  return `https://www.arbeitsagentur.de/jobsuche/jobdetail/${encodeURIComponent(refnr)}`;
}

export function createBfaClient(
  config: BfaConfig,
  deps: BfaClientDeps = {},
): BfaClient {
  const fetchImpl = deps.fetch ?? fetch;
  const warn = deps.onWarning ?? ((message: string) => console.warn(message));

  function headers(): Record<string, string> {
    return { "X-API-Key": config.apiKey };
  }

  return {
    async searchJobs(params: SearchJobsParams): Promise<JobSearchResult> {
      const url = new URL(`${config.apiBaseUrl}/pc/v6/jobs`);
      url.searchParams.set("wo", params.wo);
      url.searchParams.set(
        "veroeffentlichtseit",
        String(params.veroeffentlichtseit),
      );
      url.searchParams.set("page", String(params.page));
      url.searchParams.set("size", String(params.size));
      if (params.umkreis != null) {
        url.searchParams.set("umkreis", String(params.umkreis));
      }
      if (params.excludeStaffingAgencies) {
        // Zeitarbeit and private Arbeitsvermittlung are exactly the
        // employers the qualification step excludes by hand (readme.md §3).
        url.searchParams.set("zeitarbeit", "false");
        url.searchParams.set("pav", "false");
      }
      if (params.onlyRegularJobs) {
        url.searchParams.set("angebotsart", "1");
      }
      if (params.arbeitszeit) {
        url.searchParams.set("arbeitszeit", params.arbeitszeit);
      }

      const response = await fetchImpl(url, { headers: headers() });
      if (!response.ok) {
        throw new Error(
          `searchJobs: BfA API returned ${response.status} for ${url}`,
        );
      }

      const body = (await response.json()) as {
        ergebnisliste?: Array<{
          firma?: string;
          referenznummer?: string;
          kundennummerHash?: string | null;
          stellenlokationen?: Array<{ adresse?: { ort?: string } }>;
        }>;
        maxErgebnisse?: number;
      };

      const stellenangebote: JobSummary[] = (body.ergebnisliste ?? [])
        .filter((item) => item.referenznummer)
        .map((item) => ({
          refnr: item.referenznummer as string,
          arbeitgeber: item.firma ?? "",
          kundennummerHash: item.kundennummerHash ?? null,
          arbeitsort: item.stellenlokationen?.[0]?.adresse
            ? { ort: item.stellenlokationen[0].adresse.ort }
            : null,
        }));

      return {
        stellenangebote,
        maxErgebnisse: body.maxErgebnisse ?? 0,
      };
    },

    async getJobDetails(refnr: string): Promise<JobDetails> {
      // The details endpoint's path param is the base64-encoded refnr, not
      // a separate hash id returned by the search endpoint (see the module
      // header note).
      const encoded = Buffer.from(refnr).toString("base64");
      const url = `${config.apiBaseUrl}/pc/v4/jobdetails/${encodeURIComponent(encoded)}`;

      const response = await fetchImpl(url, { headers: headers() });
      if (!response.ok) {
        throw new Error(
          `getJobDetails: BfA API returned ${response.status} for ${url}`,
        );
      }

      const body = (await response.json()) as {
        stellenangebotsTitel?: string;
        datumErsteVeroeffentlichung?: string | null;
        arbeitgeberKundennummerHash?: string | null;
        referenznummer?: string;
      };

      const resolvedRefnr = body.referenznummer ?? refnr;

      return {
        stellenangebotsTitel: body.stellenangebotsTitel ?? "",
        ersteVeroeffentlichungsdatum:
          body.datumErsteVeroeffentlichung ?? null,
        arbeitgeberKundennummerHash: body.arbeitgeberKundennummerHash ?? null,
        refnr: resolvedRefnr,
        listingUrl: buildListingUrl(resolvedRefnr),
      };
    },

    async getEmployerLogo(kundennummerHash: string): Promise<Buffer | null> {
      const url = `${config.apiBaseUrl}/ct/v1/arbeitgeberlogo/${encodeURIComponent(kundennummerHash)}`;

      let response: Response;
      try {
        response = await fetchImpl(url, { headers: headers() });
      } catch (err) {
        warn(
          `getEmployerLogo: request failed for ${kundennummerHash}: ${err instanceof Error ? err.message : String(err)}`,
        );
        return null;
      }

      if (response.status === 404) {
        return null;
      }
      if (!response.ok) {
        warn(
          `getEmployerLogo: BfA API returned ${response.status} for ${kundennummerHash}`,
        );
        return null;
      }

      const buf = Buffer.from(await response.arrayBuffer());
      return buf;
    },
  };
}
