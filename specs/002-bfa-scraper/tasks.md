---

description: "Task list for BfA-Scraper (Worker): BfA Jobsuche API client + import/dedup/exclusion layer + worker entrypoint"
---

# Tasks: BfA-Scraper (Worker)

**Input**: Design documents from `/specs/002-bfa-scraper/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/bfa-client.md, contracts/scraper-service-layer.md, quickstart.md, `specs/001-crm-datenmodell/contracts/service-layer.md` (for the new `startOutreachSequence` function this feature adds there)

**Tests**: Included and mandatory — CLAUDE.md requires strict TDD (failing test before implementation) for every new function in this feature. Every implementation task below is preceded by its own failing-test task in a separate task entry; no task bundles test-writing and implementation together. This includes `src/worker/bfa-scraper.ts` itself: because it's orchestration (not a single named function), each of the three story phases that edit it (T018, T026, T031) is preceded by its own worker-level integration test task (T017, T022, T029) driving the entrypoint end-to-end against a fake `BfaClient` and the real `hrcrm_test` DB — the per-function unit/service-layer tests alone don't exercise cross-call behaviors like "skip this posting and keep going" or "partial data survives an abort". External-API-calling code (`src/server/bfa/client.ts`) is tested against a `vi.fn()`-mocked `fetch`, never the real BfA API (research.md §12).

**Scope note**: This feature is the scraper/import worker only (`src/server/bfa/`, `src/server/db/scraper-run.ts`, `src/worker/bfa-scraper.ts`). No UI, no API route — spec's explicit scope boundary. It reuses `specs/001-crm-datenmodell`'s `Company`/`Vacancy` schema and `src/server/db/company.ts`'s `setQualification` as-is; only `Vacancy.listingUrl` gains `@unique`, one new `ScraperRun` model/enum is added, and `specs/001-crm-datenmodell`'s `src/server/db/outreach-sequence.ts` gains one new function (`startOutreachSequence`) so a scraper-created company actually lands in `PipelineStage.RECHERCHIERT` (spec.md User Story 1).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on an incomplete task)
- **[Story]**: US1 / US2 / US3, matching spec.md's priorities (US1–US2 = P1, US3 = P2)
- Every task names its exact file path

## Path Conventions

Single Next.js project (per plan.md): `prisma/schema.prisma`, `src/server/bfa/`, `src/server/db/`, `src/worker/`, `tests/unit/`, `tests/integration/` at repo root. All DB-touching commands run via `docker compose exec app <cmd>` — the `db` compose service has no host port mapping (CLAUDE.md constraint) and this must not change. Start the stack first with `docker compose up -d --build` if not already running.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Tooling to run the worker script and its env configuration surface — no business logic yet.

- [X] T001 [P] Add `tsx` devDependency and `"scraper:bfa": "tsx src/worker/bfa-scraper.ts"` script to `package.json` (research.md §10, quickstart.md §3)
- [X] T002 [P] Add the four BfA env vars (`BFA_API_BASE_URL`, `BFA_API_KEY`, `BFA_SEARCH_REGION`, `BFA_REQUEST_DELAY_MS`) to `.env`/`.env.example` and the `app` service's `environment:` block in `docker-compose.yml`, with the defaults/required-ness from quickstart.md §1

**Checkpoint**: `docker compose exec app npm run scraper:bfa` resolves to a runnable command (it will still fail — the entrypoint file doesn't exist yet).

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Schema and shared plumbing every user story's tests and worker logic depend on. No user-story work starts before this phase is done.

**⚠️ CRITICAL**: Blocks all of Phase 3 onward.

- [X] T003 Add `ScraperRunStatus` enum (`RUNNING | SUCCESS | FAILED`) and the `ScraperRun` model to `prisma/schema.prisma`; add `@unique` to the already-existing `Vacancy.listingUrl` field (data-model.md)
- [X] T004 Generate and apply the migration: `docker compose exec app npx prisma migrate dev --name add_scraper_run_and_unique_listing_url` (also regenerates the Prisma Client)
- [X] T005 [P] Failing unit test in `tests/unit/bfa-config.test.ts`: `loadBfaConfig()` throws a clear error when `BFA_SEARCH_REGION` is unset; returns the documented defaults for `BFA_API_BASE_URL` (`https://rest.arbeitsagentur.de/jobboerse/jobsuche-service` — confirm against the live API/`openapi.yaml` `servers:` entry while implementing, quickstart.md §1), `BFA_API_KEY` (`jobboerse-jobsuche`), and `BFA_REQUEST_DELAY_MS` (`200`) when they're unset
- [X] T006 [P] Implement `src/server/bfa/config.ts` (`loadBfaConfig()`) reading the four env vars per quickstart.md §1 — confirm T005 now passes
- [X] T007 [P] Failing integration test in `tests/integration/scraper-run.test.ts`: `startScraperRun(searchParams)` inserts a row with `status = RUNNING`, `startedAt` set, and the given `searchParams` persisted; `finishScraperRun(runId, result)` sets `finishedAt`, `status`, all four counters, `errorMessage`, and `warnings` on that same row (contracts/scraper-service-layer.md, FR-009/FR-010)
- [X] T008 Implement `src/server/db/scraper-run.ts` (`startScraperRun`, `finishScraperRun`) — confirm T007 now passes
- [X] T009 [P] Failing integration test appended to `tests/integration/outreach-sequence.test.ts` (existing `specs/001-crm-datenmodell` file): `startOutreachSequence(companyId)` creates an `OutreachSequence` (`sequenceNumber: 1`, `currentStage: RECHERCHIERT`, `isActive: true`, `startedAt` ≈ now) and the matching initial `PipelineStageChange` row (`stage: RECHERCHIERT`) in one transaction for a company with no existing sequence; rejects (throws) when the company already has an active sequence (`specs/001-crm-datenmodell/contracts/service-layer.md`, I1)
- [X] T010 Implement `startOutreachSequence` in `src/server/db/outreach-sequence.ts` (`specs/001-crm-datenmodell`, extended by this feature) — confirm T009 now passes

