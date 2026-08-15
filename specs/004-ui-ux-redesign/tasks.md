# Tasks: UI/UX-Überarbeitung (Web-App)

**Input**: Design documents from `/specs/004-ui-ux-redesign/`
**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/reads-and-actions.md](./contracts/reads-and-actions.md), [quickstart.md](./quickstart.md)

**Tests**: TDD is mandatory (per `CLAUDE.md`) for the three new/changed data-fetching and pure-logic functions this feature adds (`getTodayOverview`, the extended `getActivePipelineBoard`, `getNextAction`) — a failing test precedes each one's implementation, never bundled. Pure layout/component-restructuring tasks are not unit-tested; each is paired with a concrete manual browser-verification task instead (this feature's actual quality bar per `spec.md`'s Assumptions — informal user feedback, not a formal usability test suite).

**Organization**: Tasks are grouped by user story (P1/P1/P2/P2/P3, matching `spec.md`) so each can be implemented and verified independently.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an incomplete task)
- **[Story]**: US1–US5, matching `spec.md`'s five user stories
- All file paths are relative to the repo root

## Path Conventions

Single Next.js app, existing `src/`/`tests/` — no new top-level directories (`plan.md` Project Structure).

---

## Phase 1: Setup

- [X] T001 Add the one new shadcn/ui primitive this feature needs: `docker compose exec app npx shadcn@latest add skeleton` (start the stack first with `docker compose up -d --build` if not running) — creates `src/components/ui/skeleton.tsx`. No new npm dependency (`quickstart.md` §2).

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Shared modules multiple user-story phases below import from — doing this once here avoids the same duplication (or a merge conflict) resurfacing independently in US2, US3, US4.

**⚠️ CRITICAL**: Complete this phase before starting any user-story phase.

- [X] T002 [P] Create `src/lib/pipeline-stage.ts` exporting `STAGE_ORDER: PipelineStage[]` (unchanged order: RECHERCHIERT, ANGEFRAGT, VERNETZT, VIDEO_RAUS, IM_GESPRAECH, ANGEBOT), `STAGE_LABELS: Record<PipelineStage, string>` (the same German labels currently duplicated in `src/components/pipeline-board.tsx` and `src/components/company-detail-sections.tsx`), and `STAGE_COLORS: Record<PipelineStage, { text: string; bg: string; border: string }>` using the `dataviz` skill's validated categorical palette (`research.md` §5–§6 — the same six hues `STAGE_COLORS` and the dashboard funnel share). `Record<PipelineStage, ...>` makes a missing stage a compile error, so no runtime completeness test is needed.
- [X] T003 [P] Create `src/components/empty-state.tsx`: `<EmptyState icon? title description action? />`, a reusable "nothing here" presentational component (`research.md` §5).
- [X] T004 [P] Create `src/components/page-header.tsx`: `<PageHeader title actions? />`, replacing the `<h1 className="text-xl font-semibold">...</h1>` every page currently hand-rolls (`research.md` §5).
- [X] T005 [P] Create `src/components/page-skeleton.tsx`, a shared loading-skeleton layout built on `src/components/ui/skeleton.tsx` (depends on T001), for reuse from every route's `loading.tsx` (`research.md` §5).
- [X] T006 [P] In `src/components/pipeline-board.tsx`, replace the locally-defined `STAGE_LABELS`/`STAGE_ORDER` constants with imports from `@/lib/pipeline-stage` (depends on T002). No behavior change yet — this is the mechanical de-duplication `research.md` §5 flags as a "silent-drift risk."
- [X] T007 [P] In `src/components/company-detail-sections.tsx`, replace the locally-defined `STAGE_LABELS` constant with an import from `@/lib/pipeline-stage` (depends on T002). No behavior change yet.

**Checkpoint**: Shared stage constants and presentational primitives exist and compile — user-story phases can now proceed.

---

