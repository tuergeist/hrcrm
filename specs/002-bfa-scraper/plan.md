# Implementation Plan: BfA-Scraper (Worker)

**Branch**: `002-bfa-scraper` (developed directly on `main` — no feature branch checked out; `.specify/feature.json` names the feature directory, `HAS_GIT` from setup confirms a git repo) | **Date**: 2026-08-15 | **Spec**: `specs/002-bfa-scraper/spec.md`

**Input**: Feature specification from `/specs/002-bfa-scraper/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command. See `.specify/templates/plan-template.md` for the execution workflow.

## Summary

A standalone worker script that queries the BfA Jobsuche API (`GET /pc/v6/jobs` + `/pc/v4/jobdetails/{id}` + the employer-logo endpoint), keeps only postings that are (as far as determinable) open >45 days, imports new companies/vacancies into the existing `specs/001-crm-datenmodell` schema with `source = BA`, opens each new company's first `OutreachSequence` at `PipelineStage.RECHERCHIERT` via a new `startOutreachSequence` function added to that schema's service layer, deduplicates against already-known companies/vacancies, auto-excludes employers with 5+ parallel open postings via the existing `setQualification`, and writes a `ScraperRun` log row per execution. No new field is added to `Company`/`Vacancy` beyond a unique index on the already-existing `Vacancy.listingUrl`; the only new persisted entity is `ScraperRun`. The API's `veroeffentlichtseit` param is a recency ceiling, not an age floor, so the >45-day check is computed client-side from `ersteVeroeffentlichungsdatum` (research.md §3). Runs are serialized via a Postgres advisory lock (research.md §9) and invoked manually (`docker compose exec app npm run scraper:bfa`) or by a scheduler calling that same command — no in-process scheduler, consistent with "never silently baked into container boot".

## Technical Context

**Language/Version**: TypeScript, Node 22 (matches `Dockerfile`'s `node:22-alpine`)

**Primary Dependencies**: `@prisma/client`/`@prisma/adapter-pg` (already in the project, reused as-is), `tsx` (new devDependency, to run the worker entrypoint directly without a build step — research.md §10). No new HTTP client library — `fetch` is global in Node 22. No new test-mocking library — `vi.fn()` fetch stubs (research.md §12).

**Storage**: PostgreSQL (same `hrcrm`/`hrcrm_test` databases already set up by `specs/001-crm-datenmodell`) via the existing `src/server/db/client.ts` Prisma client.

**Testing**: Vitest (`vitest.config.mts`, unchanged) — unit tests for the BfA client/age-filter/employer-grouping (no DB), integration tests for dedup/import/`ScraperRun` logging against `hrcrm_test` (fake BfA client injected, real Postgres).

**Target Platform**: Linux container (same `app` image as the Next.js app), invoked as a one-shot process, not a long-running server.

**Project Type**: Single project — a worker script living inside the existing `hrcrm` Next.js repo, not a separate deployable/package (CLAUDE.md: "a separate worker process... NOT inside Next.js request handlers" means separate from the request-handling code path, not a separate codebase/repo).

**Performance Goals**: Not throughput-sensitive — a weekly batch of up to ~2,000 fetched postings (research.md §4's page cap) processed in one run; no p95/req-s target given the source (an external, unofficial, undocumented-rate-limit API) is the actual bottleneck, deliberately throttled (research.md §5).

**Constraints**: Must never run automatically as part of `app` container startup (CLAUDE.md, restated in research.md §10). Must not require a new Postgres field beyond a unique index on an already-existing column (spec's Key Entities constraint). Must leave already-imported rows in place on mid-run failure — no whole-run transaction (FR-010, data-model.md).

**Scale/Scope**: One worker entrypoint, one new Prisma model (`ScraperRun`), one new migration; no UI, no API route (spec's explicit scope boundary).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

`.specify/memory/constitution.md` is still the unfilled template (every section is a placeholder token, e.g. `[PRINCIPLE_1_NAME]`) — there are no ratified project-specific gates to check against. Falling back to the two conventions CLAUDE.md states as mandatory project-wide:

- **SDD (spec before implementation)**: satisfied — `spec.md` exists and already passed its requirements checklist before this plan was started.
- **TDD (failing test before implementation, every feature)**: satisfied by this plan's design — every new behavior (BfA client parsing, age filter, employer grouping, dedup, `ScraperRun` logging, advisory lock, `startOutreachSequence`) is scoped to a named function in `contracts/` that `tasks.md` will pair with a failing test first, mirroring `specs/001-crm-datenmodell/tasks.md`'s pattern. `src/worker/bfa-scraper.ts` itself is orchestration, not a single named function — its behaviors (Edge Case 3's skip-and-continue, partial-abort survival per FR-010/SC-004, lock contention, auto-exclusion wiring) are each exercised by a dedicated worker-level integration test (`tests/integration/bfa-scraper-worker.test.ts`, fake `BfaClient` + real `hrcrm_test`) preceding each of the three tasks that edit that file, not left to be implied by the per-function unit/service-layer tests alone.

No violations to justify; Complexity Tracking below is empty.

## Project Structure

### Documentation (this feature)

```text
specs/002-bfa-scraper/
├── plan.md                          # This file
├── research.md                      # Phase 0 output
├── data-model.md                    # Phase 1 output
├── quickstart.md                    # Phase 1 output
├── contracts/
│   ├── bfa-client.md                # Phase 1 output
│   └── scraper-service-layer.md     # Phase 1 output
└── tasks.md                         # Phase 2 output (/speckit-tasks — not created by /speckit-plan)
```

### Source Code (repository root)

```text
prisma/
└── schema.prisma            # + ScraperRun model, ScraperRunStatus enum, Vacancy.listingUrl @unique

