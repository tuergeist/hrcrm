# Feature Specification: Scraper-Start aus der Web-App

**Feature Branch**: `005-scraper-start-button`

**Created**: 2026-08-16

**Status**: Draft

**Input**: User description: "Scraper-Start aus der Web-App: Ein Button in der Web-App (CRM-Kern, specs/003) startet einen BfA-Scraper-Lauf (specs/002-bfa-scraper), ohne dass jemand die Kommandozeile benutzen muss. [...] Zentrale Anforderung: kein doppelter Lauf gleichzeitig (der bestehende Advisory-Lock aus specs/002 ist die Wahrheit über 'läuft gerade ein Lauf', nicht nur der zuletzt geschriebene ScraperRun-Status — ein abgestürzter Lauf mit Status 'RUNNING' darf einen neuen Lauf nicht dauerhaft blockieren) und weiterhin keine doppelt angelegten Firmen/Vakanzen [...]. Der eigentliche Scraper läuft [...] als separater Prozess, nicht innerhalb von Next.js Request-Handlern — dieser Grundsatz gilt auch für den neuen manuellen Trigger."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Scraper-Lauf per Klick starten (Priority: P1)

Ein Mitarbeiter startet einen BfA-Scraper-Lauf über einen Button in der Web-App, ohne die Kommandozeile zu nutzen, und sieht direkt danach, dass der Lauf läuft.

**Why this priority**: Das ist der eigentliche Zweck dieser Spec — ohne den Button bleibt der Scraper weiterhin ein reines Kommandozeilen-Werkzeug.

**Independent Test**: Auf den Button klicken und prüfen, dass ein Lauf gestartet wird und die Web-App das anzeigt — unabhängig von Sperr- oder Ergebnisanzeige-Verhalten testbar.

**Acceptance Scenarios**:

1. **Given** kein Lauf aktiv, **When** der Mitarbeiter auf "Scraper starten" klickt, **Then** wird ein Lauf gestartet und die Web-App zeigt an, dass er läuft.
2. **Given** ein laufender Lauf, **When** der Mitarbeiter die Seite neu lädt, **Then** zeigt sie weiterhin "läuft" an — der Status hängt nicht an der ursprünglichen Browser-Sitzung.

---

### User Story 2 - Kein doppelter Lauf gleichzeitig (Priority: P1)

Ein Mitarbeiter kann den Button beliebig oft drücken — versehentlich doppelt, oder weil ein alter Tab noch offen ist — ohne zwei Läufe gleichzeitig zu starten.

**Why this priority**: Ohne diese Absicherung würde der neue Button genau das Risiko schaffen, das der bestehende Advisory-Lock im Kommandozeilen-Betrieb bereits verhindert — gleichzeitige Läufe, die sich gegenseitig ins Gehege kommen.

**Independent Test**: Während ein Lauf aktiv ist, erneut auf den Button klicken (oder einen zweiten Lauf parallel anstoßen) und prüfen, dass kein zweiter Lauf tatsächlich startet.

**Acceptance Scenarios**:

1. **Given** ein bereits aktiver Lauf — egal ob per Button oder Kommandozeile gestartet — **When** der Mitarbeiter erneut auf "Scraper starten" klickt, **Then** wird kein zweiter Lauf gestartet, stattdessen erscheint ein Hinweis, dass bereits ein Lauf läuft.
2. **Given** ein Lauf, der als "läuft" markiert ist, aber tatsächlich abgestürzt ist (kein Prozess hält mehr die zugrundeliegende Sperre), **When** der Mitarbeiter auf "Scraper starten" klickt, **Then** wird tatsächlich ein neuer Lauf gestartet, und der alte, hängende Eintrag wird nicht länger als aktiv angezeigt.

---

### User Story 3 - Ergebnis nach Abschluss einsehen (Priority: P1)

Nach Abschluss eines Laufs sieht ein Mitarbeiter direkt in der Web-App das Ergebnis, ohne in der Datenbank nachschauen zu müssen.

**Why this priority**: Ein Start-Button ohne sichtbares Ergebnis wäre nur halb nützlich — der Mitarbeiter müsste weiterhin technisches Werkzeug (Datenbank-Browser) bemühen, um zu wissen, was der Lauf gebracht hat.

**Independent Test**: Einen abgeschlossenen Lauf (erfolgreich oder fehlgeschlagen) ansehen und prüfen, dass Status und Zahlen ohne weitere Hilfsmittel verständlich sind.

**Acceptance Scenarios**:

