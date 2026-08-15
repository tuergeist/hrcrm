# Phase 0 Research: CRM-Datenmodell

## 1. Test runner

**Decision**: Vitest.

**Rationale**:
- Native TS/ESM support via esbuild — no Babel/ts-jest transform config needed, and no coupling to Next.js's Turbopack build (this feature tests the Prisma/service layer directly, not rendered pages).
- Fast watch mode, matches the TDD cadence CLAUDE.md mandates (failing test → implementation) for every feature, including this one.
- Prisma Client (generated to `src/generated/prisma`) is plain Node/ESM-compatible output; Vitest runs it without extra config in both unit and integration test files.
- Actively maintained as the default choice for new Next.js + TS projects; Jest's Next.js integration carries more setup overhead for a project that has no page/component tests yet.

**Alternatives considered**:
- **Jest**: mature, but needs `next/jest` transform wiring and is slower on TS/ESM; no advantage here since this feature has no React component tests.
- **node:test**: zero extra dependency, but weaker watch-mode/reporter ergonomics and no built-in mocking; not worth it for a project that will grow UI and integration tests.

**Consequence**: add `vitest` (+ `@vitest/coverage-v8` optional later) as a devDependency; `package.json` gets `test` / `test:watch` scripts. Config lives in `vitest.config.ts` at repo root.

## 2. Test database strategy

**Decision**: a second Postgres database (`hrcrm_test`) inside the same `db` compose service, created once via `docker compose exec db psql -U hrcrm -d hrcrm -c "CREATE DATABASE hrcrm_test"`. Integration tests run inside the app container (`docker compose exec app npm test`) with `DATABASE_URL` overridden to point at `hrcrm_test`; each integration test file truncates the tables it touched in `afterEach`.

**Rationale**: the compose `db` service has no host port mapping (CLAUDE.md constraint), so every DB-touching command — migrations, `prisma generate`, tests — must already run via `docker compose exec app`. Reusing the same Postgres instance for a second database avoids standing up a second container just for tests. Per-test truncation is simpler to implement than wrapping every integration test in an interactive transaction across multiple Prisma Client calls, and is fast enough at this data volume (a handful of tables, no seed fixtures beyond what a test creates).

**Alternatives considered**:
- **Separate `db-test` compose service**: cleaner isolation, but doubles the Postgres footprint locally for no real benefit at this scale.
- **Transactional rollback per test**: would need a test-only Prisma Client wrapper (`$transaction` spanning the whole test body); more moving parts than truncation for the current model size. Revisit if the test suite grows large enough that truncation becomes slow.
- **SQLite in-memory for tests**: rejected — Postgres-specific behavior (partial unique indexes, enums) is part of what this feature's tests need to verify; a different engine in tests would test the wrong thing.

## 3. Migrations stay a manual step

**Decision**: `prisma migrate dev` (local) / `prisma migrate deploy` (later, non-dev environments) are invoked explicitly via `docker compose exec app npx prisma migrate ...`, never from the app container's `CMD`/`npm run dev`.

