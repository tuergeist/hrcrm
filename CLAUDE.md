# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Status

Next.js scaffold with shadcn/ui is set up (App Router, TypeScript, Tailwind v4). The CRM data model (`specs/001-crm-datenmodell`) is implemented: nine Prisma models (`Company`, `Vacancy`, `Contact`, `OutreachSequence`, `PipelineStageChange`, `ConnectionRequest`, `VideoEvent`, `FollowUp`, `Closure`) and six enums (`CompanySource`, `ExclusionReason`, `PipelineStage`, `Channel`, `FollowUpNumber`, `ClosureResult`) in `prisma/schema.prisma`, plus the service-layer functions in `src/server/db/` (`company.ts`, `outreach-sequence.ts`, `deletion-policy.ts`) that are the only sanctioned write path for the cross-table invariants (contracts/service-layer.md). No UI or API routes yet — that's the separate "Web-App (CRM-Kern)" spec (see `todo.md`).

`Closure.deletionDate`'s retention period (`DELETION_RETENTION_MONTHS` in `src/server/db/deletion-policy.ts`) is a placeholder pending Löschkonzept sign-off (research.md §9) — update that one constant once confirmed.

## Commands

- `docker compose up --build` — run app (hot reload) + Postgres locally
- `docker compose exec app npx prisma migrate dev` — create/apply a migration in dev
- `docker compose exec app npx prisma generate` — regenerate the Prisma Client only
- `docker compose exec app npx prisma studio` — inspect DB data
- `docker compose exec db psql -U hrcrm` — direct DB access
- `docker compose exec app npm test` — run the full Vitest suite (unit + integration, against `hrcrm_test`)
- `docker compose exec app npx vitest run tests/integration/company.test.ts` — run a single test file
- `docker compose exec app npx vitest run tests/integration/company.test.ts -t "persists a company"` — run a single test by name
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

- **Web app**: Next.js, UI built with shadcn/ui. API routes handle CRUD for companies/contacts/pipeline stages.
- **Database**: Postgres, accessed via Prisma ORM (`prisma/schema.prisma`). Prisma 7's generated client has no implicit datasource-URL connection at runtime — `src/server/db/client.ts` wires `@prisma/adapter-pg` (`PrismaPg`) explicitly using `DATABASE_URL`.
- **Deployment**: containerized. k8s is the eventual target but out of scope for now — local dev runs via Docker Compose (see below).
- **Background work** (BfA scraper, future scheduled jobs): a separate worker process, NOT inside Next.js request handlers — Next.js has no built-in scheduler/queue. Once k8s is back in scope, runs as a CronJob writing directly to the same Postgres DB the web app reads. Add a queue (BullMQ + Redis) only if concurrent/retry-capable scraping is needed; a plain CronJob is the default until that's proven necessary.
- **Spec workflow**: Spec-Kit for spec-driven development (SDD) — write the spec before implementing a feature. Installed via `specify init`; use `/speckit-specify`, `/speckit-plan`, `/speckit-tasks`, `/speckit-implement`.
- **Testing**: TDD — write the failing test before the implementation, for every feature.

## Planned: BfA job scraper

Next piece to build: a scraper/client against the Bundesagentur für Arbeit job search API to find postings matching flexible criteria (region, company size, days online, etc. — see "Recherche" step in `readme.md`).

Reference: https://github.com/bundesAPI/jobsuche-api (community-documented, unofficial)

- Auth: static API key `jobboerse-jobsuche` passed via `X-API-Key` header.
- Search: `GET /pc/v6/jobs` — filter by `was` (title), `wo` (location), `arbeitszeit`, `befristung`, `angebotsart`, etc.
- Details: `GET /pc/v4/jobdetails/{encryptedJobCode}` — full posting text/employer info.
- Employer logo: `GET /ct/v1/arbeitgeberlogo/{kundennummerHash}` — 404 if none exists, treat as normal.

Qualification criteria from the spec to encode as filters/exclusions: 20–200 Mitarbeiter, Anzeige online > 45 Tage; exclude companies with an in-house recruiting team, Konzerne, already-engaged Personalvermittler, or 5+ parallel vacancies.

<!-- SPECKIT START -->
For additional context about technologies to be used, project structure,
shell commands, and other important information, read the current plan:
`specs/001-crm-datenmodell/plan.md` (Datenmodell: Prisma schema + service
layer for Firmen/Kontakte/Vakanzen/Pipeline; no UI/API in this feature).
Test runner: Vitest (see plan's Technical Context + research.md §1).
<!-- SPECKIT END -->