src/
├── server/
│   ├── db/
│   │   ├── client.ts        # existing, reused as-is
│   │   ├── company.ts       # existing, setQualification() reused as-is
│   │   ├── outreach-sequence.ts   # existing, EXTENDED by this feature — adds startOutreachSequence()
│   │   ├── deletion-policy.ts     # existing, untouched by this feature
│   │   └── scraper-run.ts   # NEW — startScraperRun / finishScraperRun
│   └── bfa/
│       ├── config.ts        # NEW — env var loading (BFA_API_BASE_URL, BFA_API_KEY, BFA_SEARCH_REGION, BFA_REQUEST_DELAY_MS)
│       ├── client.ts        # NEW — searchJobs / getJobDetails / getEmployerLogo (contracts/bfa-client.md)
│       ├── qualify.ts        # NEW — age filter (research.md §3) + employer grouping (research.md §6), pure functions, no I/O
│       └── import.ts        # NEW — acquireRunLock / releaseRunLock / findOrCreateCompany / importVacancyIfNew (contracts/scraper-service-layer.md)
└── worker/
    └── bfa-scraper.ts       # NEW — entrypoint: lock → paginate search → group → per-posting import → unlock → finishScraperRun; exit 0/1

tests/
├── unit/
│   ├── deletion-policy.test.ts   # existing, untouched
│   ├── bfa-client.test.ts        # NEW — fetch-mocked
│   └── bfa-qualify.test.ts       # NEW — age filter + employer grouping, no I/O
└── integration/
    ├── ...                        # existing 001 tests, untouched
    ├── outreach-sequence.test.ts  # existing 001 file, EXTENDED — adds startOutreachSequence() cases
    ├── scraper-run.test.ts        # NEW
    ├── bfa-import.test.ts         # NEW — findOrCreateCompany / importVacancyIfNew / advisory lock, fake BfaClient injected
    └── bfa-scraper-worker.test.ts # NEW — src/worker/bfa-scraper.ts end-to-end against a fake BfaClient (C1: age-filter exclusion, per-item skip-and-continue, logo-failure tolerance, partial-abort survival, lock contention, auto-exclusion wiring — orchestration behaviors a unit/service-layer test can't reach)

package.json                 # + devDependency "tsx", + script "scraper:bfa": "tsx src/worker/bfa-scraper.ts"
```

**Structure Decision**: Single project (matches the "Option 1" default in the plan template) — this feature adds a sibling `src/server/bfa/` module next to the existing `src/server/db/`, plus one new top-level `src/worker/` directory for the process entrypoint. No new package, no new Docker image, no new Compose service (research.md §10) — reuses the existing `app` container and `hrcrm`/`hrcrm_test` databases.

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

No violations — table intentionally left empty.
