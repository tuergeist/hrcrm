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

Umgesetzt: `specs/003-web-app-crm-kern/` (Plan, Tasks, sechs Routen unter `src/app/` — Server Components + Server Actions, kein Auth/Login).

- [x] Pipeline-Ansicht (Kanban: Recherchiert → Angefragt → Vernetzt → Video raus → Im Gespräch → Angebot)
- [x] Firmen-/Kontakt-Erfassung (manuell, für Recherche-Schritt)
- [x] Video-Tracking (Loom-Link, Versanddatum, Aufrufe, Wiedergabedauer)
- [x] Follow-up-Reminder (Tag 4 / Tag 10)
- [x] KPI-Dashboard (Annahmequote, View Rate, Antwortquote, Terminquote)

## Spec: UI/UX-Überarbeitung

Umgesetzt: `specs/004-ui-ux-redesign/` (Plan, Tasks, redesignt die bestehenden `003`-Routen — keine neuen Entities, keine neue Geschäftslogik).

- [x] Geführte Startseite `/today` (fällige Follow-ups, offene Vernetzungsanfragen, fälliger Videoblock, unqualifizierte Recherche-Firmen), neues `/`-Redirect-Ziel
- [x] Firmendetailseite hebt genau einen nächsten Schritt pro Pipeline-Stufe hervor, Rest eingeklappt
- [x] Pipeline-Karten mit Ein-Klick-Schnellaktionen (Anfrage senden, Annahme erfassen, Antwort erhalten)
- [x] Einheitliches visuelles System (Stufenfarben, `PageHeader`/`EmptyState`/Skeleton/Error-Boundary) über alle Seiten
- [x] KPI-Dashboard mit echten Visualisierungen (Trichter-Balken, Quoten-Messbalken) statt Zahlen-Kacheln

## Spec: BfA-Scraper (Worker)

Umgesetzt: `specs/002-bfa-scraper/` (Plan, Tasks, Worker in `src/worker/bfa-scraper.ts` + `src/server/bfa/`). Manuell startbar: `docker compose exec app npm run scraper:bfa`. CronJob-Scheduling selbst bleibt zurückgestellt (siehe „Offen/später" — k8s-Manifeste).

- [x] Client für jobsuche-api (Suche, Details, Logo)
- [x] Qualifizierungsfilter (Anzeige > 45 Tage automatisch, 5+ parallele Vakanzen automatisch ausgeschlossen; 20–200 MA und die übrigen Ausschlusskriterien bleiben manuelle Prüfung bei der Durchsicht)
- [x] Dedup gegen bestehende Firmen (manuell oder vom Scraper angelegt) + Lauf-Serialisierung (Advisory Lock)
- [ ] Scheduling (CronJob-Intervall) — der Worker-Befehl selbst ist bereit, das eigentliche CronJob-Manifest ist Teil von „k8s-Manifeste" unten

Umgesetzt: `specs/005-scraper-start-button/` — manuelles Starten braucht nicht mehr die CLI: `/scraper` in der Web-App zeigt einen Start-Button plus Status/Ergebnis des letzten Laufs (läuft / fertig mit Zahlen / fehlgeschlagen mit Fehlermeldung). Verhindert doppelte gleichzeitige Läufe und erkennt einen abgestürzten Lauf (hängt bei „läuft", aber der Prozess reagiert nicht mehr) automatisch beim nächsten Seitenaufruf.

## Offen / später

- [ ] Auth (Multi-User, einfache Rollen?)
- [ ] LinkedIn-Schritt: manuell bleiben oder Automatisierung prüfen
- [ ] k8s-Manifeste (Web-App-Deployment, Worker/CronJob) — erstmal zurückgestellt, lokal läuft alles über Docker Compose
- [ ] `/scraper`-Start-Button spawnt `npm run scraper:bfa` (braucht `tsx` + `src/worker/`) — funktioniert nur mit dem Docker-`dev`-Target, nicht mit dem schlanken Produktions-Image (`runner`-Stage hat kein `tsx`). Vor einem echten Deploy klären: Worker-Skript ins Produktions-Image aufnehmen, oder Trigger-Mechanismus fürs Deployment anders lösen.
