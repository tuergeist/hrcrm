# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Status

No code exists yet — this repo currently contains only `readme.md` (process spec, German) and this file. There is no build/lint/test tooling to document because no implementation has started. Update this file with real commands and architecture once code lands.

## What this is

A CRM for **people done right GmbH**, an HR/recruiting outbound agency. Purpose: support a weekly outbound workflow that finds companies with open vacancies (via the Bundesagentur für Arbeit job board), qualifies them, and runs a LinkedIn + Loom-video outreach sequence toward a sales appointment.

Pipeline stages (see `readme.md` for full detail, in German):

`identifiziert → angeschrieben → angenommen → video gesendet → video gesehen → geantwortet → termin gemacht → vertrag`

Odoo CRM pipeline naming used in practice: `Recherchiert → Angefragt → Vernetzt → Video raus → Im Gespräch → Angebot`.

Weekly cadence: Monday research + contact finding, Tue/Wed LinkedIn connection requests, Friday video block (Loom, 90s) for that week's accepted connections, then day-4/day-10 follow-ups. Compliance constraints matter here: cold email requires prior consent (§ 7 UWG) so first contact goes via LinkedIn, Art. 14 DSGVO info is due at first contact, and a Löschkonzept (deletion policy) must be maintained — see "Rahmen" section in `readme.md`.

## Planned: BfA job scraper

Next piece to build: a scraper/client against the Bundesagentur für Arbeit job search API to find postings matching flexible criteria (region, company size, days online, etc. — see "Recherche" step in `readme.md`).

Reference: https://github.com/bundesAPI/jobsuche-api (community-documented, unofficial)

- Auth: static API key `jobboerse-jobsuche` passed via `X-API-Key` header.
- Search: `GET /pc/v6/jobs` — filter by `was` (title), `wo` (location), `arbeitszeit`, `befristung`, `angebotsart`, etc.
- Details: `GET /pc/v4/jobdetails/{encryptedJobCode}` — full posting text/employer info.
- Employer logo: `GET /ct/v1/arbeitgeberlogo/{kundennummerHash}` — 404 if none exists, treat as normal.

Qualification criteria from the spec to encode as filters/exclusions: 20–200 Mitarbeiter, Anzeige online > 45 Tage; exclude companies with an in-house recruiting team, Konzerne, already-engaged Personalvermittler, or 5+ parallel vacancies.
