# Phase 1 Data Model: BfA-Scraper (Worker)

This feature adds exactly one new entity (`ScraperRun`, required by the spec's own "Key Entities" section — no existing model covers a run log) and one schema-level constraint change on an already-existing field. It does **not** add any new fields or models to `Company`, `Vacancy`, `OutreachSequence`, or any other `specs/001-crm-datenmodell` model — the scraper writes those through the same shape already defined there, including the initial `OutreachSequence` row it now creates alongside every new `Company` (via the new `startOutreachSequence` function documented in `specs/001-crm-datenmodell/contracts/service-layer.md`, called from `findOrCreateCompany` — see `contracts/scraper-service-layer.md`), which is a new *caller*, not a new field.

## Change to an existing model: `Vacancy`

| Field | Change | Why |
|---|---|---|
| `listingUrl` | add `@unique` | research.md §8 — makes cross-run and concurrent-run dedup enforceable at the DB level via `upsert`/unique-violation handling, on a field that already exists. No new column. |

No other change to `Vacancy` or `Company`. `Company.source = BA` (already-existing enum value) is how the scraper marks what it created — already covered by `specs/001-crm-datenmodell`.

## New entity: `ScraperRun` (Scraper-Lauf)

| Field | Type | Notes |
|---|---|---|
| id | String (cuid) | PK |
| startedAt | DateTime | @default(now()) |
| finishedAt | DateTime? | null while `status = RUNNING` |
| searchParams | Json | the effective search params used for this run (`wo`, `veroeffentlichtseit`, `page size`, etc.) — FR-009 "verwendete Suchkriterien" |
| vacanciesFoundCount | Int | @default(0) — total postings matching the base search (region + 100-day recency window), counted *before* the client-side >45-day age filter (research.md §3) as well as before dedup/exclusion — i.e. every posting the search API returned for this run's params, regardless of how many of them end up as a `Vacancy` row |
| companiesCreatedCount | Int | @default(0) — new `Company` rows created this run |
| autoExcludedCount | Int | @default(0) — companies created this run with `qualified = false, exclusionReason = FUENF_PLUS_VAKANZEN` |
| duplicatesSkippedCount | Int | @default(0) — postings recognized as already-known company/vacancy (FR-005/006), not re-created |
| warnings | Json? | array of non-fatal per-item issues (failed detail fetch, failed logo fetch — Edge Case 3, research.md §11); does not affect `status` |
| status | `ScraperRunStatus` enum | RUNNING \| SUCCESS \| FAILED |
| errorMessage | String? | set when `status = FAILED` (FR-010); includes the "another run in progress" case (research.md §9) |

No `companyId`/`vacancyId` FK on `ScraperRun` — it's a summary log, not a join table; which companies/vacancies came from which run is already recoverable via `Company.source = BA` + `Company.createdAt` falling inside `[run.startedAt, run.finishedAt]` if ever needed, without a new relation.

### `ScraperRunStatus` (enum)

`RUNNING | SUCCESS | FAILED`

A row is inserted with `RUNNING` at the start of a run (so a crashed run is visible as "stuck in RUNNING", not silently missing — SC-005) and updated to `SUCCESS` or `FAILED` at the end, in the same row (not append-only, unlike `PipelineStageChange` — a run is one event, not a history).

## Requirements traceability

| Requirement | Covered by |
|---|---|
| FR-001 | scraper's own search-param construction (`wo`, `veroeffentlichtseit=100` + client-side age filter, research.md §2–3) — no data-model change |
| FR-002 | job-details fetch — no data-model change |
| FR-003 | employer grouping (research.md §6) → `setQualification` (existing `src/server/db/company.ts` contract, not re-implemented here) |
| FR-004 | `Company` creation via `findOrCreateCompany` (plain `prisma.company.create` + `startOutreachSequence(company.id)`, contracts/scraper-service-layer.md) and `Vacancy` creation via `importVacancyIfNew` (plain `prisma.vacancy.create`) |
| FR-005 | Company dedup lookup (research.md §7) — no new field |
| FR-006 | `Vacancy.listingUrl` unique index (new in this feature) |
| FR-007 | new `Vacancy` row, same `companyId`, different `listingUrl` |
| FR-008 | logo fetch failure → `ScraperRun.warnings`, company import proceeds (research.md §11) |
| FR-009 | `ScraperRun` (all count fields + `searchParams` + `status`) |
| FR-010 | `ScraperRun.status = FAILED` + `errorMessage`; already-imported rows this run are left in place (no rollback — no transaction wraps the whole run, only individual company/vacancy writes) |
| FR-011/FR-012 | `src/worker/bfa-scraper.ts` entrypoint — process-level, not modeled as data |
| FR-013 | Postgres advisory lock (research.md §9) + `Vacancy.listingUrl` unique index |

## Non-goals of this data model

- No employer logo storage — `Company` has no logo field; fetching one only confirms existence per research.md §11, nothing is persisted.
- No per-vacancy or per-company FK back to the `ScraperRun` that created it — `Company.source = BA` plus timestamps is enough for the traceability this spec asks for (SC-005 talks about the *last run's* result, not per-record provenance).
- No retry/backoff table — a failed run is just one `ScraperRun` row with `status = FAILED`; retrying means running the worker again (FR-012).