**Checkpoint**: Schema, config loading, run logging, and the initial-pipeline-stage function are in place — user story implementation can now begin.

---

## Phase 3: User Story 1 - Wöchentlicher Lauf befüllt die Recherche-Liste automatisch (Priority: P1) 🎯 MVP starting point

**Goal**: A worker run queries the BfA API, applies the mechanically-checkable criteria, and creates new companies/vacancies in the CRM with status "Recherchiert" — independent of dedup or auto-exclusion behavior (FR-001, FR-002, FR-004, FR-008).

**Independent Test**: Run the worker against the BfA API (or, in the test suite, against a fake `BfaClient`) and confirm new, matching companies with their vacancy appear — provable without a second run and without any 5+-vacancy employer in the fixture data.

### Tests for User Story 1 ⚠️ write first, confirm they fail

- [X] T011 [P] [US1] Failing unit tests in `tests/unit/bfa-client.test.ts` (fetch-mocked, no network): `searchJobs()` calls `GET /pc/v6/jobs` with `wo`/`veroeffentlichtseit`/`page`/`size` and the `X-API-Key` header, and parses the `stellenangebote` list; `getJobDetails()` calls `GET /pc/v4/jobdetails/{id}` and parses `stellenangebotsTitel`/`ersteVeroeffentlichungsdatum`/`arbeitgeberKundennummerHash`, throwing on non-2xx; `getEmployerLogo()` returns `null` on a 404 without throwing, a `Buffer` on 200, and `null` (logged, not thrown) on any other non-2xx (contracts/bfa-client.md, Acceptance Scenario 3)
- [X] T012 [P] [US1] Failing unit test in `tests/unit/bfa-qualify.test.ts`: the age-filter function returns "older than 45 days" when `today - ersteVeroeffentlichungsdatum > 45`, "not older" when `<= 45` (Acceptance Scenario 4 — a definitively young, known-date posting must resolve to "not older", not "undetermined"), and an explicit "undetermined" result (not a hard false) when the date is missing or unparseable (research.md §3, Acceptance Scenario 2)
- [X] T013 [P] [US1] Failing integration test in `tests/integration/bfa-import.test.ts`: `findOrCreateCompany({ name, location, source: "BA" })` creates a new `Company` with `source = BA` when no matching company exists yet, and also creates its initial `OutreachSequence` at `currentStage: RECHERCHIERT` via `startOutreachSequence` (contracts/scraper-service-layer.md, I1) — asserted by reading the `OutreachSequence` row back, not by re-implementing `startOutreachSequence`'s own assertions from T009; when `location` is empty/whitespace-only, the created `Company.location` is the literal placeholder `"unbekannt"`, not an empty string (research.md §13, U2); `importVacancyIfNew({ companyId, title, onlineSince, listingUrl })` creates a new `Vacancy` for that company when no existing row has the same `listingUrl` (contracts/scraper-service-layer.md, Acceptance Scenario 1)

