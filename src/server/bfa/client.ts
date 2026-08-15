import type { BfaConfig } from "./config";

export type JobSummary = {
  hashId: string;
  refnr: string;
  arbeitgeber: string;
  kundennummerHash: string | null;
  aktuelleVeroeffentlichungsdatum: string | null;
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

      const response = await fetchImpl(url, { headers: headers() });
      if (!response.ok) {
        throw new Error(
          `searchJobs: BfA API returned ${response.status} for ${url}`,
        );
      }

      const body = (await response.json()) as {
        stellenangebote?: JobSummary[];
        maxErgebnisse?: number;
      };

      return {
        stellenangebote: body.stellenangebote ?? [],
        maxErgebnisse: body.maxErgebnisse ?? 0,
      };
    },

    async getJobDetails(encryptedJobCode: string): Promise<JobDetails> {
      const url = `${config.apiBaseUrl}/pc/v4/jobdetails/${encodeURIComponent(encryptedJobCode)}`;

      const response = await fetchImpl(url, { headers: headers() });
      if (!response.ok) {
        throw new Error(
          `getJobDetails: BfA API returned ${response.status} for ${url}`,
        );
      }

      const body = (await response.json()) as {
        stellenangebotsTitel?: string;
        ersteVeroeffentlichungsdatum?: string | null;
        arbeitgeberKundennummerHash?: string | null;
        refnr?: string;
      };

      const refnr = body.refnr ?? encryptedJobCode;

      return {
        stellenangebotsTitel: body.stellenangebotsTitel ?? "",
        ersteVeroeffentlichungsdatum: body.ersteVeroeffentlichungsdatum ?? null,
        arbeitgeberKundennummerHash: body.arbeitgeberKundennummerHash ?? null,
        refnr,
        listingUrl: buildListingUrl(refnr),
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
