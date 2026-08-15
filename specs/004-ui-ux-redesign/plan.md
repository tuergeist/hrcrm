# Implementation Plan: UI/UX-Überarbeitung (Web-App)

**Branch**: `main` | **Date**: 2026-08-15 | **Spec**: [`spec.md`](./spec.md)

**Input**: Feature specification from `/specs/004-ui-ux-redesign/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command. See `.specify/templates/plan-template.md` for the execution workflow.

## Summary

A UI/UX redesign of the already-implemented Web-App CRM-Kern (`specs/003-web-app-crm-kern`) — no new business logic, no new entities. Five user stories: a new guided `/today` landing page aggregating due work across the whole workflow (P1); the company detail page highlighting one next step per pipeline stage instead of showing every section equally (P1); one-click quick actions on pipeline cards reusing existing Server Actions (P2); a shared visual system (stage colors, spacing/typography, empty/loading/error states) applied consistently across every page (P2); and the KPI dashboard rendered as real charts instead of number tiles (P3). Every write reuses an existing `src/server/db`/Server Action unchanged; the only new logic is read-only aggregation (`getTodayOverview`, an extended `getActivePipelineBoard`) and one pure UI-logic function (`getNextAction`) — both TDD'd like the rest of this codebase's data layer. No new npm dependency: the dashboard charts are hand-rolled inline SVG, chosen after consulting the `dataviz` skill specifically to keep every route a Server Component (`research.md` §6).

## Technical Context

**Language/Version**: TypeScript, Next.js 16 (App Router), React 19 — unchanged from `specs/003-web-app-crm-kern`

**Primary Dependencies**: shadcn/ui + Tailwind v4 (existing; one new primitive, `skeleton`, added the same way `card`/`badge`/etc. were in 003 — not a new npm package), `zod` (existing, used unchanged). **No new npm dependency** — the dashboard charts are hand-rolled inline SVG rather than a charting library (`research.md` §6).

**Storage**: PostgreSQL (existing `hrcrm`/`hrcrm_test`) — no schema change, no migration (`data-model.md`)

**Testing**: Vitest, same split as 003: `src/server/db/*` functions and, new for this feature, pure `src/lib/*` logic are TDD'd (failing test first); React components/layout are browser-verified, not unit-tested (`research.md` §7)

**Target Platform**: containerized (Docker Compose locally, org k8s cluster in prod) — unchanged, no new deployment concerns

**Project Type**: web application (single Next.js app, no separate frontend/backend split) — unchanged

**Performance Goals**: none beyond the spec's own (SC-001 <10s to see what's due, SC-003 next step visible without scrolling) — comfortably met by direct Postgres reads at this data scale; `getTodayOverview` runs four independent queries via one `Promise.all`, same pattern `getDashboardMetrics` already uses

**Constraints**: no auth (unchanged); no drag-and-drop (unchanged, FR-016 from 003 still applies — pipeline quick actions are plain form submits); no new client-side data-fetching library; no charting library (`research.md` §6); dashboard charts ship without a hover/tooltip layer for v1, a documented deviation from the `dataviz` skill's default (`research.md` §6)

**Scale/Scope**: same small internal-tool scale as 003 (~handful of concurrent users); one new route (`/today`), two new `src/server/db` reads (one new file, one extended function), one new pure `src/lib` function, a handful of new shared presentation components — full list in Project Structure below

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

`.specify/memory/constitution.md` is still the unfilled template (no principles ratified for this project) — same as when 003 was planned. No project-specific gates beyond what `CLAUDE.md` already mandates (SDD via Spec-Kit, TDD for logic/data-layer code, the stack decisions), all addressed in Technical Context above. **Gate: PASS (no constitution content to violate).**

**Post-Phase 1 re-check**: Phase 1 design (`research.md`, `data-model.md`, `contracts/reads-and-actions.md`) introduces **zero new npm dependencies** (charts are hand-rolled SVG; the one new UI primitive, `skeleton`, is generated shadcn source, not a package) and **zero changes to existing write behavior** — every Server Action this feature touches is reused unchanged, only the two read functions and one pure function listed above are new/changed, all three TDD-covered per `research.md` §7. No new gate concerns. **Gate: PASS.**

## Project Structure

### Documentation (this feature)

```text
specs/004-ui-ux-redesign/
├── plan.md                    # This file (/speckit-plan command output)
├── research.md                # Phase 0 output — landing route, getTodayOverview, getNextAction,
│                               #   pipeline quick actions, shared visual system, dataviz-skill-informed
│                               #   charting decision, testing scope
├── data-model.md              # Phase 1 output — new/changed read shapes (no new entities/migration)
├── contracts/
│   └── reads-and-actions.md   # Phase 1 output — routes × reads × which existing Server Actions are reused where
├── quickstart.md              # Phase 1 output
└── tasks.md                   # Phase 2 output (/speckit-tasks command — NOT created by /speckit-plan)
```

### Source Code (repository root)

Single Next.js project (existing `src/`), no separate frontend/backend split — unchanged from 003.

```text
src/
├── app/
│   ├── page.tsx                       # [CHANGED] redirect → /today (was /pipeline)
│   ├── layout.tsx                     # [CHANGED] nav: + "Heute" as first link; nav <ul> scrolls
│   │                                  #   horizontally instead of overflowing at narrow widths (FR-013, research.md §5)
│   ├── error.tsx                      # [NEW] root error boundary (FR-009, research.md §5)
│   ├── today/
│   │   ├── page.tsx                   # [NEW] Story 1 — guided landing page
│   │   └── loading.tsx                # [NEW]
│   ├── pipeline/
│   │   ├── page.tsx                   # unchanged (still calls getActivePipelineBoard)
│   │   └── loading.tsx                # [NEW]
│   ├── companies/
│   │   ├── new/                       # unchanged (PageHeader/EmptyState adoption only)
│   │   ├── [id]/
│   │   │   ├── page.tsx               # [CHANGED] passes getNextAction's result down
│   │   │   └── actions.ts             # unchanged — every action reused as-is (contracts/reads-and-actions.md)
│   │   └── closed/
│   │       ├── page.tsx               # [CHANGED] PageHeader/EmptyState adoption
│   │       └── loading.tsx            # [NEW]
│   ├── follow-ups/
│   │   ├── page.tsx                   # [CHANGED] PageHeader/EmptyState adoption
│   │   ├── actions.ts                 # [CHANGED] recordFollowUpDone also revalidatePath("/today")
│   │   └── loading.tsx                # [NEW]
│   └── dashboard/
│       ├── page.tsx                   # [CHANGED] renders FunnelChart/RatioMeters instead of tiles
│       └── loading.tsx                # [NEW]
├── components/
│   ├── ui/
│   │   └── skeleton.tsx               # [NEW] shadcn primitive (quickstart.md §2)
│   ├── page-header.tsx                # [NEW] shared <h1>+actions wrapper (research.md §5)
│   ├── empty-state.tsx                # [NEW] shared empty-state component (research.md §5)
│   ├── page-skeleton.tsx              # [NEW] shared loading.tsx content (research.md §5)
│   ├── dashboard-charts.tsx           # [NEW] FunnelChart, RatioMeters — inline SVG, viewBox +
│   │                                  #   width="100%" for narrow-viewport scaling (research.md §5/§6)
│   ├── pipeline-board.tsx             # [CHANGED] STAGE_LABELS/STAGE_ORDER now imported from lib/pipeline-stage;
│   │                                  #   + quick-action buttons per card (research.md §4)
│   ├── company-detail-sections.tsx    # [CHANGED] highlighted next-step section + collapsed rest
│   │                                  #   (getNextAction-driven, research.md §3)
│   └── today-overview-sections.tsx    # [NEW] the four /today sections, presentational
└── (server)/
    ├── lib/
    │   ├── utils.ts                   # unchanged (existing cn() helper)
    │   ├── pipeline-stage.ts          # [NEW] STAGE_ORDER, STAGE_LABELS, STAGE_COLORS — single source (research.md §5)
    │   └── next-action.ts             # [NEW] getNextAction, pure (research.md §3)
    └── server/db/
        ├── today.ts                   # [NEW] getTodayOverview (research.md §2, data-model.md)
        ├── outreach-sequence.ts       # [CHANGED] getActivePipelineBoard — extended PipelineBoardEntry (research.md §4)
        └── (every other file unchanged — company.ts, contact.ts, connection-request.ts,
             video-event.ts, follow-up.ts, dashboard.ts, deletion-policy.ts, client.ts)

tests/
├── integration/
│   ├── today-overview.test.ts         # [NEW] research.md §2
│   └── pipeline-board.test.ts         # [CHANGED] new cases for the extended return shape (research.md §4)
└── unit/
    └── next-action.test.ts            # [NEW] research.md §3 — this feature's only tests/unit/ addition
```

**Structure Decision**: Same single-Next.js-app structure as 003, extended rather than restructured. One new route (`/today`) plus `loading.tsx`/`error.tsx` boundaries added throughout (Next.js App Router convention — automatic Suspense/error fallback, no per-page code change needed beyond the file's existence). Two new `src/server/db` reads and one new `src/lib` pure function, both TDD'd exactly like 003's `src/server/db` functions were. Every existing Server Action (`contracts/reads-and-actions.md`) is reused unchanged from new UI surfaces (pipeline quick actions, `/today`'s inline follow-up form) — this feature adds no new write path anywhere.

## Complexity Tracking

*No constitution violations to justify — see Constitution Check above.*
