# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Status

Next.js scaffold with shadcn/ui is set up (App Router, TypeScript, Tailwind v4). The CRM data model (`specs/001-crm-datenmodell`) is implemented: nine Prisma models (`Company`, `Vacancy`, `Contact`, `OutreachSequence`, `PipelineStageChange`, `ConnectionRequest`, `VideoEvent`, `FollowUp`, `Closure`) and six enums (`CompanySource`, `ExclusionReason`, `PipelineStage`, `Channel`, `FollowUpNumber`, `ClosureResult`) in `prisma/schema.prisma`, plus the service-layer functions in `src/server/db/` (`company.ts`, `outreach-sequence.ts`, `deletion-policy.ts`) that are the only sanctioned write path for the cross-table invariants (contracts/service-layer.md). No UI or API routes yet — that's the separate "Web-App (CRM-Kern)" spec (see `todo.md`).

The BfA job scraper (`specs/002-bfa-scraper`) is implemented as a standalone worker script — see "BfA job scraper" below. One more Prisma model (`ScraperRun`) and a unique index on `Vacancy.listingUrl` were added for it.

Authentication is a single shared password (`src/lib/auth.ts`, `src/proxy.ts`) — see "Login" below.

The Web-App CRM-Kern (`specs/003-web-app-crm-kern`) is implemented: six routes (`/pipeline`, `/companies/new`, `/companies/[id]`, `/follow-ups`, `/dashboard`, `/companies/closed`) under `src/app/`, each a Server Component reading `src/server/db/*` directly, with `"use server"` Server Action files (`actions.ts`) alongside for every mutation — see "UI layer pattern" below. No auth/login (out of scope).

`Closure.deletionDate`'s retention period (`DELETION_RETENTION_MONTHS` in `src/server/db/deletion-policy.ts`) is a placeholder pending Löschkonzept sign-off (research.md §9) — update that one constant once confirmed.

Repository: https://github.com/tuergeist/hrcrm (public). CI (`.github/workflows/ci.yml`) runs typecheck, lint and the full suite against a Postgres service container; `.github/workflows/image.yml` builds and pushes `ghcr.io/tuergeist/hrcrm`. Deployment facts for the cluster are in `DEPLOYMENT.md`.

## Commands

- `docker compose up --build` — run app (hot reload) + Postgres locally
- `docker compose exec app npx prisma migrate dev` — create/apply a migration in dev
- `docker compose exec app npx prisma generate` — regenerate the Prisma Client only
- `docker compose exec app npx prisma studio` — inspect DB data
- `docker compose exec db psql -U hrcrm` — direct DB access
- `docker compose exec app npm test` — run the full Vitest suite (unit + integration, against `hrcrm_test`)
- `docker compose exec app npx vitest run tests/integration/company.test.ts` — run a single test file
- `docker compose exec app npx vitest run tests/integration/company.test.ts -t "persists a company"` — run a single test by name
- `docker compose exec app npm run scraper:bfa` — run the BfA scraper once (`tsx src/worker/bfa-scraper.ts`); exits `0`/`1`, prints the `ScraperRun` id + counts
- `npm run build` — production build (host, no DB needed)
- `npm run lint` — ESLint (host)
- `npx shadcn@latest add <component>` — add a shadcn/ui component

Test runner: Vitest (`vitest.config.mts`). Integration tests (`tests/integration/`) run against a dedicated `hrcrm_test` Postgres database in the same `db` compose service; unit tests (`tests/unit/`) need no database. One-time setup of `hrcrm_test`: see `specs/001-crm-datenmodell/quickstart.md` §4. Test files run sequentially (`fileParallelism: false`) — they share one physical `hrcrm_test` database and truncate tables in `afterEach`, so parallel files would race each other's truncation against writes.

## Local development

`docker-compose.yml` is the primary local dev workflow, not `npm run dev` on the host: the `app` service builds from the Dockerfile's `dev` target (full devDependencies, source bind-mounted for hot reload) and the `db` service (Postgres) is **not published to the host** — only reachable from other containers via the compose network (`db:5432`). Run any command that needs DB access (Prisma CLI, etc.) via `docker compose exec app ...`.