## Phase 3: User Story 1 - Geführte Startseite "Heute/diese Woche" (Priority: P1) 🎯 MVP

**Goal**: A new `/today` landing page (the new `/` redirect target) shows four prioritized "what's due" sections — fällige Follow-ups, offene Vernetzungsanfragen, fälliger Videoblock, unqualifizierte Recherche-Firmen — each entry linking directly to its action, with a clear positive state when nothing is due.

**Independent Test**: Seed test data covering all four categories (plus a company matching two categories at once), open `/today`, confirm each entry appears in the right, correctly-sorted section with a working direct link; clear the data and reload to confirm the positive "nothing due" state (`spec.md` Independent Test, Acceptance Scenarios 1–4).

### Tests for User Story 1 (TDD — write first, confirm they fail)

- [X] T008 [P] [US1] Write failing integration tests in `tests/integration/today-overview.test.ts` for `getTodayOverview(onDate: Date)` (not yet implemented — these must fail on a missing-export/type error first). Cases, following this file's existing `resetDb("FollowUp", "ConnectionRequest", "VideoEvent", "Vacancy", "Contact", "OutreachSequence", "Company")` per-test-file convention (`tests/integration/pipeline-board.test.ts` pattern):
  1. A due follow-up appears in `dueFollowUps` (reuse of `getDueFollowUps` — one thin smoke-test case, full coverage already exists in `tests/integration/follow-up.test.ts`).
  2. A `RECHERCHIERT` sequence with `company.qualified = true`, an active contact, and no `ConnectionRequest` row appears in `pendingConnectionRequests`, sorted oldest-`startedAt`-first.
  3. A `VERNETZT` sequence with no `VideoEvent` row appears in `pendingVideos`, sorted oldest-`connectionRequest.acceptedAt`-first.
  4. A `RECHERCHIERT` sequence with `company.qualified = null` appears in `unqualifiedCompanies`, sorted by earliest `vacancy.onlineSince` ascending.
  5. FR-011: a company with both a due follow-up (category 1) and, via a second unrelated company, an unqualified entry (category 4) — both appear in their respective arrays simultaneously.
  6. FR-003: with no matching rows for any category, all four arrays are empty (`[]`, not `null`/`undefined`).

### Implementation for User Story 1

- [X] T009 [US1] Implement `getTodayOverview` in new file `src/server/db/today.ts` (depends on T008, must turn it green): four independent queries run in one `Promise.all` (`research.md` §2, `data-model.md`) —
  - `dueFollowUps`: call the existing `getDueFollowUps(onDate)` from `src/server/db/follow-up.ts` unchanged.
  - `pendingConnectionRequests`: active (`isActive: true`) sequences with `currentStage: "RECHERCHIERT"`, `company.qualified: true`, and no related `ConnectionRequest` row; map to `{ sequenceId, companyId, companyName, location, activeContactName, waitingSince: sequence.startedAt }`; order by `startedAt` ascending.
  - `pendingVideos`: active sequences with `currentStage: "VERNETZT"` and no related `VideoEvent` row; map to `{ sequenceId, companyId, companyName, location, activeContactName, acceptedAt: connectionRequest.acceptedAt }`; order by `connectionRequest.acceptedAt` ascending.
  - `unqualifiedCompanies`: active sequences with `currentStage: "RECHERCHIERT"` and `company.qualified: null`; map to `{ companyId, companyName, location, earliestVacancyOnlineSince }` (earliest `vacancy.onlineSince` for the company, or `null` if none); order ascending.
  - Exact return types per `data-model.md`'s `TodayOverview`/`PendingConnectionRequest`/`PendingVideo`/`UnqualifiedCompany`.
