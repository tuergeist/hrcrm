# TODO

Grobstruktur der Arbeiten. Details je Punkt kommen in eigene Specs (Spec-Kit), sobald der Punkt drankommt.

## Setup

- [x] Next.js-Projekt aufsetzen (App Router, shadcn/ui)
- [x] Docker Compose für lokale Entwicklung (App + Postgres, DB-Port nicht published)
- [x] Postgres-Anbindung im Code (Prisma ORM, Migrationstool: `prisma migrate`)

## Spec: Datenmodell

Umgesetzt: `specs/001-crm-datenmodell/` (Plan, Tasks, neun Prisma-Modelle + Service-Layer in `src/server/db/`). Noch offen: Löschfrist-Konstante (`DELETION_RETENTION_MONTHS`) braucht Sign-off fürs Löschkonzept, bevor produktiv genutzt.

- [x] Firmen, Kontakte, Vakanzen, Pipeline-Stufen, Video-Events, Follow-ups
- [x] Löschkonzept / DSGVO-Fristen als Datenmodell-Konzept
- [x] Plan + Umsetzung als Prisma-Schema (`prisma/schema.prisma`)

## Spec: Web-App (CRM-Kern)

- [ ] Pipeline-Ansicht (Kanban: Recherchiert → Angefragt → Vernetzt → Video raus → Im Gespräch → Angebot)
- [ ] Firmen-/Kontakt-Erfassung (manuell, für Recherche-Schritt)
- [ ] Video-Tracking (Loom-Link, Versanddatum, Aufrufe, Wiedergabedauer)
- [ ] Follow-up-Reminder (Tag 4 / Tag 10)
- [ ] KPI-Dashboard (Annahmequote, View Rate, Antwortquote, Terminquote)

## Spec: BfA-Scraper (Worker)

- [ ] Client für jobsuche-api (Suche, Details, Logo)
- [ ] Qualifizierungsfilter (20–200 MA, Anzeige > 45 Tage, Ausschlusskriterien)
- [ ] Scheduling (CronJob-Intervall, Dedup gegen bestehende Firmen)

## Offen / später

- [ ] Auth (Multi-User, einfache Rollen?)
- [ ] LinkedIn-Schritt: manuell bleiben oder Automatisierung prüfen
- [ ] k8s-Manifeste (Web-App-Deployment, Worker/CronJob) — erstmal zurückgestellt, lokal läuft alles über Docker Compose
