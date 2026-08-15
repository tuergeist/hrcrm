# Phase 0 Research: Web-App (CRM-Kern)

No `NEEDS CLARIFICATION` markers were left in the Technical Context — the stack is fully decided in `CLAUDE.md`. This document records the concrete UI/data-flow decisions this feature still needed to make, plus one real defect found in the existing service layer that this feature's scope (FR-017) exposes.

## 1. Kanban board: no drag-and-drop

**Decision**: The pipeline board (`/pipeline`) is a read-only grouped display — six columns, one per `PipelineStage`, cards link to `/companies/[id]`. No drag-and-drop library (no `dnd-kit`/`react-beautiful-dnd`).

**Rationale**: FR-016 and the spec's Edge Cases explicitly forbid moving a company directly between arbitrary stages in the UI — every transition must go through one of the defined actions (Vernetzungsanfrage, Annahme, Video senden, Antwort, Abschluss). A draggable board would have to either fake the drag (drop always snaps back) or expose exactly the free-movement the spec forbids. A plain grouped list avoids the contradiction and the dependency.

**Alternatives considered**: `dnd-kit` board where drop is intercepted and re-routed to the matching action's form — rejected as unnecessary complexity for a board whose interaction is otherwise "click a card to open its detail page."

## 2. Forms: native Server Actions, no client form library

**Decision**: Every form is a plain `<form action={serverAction}>` (React 19 Server Actions), validated server-side with `zod`, using `useActionState`/`useFormStatus` only where pending/error state genuinely needs it. No `react-hook-form`, no shadcn `form` component (that component is built around `react-hook-form`).

**Rationale**: CLAUDE.md's explicit guidance is Server Components + Server Actions "don't introduce a separate REST/tRPC API layer unless you have a concrete reason to" — the same reasoning extends to not introducing a client-side form-state library when Server Actions already round-trip validation errors. This is an internal tool ("plain and functional"); minimal client JS is the simpler default. `zod` is added as a new dependency (input validation only, no schema-to-form binding).

**Alternatives considered**: shadcn `form` + `react-hook-form` — more idiomatic shadcn, but pulls in a client-state library this stack doesn't otherwise need and the spec doesn't call for rich client-side interactivity (no multi-step wizards, no live cross-field validation).

## 3. Dates: native `<input type="date">`, no date-picker library

**Decision**: Every date input (Vernetzungsanfrage-Datum, Video-Versanddatum, Follow-up-Datum, Dashboard-Zeitraum) uses a plain `<input type="date">`. No `react-day-picker`/shadcn `calendar`+`popover` combo.

**Rationale**: All dates in this workflow are same-day-or-recent entries by the person doing the step (or a deliberate range pick for the dashboard) — a native date input covers this with zero extra dependency and works with plain Server Actions (`FormData.get("date")` parses directly). shadcn's calendar component exists for cases needing a styled/constrained picker (e.g. blocking future dates in a booking flow), which this feature doesn't need.

**Alternatives considered**: shadcn `calendar` + `popover` — rejected as unneeded polish for an internal tool; would also pull in `react-day-picker`/`date-fns`.

## 4. No client-side data-fetching library

**Decision**: All reads happen in Server Components (`async function Page()`), calling `src/server/db/*` functions directly. No SWR/React Query/tRPC. Every mutating Server Action calls `revalidatePath(...)` for every route whose displayed data it changed, then Next.js re-renders the affected Server Components on next navigation.

**Rationale**: Matches CLAUDE.md's default explicitly. There is no requirement in the spec for live/streaming updates (no "multiple people see the same board update in real time" acceptance scenario — the Edge Cases section explicitly accepts "letzter Schreibvorgang gewinnt" for concurrent edits, i.e. no realtime sync is expected).

## 5. TDD scope for this feature: `src/server/db/*` functions, not React components

**Decision**: The failing-test-first discipline (CLAUDE.md, mandatory) applies to every new/changed function in `src/server/db/*` (both the existing-contract reuse and the new thin read/write functions this feature adds — see `contracts/server-actions.md`), tested as integration tests against `hrcrm_test` following the existing `tests/integration/*.test.ts` + `resetDb()` pattern. Server Actions themselves (`"use server"` files under `src/app/**/actions.ts`) stay thin — parse/validate input, call one or two `src/server/db` functions, `revalidatePath`/`redirect` — and are not independently unit-tested. React Server/Client Components (pages, JSX layout) are not unit-tested either.

**Rationale**: This is the first feature with a browser-facing UI in this repo; no component-testing tooling (`@testing-library/react`, `jsdom`) exists yet, and the project has no established pattern for testing Server Actions or Server Components in isolation. Every acceptance scenario in `spec.md` is phrased as a data-state transition ("wechselt der Status auf…", "erscheint sie in…", "zeigt … die Kennzahlen") — each of these is fully verifiable by testing the `src/server/db` function the action calls, without needing to render anything. Introducing a component-testing stack for this feature would be new tooling adopted without a concrete requirement driving it, which cuts against "keep the UI plain and functional." If a future feature needs real interaction testing (e.g. the kanban board grows drag-and-drop), that's the point to add it.

**Alternatives considered**: Add `@testing-library/react` + `jsdom` now and write component tests for every page — rejected for this iteration per the reasoning above; revisit if UI logic grows beyond "render what the Server Component fetched."

## 6. Defect found: `startOutreachSequence` cannot support FR-017 (reopen) as written

