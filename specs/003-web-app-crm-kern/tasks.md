---

description: "Task list for Web-App (CRM-Kern)"
---

# Tasks: Web-App (CRM-Kern)

**Input**: Design documents from `/specs/003-web-app-crm-kern/`
**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `contracts/server-actions.md`, `quickstart.md`

**Tests**: TDD is mandatory for this project (`CLAUDE.md`). Per `research.md` §5, the failing-test-first discipline applies to every new/changed function in `src/server/db/*`, as integration tests against `hrcrm_test` (existing `tests/integration/*.test.ts` + `resetDb()` pattern). Server Actions and React components are not independently unit-tested — see `research.md` §5 for the rationale.

**Organization**: Tasks are grouped by user story (`spec.md`, P1–P3) to enable independent implementation and testing.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no unmet dependency)
- **[Story]**: US1–US5, mapping to `spec.md`'s five user stories
- All commands run via `docker compose exec app <cmd>` (`CLAUDE.md` — the `db` service has no host port mapping)

## Path Conventions

Single Next.js project: `src/app/**`, `src/server/db/**`, `src/components/**`, `tests/integration/**` at repository root (per `plan.md`'s Project Structure — no separate frontend/backend split).

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: New dependencies and UI primitives every story's pages/forms need.

- [ ] T001 Add `zod` to `package.json` and install it (`docker compose exec app npm install zod`) — Server Action input validation, `research.md` §2
- [ ] T002 [P] Add shadcn/ui components needed by this feature: `docker compose exec app npx shadcn@latest add card badge table input label textarea select checkbox alert separator` (`research.md` §9; `button` already exists) — touches only `src/components/ui/*`

**Checkpoint**: `npm install` and the shadcn CLI both succeeded; `src/components/ui/` now has the ten primitives listed in `research.md` §9.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: The app shell every route hangs off. No story-specific logic.

**⚠️ CRITICAL**: Must complete before any user story phase begins.

- [ ] T003 Update `src/app/page.tsx` to `redirect("/pipeline")` (Next.js `redirect()` from `next/navigation`)
- [ ] T004 Update `src/app/layout.tsx` with a top nav linking Pipeline (`/pipeline`) / Neue Firma (`/companies/new`) / Follow-ups (`/follow-ups`) / Dashboard (`/dashboard`) / Archiv (`/companies/closed`) — `plan.md`'s Project Structure

**Checkpoint**: `/` redirects to `/pipeline`; every route the feature will add already has a nav entry (targets 404 until their phase lands, which is expected).

---

## Phase 3: User Story 1 - Pipeline-Übersicht (Priority: P1) 🎯 MVP

**Goal**: A read-only board grouping all active companies by pipeline stage, plus a company detail view showing Firmen-, Vakanz-, Kontakt- and Stufenverlaufsdaten. FR-001, FR-002.

**Independent Test** (`spec.md`): create companies at different `PipelineStage`s directly (already possible via the existing data model/scraper), open `/pipeline`, confirm correct grouping; open a company's card and confirm the detail view.

### Tests for User Story 1 ⚠️

> Write these first; run `docker compose exec app npm test` and confirm they FAIL before starting implementation.

- [ ] T005 [P] [US1] Integration test for `getActivePipelineBoard` (all six `PipelineStage` buckets present, only `isActive=true` sequences included, company without contact/vacancy carries the "kein Ansprechpartner"/"keine Vakanz" hint) in `tests/integration/pipeline-board.test.ts`
- [ ] T006 [P] [US1] Integration test for `getCompanyDetail` (returns company + vacancies + contacts + active sequence with stageChanges/connectionRequest/videoEvent/followUps/closure, plus prior closed sequences) in `tests/integration/company-detail.test.ts`

### Implementation for User Story 1

- [ ] T007 [P] [US1] Implement `getActivePipelineBoard(): Promise<Record<PipelineStage, PipelineBoardEntry[]>>` in `src/server/db/outreach-sequence.ts` (`contracts/server-actions.md` §`/pipeline`) — depends on T005
- [ ] T008 [P] [US1] Implement `getCompanyDetail(companyId): Promise<CompanyDetail>` in `src/server/db/company.ts` (`contracts/server-actions.md` §`/companies/[id]`) — depends on T006
- [ ] T009 [P] [US1] Create presentational `src/components/pipeline-board.tsx` (six columns, cards link to `/companies/[id]`, no drag-and-drop per `research.md` §1)
- [ ] T010 [US1] Create `src/app/pipeline/page.tsx` — Server Component calling `getActivePipelineBoard`, rendering `pipeline-board.tsx` — depends on T007, T009
- [ ] T011 [P] [US1] Create presentational `src/components/company-detail-sections.tsx` (Firmen/Vakanz/Kontakt/Stufenverlauf, read-only sections)
- [ ] T012 [US1] Create `src/app/companies/[id]/page.tsx` — Server Component calling `getCompanyDetail`, rendering `company-detail-sections.tsx` — depends on T008, T011

**Checkpoint**: `/pipeline` shows six columns; a company created directly in the DB at any stage appears in the right column; opening its card shows the detail view. Independently testable and demoable.

---

## Phase 4: User Story 2 - Firma erfassen, qualifizieren, Vernetzungsanfrage führen (Priority: P1)

**Goal**: Manually capture a company+vacancy, add/qualify/edit a contact, and drive it through Vernetzungsanfrage → Annahme. FR-003, FR-004, FR-005, FR-006.

**Independent Test** (`spec.md`): create a company manually, set a contact and qualification, correct a mistyped contact field, record the connection request and its acceptance — end to end from Recherchiert to Vernetzt.

### Tests for User Story 2 ⚠️

- [ ] T013 [P] [US2] Integration test for `createCompanyWithVacancy` (creates Company + Vacancy + an active OutreachSequence at RECHERCHIERT with its initial PipelineStageChange, one transaction) in `tests/integration/create-company-with-vacancy.test.ts`
- [ ] T014 [P] [US2] Integration test for `createContact` (plain create, `isActive` defaults false, no invariant enforced here) in `tests/integration/create-contact.test.ts`
- [ ] T015 [P] [US2] Integration test for `updateContact` (updates `name`/`position`/`linkedinUrl`/`email`/`phone`/`isManagingDirector` on an existing contact; `isActive` is untouched by the call) in `tests/integration/update-contact.test.ts`
- [ ] T016 [P] [US2] Integration test for `recordConnectionRequestSent` (creates ConnectionRequest + advances stage to ANGEFRAGT) and `recordConnectionRequestAccepted` (sets `acceptedAt` + advances stage to VERNETZT) in `tests/integration/record-connection-request.test.ts`

### Implementation for User Story 2

- [ ] T017 [P] [US2] Implement `createCompanyWithVacancy(input): Promise<Company>` in `src/server/db/company.ts` (`contracts/server-actions.md` §`/companies/new`) — depends on T013
- [ ] T018 [P] [US2] Implement `createContact(companyId, data): Promise<Contact>` in new `src/server/db/contact.ts` — depends on T014
- [ ] T019 [US2] Implement `updateContact(contactId, data): Promise<Contact>` in `src/server/db/contact.ts` (`contracts/server-actions.md` §`/companies/[id]`, same field set/validation as `createContact`) — depends on T015; sequential after T018 (same file)
- [ ] T020 [P] [US2] Implement `recordConnectionRequestSent` and `recordConnectionRequestAccepted` in new `src/server/db/connection-request.ts` (each wraps its `advancePipelineStage` call in one transaction) — depends on T016
- [ ] T021 [US2] Create `src/app/companies/new/actions.ts` — `createCompany(formData)` Server Action: `zod`-validate Firma+Vakanz fields, call `createCompanyWithVacancy`, `redirect(/companies/${company.id})` — depends on T017
- [ ] T022 [US2] Create `src/app/companies/new/page.tsx` — Firma+Vakanz form, `action={createCompany}` — depends on T021
- [ ] T023 [US2] Create `src/app/companies/[id]/actions.ts` with `setCompanyQualification` (calls existing `setQualification`), `addContact` (calls `createContact`), `updateContact` (calls `updateContact`), `setActiveContactAction` (calls existing `setActiveContact`), `sendConnectionRequest`, `acceptConnectionRequest`; each `revalidatePath` per `contracts/server-actions.md`'s table — depends on T018, T019, T020
- [ ] T024 [US2] Extend `src/app/companies/[id]/page.tsx` and `company-detail-sections.tsx` with the qualification form, contact list/add-form, an edit control per contact (name/position/linkedinUrl/email/phone/isManagingDirector), and Vernetzungsanfrage/Annahme buttons — depends on T012 (US1), T023

**Checkpoint**: `/companies/new` → submit → lands on the new company's detail page in "Recherchiert"; adding a contact, correcting one of its fields, setting qualification, sending and accepting the connection request move it to "Vernetzt" — all visible on `/pipeline`. US1 still works unmodified.

---

## Phase 5: User Story 3 - Video-Versand und -Aufruf erfassen (Priority: P2)

**Goal**: Record a video send (with automatic stage change to "Video raus"), a later view with duration, and a response (stage change to "Im Gespräch"). FR-007, FR-008, FR-011.

**Independent Test** (`spec.md`): for a "Vernetzt" company, record a video, then a view, then a response — each step observable as its own stage change.

### Tests for User Story 3 ⚠️

- [ ] T025 [P] [US3] Integration test for `recordVideoSent` (creates VideoEvent + advances stage to VIDEO_RAUS) and `recordVideoViewed` (sets `viewed=true`/`viewDurationSeconds`, no stage change) in `tests/integration/record-video-event.test.ts`

### Implementation for User Story 3

- [ ] T026 [P] [US3] Implement `recordVideoSent` and `recordVideoViewed` in new `src/server/db/video-event.ts` — depends on T025
- [ ] T027 [US3] Extend `src/app/companies/[id]/actions.ts` with `sendVideo`, `recordVideoView`, and `recordCompanyResponse` (calls existing `recordResponse`; `revalidatePath` for `/pipeline` and `/follow-ups`) — depends on T026, T023
- [ ] T028 [US3] Extend `src/app/companies/[id]/page.tsx`/`company-detail-sections.tsx` with the video-send form, view-recording form, and response form — depends on T024, T027

**Checkpoint**: on a "Vernetzt" company, recording a video moves it to "Video raus"; recording a view leaves the stage unchanged; recording a response moves it to "Im Gespräch" and (once US4 exists) drops it from `/follow-ups`. US1–US2 still work unmodified.

---

## Phase 6: User Story 4 - Follow-up-Liste und Abschluss (Priority: P2)

**Goal**: A due-follow-ups list (day-4/day-10), marking one done, and closing a non-responding sequence (with proposed Wiedervorlage-/Löschdatum) plus reopening a closed company for a fresh run. FR-009, FR-010, FR-012, FR-013, FR-017.

**Independent Test** (`spec.md`): open the follow-up list for a company with a due follow-up, mark it done, then close a non-responding company with result "keine Reaktion".

### Tests for User Story 4 ⚠️

- [ ] T029 [P] [US4] Add a new failing case to `tests/integration/outreach-sequence.test.ts`: reopening a company whose only sequence is closed (`sequenceNumber: 1`, has a `Closure`) via `startOutreachSequence` produces a new sequence with `sequenceNumber: 2` (`research.md` §6) — existing cases (unique constraint, second-active rejected, fresh company gets `sequenceNumber: 1`) must keep passing
- [ ] T030 [P] [US4] Integration test for `getDueFollowUps` (day-4/day-10 due logic, excludes sequences with a response) and `recordFollowUp` (plain create, no stage change) in `tests/integration/follow-up-service.test.ts`
- [ ] T031 [P] [US4] Integration test for `scheduleAppointmentAndAdvanceToAngebot` (sets `appointmentScheduledAt` + advances stage to ANGEBOT, one transaction) in `tests/integration/schedule-appointment.test.ts`
- [ ] T032 [P] [US4] Integration test for `listClosedSequences` (sequences with `isActive=false`, includes company + closure) in `tests/integration/closed-sequences.test.ts`

### Implementation for User Story 4

- [ ] T033 [US4] Fix `startOutreachSequence` in `src/server/db/outreach-sequence.ts`: compute `sequenceNumber` as `(max existing sequenceNumber for companyId) + 1` instead of the hard-coded `1`; "rejects if an active sequence exists" check unchanged (`research.md` §6) — depends on T029
- [ ] T034 [P] [US4] Implement `getDueFollowUps` and `recordFollowUp` in new `src/server/db/follow-up.ts` — depends on T030
- [ ] T035 [US4] Implement `scheduleAppointmentAndAdvanceToAngebot` in `src/server/db/outreach-sequence.ts` — depends on T031, sequential after T033 (same file)
- [ ] T036 [US4] Implement `listClosedSequences` in `src/server/db/outreach-sequence.ts` — depends on T032, sequential after T035 (same file)
- [ ] T037 [US4] Create `src/app/follow-ups/actions.ts` — `recordFollowUpDone(sequenceId, followUpNumber, sentAt, channel)` calling `recordFollowUp`, `revalidatePath("/follow-ups")` — depends on T034
- [ ] T038 [US4] Create `src/app/follow-ups/page.tsx` (`?date=`, default today) — Server Component calling `getDueFollowUps`, list with per-row "erledigt" action and a link to the company's Abschluss form — depends on T034, T037
- [ ] T039 [US4] Extend `src/app/companies/[id]/actions.ts` with `closeCompanySequence` (TERMIN path calls `scheduleAppointmentAndAdvanceToAngebot` then existing `closeSequence`; ABSAGE/KEINE_REAKTION call `closeSequence` directly) and `reopenCompany` (calls `startOutreachSequence`); `revalidatePath` per `contracts/server-actions.md`'s table — depends on T033, T035, T036
- [ ] T040 [US4] Extend `src/app/companies/[id]/page.tsx`/`company-detail-sections.tsx` with the Abschluss form (result selector; appointment-date field shown when result=TERMIN) — depends on T028, T039
- [ ] T041 [US4] Create `src/app/companies/closed/page.tsx` — Server Component calling `listClosedSequences`, each row linking to `/companies/[id]` with a "erneut aufnehmen" action wired to `reopenCompany` — depends on T036, T039

**Checkpoint**: `/follow-ups` lists companies due for FU1/FU2; marking one done removes it without changing pipeline stage; closing a company with "keine Reaktion" removes it from `/pipeline` but shows it on `/companies/closed`, where "erneut aufnehmen" starts a `sequenceNumber: 2` sequence back at Recherchiert. US1–US3 still work unmodified.

---

## Phase 7: User Story 5 - KPI-Dashboard (Priority: P3)

**Goal**: Annahmequote, View Rate, Antwortquote Video, Terminquote and the funnel (Kontakte→Annahmen→Views→Antworten→Termine) for a chosen date range, with a low-sample-size hint under 60 Kontakte. FR-014, FR-015.

**Independent Test** (`spec.md`): with existing sequence/follow-up data, open the dashboard and confirm all metrics compute correctly for a chosen period.

### Tests for User Story 5 ⚠️

- [ ] T042 [P] [US5] Integration test for `getDashboardMetrics` (all five counts, four ratios, and the `<60 Kontakte` flag per `research.md` §8's field mapping) in `tests/integration/dashboard-metrics.test.ts`

### Implementation for User Story 5

- [ ] T043 [P] [US5] Implement `getDashboardMetrics(from, to): Promise<DashboardMetrics>` in new `src/server/db/dashboard.ts` — depends on T042
- [ ] T044 [US5] Create `src/app/dashboard/page.tsx` (`?from=&to=`, default current week; plain `<form method="get">` range picker; KPI tiles + funnel + low-sample-size alert) — depends on T043

**Checkpoint**: `/dashboard` shows correct metrics for the default week and for a manually chosen range; the <60-Kontakte hint appears when applicable. All five stories now independently functional.

---

## Phase 8: Polish & Cross-Cutting Concerns

- [ ] T045 [P] Run `docker compose exec app npm run lint` and `docker compose exec app npx tsc --noEmit`, fix any issues across the files touched above
- [ ] T046 Execute `quickstart.md`'s manual walkthrough (§5) end-to-end for all five stories, confirming every acceptance scenario in `spec.md`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: no dependencies
- **Foundational (Phase 2)**: depends on Setup — blocks all user stories (nav needs `/pipeline` etc. to exist as link targets, harmless if built before those pages)
- **User Stories (Phase 3–7)**: all depend on Foundational; within this feature they are **not** fully independent at the UI-file level — see below — but every `src/server/db` function (the TDD scope, `research.md` §5) is independent per story and testable in isolation
- **Polish (Phase 8)**: depends on all five story phases

### User Story Dependencies

- **US1 (P1)**: no dependency on other stories — first to build, establishes `/pipeline` and the read-only `/companies/[id]` page
- **US2 (P1)**: DB functions (T013–T020) are independent of US1; the UI (T021–T024) extends the `/companies/[id]` page US1 created (T012)
- **US3 (P2)**: DB functions (T025–T026) independent; UI (T027–T028) extends US2's `actions.ts`/`page.tsx`
- **US4 (P2)**: DB functions (T029–T036) independent; UI (T037–T041) extends US3's `actions.ts`/`page.tsx` and adds the two new routes `/follow-ups`, `/companies/closed`
- **US5 (P3)**: fully independent of US1–US4 — new route, new `src/server/db` file, reads existing data only

Because `src/app/companies/[id]/actions.ts` and `page.tsx` are extended by four stories in sequence (US1 creates, US2/US3/US4 extend), those specific tasks (T023/T027/T039 and T012/T024/T028/T040) must land in story order even though each story's underlying `src/server/db` functions could be built and tested in any order.

### Within Each User Story

- Tests before implementation (strict TDD — confirm the test fails first)
- `src/server/db` functions before the Server Actions that call them
- Server Actions before the page/component markup that wires them up

### Parallel Opportunities

- T001 and T002 (Setup) — different concerns, no shared files
- All test tasks within one story phase (e.g. T005+T006, T013+T014+T015+T016, T029+T030+T031+T032) — different files
- `src/server/db` implementation tasks within one phase that touch different files (e.g. T017/T018/T020 in parallel, with T019 sequential after T018 — same file `contact.ts`; T034 vs. the outreach-sequence.ts trio T033/T035/T036, which must stay sequential with each other)
- US5 (T042–T044) can be built in parallel with US2–US4 by a second developer once US1 (Phase 3) is done, since it shares no files with them

---

## Parallel Example: User Story 1

```bash
# Tests together:
Task: "Integration test for getActivePipelineBoard in tests/integration/pipeline-board.test.ts"
Task: "Integration test for getCompanyDetail in tests/integration/company-detail.test.ts"

# Once both tests fail as expected, implementation in parallel:
Task: "Implement getActivePipelineBoard in src/server/db/outreach-sequence.ts"
Task: "Implement getCompanyDetail in src/server/db/company.ts"
Task: "Create presentational src/components/pipeline-board.tsx"
Task: "Create presentational src/components/company-detail-sections.tsx"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Phase 1 (Setup) → Phase 2 (Foundational) → Phase 3 (US1)
2. **STOP and VALIDATE**: `/pipeline` and `/companies/[id]` read-only views work against manually-seeded data
3. Demo if useful — this alone satisfies SC-001

### Incremental Delivery

1. Setup + Foundational → shell ready
2. US1 → pipeline board + detail view → demo (MVP)
3. US2 → manual capture + qualification + Vernetzungsanfrage → demo (now the app can originate a company end to end)
4. US3 → video send/view/response → demo (Friday video block is now digital)
5. US4 → follow-ups + Abschluss + reopen → demo (process closes cleanly, incl. Löschkonzept dates)
6. US5 → KPI dashboard → demo (weekly KPI meeting runs from the app)
7. Polish → lint/typecheck clean, quickstart walkthrough passes end-to-end

---

## Notes

- [P] tasks touch different files and have no unmet dependency within their phase
- Every `src/server/db` task cites the `contracts/server-actions.md` entry it implements — check there for the exact signature/transaction shape before writing the test
- Commit after each task or small logical group, per this project's convention (small, granular, plain factual messages)
- Verify each test fails before writing its implementation
- Stop at any phase checkpoint to validate that story independently before continuing