Migrations are never run automatically as part of the app container's startup command — that risks multiple replicas racing to migrate concurrently and removes the chance to review a schema change before it lands. Run `prisma migrate deploy` as an explicit, separate step in the deploy process instead (a k8s Job/initContainer once k8s is back in scope).

## What this is

A CRM for **people done right GmbH**, an HR/recruiting outbound agency. Purpose: support a weekly outbound workflow that finds companies with open vacancies (via the Bundesagentur für Arbeit job board), qualifies them, and runs a LinkedIn + Loom-video outreach sequence toward a sales appointment.

Pipeline stages (see `readme.md` for full detail, in German):

`identifiziert → angeschrieben → angenommen → video gesendet → video gesehen → geantwortet → termin gemacht → vertrag`

Pipeline naming used in practice (originally an Odoo CRM naming convention, kept as the working vocabulary even though this is now a custom build): `Recherchiert → Angefragt → Vernetzt → Video raus → Im Gespräch → Angebot`.

Weekly cadence: Monday research + contact finding, Tue/Wed LinkedIn connection requests, Friday video block (Loom, 90s) for that week's accepted connections, then day-4/day-10 follow-ups. Compliance constraints matter here: cold email requires prior consent (§ 7 UWG) so first contact goes via LinkedIn, Art. 14 DSGVO info is due at first contact, and a Löschkonzept (deletion policy) must be maintained — see "Rahmen" section in `readme.md`.

## Architecture (decided, not yet implemented)

Custom-built, not Odoo — Odoo exists in this org only for the website and is not integrated with the CRM workflow. Single-tenant, multi-user.

- **Web app**: Next.js (App Router), UI built with shadcn/ui. No separate REST/tRPC API layer — see "UI layer pattern" below.
- **Database**: Postgres, accessed via Prisma ORM (`prisma/schema.prisma`). Prisma 7's generated client has no implicit datasource-URL connection at runtime — `src/server/db/client.ts` wires `@prisma/adapter-pg` (`PrismaPg`) explicitly using `DATABASE_URL`.
- **Deployment**: containerized. k8s is the eventual target but out of scope for now — local dev runs via Docker Compose (see below).
- **Background work** (BfA scraper, future scheduled jobs): a separate worker process, NOT inside Next.js request handlers — Next.js has no built-in scheduler/queue. The BfA scraper (`src/worker/bfa-scraper.ts`) is implemented this way already, writing directly to the same Postgres DB the web app reads; it's a one-shot `tsx` script (`npm run scraper:bfa`), not a daemon. In the cluster it is started by hand from `/scraper` — no CronJob (2026-08-26 decision: research is a Monday routine someone sits down for, and the filters are chosen per run). If a schedule is ever wanted, a CronJob calls that same command — no code change needed. Add a queue (BullMQ + Redis) only if concurrent/retry-capable scraping is needed; a plain CronJob is the default until that's proven necessary.
- **Spec workflow**: Spec-Kit for spec-driven development (SDD) — write the spec before implementing a feature. Installed via `specify init`; use `/speckit-specify`, `/speckit-plan`, `/speckit-tasks`, `/speckit-implement`.
- **Testing**: TDD — write the failing test before the implementation, for every feature.

## UI layer pattern (implemented, `specs/003-web-app-crm-kern`)

Every route under `src/app/` is a Server Component: an `async function Page()` that calls `src/server/db/*` functions directly (no fetch, no client-side data layer). Every mutation is a colocated `"use server"` Server Action in that route's `actions.ts`, validated with `zod`, thin over one or two `src/server/db` functions, ending in `revalidatePath(...)` (and `redirect(...)` where applicable) — never a raw Prisma write for anything the service layer (`company.ts`/`outreach-sequence.ts`/`contact.ts`/etc.) already governs. Forms are plain `<form action={serverAction}>`, no `react-hook-form`; enum pickers use shadcn's `select`; a name/companyId/sequenceId beyond `FormData` is passed via `serverAction.bind(null, id, ...)`. No client-side data-fetching library (SWR/React Query), no drag-and-drop (pipeline stage changes only happen through the actions above, FR-016). TDD scope for this layer is `src/server/db/*` only — Server Actions and components are not independently unit-tested (`specs/003-web-app-crm-kern/research.md` §5).