- [X] T010 [P] [US1] Create `src/components/today-overview-sections.tsx`: one presentational component per category (Fällige Follow-ups — reuses the existing inline `recordFollowUpDone`-bound form pattern from `src/app/follow-ups/page.tsx`; Vernetzungsanfragen offen; Videoblock fällig; Unqualifizierte Recherche-Firmen), each entry a direct link to `/companies/[companyId]` (FR-002), each section sorted per T009's ordering (FR-012). When all four `TodayOverview` arrays are empty, render `<EmptyState>` (from T003) with a positively-phrased message (e.g. "Nichts fällig — gute Arbeit", not a bare "0" — Story 1 Acceptance Scenario 4). Depends on T009 (types), T003.
- [X] T011 [US1] Create `src/app/today/page.tsx`: `async` Server Component, calls `getTodayOverview(new Date())`, renders `<PageHeader>` (T004) + the four sections from T010. Depends on T009, T010, T004.
- [X] T012 [US1] In `src/app/follow-ups/actions.ts`, add `revalidatePath("/today")` to `recordFollowUpDone` alongside its existing `revalidatePath("/follow-ups")` (`contracts/reads-and-actions.md` — the one changed Server Action in this feature; logic otherwise untouched) so a follow-up recorded from `/today` disappears from both lists. Depends on T011.
- [X] T013 [US1] Change `src/app/page.tsx`'s redirect target from `"/pipeline"` to `"/today"` (`research.md` §1). Depends on T011.
- [X] T014 [US1] In `src/app/layout.tsx`, add `{ href: "/today", label: "Heute" }` as the first entry of `NAV_LINKS`. Depends on T011.
- [X] T015 [P] [US1] Create `src/app/today/loading.tsx` rendering `<PageSkeleton>` (T005). Depends on T005, T011.

### Manual verification for User Story 1

- [ ] T016 [US1] Browser-verify Story 1 (Firefox devtools per this project's global no-Chrome instruction; `quickstart.md` §5.1): seed a company with a due follow-up, one qualified company with an active contact and no connection request, one `VERNETZT` company with no video, and one unqualified `RECHERCHIERT` company. Open `/today` (and confirm `/` redirects there) — all four appear in their correct section, each linking straight to `/companies/[id]`; click the inline follow-up "erledigt" button and confirm the entry disappears from `/today` without a full page reload. Then clear the seeded rows and reload — confirm a clear, positively-worded "nothing due" state instead of an empty layout.

**Checkpoint**: `/today` is fully functional and independently testable — this is the MVP.

---

## Phase 4: User Story 2 - Nächster Schritt auf der Firmendetailseite hervorgehoben (Priority: P1)

**Goal**: The company detail page highlights exactly one next-step section per pipeline stage/data state; every other section collapses into a compact, already-done summary.

**Independent Test**: Open companies at each pipeline stage in turn; exactly the section matching `getNextAction`'s mapping is open/highlighted, everything else is collapsed (`spec.md` Independent Test, Acceptance Scenarios 1–3).

### Tests for User Story 2 (TDD — write first, confirm they fail)

- [X] T017 [P] [US2] Write failing unit tests in new file `tests/unit/next-action.test.ts` for `getNextAction(input: NextActionInput): NextActionId` (not yet implemented, no DB, no `resetDb`). One case per row of `research.md` §3's mapping table (11 cases): `activeSequence: null` → `REOPEN`; `RECHERCHIERT`+`qualified: null` → `QUALIFY`; `RECHERCHIERT`+`qualified: false` → `EXCLUDED`; `RECHERCHIERT`+`qualified: true`+no active contact → `SET_CONTACT`; `RECHERCHIERT`+`qualified: true`+active contact → `SEND_CONNECTION_REQUEST`; `ANGEFRAGT`+not accepted → `ACCEPT_CONNECTION_REQUEST`; `VERNETZT`+no video → `SEND_VIDEO`; `VIDEO_RAUS`+video present, not viewed → `RECORD_VIDEO_VIEW`; `VIDEO_RAUS`+viewed, no closure → `AWAIT_RESPONSE`; `IM_GESPRAECH`+no closure → `RECORD_CLOSURE`; `ANGEBOT`+no closure → `RECORD_CLOSURE`; any stage + `hasClosure: true` → `DONE` (defensive case).

### Implementation for User Story 2

- [X] T018 [US2] Implement `getNextAction` in new file `src/lib/next-action.ts` (depends on T017, must turn it green): `NextActionId` union type and `NextActionInput` type exactly per `data-model.md`/`research.md` §3, implementing the full mapping table as plain conditional logic — no DB access, no import beyond the `PipelineStage` enum type.
- [X] T019 [US2] Rework `src/components/company-detail-sections.tsx` per `research.md` §3's explicit **`NextActionId` → section mapping table** (11 rows, verified against this file's actual current code — not to be re-derived): `CompanySection` highlights for `QUALIFY` and `EXCLUDED`; `ContactSection` for `SET_CONTACT` (its "Kontakt hinzufügen" `<details>` defaults open when highlighted); `ConnectionRequestSection` for `SEND_CONNECTION_REQUEST` and `ACCEPT_CONNECTION_REQUEST`; `VideoSection` for `SEND_VIDEO`, `RECORD_VIDEO_VIEW`, and `AWAIT_RESPONSE` (its existing `canRecordResponse` block already renders the response form independently of the video-send/view branches — no new branch needed); `ClosureSection` for `RECORD_CLOSURE` and `REOPEN`; `VacancySection`/`StageHistorySection` never highlight; `DONE` highlights nothing (defensive/unreachable case). The highlighted section renders as an accent-bordered, fully open card; every other section (except `VacancySection`/`StageHistorySection`, which are always summary-only) renders its compact, already-done `<details>` summary instead of its input form — extending the existing `<details>`-based collapse pattern already used by `ContactEditForm`/"Kontakt hinzufügen". Depends on T018, T007.
- [X] T020 [US2] Update `src/app/companies/[id]/page.tsx`: build a `NextActionInput` projection from the fetched `CompanyDetail` (`activeSequence` presence/stage, `connectionRequest`/`videoEvent`/`closure` presence and flags, `company.qualified`, active-contact presence) and pass `getNextAction`'s result down into `<CompanyDetailSections>`. Depends on T018, T019.

