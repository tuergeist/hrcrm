# Implementation Plan: Scraper-Start aus der Web-App

**Branch**: `main` | **Date**: 2026-08-16 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/005-scraper-start-button/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command. See `.specify/templates/plan-template.md` for the execution workflow.

## Summary

A new `/scraper` page adds a "Scraper starten" button and a latest-run status/result view to the existing Web-App. The button's Server Action reconciles any stale `RUNNING` `ScraperRun` row, probes the existing Postgres advisory lock (`RUN_LOCK_KEY`, `src/server/bfa/import.ts`) with a new non-blocking `isRunActive()` check, and — only if the lock is free — spawns the existing `npm run scraper:bfa` worker command as a detached, un-awaited child process. No new entity, no changes to the worker's scraping/dedup logic (`specs/002-bfa-scraper`); this feature only adds a trigger and a read view around what already exists.

## Technical Context

**Language/Version**: TypeScript 5, Node 22 (matches `Dockerfile`'s `node:22-alpine`)

**Primary Dependencies**: Next.js 16 (App Router, Server Components + Server Actions), `pg` (already a dependency, used by `acquireRunLock`/`releaseRunLock`), `zod` (form validation, existing convention) — no new npm dependency

**Storage**: Postgres via Prisma (`ScraperRun` model, already exists — no schema change)

**Testing**: Vitest — unit tests for the new pure/DB-adjacent functions (`isRunActive`, reconciliation), integration tests following the existing `tests/integration/bfa-lock.test.ts` pattern (real Postgres, second raw `pg.Client` to simulate lock contention). Server Actions/components are not independently unit-tested, per the established convention (`specs/003-web-app-crm-kern/research.md` §5) that this feature follows unchanged.

**Target Platform**: Linux container (Docker Compose `app` service, dev target — `CMD ["npm", "run", "dev"]`), long-lived process, no serverless timeout

**Project Type**: Web application (existing single Next.js app, no separate frontend/backend split)

**Performance Goals**: N/A — button click must return in well under SC-001's 10s human-perceived budget, which is trivial since the Server Action does one lock probe (single round-trip query) and a non-awaited spawn, not the scrape itself

**Constraints**: The Server Action MUST NOT execute BfA HTTP calls or the import loop inline (CLAUDE.md, spec Assumptions) — it may only trigger the existing separate worker process. The "is a run active" check MUST use the advisory lock as source of truth, not `ScraperRun.status` alone (FR-002, FR-004).

**Scale/Scope**: Single new route, two new small functions in existing `src/server/bfa/import.ts` / `src/server/db/scraper-run.ts` files, no new Prisma model/migration.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

The project constitution (`.specify/memory/constitution.md`) is still the unfilled template — no ratified project-specific principles exist to gate against. This plan instead follows the standing conventions already established and restated in `CLAUDE.md` and the task prompt (TDD, SDD, Server Component + `"use server"` Server Action UI layer, worker process kept out of request handlers, small granular commits). No violations to justify; Complexity Tracking is not needed.

**Post-Phase 1 re-check**: design (research.md, data-model.md, contracts/, quickstart.md) introduces no new project/service/framework, no schema change, and no deviation from the conventions above — `isRunActive`/`reconcileStaleRun` extend the two existing files that already own this logic (`src/server/bfa/import.ts`, `src/server/db/scraper-run.ts`) rather than introducing a new module; `/scraper` follows the existing route-per-concern pattern. Gate still passes, unchanged.

## Project Structure

### Documentation (this feature)

```text
specs/005-scraper-start-button/
├── plan.md              # This file (/speckit-plan command output)
├── research.md          # Phase 0 output
├── data-model.md         # Phase 1 output
├── contracts/
│   └── scraper-trigger.md  # Phase 1 output — Server Action + DB-function contract
├── quickstart.md         # Phase 1 output
└── tasks.md              # Phase 2 output (/speckit-tasks — NOT created by this command)
```

### Source Code (repository root)

```text
src/
├── app/
│   ├── layout.tsx                 # MODIFY: add "/scraper" to NAV_LINKS
│   └── scraper/                   # NEW route
│       ├── page.tsx                # Server Component: reconcile + read latest ScraperRun, render status
│       ├── loading.tsx             # PageSkeleton, matches existing routes' convention
│       └── actions.ts              # "use server": startScraperRunAction
├── server/
│   ├── bfa/
│   │   └── import.ts              # MODIFY: add isRunActive() alongside acquireRunLock/releaseRunLock
│   └── db/
│       └── scraper-run.ts         # MODIFY: add getLatestScraperRun(), reconcileStaleRun()
└── components/
    └── scraper-run-status.tsx     # NEW: presentational status/result card (running / success / failed / idle)

tests/
├── unit/
│   └── (no new unit test file expected — isRunActive/reconcileStaleRun both need real Postgres, see below)
└── integration/
    ├── bfa-lock.test.ts           # MODIFY: add isRunActive() cases (extends existing lock-contention pattern)
    └── scraper-run.test.ts        # MODIFY: add reconcileStaleRun() cases
```

**Structure Decision**: Single Next.js application (existing `src/app/` App Router layout, `specs/003-web-app-crm-kern`'s established Server Component + colocated `actions.ts` pattern). No new project, no new top-level directory — this feature adds one route and extends two existing service-layer files.

## Complexity Tracking

*No violations — section not needed.*
