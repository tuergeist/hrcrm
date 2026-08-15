# Phase 0 Research: BfA-Scraper (Worker)

Source for all API claims below: `https://github.com/bundesAPI/jobsuche-api` (README + `openapi.yaml`), fetched 2026-08-15. Unofficial, community-documented — no SLA, no confirmed rate limit.

## 1. Authentication

**Decision**: Static header `X-API-Key: jobboerse-jobsuche`, read from an env var (`BFA_API_KEY`, default `jobboerse-jobsuche`) rather than hardcoded, so a future key rotation doesn't need a code change.

## 2. Search endpoint parameters (`GET /pc/v6/jobs`)

Full parameter set per `openapi.yaml`: `was`, `wo`, `berufsfeld`, `page`, `size`, `arbeitgeber`, `veroeffentlichtseit`, `zeitarbeit`, `angebotsart`, `befristung`, `arbeitszeit`, `behinderung`, `corona`, `umkreis`.

Parameters this feature uses:

| Param | Value | Why |
|---|---|---|
| `wo` | configurable (env `BFA_SEARCH_REGION`) | FR-001 "konfigurierbare Region" |
| `veroeffentlichtseit` | `100` (its documented max) | see §3 below — used as an over-fetch window, not the actual age filter |
| `page` / `size` | paginate, `size=50` | see §4 |