**Rationale**: already an explicit CLAUDE.md constraint ("Migrations must NEVER run automatically as part of the app container's normal startup command"). Confirmed the current `Dockerfile`/`docker-compose.yml` already comply (dev target's `CMD` is `npm run dev`, nothing else) — this plan does not need to change either file, only add migration files under `prisma/migrations/` and document the manual command in `quickstart.md`.

## 4. Model naming: English identifiers, German pipeline vocabulary

**Decision**: Prisma model and field names are English (`Company`, `Vacancy`, `Contact`, `OutreachSequence`, …); the `PipelineStage` enum's *values* stay in German (`RECHERCHIERT`, `ANGEFRAGT`, `VERNETZT`, `VIDEO_RAUS`, `IM_GESPRAECH`, `ANGEBOT`).

**Rationale**: CLAUDE.md explicitly calls the German stage names "the working vocabulary" used in practice, independent of the underlying naming convention (Odoo-derived). Keeping the enum values in German avoids a translation layer between what the team says/writes and what the database stores, while every other identifier follows normal English code convention consistent with the rest of the (English) codebase.

**Alternatives considered**: fully English enum (`RESEARCHED`, `REQUESTED`, …) with a translation map for display — rejected, adds a layer with no benefit since the German terms are the only ones ever used by this team.

## 5. Pipeline runs can repeat: `OutreachSequence` as its own entity

**Decision**: introduce an `OutreachSequence` entity between `Company` and the stage/outreach data (connection request, video event, follow-ups, closure), instead of hanging pipeline stage + outreach records directly off `Company`.

**Rationale**: the spec's Assumptions section states a company can have more than one outreach run over time ("ein zweiter Durchlauf... beginnt wieder bei 'Recherchiert'") with exactly one *active* run at a time. If stage/connection/video/follow-up/closure data lived directly on `Company`, a second run would either overwrite the first run's history or require ad-hoc versioning. A dedicated `OutreachSequence` row per run keeps each run's data (stage history, connection request, video event, follow-ups, closure) self-contained and queryable in isolation, while `Company`-level data that does *not* reset between runs (vacancies, contacts) stays on `Company`.

**Alternatives considered**: a `runNumber` column directly on the outreach tables scoped by `(companyId, runNumber)` — rejected, it's the same grouping key as a first-class `OutreachSequence` id without the referential-integrity and query benefits of a real entity.

## 6. "Exactly one active sequence per company" as a partial unique index

**Decision**: `OutreachSequence.isActive: Boolean` (default `true`, set to `false` when a `Closure` is recorded), enforced by a partial unique index `UNIQUE (companyId) WHERE isActive` added by hand-editing the generated migration SQL (Prisma's schema DSL has no native partial-index syntax; `prisma migrate dev --create-only` generates the base migration, then the partial index is appended before applying it).

**Rationale**: FR-011/Assumptions require exactly one running sequence per company at the database level, not just as an application convention — a partial unique index is the standard Postgres mechanism for "at most one row matching a condition" and is checked on every write regardless of which code path writes it.

**Alternatives considered**: enforce only in application code (a service-layer check before insert) — rejected as the sole mechanism because it's racy under concurrent writes and this is a small team where a real constraint costs nothing extra; kept as a *defense in depth* addition on top of the DB constraint, not a replacement for it.

## 7. Denormalized `currentStage` alongside `PipelineStageChange` history

**Decision**: `OutreachSequence.currentStage` (the `PipelineStage` enum) is stored directly on the sequence row, updated in the same transaction that inserts a new `PipelineStageChange` history row. All stage transitions go through one service function (`advancePipelineStage`) so there is a single write path. The sequence's *first* stage (`RECHERCHIERT`) is set either by the initial nested `prisma.company.create` write (a single, non-racy call — see contracts/service-layer.md "Out of scope") or, when the company row already exists separately, by `startOutreachSequence` — a second, narrower service function added for that case (`specs/002-bfa-scraper`), not a second free-form write path to `currentStage`.

**Rationale**: SC-002 requires the current pipeline status of any active company to be visible without a lookup — a Kanban-style board listing many companies would otherwise need a correlated subquery (latest `PipelineStageChange` per sequence) for every row. Denormalizing the current value is the standard tradeoff for a field that's read far more often than it changes (stage changes maybe 5x per sequence lifetime, board reads dozens of times per day). The write path is deliberately narrowed to one function specifically to keep the denormalized copy from drifting, since Postgres can't itself enforce it here without a trigger.

**Alternatives considered**: compute `currentStage` from `MAX(changedAt)` in `PipelineStageChange` on every read — rejected as the default because of the N+1/correlated-subquery cost on list views; a DB trigger to keep the two in sync — rejected as unnecessary complexity given a single narrow service function already gives the same guarantee and keeps all pipeline-transition logic (and its tests) in application code instead of split across SQL and TypeScript.

## 8. "Response" and "appointment" tracked once per sequence, not per follow-up

**Decision**: `respondedAt` / `respondedVia` (channel) and `appointmentScheduledAt` live on `OutreachSequence`, not on `FollowUp` or `ConnectionRequest`.

**Rationale**: Acceptance Scenario 3 (Story 3) and FR-014 describe a response as something that stops the *whole* sequence regardless of which contact attempt (connection request, video, FU1, FU2) triggered it — there is exactly one "the contact responded" fact per sequence, not one per attempt. Modeling it per-attempt would force every read of "did this company respond" to scan four related tables instead of one column.

## 9. Deletion date retention period is a named constant, not a hardcoded literal

**Decision**: the Löschfrist duration used to compute `Closure.deletionDate` is a single named constant (e.g. `DELETION_RETENTION_MONTHS`) in the service layer, not inlined at each call site. The spec (`readme.md` "Rahmen") requires a Löschkonzept to exist and be maintained but does not state a specific retention period in months/years.

**Rationale**: FR-012 requires the system to *propose* a deletion date automatically, but the actual retention period is a legal/business decision outside this data-model spec's scope, and outside what `readme.md` specifies. Hardcoding an unconfirmed number in multiple places would make a later correction error-prone. This is flagged as an open follow-up: **the exact retention period needs sign-off from whoever owns the Löschkonzept document before this constant's value ships** — the data model and service function are ready either way since only the constant changes.

**Alternatives considered**: leave `deletionDate` entirely manual (no auto-suggestion) — rejected, contradicts FR-012 and SC-005 which explicitly require automatic proposal in 100% of no-reaction/Absage closures.

## 10. Active contact is scoped to `Company`, not to `OutreachSequence`

**Decision**: `Contact.isActive` is unique per `Company` (partial unique index `UNIQUE (companyId) WHERE isActive`), matching FR-003's literal wording ("genau einer... ist zu jedem Zeitpunkt der aktive Ansprechpartner") and the spec's Assumptions ("Pipeline-Status wird pro Firma geführt... bei einem Wechsel des aktiven Ansprechpartners bleibt der Status erhalten").

**Rationale**: the Edge Cases section's "genau einen aktiven Ansprechpartner je Pipeline-Durchlauf" phrase reads as describing the same single-active-contact rule in the context of one pipeline run, not as requiring a *second*, sequence-scoped independent active-contact flag — the Assumptions section is the more specific, load-bearing statement and explicitly decouples contact changes from pipeline/sequence state. Scoping to `Company` also matches "Mehrere Vakanzen derselben Firma teilen sich... Ansprechpartner" (contacts are shared company-wide, not per-vacancy or per-sequence).