### Manual verification for User Story 2

- [ ] T021 [US2] Browser-verify Story 2 (`quickstart.md` §5.2): open one company at each of the following states — `RECHERCHIERT` unqualified, `RECHERCHIERT` **qualified === false (`EXCLUDED`)**, `RECHERCHIERT` qualified+no contact, `RECHERCHIERT` qualified+contact, `ANGEFRAGT`, `VERNETZT`, `VIDEO_RAUS` unviewed, `VIDEO_RAUS` viewed (`AWAIT_RESPONSE`), `IM_GESPRAECH`, `ANGEBOT` — plus one closed/reopened company (`REOPEN`) — for each, confirm exactly one section is open/highlighted matching `research.md` §3's `NextActionId` → section mapping table, and every other section is collapsed showing only its completed-state summary, not a re-opened form. Pay particular attention to `EXCLUDED` (→ `CompanySection`) and `AWAIT_RESPONSE` (→ `VideoSection`, showing the response-recording form) — the two cases the mapping table calls out as needing explicit verification against the real component rather than assumption.

**Checkpoint**: Stories 1 AND 2 both independently functional.

---

## Phase 5: User Story 3 - Pipeline-Karten mit Schnellaktionen (Priority: P2)

**Goal**: Pipeline cards offer a one-click quick action for the three stages where the next write needs no human decision beyond a date/channel default; every other card still links to the detail page.

**Independent Test**: From `/pipeline`, click a card's quick action and confirm the card moves column without opening the detail page; confirm a card with no quick action still links to `/companies/[id]` (`spec.md` Independent Test, Acceptance Scenarios 1–2).