**Finding**: `src/server/db/outreach-sequence.ts`'s `startOutreachSequence` hard-codes `sequenceNumber: 1`. This was a deliberate scope cut in `specs/001-crm-datenmodell/contracts/service-layer.md` ("starting a second concurrent sequence for the same company is a `sequenceNumber` increment, which is out of scope of this contract — no feature currently re-opens a closed company for a second outreach round"). FR-017 of this feature ("erneuter Durchlauf … ab 'Recherchiert'") is exactly that case: a company with a closed sequence (`sequenceNumber: 1`, `isActive: false`, has a `Closure`) needs a *new* active sequence. Calling `startOutreachSequence` unchanged would attempt to insert a second row with `sequenceNumber: 1` for the same `companyId`, violating the `@@unique([companyId, sequenceNumber])` constraint.

**Decision**: This feature changes `startOutreachSequence` to compute `sequenceNumber` as `(highest existing sequenceNumber for companyId) + 1` (i.e. `1` for a genuinely new company, `2`+ for a reopen), instead of the hard-coded `1`. The "rejects if an active sequence already exists" check is unchanged. This is a same-file, same-signature change — no caller (`findOrCreateCompany` in `src/server/bfa/import.ts`) is affected, since a freshly-created company still gets `sequenceNumber: 1`.

**TDD consequence**: a new failing integration test is added to `tests/integration/outreach-sequence.test.ts` first — "reopening a company whose only sequence is closed creates `sequenceNumber: 2`" — before the fix lands. Existing tests (`sequenceNumber` unique, second-active-sequence rejected, fresh company gets `sequenceNumber: 1`) keep passing unchanged.

## 7. "Termin vereinbart" / reaching `PipelineStage.ANGEBOT`

**Finding**: The spec's Functional Requirements (FR-001…FR-017) never mention advancing to `PipelineStage.ANGEBOT`, yet it is the sixth and final stage in the enum and in `readme.md`'s pipeline, and `OutreachSequence.appointmentScheduledAt` exists in the data model (`specs/001-crm-datenmodell`, tied to that feature's own FR-010, not this feature's). Story 5's KPI "Terminquote" and funnel ("… → Termine") need a concrete, queryable moment "an appointment was made."

**Decision**: The Abschluss form (FR-012) on `/companies/[id]`, when the chosen result is `TERMIN`, also asks for the appointment date (defaulting to today). Its Server Action first calls a new `scheduleAppointmentAndAdvanceToAngebot(sequenceId, appointmentScheduledAt)` (sets `OutreachSequence.appointmentScheduledAt`, advances the stage to `ANGEBOT` via `advancePipelineStage` — same transaction pattern as every other stage change), then calls the existing `closeSequence(sequenceId, "TERMIN", closedAt)`. `ABSAGE`/`KEINE_REAKTION` closures skip the appointment step and close directly from whatever stage the sequence is in (matches Story 4 Acceptance #3, where a no-response company closes without ever reaching `IM_GESPRAECH`'s successor stages). This keeps `ANGEBOT` reachable only through one defined action, consistent with FR-016, and gives the dashboard a single source (`appointmentScheduledAt`) for "Termine."

**Alternatives considered**: Treating `Closure.closedAt` (result=TERMIN) itself as "the appointment moment," skipping a separate `appointmentScheduledAt`/`ANGEBOT` step — rejected because it collapses "Termin vereinbart" and "Sequenz geschlossen" into one instant, which doesn't match `readme.md`'s process (Termin vereinbart is a follow-up-stage event; Abschluss is a distinct later/simultaneous bookkeeping step) and leaves `PipelineStage.ANGEBOT` and `appointmentScheduledAt` permanently unused, which is worse than deciding a reasonable mapping.

## 8. Dashboard metric definitions

`readme.md`'s KPI table gives ratios but not exact field mappings; this feature pins them down against the actual schema (no new fields):

| Kennzahl | Query (all filtered to the selected `[from, to]` date range) |
|---|---|
| Kontakte (Trichter-Basis) | count of `ConnectionRequest` where `requestedAt` in range |
| Annahmen | count of `ConnectionRequest` where `acceptedAt` in range (not null) |
| Views | count of `VideoEvent` where `sentAt` in range **and** `viewed = true` |
| Antworten | count of `OutreachSequence` where `respondedAt` in range |
| Termine | count of `OutreachSequence` where `appointmentScheduledAt` in range |
| Annahmequote | Annahmen ÷ Kontakte |
| View Rate | Views ÷ (count of `VideoEvent` where `sentAt` in range) |
| Antwortquote Video | Antworten ÷ Views |
| Terminquote | Termine ÷ Antworten |

**Decision on "Views"**: `VideoEvent` has no separate view-timestamp — only a `viewed` boolean plus `viewDurationSeconds`. A view is attributed to its video's send-cohort (`sentAt` in range), not to when the view happened (which isn't recorded). This is a pragmatic reading of the existing schema, not a new field — flagged here so a future viewer doesn't mistake it for tracking when the video was watched.

**<60-Kontakte hint (FR-015)**: computed against the same "Kontakte" count above (`ConnectionRequest.requestedAt` in range), per `readme.md`'s "Quoten erst ab 60–80 Kontakten interpretieren."

## 9. shadcn/ui components to add

`card`, `badge`, `table`, `input`, `label`, `textarea`, `select`, `checkbox`, `alert`, `separator` — via `npx shadcn@latest add card badge table input label textarea select checkbox alert separator` (run inside the app container or on host; touches only `src/components/ui/*`, no DB needed). `button` already exists. No `form`, `calendar`, `popover`, `dialog` per decisions 2–3 above; no kanban/board component exists in shadcn's registry, board layout is hand-built with `grid`/flex.
