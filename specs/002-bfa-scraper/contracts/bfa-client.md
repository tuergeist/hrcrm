# Contract: BfA Jobsuche API client

`src/server/bfa/client.ts`. This is the only module allowed to call the real BfA endpoints — everything else (import logic, tests) goes through this interface, injecting a fake for tests (research.md §12).

Base URL, `X-API-Key` value, and `wo`/politeness-delay defaults come from `src/server/bfa/config.ts`, itself reading env vars (`BFA_API_BASE_URL`, `BFA_API_KEY`, `BFA_SEARCH_REGION`, `BFA_REQUEST_DELAY_MS`) — see quickstart.md for required env vars.

## `searchJobs(params: { wo: string; veroeffentlichtseit: number; page: number; size: number }): Promise<JobSearchResult>`

- Calls `GET /pc/v6/jobs` with the given params plus the `X-API-Key` header (research.md §1–2).
- `JobSearchResult` = `{ stellenangebote: JobSummary[]; maxErgebnisse: number }` (or however the total-count field is actually named once observed against the live API in T0 of implementation — placeholder pending live verification, since `openapi.yaml` documents the per-item shape but not confirmed the exact total-count field name).
- `JobSummary` fields used downstream: `hashId`, `refnr`, `arbeitgeber`, `kundennummerHash`, `aktuelleVeroeffentlichungsdatum`, `arbeitsort` (for `location`).
- Throws on non-2xx (caller decides abort-vs-log per FR-010/Edge Case 2).

## `getJobDetails(encryptedJobCode: string): Promise<JobDetails>`

- Calls `GET /pc/v4/jobdetails/{encryptedJobCode}` (research.md §2).
- `JobDetails` fields used downstream: `stellenangebotsTitel`, `ersteVeroeffentlichungsdatum` (research.md §3 — the age-filter source of truth), `arbeitgeberKundennummerHash`, `externeUrl`/constructed listing URL.
- Throws on non-2xx — caller catches per-vacancy and skips + logs a warning (Edge Case 3), does not abort the run.

## `getEmployerLogo(kundennummerHash: string): Promise<Buffer | null>`

- Calls `GET /ct/v1/arbeitgeberlogo/{kundennummerHash}`.
- Returns `null` on 404 (documented normal case, CLAUDE.md) — not an error/throw.
- Any other non-2xx: caught by the caller, logged as a warning (research.md §11), returns `null`.

## Out of scope for this contract

- Retry/backoff — no documented rate limit to size one against (research.md §5); a single politeness delay between calls is applied by the caller (the run loop), not by the client itself.
- Response caching — each run re-fetches; dedup happens against Postgres, not against a cache of prior API responses.
