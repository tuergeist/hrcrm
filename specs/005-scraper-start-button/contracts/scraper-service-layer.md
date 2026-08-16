# Contract: Scraper-trigger service layer

This app has no separate REST/tRPC API (`CLAUDE.md`, "UI layer pattern") — the "interface" this feature exposes is the set of `src/server/*` functions the Server Action and Server Component call, plus the one Server Action itself. Documented here as the contract layer Phase 1 calls for, in the same spirit as `specs/002-bfa-scraper/contracts/scraper-service-layer.md`.

## `src/server/bfa/import.ts` (extended)

### `isRunActive(): Promise<boolean>`

- **Preconditions**: `process.env.DATABASE_URL` set (already required app-wide).
- **Postconditions**: never leaves an advisory lock held on `RUN_LOCK_KEY` (acquires-and-immediately-releases if it acquired at all); always closes its dedicated connection, including on error (`finally`).
- **Returns**: `true` if another session currently holds `RUN_LOCK_KEY` (a run is genuinely in progress); `false` if the lock was free at the instant of the probe.
- **Does not** acquire the lock for the caller's use (unlike `acquireRunLock`) — a caller that gets `false` still must call the worker (which does its own `acquireRunLock`) to actually start a run; `isRunActive` is read-only from the caller's perspective.
- **Errors**: propagates any Postgres connection/query error to the caller (no swallowing) — a DB outage should surface as a visible error to the Server Action's caller, not be silently interpreted as "no run active."

## `src/server/db/scraper-run.ts` (extended)

### `getLatestScraperRun(): Promise<ScraperRunModel | null>`

- Thin wrapper: `prisma.scraperRun.findFirst({ orderBy: { startedAt: "desc" } })`.
- **Returns**: `null` when no `ScraperRun` row exists yet (first-ever use of the feature) — callers render the `EmptyState` "noch nie gelaufen" case for this.

### `reconcileStaleRun(): Promise<ScraperRunModel | null>`

- **Preconditions**: none beyond DB connectivity.
- **Behavior**: reads the latest row; if it's not `status: "RUNNING"`, returns `null` (no-op). If it is `RUNNING`, calls `isRunActive()`; if `true` (genuinely still running), returns `null` (no-op — must not touch a real in-progress run's row). If `false`, writes the row to `status: "FAILED"` with a fixed, German, user-facing `errorMessage` and the row's own pre-existing counters/warnings preserved unchanged (see data-model.md), via the existing `finishScraperRun`.
- **Returns**: the updated `ScraperRunModel` if it reconciled a stale row, `null` otherwise.
- **Idempotent**: safe to call repeatedly / concurrently — a second call after the first already flipped the row to `FAILED` is a no-op (the early `status !== "RUNNING"` check catches it).

## `src/app/scraper/actions.ts` (new)

### `startScraperRunAction(): Promise<{ started: boolean; message: string }>`

`"use server"`. No input (no `FormData` fields — see data-model.md).

1. `await reconcileStaleRun()` — correct any stale row first, per §3 above.
2. `if (await isRunActive())` → return `{ started: false, message: "Es läuft bereits ein Scraper-Lauf." }` (FR-002/Story 2 Acceptance #1) — **no spawn**.
3. Otherwise: `spawn("npm", ["run", "scraper:bfa"], { cwd: process.cwd(), env: process.env, detached: true, stdio: "ignore" }).unref()`.
4. `revalidatePath("/scraper")`.
5. Return `{ started: true, message: "Scraper-Lauf gestartet." }`.

**Postconditions on `started: true`**: a child process has been spawned (its own `main()` will call `startScraperRun`, writing a fresh `RUNNING` row, independently of this action's return) — this action does **not** itself create the `ScraperRun` row; that remains the worker's responsibility (unchanged from `specs/002-bfa-scraper`), preserving "the trigger doesn't run scraping logic" as a **row-creation** boundary too, not just an HTTP-call boundary. A caller reloading `/scraper` immediately after `started: true` may briefly see the *previous* run's row (`SUCCESS`/`FAILED`/`null`) until the spawned process reaches its own `startScraperRun` call — the UI's "läuft" state lags by however long child-process startup + Node/tsx boot takes (typically well under a second, not user-perceptible against SC-001's 10s budget, but not instantaneous either).

**Failure mode — `spawn()` itself throwing/erroring** (e.g. `npm` binary not found, exceedingly unlikely in this container but not impossible): not caught specially: it propagates as a Next.js Server Action error (rendered via the existing `src/app/error.tsx` boundary), same as any other unexpected Server Action failure in this app — no new error-handling convention introduced.

## Read path: `src/app/scraper/page.tsx` (new)

Server Component, `async function ScraperPage()`:

1. `await reconcileStaleRun()` (self-healing on every view, per data-model.md).
2. `const latest = await getLatestScraperRun()`.
3. `const active = latest?.status === "RUNNING" ? await isRunActive() : false` — a second, redundant-looking check even right after `reconcileStaleRun()`, because reconciliation only fires when the row was `RUNNING`+inactive; a row still `RUNNING` here is (per the reconcile step) genuinely active, so this reduces to reading `latest.status === "RUNNING"` in practice — computed via `isRunActive()` anyway for defense-in-depth against the sub-millisecond race noted in research.md §2, at negligible extra cost (one more probe query on a page view).
4. Renders `<ScraperRunStatusCard run={latest} active={active} />` (new presentational component) plus the start `<form action={startScraperRunAction}>` button, disabled when `active`.