### Implementation for User Story 1

- [X] T014 [US1] Implement `src/server/bfa/client.ts` (`searchJobs`, `getJobDetails`, `getEmployerLogo`), reading config from `src/server/bfa/config.ts`, `fetch` injectable for tests — confirm T011 now passes
- [X] T015 [US1] Implement the age-filter function in `src/server/bfa/qualify.ts` (pure function, no I/O) — confirm T012 now passes
- [X] T016 [US1] Implement the create-branch of `findOrCreateCompany` and `importVacancyIfNew` in `src/server/bfa/import.ts` (contracts/scraper-service-layer.md): on creation, apply the `"unbekannt"` location fallback and call `startOutreachSequence(company.id)` — confirm T013 now passes
- [X] T017 [P] [US1] Failing worker-level integration test in `tests/integration/bfa-scraper-worker.test.ts` (NEW file; fake `BfaClient`, real `hrcrm_test` DB — C1): running `src/worker/bfa-scraper.ts` end-to-end asserts (a) a posting with a known `ersteVeroeffentlichungsdatum` ≤45 days old produces no `Vacancy` row (FR-001, Acceptance Scenario 4); (b) when the fake client's `getJobDetails` throws for one posting, that posting is skipped and logged as a run warning while the rest of the run's postings are still imported (Edge Case 3); (c) when the fake client's `getEmployerLogo` throws or returns a non-404 failure, the company is still created (Acceptance Scenario 3); (d) when the fake client throws partway through a run (e.g. on a later `searchJobs` page), the `Company`/`Vacancy` rows already written earlier in that same run are still present in the DB after the run exits with `ScraperRun.status = FAILED` (FR-010/SC-004)
- [X] T018 [US1] Implement the worker entrypoint `src/worker/bfa-scraper.ts`: `startScraperRun` → paginate `searchJobs` (`veroeffentlichtseit=100`, `size=50`, loop until a short page or the 40-page safety cap, research.md §4) → `getJobDetails` per candidate (skip + log a warning on a per-item failure, Edge Case 3) → age-filter (import even when "undetermined", Acceptance #2; exclude when "older than 45 days" resolves false, Acceptance #4) → `findOrCreateCompany` → `importVacancyIfNew` → best-effort `getEmployerLogo` (ignore 404/failure, Acceptance #3) → `finishScraperRun` with `status: "SUCCESS"` and counts → `process.exit(0)`; on a thrown error, `finishScraperRun` with `status: "FAILED"` and `errorMessage` in a `finally`, then `process.exit(1)` (FR-001, FR-002, FR-004, FR-008, FR-009, FR-010, FR-011) — confirm T017 now passes

**Checkpoint**: User Story 1 fully functional and testable in isolation — a run populates new companies (at `PipelineStage.RECHERCHIERT`) and vacancies.

---

## Phase 4: User Story 2 - Wiederholte Läufe erzeugen keine Duplikate (Priority: P1)

**Goal**: Re-running the worker, or running it while another run is already in progress, never creates a second `Company` or `Vacancy` for something already known — whether that existing row was created by a prior scraper run or entered manually (FR-005, FR-006, FR-007, FR-013).

**Independent Test**: Run the worker twice in a row against overlapping search results (or once against a company already present in the DB) and confirm no duplicate `Company`/`Vacancy` rows appear; separately, confirm a second run started while a first run's advisory lock is held exits as a controlled no-op instead of importing anything.

**Depends on**: US1 (`findOrCreateCompany`/`importVacancyIfNew`'s create-branch and the worker entrypoint already exist; this phase extends both).

### Tests for User Story 2 ⚠️ write first, confirm they fail

- [X] T019 [P] [US2] Failing integration test appended to `tests/integration/bfa-import.test.ts`: `findOrCreateCompany` returns the existing `Company` (`wasCreated: false`, no new row, and no second `startOutreachSequence` call — the existing sequence is untouched) when a case-insensitive/whitespace-normalized `name` + `location` match already exists — whether that row was created by a prior scraper run (`source = BA`) or entered manually (research.md §7, Acceptance Scenario 2)
- [X] T020 [P] [US2] Failing integration test appended to `tests/integration/bfa-import.test.ts`: `importVacancyIfNew` returns the existing `Vacancy` (`wasCreated: false`, no new row) when a `listingUrl` match already exists for that company, and creates an additional `Vacancy` when the company matches but `listingUrl` differs (research.md §8, Acceptance Scenario 3)
- [X] T021 [P] [US2] Failing integration test in `tests/integration/bfa-lock.test.ts`: `acquireRunLock()` returns `true` when the advisory lock key is free and `false` when a concurrent connection already holds it; `releaseRunLock()` succeeds even when called without a prior successful acquire (research.md §9)
- [X] T022 [P] [US2] Failing worker-level integration test appended to `tests/integration/bfa-scraper-worker.test.ts` (C1): with the advisory lock held by a separate DB connection before the worker starts, running `src/worker/bfa-scraper.ts` results in a `ScraperRun` row with `status = FAILED` and `errorMessage` `"another run is already in progress"`, and creates no `Company`/`Vacancy` rows at all (FR-013, Edge Case 4)

### Implementation for User Story 2

- [X] T023 [US2] Extend `findOrCreateCompany` in `src/server/bfa/import.ts` with the case-insensitive/whitespace-normalized `name` + `location` lookup before falling back to create (research.md §7) — confirm T019 now passes
- [X] T024 [US2] Extend `importVacancyIfNew` in `src/server/bfa/import.ts` to catch a `listingUrl` unique-constraint violation on create, re-read, and return the existing row instead of throwing (research.md §8) — confirm T020 now passes
- [X] T025 [US2] Implement `acquireRunLock`/`releaseRunLock` in `src/server/bfa/import.ts` using `pg_try_advisory_lock`/`pg_advisory_unlock` with a fixed application key (research.md §9) — confirm T021 now passes
- [X] T026 [US2] Wire the lock into `src/worker/bfa-scraper.ts`: call `acquireRunLock()` before any search/import work; if it returns `false`, call `finishScraperRun` with `status: "FAILED"` and errorMessage `"another run is already in progress"` and exit without touching `Company`/`Vacancy`; always call `releaseRunLock()` in the entrypoint's `finally` (FR-013, Edge Case 4) — confirm T022 now passes

**Checkpoint**: User Stories 1 AND 2 both work independently — repeated and overlapping runs stay duplicate-free.

---

## Phase 5: User Story 3 - Firmen mit zu vielen parallelen Vakanzen automatisch ausschließen (Priority: P2)

**Goal**: A company found with 5 or more simultaneously open postings in the same run is created already marked `qualified = false` with exclusion reason "5+ parallele Vakanzen", without manual follow-up (FR-003).

**Independent Test**: Run the worker against a fixture where one employer has 5+ open postings and confirm that company is created with `qualified = false` and the matching `exclusionReason`, while an employer with 4 or fewer postings is left with qualification undecided.

**Depends on**: Foundational (`setQualification` reused from `specs/001-crm-datenmodell`'s `src/server/db/company.ts`) + US1 (worker entrypoint and `findOrCreateCompany` already exist; this phase adds a step between search and per-posting import).

### Tests for User Story 3 ⚠️ write first, confirm they fail

- [X] T027 [P] [US3] Failing unit test appended to `tests/unit/bfa-qualify.test.ts`: the employer-grouping function groups fetched postings by `kundennummerHash` when present, else by normalized (trim + collapse whitespace + casefold) `arbeitgeber` name (research.md §6); groups of size >= 5 are flagged, groups of size <= 4 are not (Acceptance Scenario 1/2)
- [X] T028 [P] [US3] Failing integration test appended to `tests/integration/bfa-import.test.ts`: given a company resolved by `findOrCreateCompany` and a group size >= 5, calling the existing `setQualification(companyId, false, "FUENF_PLUS_VAKANZEN", ...)` from `src/server/db/company.ts` persists `qualified = false` with that `exclusionReason`; a company from a group of <= 4 is never passed to `setQualification` and so keeps qualification undecided (Acceptance Scenario 1/2) — asserts the worker goes through the existing `setQualification` function, not a raw Prisma write to `qualified`/`exclusionReason`
- [X] T029 [P] [US3] Failing worker-level integration test appended to `tests/integration/bfa-scraper-worker.test.ts` (C1): running `src/worker/bfa-scraper.ts` against a fixture where one employer has 5+ postings results in that employer's `Company` created with `qualified = false` and `exclusionReason = FUENF_PLUS_VAKANZEN` as an actual outcome of the worker run (not by calling `setQualification` directly in the test), `ScraperRun.autoExcludedCount` reflecting it, and a company from a group of <= 4 postings left with qualification undecided (Acceptance Scenario 1/2)

### Implementation for User Story 3

- [X] T030 [US3] Implement the employer-grouping function in `src/server/bfa/qualify.ts` (pure function, no I/O) — confirm T027 now passes
- [X] T031 [US3] Wire employer grouping into `src/worker/bfa-scraper.ts`: after fetching all matching postings for the run (before the per-posting import loop), group them by employer (T030); for each resulting company whose group size is >= 5, call `setQualification(companyId, false, "FUENF_PLUS_VAKANZEN", ...)` right after that employer's `findOrCreateCompany` call, increment `autoExcludedCount`, and pass the count through to `finishScraperRun` (FR-003, FR-009) — confirm T028 and T029 now pass. Implemented as two passes over the search results (a grouping-only pre-pass, then the page-by-page write pass) rather than a single fetch-all-then-process pass, so partial-write survival on a later-page/later-item failure (T017d/FR-010) still holds even though grouping needs the full run's postings up front — see code comment on `fetchAllPostings` in `src/worker/bfa-scraper.ts`.

**Checkpoint**: All three user stories work independently and together — this is feature-complete per spec.md.

---

## Phase 6: Polish & Cross-Cutting Concerns

- [X] T032 [P] Update the "Planned: BfA job scraper" section of `CLAUDE.md` to reflect the implemented scraper (module locations, `npm run scraper:bfa` via `docker compose exec app`, confirmed `BFA_API_BASE_URL`) instead of describing it as unbuilt
- [X] T033 Run `quickstart.md` end to end on the running stack: apply the migration, run `docker compose exec app npm run scraper:bfa` twice per §5 and confirm the second run's `duplicatesSkippedCount` accounts for everything the first run created, then `docker compose exec app npm test`. Run against the live BfA API (region `wo=Sylt`, `maxErgebnisse=612`, fits under the 40-page cap so both runs see the same result set): first run `created=165, duplicatesSkipped=0`; second run `created=1, duplicatesSkipped=371` — confirms FR-005/006/007 hold against the real API. This run also surfaced two real bugs, fixed in the same pass: (1) the live API's response schema has drifted from research.md's documented (community-repo-sourced) shape — `ergebnisliste` not `stellenangebote`, `firma` not `arbeitgeber`, `referenznummer` not `refnr`+`hashId` (job details takes `base64(referenznummer)`, there is no separate hash id), `stellenlokationen[0].adresse.ort` not a flat `arbeitsort.ort`, `datumErsteVeroeffentlichung` not `ersteVeroeffentlichungsdatum` — `src/server/bfa/client.ts` and its unit tests were corrected to match (research.md §14 documents the drift); (2) `ScraperRun.duplicatesSkippedCount` was incorrectly counting every posting for an already-known Company as a duplicate even when it produced a genuinely new Vacancy (FR-007) — fixed to count only when the Vacancy itself was already known (FR-006).

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: no dependencies
- **Foundational (Phase 2)**: depends on Setup — blocks all user stories
- **US1 (Phase 3)**: depends on Foundational only
- **US2 (Phase 4)**: depends on Foundational + US1 (extends `findOrCreateCompany`/`importVacancyIfNew`/the worker entrypoint created there)
- **US3 (Phase 5)**: depends on Foundational + US1 (extends the worker entrypoint); independent of US2 — could be built in parallel with it
- **Polish (Phase 6)**: depends on all three user stories

### Within Each User Story

- Every test task precedes its corresponding implementation task (see each task's "confirm ... now passes" note)
- Client/qualify pure-function tasks (T011–T012, T027) have no DB dependency and can be built before or in parallel with the integration-test tasks in the same phase
- `src/worker/bfa-scraper.ts` is touched by all three story phases (T018, T026, T031) — each edit is additive (new step or extended call), never a rewrite of a prior story's logic; each of these three edits is preceded by its own worker-level integration test (T017, T022, T029 respectively, all in `tests/integration/bfa-scraper-worker.test.ts`) in addition to that phase's unit/service-layer tests

### Parallel Opportunities

- T001–T002 (Setup) in parallel
- T005 / T007 / T009 (Foundational tests, different files) in parallel; T006 waits on T005, T008 waits on T007, T010 waits on T009
- T011–T013 (US1 tests, different files) in parallel; their implementation tasks (T014–T016) are also mutually parallel since they touch different files. T017 (worker-level test) can be written and confirmed-failing together with T011–T013 — it doesn't depend on T014–T016 being implemented, only on the worker file not existing yet — but T018 (worker implementation) waits on T014–T016 as well as on T017 being confirmed failing
- T019–T022 (US2 tests) in parallel; T023–T025 likewise parallel (different functions/files), T026 waits on all four (T019–T022)
- T027–T029 (US3 tests) in parallel; T030 can start once T027 fails-as-expected, independent of T023–T026 (US2) entirely — US2 and US3 can be staffed in parallel once US1's T018 lands

---

## Parallel Example: User Story 1

```bash
# All four US1 test tasks are independent files — write and confirm-fail together:
Task: "Failing unit tests for searchJobs/getJobDetails/getEmployerLogo in tests/unit/bfa-client.test.ts"
Task: "Failing unit test for the age filter in tests/unit/bfa-qualify.test.ts"
Task: "Failing integration test for findOrCreateCompany/importVacancyIfNew create-paths in tests/integration/bfa-import.test.ts"
Task: "Failing worker-level integration test in tests/integration/bfa-scraper-worker.test.ts"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup
2. Complete Phase 2: Foundational (schema, config, run logging, `startOutreachSequence`)
3. Complete Phase 3: User Story 1
4. **STOP and VALIDATE**: run the worker against a fake `BfaClient` fixture and confirm new companies/vacancies land with status "Recherchiert" — Story 1's Independent Test is explicitly indifferent to dedup/exclusion behavior at this point
5. Demo/review before continuing

### Incremental Delivery

1. Setup + Foundational → schema and plumbing ready
2. US1 → a single run populates the CRM — first usable increment
3. US2 → repeated/overlapping runs stop being unsafe — needed before any real recurring schedule is wired up
4. US3 → auto-exclusion removes a manual qualification step — can be built in parallel with US2 once US1 lands
5. Polish

### Notes

- `[P]` tasks touch different files and have no incomplete dependency
- Commit after each task or small logical group (project convention, CLAUDE.md)
- Verify each test fails before writing its implementation, and passes immediately after
- Stop at any checkpoint to validate a story independently before continuing
- No task in this feature introduces a Docker Compose service, a host port mapping on `db`, or an automatic migration/scraper run at container startup — all remain explicit, manually- or scheduler-invoked commands (CLAUDE.md constraints, research.md §10)
