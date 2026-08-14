# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Status

Next.js scaffold with shadcn/ui is set up (App Router, TypeScript, Tailwind v4). No CRM features implemented yet.

## Commands

- `npm run dev` — dev server (Turbopack)
- `npm run build` — production build
- `npm run lint` — ESLint
- `npx shadcn@latest add <component>` — add a shadcn/ui component
- `docker compose up --build` — run app + Postgres locally in containers
- `cp .env.example .env` — local env file (DATABASE_URL)

No test runner configured yet — add one (and document the single-test command here) when the first TDD spec lands.

## Local development

`docker-compose.yml` runs the app and a Postgres DB for local testing. The `db` service is not published to the host — only the `app` container reaches it, via the compose network (`db:5432`). Use `docker compose exec db psql -U hrcrm` for direct DB access if needed.

## What this is

A CRM for **people done right GmbH**, an HR/recruiting outbound agency. Purpose: support a weekly outbound workflow that finds companies with open vacancies (via the Bundesagentur für Arbeit job board), qualifies them, and runs a LinkedIn + Loom-video outreach sequence toward a sales appointment.

Pipeline stages (see `readme.md` for full detail, in German):

`identifiziert → angeschrieben → angenommen → video gesendet → video gesehen → geantwortet → termin gemacht → vertrag`

Pipeline naming used in practice (originally an Odoo CRM naming convention, kept as the working vocabulary even though this is now a custom build): `Recherchiert → Angefragt → Vernetzt → Video raus → Im Gespräch → Angebot`.

Weekly cadence: Monday research + contact finding, Tue/Wed LinkedIn connection requests, Friday video block (Loom, 90s) for that week's accepted connections, then day-4/day-10 follow-ups. Compliance constraints matter here: cold email requires prior consent (§ 7 UWG) so first contact goes via LinkedIn, Art. 14 DSGVO info is due at first contact, and a Löschkonzept (deletion policy) must be maintained — see "Rahmen" section in `readme.md`.

## Architecture (decided, not yet implemented)

Custom-built, not Odoo — Odoo exists in this org only for the website and is not integrated with the CRM workflow. Single-tenant, multi-user.

- **Web app**: Next.js, UI built with shadcn/ui. API routes handle CRUD for companies/contacts/pipeline stages.
- **Database**: Postgres.
- **Deployment**: containerized, runs on the org's own k8s cluster.
- **Background work** (BfA scraper, future scheduled jobs): a separate worker process, NOT inside Next.js request handlers — Next.js has no built-in scheduler/queue. Runs as a k8s CronJob, writes directly to the same Postgres DB the web app reads. Add a queue (BullMQ + Redis) only if concurrent/retry-capable scraping is needed; a plain CronJob is the default until that's proven necessary.
- **Spec workflow**: Spec-Kit for spec-driven development (SDD) — write the spec before implementing a feature.
- **Testing**: TDD — write the failing test before the implementation, for every feature.

## Planned: BfA job scraper

Next piece to build: a scraper/client against the Bundesagentur für Arbeit job search API to find postings matching flexible criteria (region, company size, days online, etc. — see "Recherche" step in `readme.md`).

Reference: https://github.com/bundesAPI/jobsuche-api (community-documented, unofficial)

- Auth: static API key `jobboerse-jobsuche` passed via `X-API-Key` header.
- Search: `GET /pc/v6/jobs` — filter by `was` (title), `wo` (location), `arbeitszeit`, `befristung`, `angebotsart`, etc.
- Details: `GET /pc/v4/jobdetails/{encryptedJobCode}` — full posting text/employer info.
- Employer logo: `GET /ct/v1/arbeitgeberlogo/{kundennummerHash}` — 404 if none exists, treat as normal.

Qualification criteria from the spec to encode as filters/exclusions: 20–200 Mitarbeiter, Anzeige online > 45 Tage; exclude companies with an in-house recruiting team, Konzerne, already-engaged Personalvermittler, or 5+ parallel vacancies.