## Login (implemented)

One password for the whole app, no user accounts — the point is that the app can be reachable from the internet at all, not to tell users apart.

- **Env, both required**: `APP_PASSWORD` (the shared password) and `AUTH_SECRET` (signs the session cookie, e.g. `openssl rand -base64 32`). An unset `AUTH_SECRET` locks everyone out rather than letting everyone in — `verifySessionToken` returns false without one.
- **Gate**: `src/proxy.ts` (Next 16's renamed middleware) runs before every request except `_next/static`, `_next/image` and the favicon. Server Actions POST to their own page's path, so they pass through the same gate. Unauthenticated requests redirect to `/login?next=<path>`.
- **Session**: `<expiry epoch seconds>.<HMAC-SHA256 of it>` in an httpOnly, SameSite=Lax cookie (`hrcrm_session`), 30 days, `secure` in production. Built on Web Crypto, not `node:crypto`, so the same code runs in the Edge proxy and in the Server Action that issues it.
- **Login/logout**: `src/app/login/` (`logIn` returns a form-state error, `logOut` deletes the cookie). A wrong password waits ~700 ms; there is no attempt counter — a single-instance app has nowhere to keep one, so put rate limiting in the reverse proxy if this gets exposed broadly.
- The root layout leaves the nav off `/login` using an `x-pathname` request header the proxy sets.

## BfA job scraper (implemented)

A standalone worker script (`src/worker/bfa-scraper.ts`), invoked either via the CLI (`docker compose exec app npm run scraper:bfa`, never automatic, never part of `docker compose up` — same convention as migrations) or from the Web-App's `/scraper` page (`specs/005-scraper-start-button`, see below). Queries the Bundesagentur für Arbeit Jobsuche API for open vacancies in a configurable region, imports new companies/vacancies into the CRM at `PipelineStage.RECHERCHIERT`, deduplicates against already-known companies/vacancies, auto-excludes employers with 5+ parallel open postings, and logs one `ScraperRun` row per execution (`/scraper` shows the latest run's status and result counts; `docker compose exec app npx prisma studio` → `ScraperRun` still works for full history/debugging).

Reference: https://github.com/bundesAPI/jobsuche-api (community-documented, unofficial). Base URL confirmed against the live `openapi.yaml`: `https://rest.arbeitsagentur.de/jobboerse/jobsuche-service`.

