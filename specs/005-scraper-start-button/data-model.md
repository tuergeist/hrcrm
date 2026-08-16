# Phase 1 Data Model: Scraper-Start aus der Web-App

No new entity and no schema change (`spec.md` "Key Entities" — confirmed unchanged here). This feature only adds read/write functions over the existing `ScraperRun` model (`prisma/schema.prisma`, unmodified):

```prisma
model ScraperRun {
  id                      String           @id @default(cuid())
  startedAt               DateTime         @default(now())
  finishedAt              DateTime?
  searchParams            Json
  vacanciesFoundCount     Int              @default(0)
  companiesCreatedCount   Int              @default(0)
  autoExcludedCount       Int              @default(0)
  duplicatesSkippedCount  Int              @default(0)
  warnings                Json?
  status                  ScraperRunStatus  // RUNNING | SUCCESS | FAILED
  errorMessage            String?
}
```

## Derived state this feature introduces (not persisted as new fields)

The UI's notion of "is a run active right now" is computed at read time, not stored:

| Signal | Source | Meaning |
|---|---|---|
| `latest.status` | `ScraperRun` row, most recent by `startedAt` | Last-written outcome — insufficient alone (FR-002), may be stale |
| `isRunActive()` | `pg_try_advisory_lock` probe on `RUN_LOCK_KEY` (`src/server/bfa/import.ts`) | Ground truth: is a real worker process currently holding the run lock |

**Combined interpretation** (used identically by `page.tsx`'s render logic and `startScraperRunAction`'s gate, after `reconcileStaleRun()` has already corrected any stale row):

| `latest.status` (post-reconcile) | `isRunActive()` | Displayed / decided as |
|---|---|---|
| `RUNNING` | `true` | Läuft (button disabled / start blocked) |
| `RUNNING` | `false` | Cannot occur post-reconcile — `reconcileStaleRun()` always flips this case to `FAILED` before it's read |
| `SUCCESS` | `false` | Fertig — show counts |
| `FAILED` | `false` | Fehlgeschlagen — show `errorMessage` |
| *(no row yet)* | `false` | Noch nie gelaufen — `EmptyState`, button enabled |

`isRunActive() === true` while `latest.status !== "RUNNING"` is a theoretical race (a brand-new run's `startScraperRun` insert plus lock acquisition landing between this page's two reads) rather than a state the UI needs a distinct label for — treated the same as `RUNNING` (button disabled, "läuft" shown) since the lock is the authority per FR-002.

## No new validation rules

`startScraperRunAction` takes no form input (spec Assumptions: search region uses the existing worker default, no region picker in scope) — no `zod` schema is needed for input parsing, unlike every other existing Server Action in this app (`follow-ups/actions.ts` etc., which all parse `FormData`). The action is a bare `async function startScraperRunAction(): Promise<{ started: boolean; message: string }>` invoked from a zero-field `<form action={startScraperRunAction}>`.