### Tests for User Story 3 (TDD — write first, confirm they fail)

- [X] T022 [P] [US3] Add failing test cases to the existing `tests/integration/pipeline-board.test.ts` for the extended `PipelineBoardEntry` fields (`data-model.md`, `research.md` §4) — do not modify or remove the existing passing cases. New cases: a `RECHERCHIERT` entry with `company.qualified: true` yields `qualified: true`; a sequence with a `ConnectionRequest` row yields `connectionRequestSent: true`; one with `acceptedAt` set yields `connectionRequestAccepted: true`; a `VideoEvent` with `viewed: true` yields `videoViewed: true`; a sequence with `respondedAt` set yields `responded: true`; the corresponding "absent" case for each field yields `false`/`null` as appropriate.

### Implementation for User Story 3

- [X] T023 [US3] Extend `getActivePipelineBoard` in `src/server/db/outreach-sequence.ts` (depends on T022, must turn the new cases green without breaking the existing ones): add `connectionRequest`, `videoEvent`, and `company.qualified`/`respondedAt` to the query's existing `include`/selection, and add `qualified: boolean | null`, `connectionRequestSent: boolean`, `connectionRequestAccepted: boolean`, `videoViewed: boolean`, `responded: boolean` to each mapped `PipelineBoardEntry` — additive only, per `data-model.md`.
- [X] T024 [US3] Add quick-action buttons to `src/components/pipeline-board.tsx` per `contracts/reads-and-actions.md`'s table, importing the three existing actions from `@/app/companies/[id]/actions`: `RECHERCHIERT`+`qualified`+has active contact+`!connectionRequestSent` → "Anfrage senden" (`sendConnectionRequest`, bound with today's date + `LINKEDIN`); `ANGEFRAGT`+`connectionRequestSent`+`!connectionRequestAccepted` → "Annahme erfassen" (`acceptConnectionRequest`, today); `VIDEO_RAUS`+`videoViewed`+`!responded` → "Antwort erhalten" (`recordCompanyResponse`, today + `LINKEDIN`). Every other card renders no quick action, only the existing link to `/companies/[id]` (FR-007). Depends on T023, T006.
- [X] T025 Run the full existing test suite: `docker compose exec app npm test`. All 98 pre-existing tests plus this feature's new/extended ones (`today-overview.test.ts`, `next-action.test.ts`, the extended `pipeline-board.test.ts`) must pass — this is the regression checkpoint after every data-layer/logic change this feature makes (`getTodayOverview`, `getNextAction`, extended `getActivePipelineBoard`), run now rather than deferred to the very end. Fix any regression before continuing to Phase 6.

### Manual verification for User Story 3

- [ ] T026 [US3] Browser-verify Story 3 (`quickstart.md` §5.3): from `/pipeline`, click "Annahme erfassen" on an `ANGEFRAGT` card and confirm it moves to the `VERNETZT` column without a full page navigation; click "Anfrage senden" on a qualified `RECHERCHIERT` card with a contact and confirm it moves to `ANGEFRAGT`. Confirm a `VERNETZT` card (no quick action defined for this stage) still shows only a link to its detail page.

**Checkpoint**: Stories 1, 2, AND 3 all independently functional. Data/logic layer changes for this feature are complete and regression-tested.

---

## Phase 6: User Story 4 - Einheitliches visuelles System (Priority: P2)

**Goal**: Every page shares one visual system — stage colors, spacing/typography via `PageHeader`, empty/loading/error states — instead of each page's ad-hoc header/empty-text/silent-failure handling.

**Independent Test**: Open every existing page, including with an empty database, and confirm the same visual system and comprehensible empty/error states throughout (`spec.md` Independent Test, Acceptance Scenarios 1–3).

### Implementation for User Story 4

(No new logic — pure presentation; verified manually per T033, not unit-tested.)

