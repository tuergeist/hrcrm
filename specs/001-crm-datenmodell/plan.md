# Implementation Plan: CRM-Datenmodell

**Branch**: `main` | **Date**: 2026-08-15 | **Spec**: `specs/001-crm-datenmodell/spec.md`

**Input**: Feature specification from `/specs/001-crm-datenmodell/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command. See `.specify/templates/plan-template.md` for the execution workflow.

## Summary

Persist the outbound-CRM domain — companies, vacancies, contacts, a repeatable pipeline sequence per company with its stage history, connection requests, video events, follow-ups, and closure with Löschkonzept dates — as a Prisma schema (Postgres), plus a small service-layer module that is the only sanctioned write path for the cross-table invariants (exactly one active contact/sequence per company, denormalized current stage, response resetting a closure). No UI or API routes in this feature; those belong to the separate "Web-App (CRM-Kern)" spec.

## Technical Context

**Language/Version**: TypeScript 5, Node 22 (per `Dockerfile`), Next.js 16.3.1 (App Router), React 19.2.8 — this feature touches none of the React layer, only `prisma/` and `src/server/db/`.

**Primary Dependencies**: Prisma ORM 7.9.1 (`@prisma/client` + `prisma` CLI, already installed; client output at `src/generated/prisma`).

**Storage**: PostgreSQL 17 (`postgres:17-alpine`, compose service `db`; no host port — reachable only inside the compose network as `db:5432`).

**Testing**: Vitest (decision + rationale in `research.md` §1). Integration tests run against a dedicated `hrcrm_test` Postgres database in the same container (research.md §2); unit tests (e.g. deletion-date-constant math) need no database.

**Target Platform**: Linux containers via Docker Compose locally; k8s in production (deferred per CLAUDE.md/todo.md — not touched by this feature).

**Project Type**: Single Next.js web application. This feature is the persistence layer only (Prisma schema + service module) inside that one project — no separate backend/frontend split.

**Performance Goals**: Not perf-critical — internal tool for a small sales team (single-digit concurrent users), a few hundred companies/sequences live at a time. No specific latency target beyond ordinary CRUD responsiveness; the one deliberate performance-motivated design choice is documented in research.md §7 (denormalized `currentStage` to avoid a correlated subquery per row on Kanban-style list views).

**Constraints**:
- All DB-touching commands (migrations, `prisma generate`, tests) run via `docker compose exec app <cmd>` — the `db` service has no host port mapping and this must not change.
- Migrations are never invoked from the app container's normal startup command (`npm run dev` / `CMD` stays migration-free) — confirmed the current `Dockerfile`/`docker-compose.yml` already comply; this feature only adds files under `prisma/migrations/`.
- TDD is mandatory (CLAUDE.md): every model/service function in this feature gets a failing test (schema-level invariant test or service-function test) before its implementation.

**Scale/Scope**: Single-tenant, small internal multi-user team. Nine Prisma models (`Company`, `Vacancy`, `Contact`, `OutreachSequence`, `PipelineStageChange`, `ConnectionRequest`, `VideoEvent`, `FollowUp`, `Closure`) plus six enums — see `data-model.md`.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

`.specify/memory/constitution.md` is still the unfilled template — no ratified project-specific principles exist to gate against yet. Applying CLAUDE.md's stated conventions as the operative constraints for this plan instead:

| Constraint (CLAUDE.md) | Status |
|---|---|
| Spec-Kit / SDD: spec before implementation | ✅ `spec.md` exists and passed its requirements checklist before this plan started |
| TDD: failing test before implementation, every feature | ✅ Technical Context names Vitest and a test-DB strategy (research.md §1–2); `contracts/service-layer.md` defines the function signatures tasks/tests will target |
| DB reachable only via `docker compose exec app` (no host port on `db`) | ✅ Confirmed current `docker-compose.yml` already has no port mapping on `db`; quickstart.md's every command routes through `docker compose exec app` |
| Migrations never auto-run at container startup | ✅ Confirmed current `Dockerfile` `CMD`/`npm run dev` do not invoke Prisma migrate; quickstart.md documents the manual command |
| Commit in small, granular logical units | Applies during `/speckit-implement`, not this planning phase |

No violations to justify — Complexity Tracking section left empty.

*Post-Phase-1 re-check*: data-model.md and the service-layer contract keep every cross-table invariant behind a small number of narrow write functions (research.md §7) rather than scattering direct Prisma writes across future UI code — this is the simplest mechanism that still satisfies FR-005/FR-013/FR-014's auditability requirements without a DB trigger layer. No new violations introduced by the design.

## Project Structure

### Documentation (this feature)

```text
specs/001-crm-datenmodell/
├── plan.md                      # This file (/speckit-plan command output)
├── research.md                  # Phase 0 output (/speckit-plan command)
├── data-model.md                # Phase 1 output (/speckit-plan command)
├── quickstart.md                # Phase 1 output (/speckit-plan command)
├── contracts/
│   └── service-layer.md         # Phase 1 output (/speckit-plan command)
├── checklists/                  # already existed (requirements checklist)
└── tasks.md                     # Phase 2 output (/speckit-tasks command - NOT created by /speckit-plan)
```

### Source Code (repository root)

Single Next.js project — this feature adds only to `prisma/` and a new `src/server/db/` module; it does not touch `src/app/` (UI/routes belong to the separate "Web-App (CRM-Kern)" spec).

```text
prisma/
├── schema.prisma                # extended: 9 models + 5 enums from data-model.md
└── migrations/                  # generated via `prisma migrate dev` (manual step, see quickstart.md)

src/
├── generated/prisma/            # existing — Prisma Client output, untouched by hand
├── server/
│   └── db/
│       ├── client.ts            # PrismaClient singleton
│       ├── company.ts           # setQualification (contracts/service-layer.md)
│       ├── deletion-policy.ts   # DELETION_RETENTION_MONTHS, computeDeletionDate
│       └── outreach-sequence.ts # service functions from contracts/service-layer.md
├── app/                         # existing, unmodified by this feature
├── components/                  # existing, unmodified by this feature
└── lib/                         # existing, unmodified by this feature

tests/
├── unit/                        # e.g. deletion-date-constant math — no DB
└── integration/                 # Prisma-backed, against hrcrm_test DB (research.md §2)

vitest.config.ts                 # new — test runner config (research.md §1)
```

**Structure Decision**: Single Next.js project (no frontend/backend split — Next.js API routes will call into the same `src/server/db` module later). This feature is scoped to the data layer only: `prisma/schema.prisma` plus a new `src/server/db/` module and its tests, using the `tests/unit` + `tests/integration` split already implied by the Vitest/test-DB decision in research.md.

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

None — Constitution Check above recorded no violations.
