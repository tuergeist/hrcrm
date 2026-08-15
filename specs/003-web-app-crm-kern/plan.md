# Implementation Plan: Web-App (CRM-Kern)

**Branch**: `main` | **Date**: 2026-08-15 | **Spec**: [`spec.md`](./spec.md)

**Input**: Feature specification from `/specs/003-web-app-crm-kern/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command. See `.specify/templates/plan-template.md` for the execution workflow.

## Summary

The daily-use UI for the outbound workflow, on top of the already-implemented data model (`specs/001-crm-datenmodell`) and BfA scraper (`specs/002-bfa-scraper`). Five routes (pipeline board, company detail, new-company form, follow-up list, KPI dashboard, plus a closed-companies archive) built as Next.js App Router Server Components reading `src/server/db/*` directly, with Server Actions for every mutation. Every write that touches an invariant already governed by the existing service layer (`setQualification`, `setActiveContact`, `advancePipelineStage`, `recordResponse`, `closeSequence`, `startOutreachSequence`, `countContactAttempts`) reuses it unchanged, except `startOutreachSequence`, which gets one behavior fix (`sequenceNumber` increment instead of hard-coded `1`) so FR-017's "reopen a closed company" actually works — see `research.md` §6. A handful of new thin `src/server/db` functions cover reads (pipeline board, company detail, due follow-ups, dashboard metrics, closed list) and writes with no prior cross-table invariant (contact creation, connection-request/video-event/follow-up recording) — full list in `contracts/server-actions.md`.

## Technical Context

**Language/Version**: TypeScript, Next.js 16 (App Router), React 19

**Primary Dependencies**: shadcn/ui (`base-nova` style, already scaffolded) + Tailwind v4, Prisma ORM 7 (`@prisma/client`, `@prisma/adapter-pg`) against the existing schema, `zod` (new — Server Action input validation, `research.md` §2)

**Storage**: PostgreSQL 17 (existing `hrcrm`/`hrcrm_test` databases, no schema change — see "Data model" below)

**Testing**: Vitest, integration tests against `hrcrm_test` following the existing `tests/integration/*.test.ts` + `resetDb()` pattern; TDD scope for this feature is `src/server/db/*` functions only, not React components (`research.md` §5)

**Target Platform**: containerized (Docker Compose locally, org k8s cluster in prod — unchanged by this feature, no new deployment concerns)

**Project Type**: web application (single Next.js app, no separate frontend/backend split — Server Components + Server Actions replace the need for a REST/API layer)

**Performance Goals**: none beyond the spec's own (SC-001 pipeline view <30s to read, SC-004 dashboard <5s) — both comfortably met by direct Postgres queries at this data scale (tens of companies/week), no caching/optimization work anticipated

**Constraints**: no auth (spec Assumptions — out of scope, not to be added); no drag-and-drop stage changes (FR-016); no realtime multi-user sync (Edge Cases — "letzter Schreibvorgang gewinnt" is accepted)

**Scale/Scope**: internal tool, small team (~handful of concurrent users), 5 routes, single-digit new `src/server/db` files — see `contracts/server-actions.md`

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

`.specify/memory/constitution.md` is still the unfilled template (no principles have been ratified for this project) — there are no project-specific gates to check beyond what `CLAUDE.md` already mandates (SDD via Spec-Kit, TDD, the stack decisions). Those are addressed directly in the Technical Context and Project Structure below. **Gate: PASS (no constitution content to violate).**

**Post-Phase 1 re-check**: Phase 1 design (`research.md`, `contracts/server-actions.md`) introduced one new dependency (`zod`) and one behavior change to existing code (`startOutreachSequence`), both justified and TDD-covered per `research.md` §2/§6 — no new gate concerns. **Gate: PASS.**

## Project Structure

### Documentation (this feature)

```text
specs/003-web-app-crm-kern/
├── plan.md              # This file (/speckit-plan command output)
├── research.md          # Phase 0 output (/speckit-plan command)
├── quickstart.md        # Phase 1 output (/speckit-plan command)
├── contracts/
│   └── server-actions.md  # Phase 1 output (/speckit-plan command)
└── tasks.md              # Phase 2 output (/speckit-tasks command - NOT created by /speckit-plan)
```

No `data-model.md`: the spec's own Key Entities section states this feature introduces no new entities ("Keine neuen Entities in dieser Spec") — it displays and edits exactly what `specs/001-crm-datenmodell/data-model.md` already defines. The one behavior change this feature needs (`startOutreachSequence`'s `sequenceNumber` logic, `research.md` §6) is service-layer logic, not a schema/entity change, so it's documented in `research.md` and `contracts/server-actions.md` instead.

### Source Code (repository root)

Single Next.js project (existing `src/`), no separate frontend/backend split — Server Components read the DB directly, Server Actions write to it; there is no API boundary between "frontend" and "backend" in this stack (CLAUDE.md: "don't introduce a separate REST/tRPC API layer").

```text
src/
├── app/
│   ├── page.tsx                       # redirect → /pipeline
│   ├── layout.tsx                     # + top nav: Pipeline / Neue Firma / Follow-ups / Dashboard / Archiv
│   ├── pipeline/
│   │   └── page.tsx                   # Story 1 — board, Server Component only (no actions)
│   ├── companies/
│   │   ├── new/
│   │   │   ├── page.tsx               # Story 2 — Firma+Vakanz form
│   │   │   └── actions.ts             # createCompany
│   │   ├── [id]/
│   │   │   ├── page.tsx               # Stories 1(detail)/2/3/4 — company hub
│   │   │   └── actions.ts             # setCompanyQualification, addContact, updateContact, setActiveContactAction,
│   │   │                              #   sendConnectionRequest, acceptConnectionRequest, sendVideo,
│   │   │                              #   recordVideoView, recordCompanyResponse, closeCompanySequence,
│   │   │                              #   reopenCompany  (contracts/server-actions.md)
│   │   └── closed/
│   │       └── page.tsx               # FR-013 archive — Server Component only
│   ├── follow-ups/
│   │   ├── page.tsx                   # Story 4 — due list, ?date=
│   │   └── actions.ts                 # recordFollowUpDone
│   └── dashboard/
│       └── page.tsx                   # Story 5 — KPIs, ?from=&to= (plain GET form, no action)
├── components/ui/                     # shadcn primitives; additions: card, badge, table, input, label,
│                                       #   textarea, select, checkbox, alert, separator (research.md §9)
├── components/
│   └── pipeline-board.tsx, company-detail-sections.tsx, ...  # presentational components shared by the
│                                       #   pages above, colocated here rather than duplicated per route
└── server/db/
    ├── company.ts                     # (existing) setQualification; (new) createCompanyWithVacancy,
    │                                   #   getCompanyDetail
    ├── outreach-sequence.ts           # (existing) startOutreachSequence [CHANGED, research.md §6],
    │                                   #   setActiveContact, advancePipelineStage, recordResponse,
    │                                   #   closeSequence, countContactAttempts; (new)
    │                                   #   getActivePipelineBoard, listClosedSequences,
    │                                   #   scheduleAppointmentAndAdvanceToAngebot
    ├── contact.ts                     # (new) createContact, updateContact
    ├── connection-request.ts          # (new) recordConnectionRequestSent, recordConnectionRequestAccepted
    ├── video-event.ts                 # (new) recordVideoSent, recordVideoViewed
    ├── follow-up.ts                   # (new) getDueFollowUps, recordFollowUp
    └── dashboard.ts                   # (new) getDashboardMetrics

tests/
├── integration/                       # existing convention: one *.test.ts per src/server/db file/concern,
│                                       #   hrcrm_test DB, resetDb() in afterEach — new files for every
│                                       #   (new) function above, plus an added case in the existing
│                                       #   outreach-sequence.test.ts for the [CHANGED] sequenceNumber fix
└── unit/                              # no additions expected for this feature (research.md §5)
```

**Structure Decision**: Five user-facing routes (`/pipeline`, `/companies/new`, `/companies/[id]`, `/follow-ups`, `/dashboard`) plus one archive route (`/companies/closed`) under the existing `src/app/`, matching the five user stories 1:1 except Story 1 splits across `/pipeline` (board) and `/companies/[id]` (detail, shared with Stories 2–4). Data fetching is Server Components calling `src/server/db/*` directly; every mutation is a colocated `"use server"` Server Action file per route, thin over `src/server/db` functions (`contracts/server-actions.md`). This reuses the existing service layer for every write it already governs and adds new files only where 001's contract explicitly scoped something out (nested company creation, connection-request/video-event/follow-up recording — none of which have a cross-table invariant requiring a service-layer wrapper) or where a new invariant appears (`scheduleAppointmentAndAdvanceToAngebot`, `research.md` §7).

## Complexity Tracking

*No constitution violations to justify — see Constitution Check above.*
