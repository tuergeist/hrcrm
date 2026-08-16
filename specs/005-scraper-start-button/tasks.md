---

description: "Task list for Scraper-Start aus der Web-App: trigger button + status/result view over the existing BfA scraper worker and ScraperRun record"
---

# Tasks: Scraper-Start aus der Web-App

**Input**: Design documents from `/specs/005-scraper-start-button/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/scraper-service-layer.md, quickstart.md

**Tests**: Included for the two new logic functions (`isRunActive`, `reconcileStaleRun`) plus their thin-wrapper sibling (`getLatestScraperRun`) — CLAUDE.md's strict-TDD requirement applies to every new logic function, and this project's existing convention already covers every `src/server/db/scraper-run.ts` export with a test (`startScraperRun`/`finishScraperRun` in `tests/integration/scraper-run.test.ts`). Both `isRunActive` (advisory-lock probe) and `reconcileStaleRun` (reads/writes `ScraperRun` via Prisma) need a real Postgres connection, so — matching `specs/002-bfa-scraper`'s established split — these are **integration** tests extending the two files that already own this code (`tests/integration/bfa-lock.test.ts`, `tests/integration/scraper-run.test.ts`), not new test files. Per the established, already-decided convention (`specs/003-web-app-crm-kern/research.md` §5, restated in `research.md` §5 of this feature): the new Server Action (`startScraperRunAction`) and the new/changed page/components (`page.tsx`, `loading.tsx`, `scraper-run-status.tsx`) are thin wiring and are **not** independently unit-tested — each user-story phase instead ends with a manual browser-verification task (Firefox devtools per this project's global instructions — the running Chrome session is off-limits) exercising `quickstart.md`'s steps for that story, since spawning a real child process end-to-end is not something the automated suite should attempt.

**Scope note**: No schema change, no new npm dependency (`data-model.md`, `plan.md`). This feature only adds one route (`src/app/scraper/`) and extends two existing service-layer files (`src/server/bfa/import.ts`, `src/server/db/scraper-run.ts`) that already implement the worker/lock/`ScraperRun` logic from `specs/002-bfa-scraper`. The worker's own scraping/dedup logic is unchanged and out of scope here.

**Known open concern, out of scope for this feature** (`research.md` §1): the production Docker `runner` stage doesn't currently ship `tsx`/`src/worker/`, so `startScraperRunAction`'s spawn only works against the `dev` Compose target that exists today. Not addressed by any task below — no production/k8s deployment exists yet to test against.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an incomplete task)
- **[Story]**: US1 / US2 / US3, matching spec.md's priorities (all three are P1)
- Every task names its exact file path

## Path Conventions

Single Next.js project (per plan.md): `src/app/scraper/`, `src/server/bfa/`, `src/server/db/`, `src/components/`, `tests/integration/` at repo root. All DB-touching commands run via `docker compose exec app <cmd>` — the `db` compose service has no host port mapping (CLAUDE.md constraint). Start the stack first with `docker compose up -d --build` if not already running. Migrations are not needed for this feature (no schema change) and must never run automatically at container startup regardless.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Route scaffolding shared by every story — no logic yet.

- [X] T001 [P] Add `{ href: "/scraper", label: "Scraper" }` to `NAV_LINKS` in `src/app/layout.tsx`
- [X] T002 [P] Create `src/app/scraper/loading.tsx` rendering `<PageSkeleton />`, matching the existing route convention (e.g. `src/app/follow-ups/loading.tsx`)

**Checkpoint**: `/scraper` is reachable from the nav and shows a loading skeleton; no page content yet.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: The one read function both US1 (render "läuft"/not on reload) and US3 (render full result) depend on. Must land before either story's page-rendering tasks.

**⚠️ CRITICAL**: No user story's `page.tsx` work can begin until this phase is complete.

- [X] T003 Failing integration test for `getLatestScraperRun()` in `tests/integration/scraper-run.test.ts` — asserts it returns `null` when no `ScraperRun` row exists, and returns the most-recently-started row (by `startedAt`) when multiple rows exist
- [X] T004 Implement `getLatestScraperRun(): Promise<ScraperRunModel | null>` in `src/server/db/scraper-run.ts` as `prisma.scraperRun.findFirst({ orderBy: { startedAt: "desc" } })` (contracts/scraper-service-layer.md) — makes T003 pass

**Checkpoint**: `getLatestScraperRun()` available and tested. User story implementation can now begin.

---

## Phase 3: User Story 1 - Scraper-Lauf per Klick starten (Priority: P1) 🎯 MVP

**Goal**: A button on `/scraper` starts a BfA scraper run without the command line; the page shows it's running, and that state survives a reload / is visible from a second browser session (not tied to the originating tab).

**Independent Test**: Click the button with no run active; confirm a run starts and the web app shows it running — independently of lock-contention or result-display behavior (those are US2/US3).

### Implementation for User Story 1

- [X] T005 [US1] Implement `startScraperRunAction(): Promise<{ started: boolean; message: string }>` in `src/app/scraper/actions.ts` (`"use server"`, no input) — spawns `spawn("npm", ["run", "scraper:bfa"], { cwd: process.cwd(), env: process.env, detached: true, stdio: "ignore" }).unref()` with no `await` on the child, then `revalidatePath("/scraper")` and returns `{ started: true, message: "Scraper-Lauf gestartet." }` (research.md §1). No lock/reconcile gate yet — that's added in US2 (T012).
- [X] T006 [US1] Implement `src/app/scraper/page.tsx` as an async Server Component: call `getLatestScraperRun()`, render whether the latest row's `status === "RUNNING"` ("läuft" vs. not-running/never-run), and render a `<form action={startScraperRunAction}>` with the "Scraper starten" button
- [X] T007 [US1] Manual verification (Firefox devtools per project global instructions — never touch the running Chrome session): follow `quickstart.md` Story 1 — open `/scraper`, click "Scraper starten", confirm the page shows "läuft" on next load, and confirm the same in a second browser/incognito window to verify the state isn't tied to the originating browser session

**Checkpoint**: A user can trigger a run and see it's running from any session. Duplicate-run protection (US2) and full result detail (US3) aren't in place yet.

---

## Phase 4: User Story 2 - Kein doppelter Lauf gleichzeitig (Priority: P1)

**Goal**: The advisory lock (`RUN_LOCK_KEY`), not just the last-written `ScraperRun.status`, is the source of truth for "is a run active" — a repeated click never starts a second concurrent run, and a crashed run stuck at `RUNNING` doesn't block new attempts forever.

**Independent Test**: While a run is active, click the button again (or start a second run from the CLI concurrently) and confirm no second run actually starts. Separately, simulate a crashed run (a `RUNNING` row with no process holding the lock) and confirm a new attempt actually starts and the stale row stops showing as active.

### Tests for User Story 2 ⚠️

> Write these tests FIRST, ensure they FAIL before implementation

- [X] T008 [P] [US2] Failing integration tests for `isRunActive()` in `tests/integration/bfa-lock.test.ts` — extends the existing lock-contention pattern (second raw `pg.Client` on `RUN_LOCK_KEY`): asserts `false` when the lock is free, `true` when a concurrent connection already holds it, and that a `false` result leaves no lock held afterward (a subsequent `pg_try_advisory_lock` from a second connection still succeeds)
- [X] T009 [P] [US2] Failing integration tests for `reconcileStaleRun()` in `tests/integration/scraper-run.test.ts` — asserts it's a no-op (`null`, row unchanged) when no row exists, when the latest row's status is `SUCCESS`/`FAILED`, and when the latest row is `RUNNING` but a concurrent `pg.Client` genuinely holds `RUN_LOCK_KEY`; and asserts it flips a `RUNNING` row with no active lock-holder to `FAILED` with the fixed German `errorMessage`, preserving the row's existing (zero) counters/warnings

### Implementation for User Story 2

- [X] T010 [US2] Implement `isRunActive(): Promise<boolean>` in `src/server/bfa/import.ts`, alongside `acquireRunLock`/`releaseRunLock` — dedicated `pg.Client`, `pg_try_advisory_lock(RUN_LOCK_KEY)`, immediately `pg_advisory_unlock` and return `false` if acquired, return `true` if not, always closing the connection in a `finally` (research.md §2) — makes T008 pass
- [X] T011 [US2] Implement `reconcileStaleRun(): Promise<ScraperRunModel | null>` in `src/server/db/scraper-run.ts` — reads the latest row; no-op (`null`) unless it's `RUNNING` and `isRunActive()` is `false`; otherwise calls the existing `finishScraperRun` with `status: "FAILED"`, the fixed message `"Lauf abgebrochen: Prozess reagiert nicht mehr (Sperre nicht mehr gehalten)."`, and the row's own pre-existing counters/warnings (research.md §3) — makes T009 pass; depends on T010
- [X] T012 [US2] In `src/app/scraper/actions.ts`, call `await reconcileStaleRun()` at the top of `startScraperRunAction`, then `if (await isRunActive())` return `{ started: false, message: "Es läuft bereits ein Scraper-Lauf." }` without spawning — only spawn when the lock was free (contracts/scraper-service-layer.md); depends on T010, T011
- [X] T013 [US2] In `src/app/scraper/page.tsx`, call `await reconcileStaleRun()` before reading `getLatestScraperRun()` (self-heals what's displayed on every view), and compute `active` via `isRunActive()` when the latest row's status is `RUNNING`; disable the start button and show "läuft" when `active` is `true` (contracts/scraper-service-layer.md); depends on T010, T011, T006
- [X] T014 [US2] Manual verification (Firefox devtools): follow `quickstart.md` Story 2 — with a run active, click "Scraper starten" again (or run `docker compose exec app npm run scraper:bfa` concurrently from a terminal) and confirm no second run starts and "läuft bereits" is reported; then via `docker compose exec app npx prisma studio`, set a `ScraperRun` row's `status` to `RUNNING` with no worker actually running, reload `/scraper`, and confirm it displays as not-active and the row flips to `FAILED` with the reconciliation message

**Checkpoint**: Repeated clicks and crashed runs are both handled correctly; the lock is the ground truth for "läuft".

---

## Phase 5: User Story 3 - Ergebnis nach Abschluss einsehen (Priority: P1)

**Goal**: After a run finishes, `/scraper` shows status and result counts (or a clear error) without needing a database tool.

**Independent Test**: Open `/scraper` after a completed run (success or failed) and confirm status and numbers/error are understandable without further help.

### Implementation for User Story 3

- [X] T015 [P] [US3] Create `src/components/scraper-run-status.tsx` — presentational `ScraperRunStatusCard({ run, active })` covering four states: running ("läuft"), success (`vacanciesFoundCount`/`companiesCreatedCount`/`autoExcludedCount`/`duplicatesSkippedCount`), failed (`errorMessage`), and idle/never-run (`EmptyState`, per `src/components/empty-state.tsx`)
- [X] T016 [US3] Wire `<ScraperRunStatusCard run={latest} active={active} />` into `src/app/scraper/page.tsx`, replacing the minimal running/not-running text from T006/T013 with the full status/result card; depends on T015, T013
- [X] T017 [US3] Manual verification (Firefox devtools): follow `quickstart.md` Story 3 — wait for (or trigger against a short-lived test region) a run to finish, reload `/scraper`, and confirm the shown status + counts (success) or `errorMessage` (failure) match the row in `docker compose exec app npx prisma studio`

**Checkpoint**: All three user stories are independently functional — trigger, dedup-safety, and result visibility are all in place.

---

## Phase 6: Polish & Cross-Cutting Concerns

- [X] T018 Run `docker compose exec app npm test` — confirm the full suite (all pre-existing tests plus the new `isRunActive`/`reconcileStaleRun`/`getLatestScraperRun` integration tests from T003, T008, T009) passes

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — can start immediately
- **Foundational (Phase 2)**: No dependency on Phase 1 completion in practice (different files), but logically precedes any story's `page.tsx` work — BLOCKS T006, T013, T016
- **User Story 1 (Phase 3)**: Depends on Foundational (T004) for T006; T005 has no dependency beyond Setup
- **User Story 2 (Phase 4)**: Depends on User Story 1's files existing (T012 edits `actions.ts` from T005; T013 edits `page.tsx` from T006) — not independent of US1's code, but independently *testable* per its own Independent Test criterion once layered on
- **User Story 3 (Phase 5)**: Depends on User Story 2's `page.tsx` state (T016 edits the `page.tsx` from T013) and Foundational's `getLatestScraperRun()` (T004)
- **Polish (Phase 6)**: Depends on all three stories being complete

### Within Each User Story

- Tests (where included — US2 only) MUST be written and FAIL before implementation
- `isRunActive()` before `reconcileStaleRun()` (the latter calls the former)
- Service-layer functions before the Server Action/page wiring that calls them
- Manual verification last in each phase, after that phase's implementation is complete

### Parallel Opportunities

- T001 and T002 (Setup) — different files
- T008 and T009 (US2 tests) — different files, both extend existing test files but touch no overlapping code
- T015 (US3 component) can start as soon as Foundational is done, in parallel with US2's work — it doesn't depend on `isRunActive`/`reconcileStaleRun`, only on the existing `ScraperRunModel` shape

---

## Parallel Example: User Story 2

```bash
# Launch both failing-test tasks for User Story 2 together (different files):
Task: "Failing integration tests for isRunActive() in tests/integration/bfa-lock.test.ts"
Task: "Failing integration tests for reconcileStaleRun() in tests/integration/scraper-run.test.ts"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup
2. Complete Phase 2: Foundational
3. Complete Phase 3: User Story 1
4. **STOP and VALIDATE**: T007 — click the button, confirm "läuft" survives a reload / second session
5. Demo if ready — duplicate-run protection and result detail are not yet in place at this point, so this MVP is usable but not yet safe against double-clicks

### Incremental Delivery

1. Setup + Foundational → foundation ready
2. Add User Story 1 → validate independently → MVP demo-able (with the caveat above)
3. Add User Story 2 → validate independently → double-click/crash-safe
4. Add User Story 3 → validate independently → full result visibility, feature-complete
5. Polish (T018) → full suite green

---

## Notes

- [P] tasks = different files, no dependency on an incomplete task
- [Story] label maps task to specific user story for traceability
- Commit after each task or logical group, in small granular units (CLAUDE.md)
- Verify each test task's tests fail before writing the corresponding implementation
- No `zod` schema needed anywhere in this feature — `startScraperRunAction` takes no form input (data-model.md)