1. **Given** ein erfolgreich abgeschlossener Lauf, **When** der Mitarbeiter die Seite öffnet, **Then** sieht er Status, Anzahl gefundener Vakanzen, neu angelegter Firmen, automatisch ausgeschlossener Firmen und übersprungener Duplikate.
2. **Given** ein fehlgeschlagener Lauf, **When** der Mitarbeiter die Seite öffnet, **Then** sieht er, dass der Lauf fehlgeschlagen ist, mit einer verständlichen Fehlermeldung.

### Edge Cases

- Was passiert, wenn ein Lauf per Kommandozeile gestartet wurde und parallel jemand den Button drückt? → Wie Story 2: erkannt und abgewiesen, unabhängig vom ursprünglichen Startweg.
- Was passiert bei sehr langer Laufzeit? → Der Mitarbeiter muss nicht auf der Seite bleiben; das Ergebnis ist beim nächsten Öffnen sichtbar.
- Wie oft entstehen bei wiederholten, über den Button gestarteten Läufen doppelte Firmen/Vakanzen? → Weiterhin nie — die bestehende Dedup-Garantie aus `specs/002-bfa-scraper` gilt unverändert, unabhängig vom Startweg.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Die Web-App MUSS einen Button bieten, der einen BfA-Scraper-Lauf startet.
- **FR-002**: Das System MUSS erkennen, ob tatsächlich gerade ein Lauf aktiv ist — nicht nur anhand des zuletzt gespeicherten Status — und einen neuen Lauf nur starten, wenn keiner aktiv ist.
- **FR-003**: Die Web-App MUSS anzeigen, ob aktuell ein Lauf aktiv ist.
- **FR-004**: Ein als "läuft" markierter, aber tatsächlich nicht mehr laufender Lauf DARF einen neuen Lauf nicht dauerhaft blockieren.
- **FR-005**: Die Web-App MUSS nach Abschluss eines Laufs Status und Ergebniszahlen (gefundene Vakanzen, neu angelegte Firmen, automatisch ausgeschlossene Firmen, übersprungene Duplikate) anzeigen.
- **FR-006**: Ein fehlgeschlagener Lauf MUSS mit einer verständlichen Fehlermeldung sichtbar sein.
- **FR-007**: Das Starten eines Laufs über den Button DARF die Web-App für andere Nutzer oder Anfragen nicht blockieren, während der Lauf läuft.
- **FR-008**: Das System MUSS unabhängig vom Startweg (Button oder Kommandozeile) weiterhin keine doppelten Firmen oder Vakanzen anlegen.

### Key Entities

Keine neue Entity — diese Spec macht den bereits existierenden `ScraperRun`-Datensatz (`specs/002-bfa-scraper`) in der Web-App sichtbar und bedienbar, statt ihn nur per Datenbank-Werkzeug einsehen zu können.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Ein Mitarbeiter kann einen Scraper-Lauf ohne Kommandozeilen-Kenntnisse in unter 10 Sekunden starten.
- **SC-002**: Ein versehentlicher Doppelklick oder zwei gleichzeitige Versuche führen in 100 % der Fälle zu genau einem tatsächlich laufenden Lauf.
- **SC-003**: Ein hängender oder abgestürzter Lauf blockiert einen neuen Versuch nie länger als bis zum nächsten Klick — kein manuelles Eingreifen in der Datenbank nötig.
- **SC-004**: Das Ergebnis eines abgeschlossenen Laufs ist ohne Rückfrage an die Technik nachvollziehbar.
- **SC-005**: Wiederholte, über den Button gestartete Läufe erzeugen weiterhin 0 doppelte Firmen oder Vakanzen.

## Assumptions

- Die genaue Platzierung des Buttons innerhalb der bestehenden Web-App (z. B. `/today` oder eine eigene kleine Sektion) ist Sache der Planungsphase, keine Vorgabe dieser Spec.
- Kein Fortschrittsbalken oder Live-Log während des Laufs nötig — es reicht, zwischen "läuft" und "fertig mit Ergebnis" zu unterscheiden, kein Echtzeit-Streaming.
- Der Trigger nutzt denselben Such-Region-Standardwert wie der bestehende Kommandozeilen-Aufruf; eine Auswahl der Region über die UI ist nicht Teil dieser Spec.
- Der eigentliche Scraper-Prozess bleibt architektonisch getrennt von Next.js Request-Handlern (siehe `CLAUDE.md`) — der Button löst ihn aus, führt die Scraping-Logik aber nicht innerhalb der Request-Bearbeitung selbst aus.