Parameters intentionally **not** set: `angebotsart`/`befristung`/`arbeitszeit` (spec has no requirement to restrict by employment type), `zeitarbeit` (default `true` — Zeitarbeitsfirmen are not excluded by the spec, only excluded by the *manual* "bereits beauftragter Vermittler" criterion which isn't mechanically detectable, per spec Assumptions).

## 3. "Anzeige > 45 Tage online" — no server-side "older than" filter exists

**Finding**: `veroeffentlichtseit` is documented as "Anzahl der Tage, seit der Job veröffentlicht wurde. Kann zwischen 0 und 100 Tagen liegen." — a recency *ceiling* (jobs published within the last N days), not a floor. The API has no parameter for "published more than N days ago."

**Decision**: Request with `veroeffentlichtseit=100` (the max the API allows) to get the widest available window, then compute the age filter client-side from each job's publish date, using `ersteVeroeffentlichungsdatum` (first-published date) from the `/pc/v4/jobdetails/{id}` response — not `aktuelleVeroeffentlichungsdatum`, which can move forward on a republish and would understate true listing age. Keep only vacancies where `today - ersteVeroeffentlichungsdatum > 45 days`.

**Consequence (documented limitation)**: a listing published >100 days ago and never touched since necessarily still falls inside the 100-day recency window (BA doesn't appear to drop postings from search results just because they're old — Anzeige-online-Dauer and Veröffentlichungsdatum are separate concerns), so the 100-day ceiling is not expected to silently exclude genuinely still-open old postings in practice. If it ever does, that's an accepted gap of the unofficial API, not something this feature can work around.

**Missing publish date**: when `ersteVeroeffentlichungsdatum` is absent/unparseable, the vacancy is still imported (Story 1 Acceptance #2) — the ">45 days" confirmation is simply left undetermined, mirroring the existing manual-review pattern for `employeeCountEstimate` (data-model.md, Company).

## 4. Pagination

**Decision**: `page` is 1-based, `size` controls page length. Use `size=50`; loop incrementing `page` until a page returns fewer than `size` results (end of results) or a hard safety cap of **40 pages** (2,000 results) is hit per run — the cap is an engineering safety margin against an unbounded loop on an undocumented, unofficial API, not a business requirement; log a warning if the cap is hit (a signal the region filter may need narrowing) but do not fail the run.

## 5. Rate limits

**Finding**: Not documented anywhere in the repo. **Decision**: add a fixed, configurable politeness delay between outgoing requests (`BFA_REQUEST_DELAY_MS`, default `200`) as a courteous default. Not a retry/backoff strategy against a documented limit — there's nothing documented to size a backoff against — just spacing out requests so a several-hundred-result run doesn't hammer the endpoint in a tight loop.

## 6. Employer identity across postings ("5+ parallele Vakanzen", FR-003)

**Finding**: Search results (`stellenangebote[]`) carry `arbeitgeber` (employer name, string) and `kundennummerHash` (string, **nullable**). Job details additionally carry `arbeitgeberHashId` and `arbeitgeberKundennummerHash` (same nullable hash, used for the logo endpoint). There is no employer field that's guaranteed non-null across all postings — a name-only employer with no BA-internal Kundennummer will have a null hash.

**Decision**: Group same-run search results by employer identity using, in priority order:
1. `kundennummerHash` when present (stable, BA-internal ID — preferred).
2. Else, normalized `arbeitgeber` name (trim + collapse whitespace + casefold) as a best-effort fallback.

This grouping is computed **once per run, over every fetched posting matching the base search (region + 100-day window)** — independent of the per-vacancy 45-day-age filter (§3). Rationale: "5+ parallele Vakanzen" is read as a hiring-volume signal about the employer as a whole (spec: "5 oder mehr gleichzeitig offenen Vakanzen"), not a claim about which of those postings individually qualify for outreach yet; a company hiring for 6 roles where only 3 are >45 days old is still a high-volume recruiter. Only vacancies that pass the §3 age-or-unknown test are ever written to `Vacancy`, regardless of the employer's group size — the exclusion only changes `Company.qualified`/`exclusionReason` (via the existing `setQualification`), not which vacancies get imported.

**Accepted limitation**: name-fallback grouping can under-count (two spellings of the same employer treated as different groups) or over-count (two distinct companies that happen to share a generic name, e.g. "IT Service GmbH" in different cities, without a hash to disambiguate). No stronger signal is available from the API; this is the same class of best-effort matching already accepted for Company dedup (§7).

## 7. Dedup against existing `Company` rows (FR-005, User Story 2)

**Constraint carried over from spec**: "keine neuen Felder außer der bereits vorhandenen Quellenkennzeichnung 'BA'" — no BA-specific identifier field (e.g. `kundennummerHash`) gets added to `Company`. So dedup can't be a DB-level unique constraint on an external ID; it has to be a lookup against existing columns.

**Decision**: Match an incoming employer against existing companies by case-insensitive, whitespace-normalized `name` equality (`prisma.company.findFirst({ where: { name: { equals: normalized, mode: "insensitive" } } })`), scoped additionally by `location` equality when the incoming posting has a location, to reduce false-positive merges of same-named companies in different cities. No fuzzy/similarity matching (out of scope, spec doesn't ask for it) — this is a plain equality check on already-existing fields, matching the level of rigor `data-model.md` "Out of scope for this contract" already accepts for other plain `Company` writes.

Whichever company this resolves to (existing or newly created), reuse it as `companyId` for every vacancy found for that employer in this run — same mechanism as if a human researcher recognized the company was already in the CRM.

## 8. Vacancy dedup within a company (FR-006/007)

**Decision**: within a resolved company, a fetched posting is treated as "already known" when an existing `Vacancy` for that `companyId` has the same `listingUrl` (already-existing field, deterministic — the listing URL is built from the stable `refnr`/job hash, so the same posting always maps to the same URL across runs). Different `refnr` → new `Vacancy` row even for the same company (Story 2, Acceptance #3).

To close the race in Edge Case 4 (overlapping runs) at the database level as well as the application level, add a **unique index** on `Vacancy.listingUrl` (a constraint on an already-existing field — not a new field, so it doesn't conflict with the "no new fields" limit) and use `upsert` semantics (`create` inside a `try` that treats a unique-violation as "already exists, skip" — see §9) rather than a bare check-then-insert.

## 9. Concurrency safety (Edge Case 4, FR-013)

**Decision**: wrap each scraper run in a Postgres advisory lock (`pg_try_advisory_lock`, a fixed application-chosen key) acquired at the very start of the run and released at the end (including on error, via `finally`). If the lock is already held, the second run logs a `ScraperRun` row with `status = FAILED` and a clear "another run is already in progress" `errorMessage`, and exits immediately (non-blocking) rather than queuing — a controlled, observable no-op, not a silent skip.

This makes runs fully serialized, which is what actually makes the §7/§8 dedup logic race-free without needing a `Company`-level DB constraint (§7 explicitly can't have one) — combined with the `Vacancy.listingUrl` unique index (§8) as defense in depth for the one case that *can* have a DB constraint.

**Alternatives considered**: per-employer row locking (`SELECT ... FOR UPDATE`) — more complex, and doesn't remove the need to also serialize the "5+ parallel vacancies" grouping (§6), which is a whole-run computation, not a per-row one. A whole-run advisory lock is simpler and matches the actual concurrency scenario in the edge case (an accidental manual re-trigger while the scheduled run is still going), not high-throughput concurrent scraping.

## 10. Worker invocation, local dev, and scheduling trigger

**Decision**: the worker is a plain TypeScript entrypoint script (`src/worker/bfa-scraper.ts`), run with `tsx` (added as a devDependency — no new runtime framework), exposed as an npm script `"scraper:bfa": "tsx src/worker/bfa-scraper.ts"`. It reuses the same `app` container/image and the same `DATABASE_URL` as the web app — no separate Docker Compose service, no separate image.

**Local dev / manual run**:
```
docker compose exec app npm run scraper:bfa
```
Same pattern already established for migrations in `specs/001-crm-datenmodell/quickstart.md` — explicit, observable, one-shot; never part of the `app` container's startup command (`CMD ["npm", "run", "dev"]` stays untouched).

**Repeated/scheduled runs**: CLAUDE.md already decided the production mechanism (a k8s CronJob calling this same entrypoint) and that k8s manifests are deferred project-wide (`todo.md`, "Offen/später"). This plan does not re-decide that — it only makes sure the thing a CronJob would call is a single, idempotent-on-failure, non-daemon command with a proper process exit code (`0` success, `1` failure) and structured logging to stdout, so wiring it into `docker compose exec app npm run scraper:bfa` on a schedule (host cron in the interim, k8s CronJob later) is a one-line addition with zero code changes. For local testing of "repeated runs" (Story 2's dedup guarantee), re-running the same manual command twice in a row is sufficient and is exactly what the Independent Test for Story 2 asks for.

**Rejected alternative**: a long-lived Compose service with an in-process scheduler (e.g. `node-cron`). Rejected because it duplicates the k8s CronJob's job, adds a daemon that has to be kept alive/restarted in local dev for no local-dev benefit, and contradicts the "never silently baked into boot" caution — a long-running scheduler process is exactly the kind of implicit, unobserved trigger that pattern warns against.

## 11. Employer logo (`GET /ct/v1/arbeitgeberlogo/{kundennummerHash}`)

**Decision**: only attempted when `arbeitgeberKundennummerHash` is present on the job details response (per §6, it's nullable). A 404 is treated as "no logo" (already decided in CLAUDE.md) — caught and ignored, `Company.website`/other fields still get written. No retry on non-404 failures; a logo-fetch error is logged as a run warning (§ "warnings" in data-model.md) and the company import proceeds without a logo — losing a logo must never abort an otherwise-valid company import (mirrors Story 1 Acceptance #3).

Note: the current `Company` model (`specs/001-crm-datenmodell/data-model.md`) has no logo field at all yet. Storing the fetched logo is therefore out of scope of this plan too (nowhere to put it without adding a new field, which the spec explicitly rules out) — the fetch is attempted only far enough to confirm existence/non-existence doesn't block anything; actually persisting a logo file/URL is deferred to whichever future feature adds that field.

## 13. Missing employer location (`arbeitsort`)

**Finding**: `Company.location` is a non-nullable `String` column (`specs/001-crm-datenmodell/data-model.md`), but a posting's `arbeitsort` field can be missing or empty in the BfA response — nothing in `openapi.yaml` guarantees it's populated.

**Decision**: when `arbeitsort` is missing/empty, `findOrCreateCompany` writes the literal placeholder string `"unbekannt"` rather than an empty string. Reasoning: `Company.location` is shown to users later (research.md §7 also uses it to scope the dedup match), so a silent empty string would look like a data-entry gap rather than a known limitation; `"unbekannt"` is visibly a placeholder and matches the existing pattern for `employeeCountEstimate` (spec.md Assumptions — left for manual follow-up rather than guessed). Skipping the posting entirely was rejected: a missing location doesn't invalidate the rest of the posting's data (title, listing URL, employer name), and Story 1's purpose is to reduce manual research work, not add a silent-drop failure mode.

**Consequence**: a company created this way is dedup-matched only by name on a later run (research.md §7's location-scoping doesn't apply until a human fills in the real location) — an accepted, narrow reopening of the false-positive-merge risk §7 otherwise guards against, scoped to the rare case of a missing `arbeitsort`.

## 14. Live-API schema drift discovered during implementation (2026-08-15)

**Finding**: §1–§2's field names above were taken from the community-documented `bundesAPI/jobsuche-api` `openapi.yaml`. A live request against `https://rest.arbeitsagentur.de/jobboerse/jobsuche-service` during implementation (T033's quickstart run-through) showed the actual current API uses different field names throughout - the documented schema is stale. Confirmed differences, now what `src/server/bfa/client.ts` actually parses:

| Documented (stale) | Actual (live, 2026-08-15) | Where |
|---|---|---|
| `stellenangebote[]` | `ergebnisliste[]` | search response, top-level list |
| `arbeitgeber` | `firma` | search result item |
| `refnr` | `referenznummer` | search result item + details |
| `hashId` (separate id for `getJobDetails`) | none - `getJobDetails` takes `base64(referenznummer)` as the path param | search result item |
| `kundennummerHash` on the search item | present sometimes, but **never** on the search item; only sometimes on job details (`arbeitgeberKundennummerHash`) - even that is `null` for most postings observed | both |
| `arbeitsort.ort` (flat) | `stellenlokationen[0].adresse.ort` | search result item |
| `ersteVeroeffentlichungsdatum` (details) | `datumErsteVeroeffentlichung` | job details |
| logo endpoint 404 for "no logo" | observed **403** for a nonexistent/inaccessible `kundennummerHash`, not 404 | `GET /ct/v1/arbeitgeberlogo/{hash}` |

**Consequence**: `getEmployerLogo` is rarely reachable in practice (`arbeitgeberKundennummerHash` is usually absent from job details), so the "missing logo doesn't block import" guarantee (Acceptance #3) mostly manifests as "logo fetch never attempted" rather than "logo fetch attempted and tolerated" - still correct, just a narrower code path than originally anticipated. The 403-vs-404 mismatch doesn't need a code change: `getEmployerLogo` already treats any non-404 non-2xx as "log a warning, return null" (§11), which covers 403 too.

**Employer grouping (§6) in practice**: since `kundennummerHash` is effectively never present on search results, grouping almost always falls back to the normalized-name path - the "priority: hash first" ordering is implemented but rarely exercised against the live API. This is the documented fallback behavior, not a new code path.

**Verified against a real run** (region `wo=Sylt`, `maxErgebnisse=612`, entirely fetched within the 40-page/2000-result cap): first run created new companies/vacancies as expected; a second run against the same region correctly recognized every already-known company/vacancy (`companiesCreatedCount: 0`, `duplicatesSkippedCount` accounting for all previously-imported vacancies still returned by the search) - confirming FR-005/006/007 hold against the live API, not just the mocked test suite.

## 12. Testing approach for the BfA client

**Decision**: no new HTTP-mocking dependency (no `msw`). The client module takes `fetch` as an injectable dependency (defaults to global `fetch`); unit tests use `vi.fn()` stubs returning fixture JSON shaped per `openapi.yaml`'s documented response fields (§2/§6). Integration tests for the import/dedup/exclusion logic (User Stories 2 and 3) inject a fake BfA client (same interface, no network) and hit the real `hrcrm_test` Postgres database, following the existing `tests/integration/helpers/reset-db.ts` truncate-per-file pattern.