- [X] T027 [P] [US4] Apply `STAGE_COLORS` (T002) to `src/components/pipeline-board.tsx`'s column headers/badges and `src/components/company-detail-sections.tsx`'s stage indicator (`StageHistorySection`) — the same six hues in both places (FR-008). Depends on T002, T006, T007.
- [X] T028 [P] [US4] Replace the hand-rolled `<h1 className="text-xl font-semibold">` in `src/app/today/page.tsx`, `src/app/pipeline/page.tsx`, `src/app/companies/new/page.tsx`, `src/app/companies/[id]/page.tsx`, `src/app/companies/closed/page.tsx`, `src/app/follow-ups/page.tsx`, and `src/app/dashboard/page.tsx` with `<PageHeader>` (T004). Depends on T004.
- [X] T029 [P] [US4] Replace bare "keine X"/list-length-only text with `<EmptyState>` (T003) in: `src/components/pipeline-board.tsx` (empty stage column), `src/app/follow-ups/page.tsx` ("Keine fälligen Follow-ups"), `src/app/companies/closed/page.tsx` ("Keine abgeschlossenen Sequenzen") (FR-009; `/today`'s empty state was already done in T010). Depends on T003.
- [X] T030 [P] [US4] Add `loading.tsx` (rendering `<PageSkeleton>`, T005) for `src/app/pipeline/`, `src/app/dashboard/`, `src/app/follow-ups/`, `src/app/companies/closed/` (`/today/loading.tsx` was already added in T015) — Next.js App Router renders these automatically as the route's Suspense fallback, no page code change needed (FR-009). Depends on T005.
- [X] T031 [US4] Create `src/app/error.tsx`: a root error boundary (`"use client"`, required by Next.js for this file) rendering a plain message + "erneut versuchen" button calling `reset()`, styled with the existing `Card`/`Alert` primitives (FR-009, `research.md` §5).
- [X] T032 [P] [US4] Make the nav bar in `src/app/layout.tsx` usable at narrow widths (FR-013, `research.md` §5): add `overflow-x-auto flex-nowrap` to the `<ul>` wrapping `NAV_LINKS` so the now-six links (T014 added `/today`) scroll horizontally instead of overflowing the viewport or wrapping unpredictably. No other markup change.

### Manual verification for User Story 4

- [ ] T033 [US4] Browser-verify Story 4 (`quickstart.md` §5.4): open every page listed in T028, including with an emptied test database, and confirm consistent header/spacing/typography and matching stage colors across the pipeline board, company detail page, and (once T035 lands) the dashboard funnel; confirm every empty list shows a proper `<EmptyState>`, never a bare "0"; temporarily throw in a Server Component to confirm `error.tsx` catches it with a working "erneut versuchen" button. **Narrow-viewport pass** (FR-013, `research.md` §5, Firefox devtools responsive mode per this project's no-Chrome instruction): at both ~768px and ~375px width, open `/today`, `/pipeline`, and a company detail page and confirm the T032 nav-bar fix works (links reachable by horizontal scroll, header height constant, nothing clipped) and every grid/section still stacks to a single usable column with no horizontal page scroll. (`/dashboard`'s narrow-viewport check happens in T036 once its charts exist.)

**Checkpoint**: Stories 1–4 all independently functional, one consistent visual system app-wide.

---

## Phase 7: User Story 5 - KPI-Dashboard mit echten Visualisierungen (Priority: P3)

**Goal**: The dashboard renders the funnel and the four ratios as real charts instead of number tiles.

**Independent Test**: Open `/dashboard` with data spanning multiple stages and confirm the funnel and ratios are readable as diagrams, not just a number list (`spec.md` Independent Test, Acceptance Scenarios 1–2).

**Note**: The `dataviz` skill was already consulted during planning (`research.md` §6) — the chart form, palette, and interaction decisions below are its output; follow them as specified rather than re-deriving them.

### Implementation for User Story 5

(No new/changed `src/server/db` read — `getDashboardMetrics` is unchanged, only its presentation changes; no unit tests, verified manually per T036.)

- [X] T034 [P] [US5] Create `src/components/dashboard-charts.tsx` with two exports, hand-rolled inline SVG, server-renderable (no `"use client"`, no new npm dependency — `research.md` §6):
  - `FunnelChart`: five horizontal bars (Kontakte → Annahmen → Views → Antworten → Termine), width scaled to `count / kontakte`, each bar direct-labeled with its stage name and count, colored with the four matching `STAGE_COLORS` slots (Kontakte→`ANGEFRAGT`'s color, Annahmen→`VERNETZT`, Views→`VIDEO_RAUS`, Antworten→`IM_GESPRAECH`, Termine→`ANGEBOT`) plus one additional fixed hue for Kontakte — the same order every time, never re-derived per render.
  - `RatioMeters`: the four ratios (Annahmequote, View Rate, Antwortquote Video, Terminquote) as four aligned horizontal progress meters on one shared 0–100% scale, single sequential blue fill against a muted track, direct-labeled with the percentage.
  - No hover/tooltip layer (deliberate v1 deviation from the `dataviz` skill's default, documented in `research.md` §6 — every value is already direct-labeled).
  - **Narrow-viewport requirement (FR-013, `research.md` §5)**: every `<svg>` in both components uses `viewBox="0 0 <intrinsic-w> <intrinsic-h>"` with `width="100%"` (or a `w-full` class) and no fixed pixel `width` attribute, so the chart shrinks with its container at narrow viewports instead of overflowing or forcing horizontal scroll.
  Depends on T002.
- [X] T035 [US5] Update `src/app/dashboard/page.tsx` to render `<FunnelChart>` and `<RatioMeters>` (passing the existing `metrics` from `getDashboardMetrics`, unchanged) in place of the current tile grid and text-arrow funnel; keep the existing date-range form and `lowSampleSize` alert as-is. Depends on T034.

### Manual verification for User Story 5

- [ ] T036 [US5] Browser-verify Story 5 (`quickstart.md` §5.5): with test data spanning multiple pipeline stages, open `/dashboard` and confirm the funnel renders as five labeled, colored bars (not a number list) and the four ratios render as visually comparable aligned meters; confirm both remain legible in light and dark OS theme if the app responds to `prefers-color-scheme` (else default theme only). **Narrow-viewport pass** (FR-013, `research.md` §5, Firefox devtools responsive mode): at ~768px and ~375px width, confirm the funnel bars and ratio meters scale down with the viewport (T034's `viewBox`/`width="100%"` requirement) with no horizontal page scroll and no clipped labels — completing the `/today`/`/pipeline`/company-detail pass already done in T033.

**Checkpoint**: All five user stories independently functional.

---

## Phase 8: Polish & Cross-Cutting

- [ ] T037 Run the full test suite once more after all phases: `docker compose exec app npm test` — confirm the pre-existing 98 tests plus this feature's new/extended tests (today-overview, next-action, extended pipeline-board) all pass with zero regressions.
- [ ] T038 Walk through `quickstart.md` §5 end-to-end in one pass (all five stories, in order) as a final combined acceptance check, confirming SC-001–SC-005 read as true in practice (fast orientation on `/today`, next step visible without scrolling on company detail, fewer clicks for connection-request acceptance via pipeline quick action, a consistent/pleasant feel across pages, an understandable dashboard).

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies.
- **Foundational (Phase 2)**: Depends on Setup (T005 needs T001) — BLOCKS every user-story phase below.
- **User Story 1 (Phase 3)**: Depends on Foundational (T003, T005). No dependency on other stories.
- **User Story 2 (Phase 4)**: Depends on Foundational (T007). No dependency on Story 1 (independent DB/lib surface), though both can be built in either order.
- **User Story 3 (Phase 5)**: Depends on Foundational (T006). No dependency on Stories 1–2.
- **User Story 4 (Phase 6)**: Depends on Foundational (T002–T005) and, for its color/PageHeader/EmptyState targets, benefits from Stories 1–3's files already existing (`/today`, the extended pipeline board) — build last among P1/P2 stories for the smoothest path, though its individual tasks are otherwise file-independent.
- **User Story 5 (Phase 7)**: Depends on Foundational (T002) only. Fully independent of Stories 1–4.
- **Polish (Phase 8)**: Depends on all five stories being complete.

### User Story Dependencies

- **US1 (P1)**: Independent after Foundational.
- **US2 (P1)**: Independent after Foundational.
- **US3 (P2)**: Independent after Foundational.
- **US4 (P2)**: Independent after Foundational (touches files US1–US3 also touch — sequence after them to avoid rebasing the same files twice, not a hard blocking dependency).
- **US5 (P3)**: Independent after Foundational.

### Within Each User Story

- Tests (T008, T017, T022) before their implementation (T009, T018, T023) — TDD, must fail first.
- DB/lib read before the components that consume it.
- Components before the page that wires them together.
- Story complete (implementation + manual verification) before moving to the next priority, if working sequentially.

### Parallel Opportunities

- All Foundational tasks marked [P] (T002–T007) can run in parallel once T001 (needed only by T005) is done.
- Once Foundational completes, US1, US2, US3, and US5 can all start in parallel (US4 is easiest last, see above).
- Within US1: T008 alone first (test), then T010/T015 in parallel once T009 lands.
- Within US4: T027, T028, T029, T030, T032 are all different files and can run in parallel; T031 is independent of all of them.

---

## Parallel Example: User Story 1

```bash
# After Foundational (T002-T007) and T008 (failing test) are done:
Task: "Implement getTodayOverview in src/server/db/today.ts"          # T009

# Once T009 lands, in parallel:
Task: "Create src/components/today-overview-sections.tsx"             # T010
Task: "Create src/app/today/loading.tsx"                               # T015 (needs T005 too)
```

## Parallel Example: Foundational Phase

```bash
Task: "Create src/lib/pipeline-stage.ts"        # T002
Task: "Create src/components/empty-state.tsx"   # T003
Task: "Create src/components/page-header.tsx"   # T004
# T005 needs T001 first; T006/T007 need T002 first
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Phase 1: Setup (T001).
2. Phase 2: Foundational (T002–T007) — CRITICAL, blocks everything else.
3. Phase 3: User Story 1 (T008–T016).
4. **STOP and VALIDATE**: run T016's manual check. `/today` is a usable MVP on its own.

### Incremental Delivery

1. Setup + Foundational → shared building blocks ready.
2. Add US1 (`/today`) → verify (T016) → demo (MVP).
3. Add US2 (next-step highlighting) → verify (T021) → demo.
4. Add US3 (pipeline quick actions) → verify (T026) → demo. Run T025's full-suite regression check here — the last data-layer change this feature makes has now landed.
5. Add US4 (shared visual system) → verify (T033) → demo.
6. Add US5 (dashboard charts) → verify (T036) → demo.
7. Phase 8: final full-suite run (T037) + end-to-end walkthrough (T038).

### Parallel Team Strategy

With multiple people: complete Setup + Foundational together first, then split US1/US2/US3/US5 across people (all independent of each other and of US4), converge on US4 last since it touches files every other story also touches.

---

## Notes

- [P] tasks touch different files with no incomplete-task dependency between them.
- [Story] labels map each task to its `spec.md` user story for traceability.
- Commit after each task or small logical group, per this project's standing convention (plain, factual messages).
- The existing 98 tests must keep passing throughout — this feature changes no service-layer write behavior, only reads/presentation plus the one `revalidatePath` addition (T012).
- Verify TDD tests actually fail before writing their implementation (T008→T009, T017→T018, T022→T023).
