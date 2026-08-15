---

description: "Task list for CRM-Datenmodell (persistence layer: Prisma schema + service layer)"
---

# Tasks: CRM-Datenmodell

**Input**: Design documents from `/specs/001-crm-datenmodell/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/service-layer.md, quickstart.md

**Tests**: Included and mandatory — CLAUDE.md requires strict TDD (failing test before implementation) for every model and every service function in this feature. Every implementation task below is preceded by its own failing-test task in a separate task entry; no task bundles test-writing and implementation together.

**Scope note**: This feature is the persistence layer only — Prisma schema + `src/server/db/` service functions. No UI, no API routes (see plan.md "Project Structure": `src/app/`, `src/components/` are untouched). "Independent Test" per story below means "provable directly against Postgres/Prisma", not through a UI.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on an incomplete task)
- **[Story]**: US1 / US2 / US3 / US4, matching spec.md's priorities (US1–US3 = P1, US4 = P2)
- Every task names its exact file path

## Path Conventions

Single Next.js project (per plan.md): `prisma/schema.prisma`, `src/server/db/`, `tests/unit/`, `tests/integration/` at repo root. All DB-touching commands run via `docker compose exec app <cmd>` — the `db` compose service has no host port mapping (CLAUDE.md constraint) and this must not change.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Test tooling and the second Postgres database integration tests run against.

- [ ] T001 [P] Add `vitest` devDependency and `test` / `test:watch` npm scripts to `package.json` (research.md §1)
- [ ] T002 [P] Create `vitest.config.ts` at repo root: split `tests/unit/**` (no DB) and `tests/integration/**` (against `hrcrm_test`), Node environment, no Turbopack coupling (research.md §1)
- [ ] T003 [P] Create `.env.test` with `DATABASE_URL=postgres://hrcrm:hrcrm@db:5432/hrcrm_test`, wired into `vitest.config.ts`'s integration project (quickstart.md §4)
- [ ] T004 Create the `hrcrm_test` database once via `docker compose exec db psql -U hrcrm -d hrcrm -c "CREATE DATABASE hrcrm_test"` (quickstart.md §4) — start the stack first with `docker compose up -d --build` if not already running

**Checkpoint**: `docker compose exec app npm test` runs (no test files yet, exits clean) against a reachable `hrcrm_test` database.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Infrastructure every user story's tests and service functions need. No user-story work starts before this phase is done.

**⚠️ CRITICAL**: Blocks all of Phase 3 onward.

- [ ] T005 Create the `PrismaClient` singleton in `src/server/db/client.ts` (plan.md "Project Structure")
- [ ] T006 [P] Create the integration-test truncation helper in `tests/integration/helpers/reset-db.ts` — truncates the tables a test file touched, called from each test file's `afterEach` (research.md §2: per-test-file truncation, not transactional rollback)

**Checkpoint**: Foundation ready — user story implementation can now begin.

---

## Phase 3: User Story 1 - Firma aus der Recherche erfassen (Priority: P1) 🎯 MVP starting point

**Goal**: Persist a researched company with its vacancies (FR-001, FR-002).

**Independent Test**: Create a `Company` with nested `Vacancy` rows via Prisma and read it back — the company appears with all its vacancies individually retrievable, no other model involved.

### Tests for User Story 1 ⚠️ write first, confirm they fail

- [ ] T007 [P] [US1] Failing integration test in `tests/integration/company.test.ts`: create a `Company` (name, website, location, employeeCountEstimate, source, sourceNote) and read it back by id/list query (Acceptance Scenario 1)
- [ ] T008 [P] [US1] Failing integration test in `tests/integration/vacancy.test.ts`: attach two `Vacancy` rows (title, onlineSince, listingUrl, screenshotUrl) to one `Company`; both are individually retrievable and correctly associated (Acceptance Scenario 2)

### Implementation for User Story 1

- [ ] T009 [US1] Add `CompanySource` enum and the `Company` model (base fields only — no `qualified`/`exclusionReason` yet, those are US2) plus the `Vacancy` model and `Company.vacancies` relation to `prisma/schema.prisma` (data-model.md "Company", "Vacancy")
- [ ] T010 [US1] Generate and apply the migration: `docker compose exec app npx prisma migrate dev --name add_company_vacancy` (also regenerates the Prisma Client) — confirm T007 and T008 now pass

**Checkpoint**: User Story 1 fully functional and testable in isolation.

---

## Phase 4: User Story 2 - Ansprechpartner erfassen und Firma qualifizieren (Priority: P1)

**Goal**: Persist contacts per company (exactly one active at a time) and the qualification decision (FR-003, FR-004).

**Independent Test**: Add a `Contact` to an existing `Company` and set the qualification decision (with exclusion reason when not qualified) — provable without touching pipeline/video/follow-up models.

**Depends on**: US1 (`Company` must exist).

### Tests for User Story 2 ⚠️ write first, confirm they fail

- [ ] T011 [P] [US2] Failing integration test in `tests/integration/contact.test.ts`: create two `Contact` rows for one `Company`; `isManagingDirector` is settable (Acceptance Scenario 1); attempting to set `isActive = true` on both in the same company is rejected by the DB (partial unique index, research.md §10)
- [ ] T012 [P] [US2] Failing integration test in `tests/integration/company-qualification.test.ts`: `setQualification(companyId, false, ...)` without an `exclusionReason` throws; with an `exclusionReason` it persists `qualified = false` + the reason (Acceptance Scenario 2, FR-004); `setQualification(companyId, true)` clears any prior `exclusionReason`
- [ ] T013 [P] [US2] Failing integration test in `tests/integration/set-active-contact.test.ts`: `setActiveContact` rejects a `contactId` that doesn't belong to `companyId`; on success exactly one contact of that company has `isActive = true` and the previously active one flips to `false`; the company's `OutreachSequence.currentStage` is untouched (contracts/service-layer.md)

### Implementation for User Story 2

- [ ] T014 [US2] Add `ExclusionReason` enum, the `Contact` model, and `Company.qualified` / `exclusionReason` / `exclusionReasonNote` fields to `prisma/schema.prisma` (data-model.md "Contact", "Company")
- [ ] T015 [US2] Create the migration without applying it: `docker compose exec app npx prisma migrate dev --create-only --name add_contact_qualification`
- [ ] T016 [US2] Hand-edit the generated file under `prisma/migrations/<timestamp>_add_contact_qualification/migration.sql` to append the partial unique index `CREATE UNIQUE INDEX "Contact_companyId_active_key" ON "Contact"("companyId") WHERE "isActive"` (research.md §6/§10 — Prisma's schema DSL has no native partial-index syntax)
- [ ] T017 [US2] Apply the migration: `docker compose exec app npx prisma migrate dev` — confirm T011 now passes
- [ ] T018 [US2] Implement `setQualification(companyId, qualified, exclusionReason?, exclusionReasonNote?)` in `src/server/db/company.ts`, enforcing "qualified = false requires exclusionReason" (data-model.md "Company" constraint) — confirm T012 now passes
- [ ] T019 [US2] Implement `setActiveContact(companyId, contactId)` in `src/server/db/outreach-sequence.ts` (contracts/service-layer.md) — confirm T013 now passes

**Checkpoint**: User Stories 1 AND 2 both work independently.

---

## Phase 5: User Story 3 - Pipeline-Fortschritt verfolgen (Priority: P1)

**Goal**: Move a qualified company through the pipeline stages and record connection request, video event, and follow-up data per stage (FR-005–FR-009, FR-013).

**Independent Test**: Create an `OutreachSequence` for a company, advance it through all six stages, and attach a `ConnectionRequest`, a `VideoEvent`, and two `FollowUp` rows — each individually queryable, without needing qualification (US2) or closure (US4) data.

**Depends on**: US1 (`Company` must exist). Independent of US2.

### Tests for User Story 3 ⚠️ write first, confirm they fail

- [ ] T020 [P] [US3] Failing integration test in `tests/integration/outreach-sequence.test.ts`: `(companyId, sequenceNumber)` is unique; the DB rejects a second `isActive = true` sequence for the same company (partial unique index, research.md §6)
- [ ] T021 [P] [US3] Failing integration test in `tests/integration/connection-request.test.ts`: `ConnectionRequest.sequenceId` is unique (1:1); `channel` is required and defaults to `LINKEDIN` (FR-006, FR-013)
- [ ] T022 [P] [US3] Failing integration test in `tests/integration/video-event.test.ts`: `VideoEvent.sequenceId` is unique (1:1); `viewed` defaults to `false` (FR-007, FR-008)
- [ ] T023 [P] [US3] Failing integration test in `tests/integration/follow-up.test.ts`: `(sequenceId, followUpNumber)` is unique — one `FU1` and one `FU2` coexist, a duplicate `FU1` for the same sequence is rejected (FR-009, FR-013)
- [ ] T024 [P] [US3] Failing integration test in `tests/integration/advance-pipeline-stage.test.ts`: `advancePipelineStage` inserts a `PipelineStageChange` row and updates `OutreachSequence.currentStage` in one transaction; rejects when the sequence's `isActive = false` (contracts/service-layer.md)
- [ ] T025 [P] [US3] Failing integration test in `tests/integration/record-response.test.ts`: `recordResponse` sets `respondedAt`/`respondedVia` and advances `currentStage` to `IM_GESPRAECH` (Acceptance Scenario 3)
- [ ] T026 [P] [US3] Failing integration test in `tests/integration/count-contact-attempts.test.ts`: `countContactAttempts` returns 0 with none of {ConnectionRequest, VideoEvent, FollowUp×2} present, up to 4 as each is added (FR-013, SC-004)

### Implementation for User Story 3

- [ ] T027 [US3] Add `PipelineStage`, `Channel`, `FollowUpNumber` enums and the `OutreachSequence`, `PipelineStageChange`, `ConnectionRequest`, `VideoEvent`, `FollowUp` models to `prisma/schema.prisma` (data-model.md)
- [ ] T028 [US3] Create the migration without applying it: `docker compose exec app npx prisma migrate dev --create-only --name add_outreach_sequence`
- [ ] T029 [US3] Hand-edit the generated file under `prisma/migrations/<timestamp>_add_outreach_sequence/migration.sql` to append the partial unique index `CREATE UNIQUE INDEX "OutreachSequence_companyId_active_key" ON "OutreachSequence"("companyId") WHERE "isActive"` (research.md §6)
- [ ] T030 [US3] Apply the migration: `docker compose exec app npx prisma migrate dev` — confirm T020–T023 now pass
- [ ] T031 [US3] Implement `advancePipelineStage(sequenceId, stage, changedAt?)` in `src/server/db/outreach-sequence.ts` (contracts/service-layer.md) — confirm T024 now passes
- [ ] T032 [US3] Implement `recordResponse(sequenceId, respondedAt, channel)` in `src/server/db/outreach-sequence.ts` — base behavior only (set response fields, advance stage via `advancePipelineStage`); the Closure-reopening behavior is added in US4 (contracts/service-layer.md) — confirm T025 now passes
- [ ] T033 [US3] Implement `countContactAttempts(sequenceId)` in `src/server/db/outreach-sequence.ts` (contracts/service-layer.md) — confirm T026 now passes

**Checkpoint**: User Stories 1, 2 AND 3 all work independently — this is the spec's stated MVP (spec.md US3 "Why this priority": "Gemeinsam mit Story 1 und 2 bildet das bereits ein nutzbares MVP").

---

## Phase 6: User Story 4 - Abschluss und Löschkonzept (Priority: P2)

**Goal**: Close a sequence with a result and auto-propose Wiedervorlage/Löschdatum; a later response reopens a closed sequence (FR-010–FR-012, FR-014).

**Independent Test**: Close a sequence with result `KEINE_REAKTION` and confirm `followUpDate`/`deletionDate` are set; close one with `TERMIN` and confirm both stay null.

**Depends on**: US1 (`Company`) and US3 (`OutreachSequence`, `recordResponse`). Builds on US3's `recordResponse` by extending it.

### Tests for User Story 4 ⚠️ write first, confirm they fail

- [ ] T034 [P] [US4] Failing unit test (no DB) in `tests/unit/deletion-policy.test.ts`: `computeDeletionDate(closedAt)` returns `closedAt + DELETION_RETENTION_MONTHS` months (research.md §9)
- [ ] T035 [P] [US4] Failing integration test in `tests/integration/closure.test.ts`: `Closure.sequenceId` is unique (1:1) (data-model.md "Closure")
- [ ] T036 [P] [US4] Failing integration test in `tests/integration/close-sequence.test.ts`: `closeSequence` creates a `Closure` and sets `OutreachSequence.isActive = false`; for `ABSAGE`/`KEINE_REAKTION` sets `followUpDate = closedAt + 3 months` and `deletionDate` via `DELETION_RETENTION_MONTHS`; for `TERMIN` leaves both null (Acceptance Scenario 1 & 2, FR-011, FR-012); rejects if the sequence already has a `Closure` (contracts/service-layer.md)
- [ ] T037 [P] [US4] Failing integration test in `tests/integration/record-response-reopen.test.ts`: calling `recordResponse` on a sequence that already has a `Closure` deletes the `Closure` and sets `OutreachSequence.isActive = true` again (FR-014, Edge Cases)

### Implementation for User Story 4

- [ ] T038 [US4] Add `ClosureResult` enum and the `Closure` model to `prisma/schema.prisma` (data-model.md "Closure")
- [ ] T039 [US4] Generate and apply the migration: `docker compose exec app npx prisma migrate dev --name add_closure` — confirm T035 now passes
- [ ] T040 [US4] Implement `DELETION_RETENTION_MONTHS` constant and `computeDeletionDate` in `src/server/db/deletion-policy.ts` (research.md §9 — value pending Löschkonzept sign-off, but the function is ready) — confirm T034 now passes
- [ ] T041 [US4] Implement `closeSequence(sequenceId, result, closedAt?)` in `src/server/db/outreach-sequence.ts`, using `deletion-policy.ts` (contracts/service-layer.md) — confirm T036 now passes
- [ ] T042 [US4] Extend `recordResponse` in `src/server/db/outreach-sequence.ts` to delete an existing `Closure` and set `isActive = true` again before advancing the stage (contracts/service-layer.md) — confirm T037 now passes

**Checkpoint**: All four user stories work independently and together.

---

## Phase 7: Polish & Cross-Cutting Concerns

- [ ] T043 [P] Update the "Status" section of `CLAUDE.md` to reflect the implemented data model (nine models, five enums, `npm test` via `docker compose exec app`) instead of "No code exists yet"
- [ ] T044 Run `quickstart.md` end to end on a clean checkout (`docker compose up -d --build` → migrate → generate → create `hrcrm_test` → `npm test`) and confirm every step matches what's documented

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: no dependencies
- **Foundational (Phase 2)**: depends on Setup — blocks all user stories
- **US1 (Phase 3)**: depends on Foundational only
- **US2 (Phase 4)**: depends on Foundational + US1 (`Company`)
- **US3 (Phase 5)**: depends on Foundational + US1 (`Company`); independent of US2
- **US4 (Phase 6)**: depends on US1 (`Company`) and US3 (`OutreachSequence`, `recordResponse` from T032)
- **Polish (Phase 7)**: depends on all four user stories

### Within Each User Story

- Every test task precedes its corresponding implementation task (see per-task "confirm ... now passes" notes above)
- Schema edits precede migration generation; migration generation precedes hand-edited partial indexes (US2, US3) which precede migration apply
- Service-layer functions that call another service function (`recordResponse` → `advancePipelineStage`; `closeSequence` → `deletion-policy.ts`) are implemented after their dependency

### Parallel Opportunities

- T001–T003 (Setup) in parallel; T004 depends on the stack being up but not on T001–T003
- T006 (Foundational) in parallel with nothing else in its phase (T005 first, since T006's helper is used by tests that also need the client)
- All `[P]`-marked test tasks within a story phase (different files) run in parallel: T007–T008, T011–T013, T020–T026, T034–T037
- US2 and US3 (Phases 4–5) can be staffed in parallel once US1 is done — both depend only on `Company`, not on each other
- US4 (Phase 6) cannot start until US3's T032 (`recordResponse`) exists, since T042 extends it

---

## Parallel Example: User Story 3

```bash
# All seven US3 tests are independent files — write and run together:
Task: "Failing test for OutreachSequence uniqueness in tests/integration/outreach-sequence.test.ts"
Task: "Failing test for ConnectionRequest uniqueness in tests/integration/connection-request.test.ts"
Task: "Failing test for VideoEvent uniqueness in tests/integration/video-event.test.ts"
Task: "Failing test for FollowUp uniqueness in tests/integration/follow-up.test.ts"
Task: "Failing test for advancePipelineStage in tests/integration/advance-pipeline-stage.test.ts"
Task: "Failing test for recordResponse in tests/integration/record-response.test.ts"
Task: "Failing test for countContactAttempts in tests/integration/count-contact-attempts.test.ts"
```

---

## Implementation Strategy

### MVP First (User Stories 1–3)

Spec.md states the MVP explicitly at Story 3: Setup → Foundational → US1 → US2 → US3 delivers a usable weekly-outreach data layer (company + vacancy capture, qualification, full pipeline tracking with connection/video/follow-up records). Stop and validate there before starting US4.

### Incremental Delivery

1. Setup + Foundational → test infrastructure ready
2. US1 → company/vacancy capture provable in isolation
3. US2 → contact + qualification provable in isolation (parallel with US3 if staffed)
4. US3 → full pipeline tracking provable in isolation — **MVP complete**
5. US4 → Löschkonzept/closure layered on top, extending US3's `recordResponse`
6. Polish

### Notes

- `[P]` tasks touch different files and have no incomplete dependency
- Commit after each task or small logical group (project convention, CLAUDE.md)
- Verify each test fails before writing its implementation, and passes immediately after
- Stop at any checkpoint to validate a story independently before continuing
