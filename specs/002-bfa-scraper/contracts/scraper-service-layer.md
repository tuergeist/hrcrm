# Contract: scraper-run and import service layer

New service functions this feature adds. Existing `specs/001-crm-datenmodell` contracts (`src/server/db/company.ts`'s `setQualification`, in particular) are reused as-is, not re-specified here — see `specs/001-crm-datenmodell/contracts/service-layer.md`.

## `src/server/db/scraper-run.ts`

### `startScraperRun(searchParams: unknown): Promise<ScraperRun>`

- Inserts a `ScraperRun` row with `status = RUNNING`, `startedAt = now()`, the given `searchParams` (FR-009).

### `finishScraperRun(runId: string, result: { status: "SUCCESS" | "FAILED"; errorMessage?: string; vacanciesFoundCount: number; companiesCreatedCount: number; autoExcludedCount: number; duplicatesSkippedCount: number; warnings?: string[] }): Promise<ScraperRun>`

- Sets `finishedAt = now()` and the given counters/status/errorMessage/warnings on the existing row (FR-009/FR-010).
- Called from a `finally` block in the worker entrypoint so a thrown error still produces a `FAILED` row with the counters accumulated up to the failure point (Edge Case 2).

## `src/server/bfa/import.ts`

### `acquireRunLock(): Promise<boolean>`

- Wraps `pg_try_advisory_lock(<fixed key>)` (research.md §9). Returns `false` if another run already holds it — caller must then call `finishScraperRun` with `status: "FAILED"` and a "run already in progress" `errorMessage` and exit, without touching `Company`/`Vacancy`.

### `releaseRunLock(): Promise<void>`

- `pg_advisory_unlock`. Always called from the worker's `finally`, whether or not the lock was actually held (a no-op release is harmless).

### `findOrCreateCompany(input: { name: string; location: string; source: "BA" }): Promise<{ company: Company; wasCreated: boolean }>`

- Case-insensitive, whitespace-normalized `name` + `location` lookup (research.md §7); creates via plain `prisma.company.create` when not found (no invariant beyond FK integrity — matches `specs/001-crm-datenmodell/contracts/service-layer.md` "Out of scope for this contract").
- `location` fallback (research.md §13, U2): when the caller passes an empty/whitespace-only string (i.e. the posting's `arbeitsort` was missing), the row is created with the literal placeholder `"unbekannt"` instead of an empty string. The lookup itself still matches on whatever `location` the caller passed in (including `"unbekannt"`) — no special-casing of the placeholder in the lookup query.
- On creation (`wasCreated: true` only), also calls `startOutreachSequence(company.id)` (new function, `specs/001-crm-datenmodell/contracts/service-layer.md`) in the same operation, so the new company immediately has an active `OutreachSequence` at `currentStage: RECHERCHIERT` — this is what makes User Story 1's stated outcome ("Status 'Recherchiert'") actually true. Not called on the found-existing path — an existing company's sequence state is untouched.
- Does **not** set `qualified`/`exclusionReason` — that's a separate call to the existing `setQualification` by the caller once the employer's group size (research.md §6) is known.

### `importVacancyIfNew(input: { companyId: string; title: string; onlineSince: Date | null; listingUrl: string }): Promise<{ vacancy: Vacancy | null; wasCreated: boolean }>`

- Attempts `prisma.vacancy.create`; on a `listingUrl` unique-constraint violation (research.md §8), catches it, re-reads the existing row, and returns `{ vacancy: existing, wasCreated: false }` instead of throwing — this is what makes FR-006/FR-013 hold even under the (already-excluded-by-the-advisory-lock, but kept as defense-in-depth) race.
- `onlineSince: null` is accepted (Story 1 Acceptance #2 — missing publish date still creates the vacancy); the caller passes `null` when `ersteVeroeffentlichungsdatum` couldn't be parsed. `Vacancy.onlineSince` is non-nullable in `specs/001-crm-datenmodell/data-model.md`, so when the source date is unknown, the caller writes `onlineSince = fetch-time (now())` and callers/readers must not treat that as a confirmed "online since" value beyond what Story 1 Acceptance #2 already says (the ">45 days" confirmation is simply not made) — no schema change needed since the field already tolerates any `DateTime`.

## Out of scope for this contract

- Grouping postings by employer for the "5+ parallel vacancies" count (research.md §6) — pure in-memory logic over the already-fetched `JobSummary[]`, no DB access, lives in `src/server/bfa/qualify.ts`, not a service-layer function.
- Deciding `veroeffentlichtseit`/age-filter pass/fail (research.md §3) — same module, same reason.