- Auth: static API key (default `jobboerse-jobsuche`) via `X-API-Key` header — env `BFA_API_KEY`.
- Search: `GET /pc/v6/jobs` (`src/server/bfa/client.ts`'s `searchJobs`) — paginates on `wo` (env `BFA_SEARCH_REGION`, **required**, no default) and `veroeffentlichtseit=100` (the API's max recency window; there's no server-side "older than N days" filter). Optional filters, all defaulted in `src/server/bfa/config.ts` and overridable per run from `/scraper`: `umkreis` (`BFA_SEARCH_RADIUS_KM`, unset = the place itself), `zeitarbeit=false`+`pav=false` (`BFA_EXCLUDE_STAFFING`, default on — drops exactly the employers the qualification step excludes by hand), `angebotsart=1` (`BFA_ONLY_REGULAR_JOBS`, default on — no Ausbildung/Praktikum/duales Studium), `arbeitszeit=vz|tz` (`BFA_WORKING_TIME`, default `ANY`). A `homeoffice` parameter exists but rejects every value tried (probed live 2026-08-20), so remote/hybrid is not filterable.
- Details: `GET /pc/v4/jobdetails/{encryptedJobCode}` (`getJobDetails`) — full posting text/employer info, `ersteVeroeffentlichungsdatum` is the age-filter's source of truth.
- Employer logo: `GET /ct/v1/arbeitgeberlogo/{kundennummerHash}` (`getEmployerLogo`) — 404 treated as normal (no logo), never blocks the company import; not persisted (`Company` has no logo field).
- Age filter (`src/server/bfa/qualify.ts`'s `checkAge`): computed client-side, `>minAgeDays` since `ersteVeroeffentlichungsdatum` (env `BFA_MIN_AGE_DAYS`, default 45, per-run field on `/scraper`) — missing/unparseable dates import anyway (left "undetermined", not excluded).
- Auto-exclusion (`groupPostingsByEmployer`): 5+ postings for the same employer (by `kundennummerHash`, else normalized name) in one run → that `Company` is created via the existing `setQualification` with `exclusionReason = FUENF_PLUS_VAKANZEN`; vacancy import itself is unaffected.
- Dedup + concurrency safety (`src/server/bfa/import.ts`): company/vacancy matching against already-known rows (manual or scraper-created), plus a Postgres advisory lock (`acquireRunLock`/`releaseRunLock`) serializing runs — a second run started while one is in progress exits as a no-op `FAILED` run.

Manual (not encoded as a filter) qualification criteria from the spec still apply at review time: 20–200 Mitarbeiter, exclude companies with an in-house recruiting team, Konzerne, or an already-engaged Personalvermittler.

## Scraper-Start aus der Web-App (implemented, `specs/005-scraper-start-button`)

`/scraper` (nav link "Scraper") adds a "Scraper starten" button and a latest-run status/result card, so triggering a run no longer requires the CLI. `src/app/scraper/actions.ts`'s `startScraperRunAction`: reconciles any stale `RUNNING` row (`reconcileStaleRun`, `src/server/db/scraper-run.ts` — flips it to `FAILED` with a fixed message when `isRunActive()` finds no session actually holding the lock, i.e. a crashed worker), then gates on `isRunActive()` (`src/server/bfa/import.ts`, a non-blocking `pg_try_advisory_lock`-and-immediately-release probe on the same `RUN_LOCK_KEY` `acquireRunLock` uses — the lock, not `ScraperRun.status` alone, is the source of truth), and only if free spawns `npm run scraper:bfa` as a detached, un-awaited `child_process.spawn` (`{ detached: true, stdio: "ignore" }.unref()`) — the HTTP request returns in milliseconds, the scrape itself runs as a fully separate OS process. `page.tsx` calls `reconcileStaleRun()` on every view before rendering, so the displayed state self-heals without needing a new run attempt.

Known gap, not addressed by this feature: the production Docker `runner` stage doesn't ship `tsx`/`src/worker/`, so this spawn only works against the `dev` Compose target — no production/k8s deployment exists yet to test against (`specs/005-scraper-start-button/research.md` §1).

<!-- SPECKIT START -->
For additional context about technologies to be used, project structure,
shell commands, and other important information, read the current plan:
`specs/005-scraper-start-button/plan.md` (Scraper-Start aus der Web-App: adds
a new `/scraper` route with a start button and latest-run status/result view
over the already-existing `specs/002-bfa-scraper` worker/lock/`ScraperRun` —
no new entity, no schema change. `startScraperRunAction`
(`src/app/scraper/actions.ts`) reconciles any stale `RUNNING` row via new
`reconcileStaleRun()` (`src/server/db/scraper-run.ts`), probes the existing
Postgres advisory lock non-blockingly via new `isRunActive()`
(`src/server/bfa/import.ts`, `pg_try_advisory_lock` + immediate
`pg_advisory_unlock` on a dedicated connection — the lock, not
`ScraperRun.status`, is the source of truth per FR-002/FR-004), and only
then spawns the existing `npm run scraper:bfa` command as a detached,
un-awaited `child_process.spawn` — never executing scrape logic inline in
the request/response cycle. See `research.md` §1–5 for the full rationale
(spawn mechanism, lock-probe race analysis, stale-row reconciliation, route
placement, testing approach).
<!-- SPECKIT END -->
