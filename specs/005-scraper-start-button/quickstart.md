# Quickstart: Scraper-Start aus der Web-App

## Prerequisites

Same local-dev setup as the rest of the app (`CLAUDE.md`) — nothing new to install (no new npm dependency, no schema migration).

```bash
docker compose up -d --build
```

## Manual verification (Story 1/2/3)

1. Open `http://localhost:3000/scraper`.
2. **Story 1**: click "Scraper starten". The page should, on next load/`revalidatePath`, show "läuft" — confirm independently of the browser session by opening the same URL in a second browser/incognito window (Story 1 Acceptance #2: status isn't tied to the originating tab).
3. **Story 2**: while the run is still shown as active, click "Scraper starten" again (or, from a terminal, `docker compose exec app npm run scraper:bfa` concurrently). Expect the button/action to report "läuft bereits" and confirm via `docker compose exec app npx prisma studio` → `ScraperRun` that only one new row was created for the attempt window.
   - Stale-row case: `docker compose exec app npx prisma studio`, manually set a `ScraperRun` row's `status` to `RUNNING` with no worker actually running (simulating a crash) → reload `/scraper` → expect it to display as not-active and, per `reconcileStaleRun()`, the row itself to flip to `FAILED` with the "Prozess reagiert nicht mehr" message.
4. **Story 3**: wait for a run to finish (or use a short-lived test region) → reload `/scraper` → expect status + `vacanciesFoundCount`/`companiesCreatedCount`/`autoExcludedCount`/`duplicatesSkippedCount` for success, or `errorMessage` for failure, matching the row in Prisma Studio.

## Automated tests

```bash
docker compose exec app npx vitest run tests/integration/bfa-lock.test.ts
docker compose exec app npx vitest run tests/integration/scraper-run.test.ts
docker compose exec app npm test   # full suite — must still pass all pre-existing tests
```

No new test file is expected (existing `tests/integration/bfa-lock.test.ts` gains `isRunActive()` cases, `tests/integration/scraper-run.test.ts` gains `reconcileStaleRun()` cases) — see `research.md` §5 and `plan.md`'s Project Structure.
