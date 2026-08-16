# Phase 0 Research: Scraper-Start aus der Web-App

No `NEEDS CLARIFICATION` markers were left in Technical Context — this feature is additive over two already-implemented, well-understood pieces (`specs/002-bfa-scraper`'s worker/lock/`ScraperRun`, `specs/003`'s Server Component + Server Action UI layer). The open questions were architectural choices, not unknowns about the stack, resolved below.

## 1. Spawning the worker as a separate process from a Server Action

**Decision**: `startScraperRunAction` (`src/app/scraper/actions.ts`) spawns the existing npm script, not a re-implementation of the worker's invocation:

```ts
import { spawn } from "node:child_process";

const child = spawn("npm", ["run", "scraper:bfa"], {
  cwd: process.cwd(),
  env: process.env,
  detached: true,
  stdio: "ignore",
});
child.unref();
```

No `await` on `child`'s exit, no `child.on("exit"|"close", ...)` handler — the Server Action returns immediately after the (synchronous) `spawn()` call and `unref()`, before the worker has done any BfA HTTP calls or DB writes beyond what `startScraperRun` itself does inside the worker's own `main()`.

**Rationale**:
- **Reuses the single source of truth for "how the worker is invoked"** (`package.json`'s `"scraper:bfa": "tsx src/worker/bfa-scraper.ts"`) rather than duplicating the `tsx`/entrypoint path in a second place that could drift from it (e.g. if the entrypoint script is ever renamed or the runner changes from `tsx` to a compiled `dist/` script). One line to change if that ever happens.
- **`stdio: "ignore"`**: the worker already writes its outcome to the `ScraperRun` row (the durable channel this feature reads back) and to stdout/stderr only for container-log/CLI use. The web app doesn't need to pipe or buffer that output — piping it (`stdio: "pipe"`) would require actively draining the pipe or risk the child blocking on a full OS pipe buffer for a long-running scrape, for a result nobody reads.
- **`detached: true` + `unref()`**: `detached: true` puts the child in its own process group, so it isn't tied to the Next.js dev server's process group and survives independently of it (relevant in dev, where the `app` container's Next.js process reloads modules on file changes — the request-handling code changes, not the whole container process, so this is a defensive/correctness-by-construction choice rather than something currently observed to matter day-to-day). `unref()` excludes the child from keeping the parent Node process's event loop alive, so it can never be the reason the Next.js process "hangs open" waiting on something. Neither flag is what makes the call non-blocking, though — not awaiting the child's exit is what does that (see below).
- **What actually satisfies "must not run inline / must not block"**: `child_process.spawn(...)` itself is synchronous only in the sense of returning a handle immediately; the child process executes independently via the OS from that point on. The Server Action performs no `await` between `spawn()` and its own `return` — so the HTTP response for the button click completes as soon as the OS has forked/exec'd the child, on the order of milliseconds, regardless of how long the scrape subsequently takes. This is the same non-blocking property `docker compose exec app npm run scraper:bfa` already has when run manually from a second terminal — the web app's container's request-handling loop is never inside the scrape's call stack.
- **No serverless timeout constraint** (Technical Context) makes this simpler than the equivalent problem on a platform like Vercel: no need for a queue, no need to move the trigger to an edge function, no 10s/300s handler ceiling to dodge. A plain detached spawn from the same long-lived container is sufficient, matching the CLAUDE.md-mandated "separate process" constraint without extra infrastructure.

**Alternatives considered**:
- **`child_process.exec`/`execFile` awaited to completion**: rejected outright — this is exactly the "runs inline in the request/response cycle" pattern the spec and CLAUDE.md forbid, and would leave an HTTP request open for the whole scrape duration (potentially minutes, given `MAX_PAGES = 40` pagination with `requestDelayMs` between pages).
- **A queue (BullMQ + Redis)**: rejected per CLAUDE.md's own standing guidance — "add a queue only if concurrent/retry-capable scraping is needed; a plain CronJob [or, here, a plain manual trigger] is the default until that's proven necessary." This feature doesn't introduce concurrent scraping (the advisory lock still allows exactly one run at a time); a queue would add infrastructure (Redis) and a worker-queue integration this project has explicitly deferred.
- **Directly invoking `runScraperOnce()` in-process (import the function, `await` it in a fire-and-forget-but-still-same-process way, e.g. not awaited but still inside the Next.js Node process)**: rejected — this keeps the scraping logic (HTTP calls, DB writes, the whole import loop) executing inside the same process as the web app's request handlers, which is precisely the architectural separation CLAUDE.md and the spec's Assumptions require to stay intact ("der Button löst ihn aus, führt die Scraping-Logik aber nicht innerhalb der Request-Bearbeitung selbst aus"). Even un-awaited, an in-process call shares the Node event loop, memory, and any future process-lifecycle boundary (e.g. horizontal scaling to multiple web app replicas, where an in-process trigger would run the scrape on whichever replica happened to handle that one HTTP request — accidentally, not intentionally serialized by the advisory lock's cross-connection guarantee alone plus replica-local process boundaries getting muddled).
- **`spawn` without `detached`/`unref`**: considered as the simpler option, since the current single-container deployment likely doesn't strictly need it. Rejected in favor of including both flags anyway — they're zero-cost here (no downside in the current container-only deployment) and make the code correct-by-construction rather than correct-by-accident-of-current-deployment-shape, which matters given `CLAUDE.md` states k8s replicas/deployment shape may change later.

**Open concern flagged, not resolved by this feature** (matches CLAUDE.md's own framing — "k8s is the eventual target but out of scope for now"): the `Dockerfile`'s production `runner` stage only copies `.next/standalone` + `.next/static`, not `tsx`/`src/worker/`. `npm run scraper:bfa` as spawned above works in the `dev` target (source bind-mounted, full `devDependencies` including `tsx`, which is the only Compose target this feature is built and tested against) but would need the worker script and `tsx` (or a compiled equivalent) to also ship in that production image before this trigger works there. Out of scope for this feature (no production/k8s deployment exists yet to test against) — noted here so it isn't silently assumed solved.

## 2. Determining "is a run actually active" (lock as source of truth)

**Decision**: a new exported function, `isRunActive()`, in `src/server/bfa/import.ts` next to `acquireRunLock`/`releaseRunLock`, using the same `RUN_LOCK_KEY` and the same "dedicated ephemeral `pg.Client`, not the pooled `prisma` client" pattern (advisory locks are session/connection-scoped — reusing a pooled connection would risk acquiring on one physical connection and releasing on another, or leaking a held lock into the pool):

```ts
export async function isRunActive(): Promise<boolean> {
  const connection = new PgClient({ connectionString: process.env.DATABASE_URL });
  await connection.connect();
  try {
    const result = await connection.query<{ locked: boolean }>(
      "SELECT pg_try_advisory_lock($1) AS locked",
      [RUN_LOCK_KEY],
    );
    const acquired = result.rows[0]?.locked === true;
    if (acquired) {
      await connection.query("SELECT pg_advisory_unlock($1)", [RUN_LOCK_KEY]);
    }
    return !acquired; // could not acquire => someone else holds it => a run is active
  } finally {
    await connection.end();
  }
}
```

Semantics: `isRunActive()` returns `true` when the lock is currently held by another session (a real worker run in progress) and `false` when it was free (in which case this probe briefly held and immediately released it itself — it never keeps the lock).

**Rationale — why this doesn't race the worker's real acquisition**: `pg_try_advisory_lock` is atomic at the Postgres level. At any instant, exactly one session can hold `RUN_LOCK_KEY`. If the probe's `pg_try_advisory_lock` call succeeds, that is proof, at that instant, that no other session held it — the probe then immediately gives it back up. There is a narrow window (sub-millisecond, one extra round-trip's worth) during which the probe itself is the lock's holder; if the worker's own `acquireRunLock` happens to run in that exact window, the worker would see the lock as taken and correctly back off with its already-existing `FAILED` / "another run is already in progress" handling (`runScraperOnce`'s existing early-return path) — the same outcome as two real concurrent worker runs contending for the lock, which the system already handles correctly and observably (a `FAILED` row with a clear message, not silent data corruption). This is judged an acceptable, bounded race rather than a defect worth more machinery for.

**Alternatives considered**:
- **Reading `pg_locks` directly** (`SELECT 1 FROM pg_locks WHERE locktype = 'advisory' AND objid = ...`, a pure read with zero acquire/release, no race window at all): rejected. Decoding which `classid`/`objid`/`objsubid` triple corresponds to a given 64-bit advisory-lock key is version/architecture-sensitive internal representation (a single-bigint key vs. the two-int `pg_advisory_lock(int,int)` overload key differently), effectively undocumented as a stable public contract, and duplicates in raw SQL what `pg_try_advisory_lock` already does atomically and simply. The try-then-immediately-unlock probe reuses the exact same primitive and connection-handling pattern the worker's own `acquireRunLock`/`releaseRunLock` already use and that `tests/integration/bfa-lock.test.ts` already exercises — one mental model, not two.
- **Trusting `ScraperRun.status === "RUNNING"` alone**: explicitly rejected by the spec itself (FR-002, FR-004) — this is exactly the "last-written status, not the actual lock" approach the spec calls out as insufficient, because a crashed worker leaves its row stuck at `RUNNING` forever with nothing to correct it.
- **Session-scoped lock held for the probe's whole connection duration, released via `connection.end()`'s implicit session-close-releases-all-advisory-locks behavior instead of an explicit `pg_advisory_unlock` call**: technically equivalent (Postgres releases all session-level advisory locks when a session's connection closes) but rejected as the primary mechanism — relying on connection teardown to release the lock leaves the lock held for the network round-trip of `connection.end()` too (slower to release than an explicit unlock query), and makes the code's intent ("acquire, prove non-contention, then explicitly give it back") less legible than an explicit `pg_advisory_unlock` call. Used only as the reliable fallback it already is (finally-block connection close) rather than the release mechanism itself.

## 3. Reconciling a stale `RUNNING` row (crashed process)

**Decision**: a new `reconcileStaleRun()` in `src/server/db/scraper-run.ts`:

```ts
export async function reconcileStaleRun(): Promise<ScraperRunModel | null> {
  const latest = await prisma.scraperRun.findFirst({ orderBy: { startedAt: "desc" } });
  if (!latest || latest.status !== "RUNNING") return null;

  if (await isRunActive()) return null; // genuinely still running

  return finishScraperRun(latest.id, {
    status: "FAILED",
    errorMessage: "Lauf abgebrochen: Prozess reagiert nicht mehr (Sperre nicht mehr gehalten).",
    vacanciesFoundCount: latest.vacanciesFoundCount,
    companiesCreatedCount: latest.companiesCreatedCount,
    autoExcludedCount: latest.autoExcludedCount,
    duplicatesSkippedCount: latest.duplicatesSkippedCount,
    warnings: (latest.warnings as string[] | null) ?? undefined,
  });
}
```

Called from two places that both need the truth at that instant: `/scraper`'s `page.tsx` (so simply opening the page self-heals what it displays — satisfies Story 2 Acceptance #2's "der alte, hängende Eintrag wird nicht länger als aktiv angezeigt") and `startScraperRunAction` (called right before the `isRunActive()` gate that decides whether to spawn — so a start attempt right after a crash, without an intervening page reload, also sees the corrected state).

**Rationale**:
- **Why reconcile the DB row at all, rather than only correct the UI's read-time interpretation**: the row is also the only durable, DB-tool-visible record of a run's outcome (`docker compose exec app npx prisma studio` → `ScraperRun`, called out as the "only way to see a run's outcome" before this feature and still true for anyone bypassing the new UI). Leaving it at `RUNNING` forever after this feature ships would make a stale row look identical, to any such direct inspection, to a run that is genuinely still in progress hours or days later — a misleading state this feature has the information (the lock probe) to correct, so it does.
- **Preserving the row's existing counters rather than zeroing/fabricating them**: `startScraperRun` writes a row with all counters at their schema defaults (`0`) and nothing updates them again until `finishScraperRun`'s single final write (`src/server/db/scraper-run.ts`, `runScraperOnce`) — so a crashed run's row already holds the only true values available (its starting defaults; the worker never got far enough to know real counts). Reconciliation reads those same fields back rather than inventing new ones.
- **Idempotent, no extra locking needed for the reconciliation write itself**: two concurrent callers (e.g. two page loads) both detecting the same stale row and both writing the same `status: "FAILED"` + the same fixed `errorMessage` to the same row id is harmless — last write wins, both writes are identical, no counters are incremented or otherwise combined so there's no double-counting risk to guard against with a lock.
- **Ordering (`reconcile` → `isRunActive` gate) inside `startScraperRunAction`**: reconciling first means a start attempt immediately after a crash sees a clean `latest` row on its very next read (e.g. if the action re-reads `latest` after starting the new run, for a returned confirmation), rather than transiently showing the just-corrected-yet-still-stale-looking row.

**Alternatives considered**:
- **A scheduled/background sweep job that periodically reconciles stale rows independent of any page view or start attempt**: rejected as unnecessary complexity for this feature's scope — CLAUDE.md's own standing guidance already discourages adding scheduling infrastructure ("Add a queue... only if... proven necessary"; a background sweep is the same category of premature machinery). Read-time (page view) and act-time (start attempt) reconciliation cover both of Story 2/3's actual scenarios (checking status, trying to start again) without a new always-running process.
- **Never rewrite the row; only ever compute a derived "actually active" boolean at render time by combining `latest.status` and `isRunActive()` inline in `page.tsx`**: considered as the simplest option (no `reconcileStaleRun` function, no extra write). Rejected because it satisfies the UI-only wording of FR-003 but not Story 2 Acceptance #2 as durably as the write-back approach, and leaves the DB-tool-visible inconsistency described above; the extra write is one small, idempotent, already-existing (`finishScraperRun`) call, not new complexity.

## 4. Where the button and status/result UI live

**Decision**: a new dedicated route, `/scraper` (`src/app/scraper/page.tsx`), added to `NAV_LINKS` in `src/app/layout.tsx`.

**Rationale**:
- Matches the project's existing one-route-per-distinct-concern convention (`/pipeline`, `/dashboard`, `/follow-ups`, `/companies/*` are each their own top-level route rather than sections bolted onto a shared page) — a scraper trigger+status page follows that same precedent rather than inventing a new "misc tools" pattern.
- `/today` (`specs/004-ui-ux-redesign`) is scoped to due work on already-known pipeline entries (`getTodayOverview` aggregates contacts/follow-ups needing attention) — a scraper run is a different kind of action (an ops/admin trigger that brings new companies into the pipeline in the first place, not a due-work item on existing ones) and doesn't fit `TodayOverviewSections`'s aggregation model without stretching it to a second, structurally different section type.
- The page's content is exactly Story 1/2/3-sized already: one button plus one status/result card — no existing page has spare room or thematic fit for that without becoming cluttered (`/dashboard` is specifically KPI charts over outreach metrics, a different audience question — "how are we doing" vs. "start bringing in more candidates").

**Alternatives considered**:
- **A section inside `/today`**: rejected per above — scope mismatch with `getTodayOverview`'s "due work" framing, and the spec's own Assumptions explicitly leave this an open planning choice rather than mandating `/today`.
- **A section inside `/dashboard`**: rejected — `/dashboard` is a read-only KPI view (`getDashboardMetrics`, no existing mutation/Server Action on that page at all); adding the one mutating action in the app that also spawns a child process to a page otherwise composed entirely of `<Card>`s of charts changes that page's character for a loosely related concern.

## 5. Testing approach

Both new `src/server/bfa/import.ts` (`isRunActive`) and `src/server/db/scraper-run.ts` (`reconcileStaleRun`) functions require a real Postgres connection (advisory locks, or reading/writing `ScraperRun` rows) — consistent with the project's existing split (`vitest.config.mts`, `tests/unit/` vs `tests/integration/`), these are integration tests, not unit tests, and extend the two files that already cover this exact code (`tests/integration/bfa-lock.test.ts`, `tests/integration/scraper-run.test.ts`) rather than creating new ones. TDD applies as usual: a failing `isRunActive()`/`reconcileStaleRun()` test is written first, following the pattern already established in `bfa-lock.test.ts` (a second raw `pg.Client` to simulate a real concurrent lock holder). Per the existing, already-decided convention (`specs/003-web-app-crm-kern/research.md` §5, restated in CLAUDE.md's "UI layer pattern"), the new Server Action and page/components are not independently unit-tested — they are thin wiring over the tested `src/server/*` functions, same as every other route in this app.
