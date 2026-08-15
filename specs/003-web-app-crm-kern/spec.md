# Feature Specification: Web-App (CRM-Kern)

**Feature Branch**: `003-web-app-crm-kern`

**Created**: 2026-08-15

**Status**: Draft

**Input**: User description: "Web-App (CRM-Kern): Die Benutzeroberfläche für den täglichen Outbound-Workflow, aufbauend auf dem fertigen Datenmodell (specs/001-crm-datenmodell) und den vom BfA-Scraper (specs/002-bfa-scraper) automatisch eingespeisten Firmen. Umfasst laut todo.md: Pipeline-Ansicht (Kanban), Firmen-/Kontakt-Erfassung, Video-Tracking, Follow-up-Reminder, KPI-Dashboard. Kein Auth/Login in dieser Iteration — interner Zugriff wird als vertrauenswürdig angenommen."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Pipeline-Übersicht (Priority: P1)

Ein Mitarbeiter sieht auf einen Blick, in welcher Stufe jede aktive Firma steht (Recherchiert → Angefragt → Vernetzt → Video raus → Im Gespräch → Angebot), um die Wochenarbeit zu planen und nichts zu übersehen.

**Why this priority**: Ohne sichtbare Pipeline ist jede andere Funktion (Erfassung, Video, Follow-up) nur eine isolierte Dateneingabe ohne Überblick — das ist der Grundnutzen der ganzen App.

**Independent Test**: Mehrere Firmen in unterschiedlichen Stufen anlegen (per Datenmodell/Scraper bereits möglich) und prüfen, dass die Übersicht sie korrekt gruppiert zeigt — unabhängig von Erfassungs- oder Video-Funktionen testbar.

**Acceptance Scenarios**:

1. **Given** mehrere Firmen in unterschiedlichen Pipeline-Stufen, **When** die Übersicht geöffnet wird, **Then** sind alle aktiven Firmen nach Stufe gruppiert sichtbar.
2. **Given** eine Firma, die als nicht qualifiziert markiert ist, **When** die Übersicht geöffnet wird, **Then** erscheint sie nicht in der aktiven Pipeline.
3. **Given** eine Firma in der Übersicht, **When** ihr Detail geöffnet wird, **Then** sind Firmen-, Vakanz-, Kontakt- und Stufenwechsel-Historie einsehbar.

---

### User Story 2 - Firma erfassen, qualifizieren, Vernetzungsanfrage führen (Priority: P1)

Ein Mitarbeiter erfasst eine Firma, die der Scraper nicht gefunden hat, oder ergänzt eine vom Scraper gefundene um Ansprechpartner und Qualifizierung, und führt sie über die Vernetzungsanfrage durch die Pipeline.

**Why this priority**: Ohne manuelle Erfassung/Ergänzung bleibt die App auf das beschränkt, was der Scraper liefert — der bestehende Prozess (LinkedIn-Ansprechpartner, manuelle Qualifizierung) bräuchte weiterhin ein Extra-Tool.

**Independent Test**: Eine Firma manuell anlegen, Ansprechpartner und Qualifizierung setzen, Vernetzungsanfrage und Annahme erfassen — für sich allein bereits der komplette Recherche-bis-Vernetzt-Ablauf.

**Acceptance Scenarios**:

1. **Given** keine Firma dieses Namens existiert, **When** der Mitarbeiter Firma und Vakanz mit den Recherche-Daten erfasst, **Then** erscheint sie in der Übersicht im Status "Recherchiert".
2. **Given** eine Firma ohne Ansprechpartner, **When** der Mitarbeiter einen Ansprechpartner erfasst und die Qualifizierung setzt, **Then** ist das im Firmenprofil sichtbar.
3. **Given** eine qualifizierte Firma im Status "Recherchiert", **When** der Mitarbeiter die Vernetzungsanfrage als verschickt markiert, **Then** wechselt der Status auf "Angefragt"; **When** er später die Annahme einträgt, **Then** wechselt der Status auf "Vernetzt".

---

### User Story 3 - Video-Versand und -Aufruf erfassen (Priority: P2)

Ein Mitarbeiter trägt im Freitags-Videoblock für jede angenommene Firma das verschickte Video ein und später den Aufruf mit Wiedergabedauer; eine Antwort beendet die Sequenz.

**Why this priority**: Baut auf Story 1+2 auf — ohne die kommt man nie bis zum Videoblock. Für sich genommen macht sie den wöchentlichen Kern-Arbeitsschritt (Freitagvormittag) digital abbildbar.

**Independent Test**: Für eine Firma im Status "Vernetzt" ein Video erfassen, später einen Aufruf eintragen, dann eine Antwort erfassen — jeder Schritt einzeln beobachtbar am Stufenwechsel.

**Acceptance Scenarios**:

1. **Given** eine Firma im Status "Vernetzt", **When** der Mitarbeiter Beobachtung, Loom-Link, Versanddatum und Kanal erfasst, **Then** wechselt der Status auf "Video raus".
2. **Given** ein verschicktes Video, **When** der Mitarbeiter einen Aufruf mit Wiedergabedauer einträgt, **Then** ist das im Firmenprofil sichtbar, ohne den Status zu ändern.
3. **Given** eine Firma, die auf eine Nachricht antwortet, **When** der Mitarbeiter die Antwort erfasst, **Then** wechselt der Status auf "Im Gespräch" und offene Follow-ups dieser Firma verschwinden aus der Follow-up-Liste.

---

### User Story 4 - Follow-up-Liste und Abschluss (Priority: P2)

Ein Mitarbeiter sieht die an einem Tag fälligen Follow-ups (Tag 4, Tag 10) gesammelt, trägt sie ab, und schließt Firmen ohne Reaktion mit einem Ergebnis ab.

**Why this priority**: Schließt den Prozess sauber ab (inkl. Löschkonzept) und verhindert, dass Firmen ohne Reaktion unsichtbar in der Pipeline "hängen bleiben" — wichtig, aber nachgelagert zum Kern-Ablauf aus Story 1–3.

**Independent Test**: Für eine Firma mit fälligem Follow-up die Liste öffnen, das Follow-up abtragen, danach die Firma mit Ergebnis "keine Reaktion" abschließen — unabhängig von KPI-Auswertung testbar.

**Acceptance Scenarios**:

1. **Given** eine Firma, deren Video vor 4 bzw. 10 Tagen verschickt wurde und die noch nicht geantwortet hat, **When** die Follow-up-Liste geöffnet wird, **Then** erscheint sie mit dem fälligen Follow-up.
2. **Given** ein fälliges Follow-up, **When** der Mitarbeiter es als erledigt markiert, **Then** verschwindet es aus der fälligen Liste, ohne den Pipeline-Status zu ändern.
3. **Given** eine Firma ohne Reaktion nach dem zweiten Follow-up, **When** der Mitarbeiter das Ergebnis "keine Reaktion" erfasst, **Then** wird sie mit vorgeschlagenem Wiedervorlage- und Löschdatum abgeschlossen und verschwindet aus der aktiven Pipeline-Übersicht.

---

### User Story 5 - KPI-Dashboard (Priority: P3)

Ein Teamleiter sieht im wöchentlichen KPI-Termin die Kennzahlen aus dem Prozess auf einen Blick, um den Ablauf zu steuern.

**Why this priority**: Wertvoll für die Steuerung, aber der Tagesbetrieb (Story 1–4) funktioniert auch ohne Dashboard — die Zahlen ließen sich zur Not eine Weile manuell auszählen.

**Independent Test**: Mit vorhandenen Sequenz- und Follow-up-Daten das Dashboard öffnen und prüfen, dass alle Kennzahlen für einen gewählten Zeitraum korrekt berechnet erscheinen — unabhängig von den anderen Stories testbar, solange Daten existieren.

**Acceptance Scenarios**:

1. **Given** Daten aus laufenden und abgeschlossenen Sequenzen, **When** das Dashboard geöffnet wird, **Then** zeigt es Annahmequote, View Rate, Antwortquote Video und Terminquote für einen wählbaren Zeitraum.
2. **Given** weniger als 60 Kontakte im gewählten Zeitraum, **When** das Dashboard angezeigt wird, **Then** wird deutlich gemacht, dass die Quoten hier nur zur Orientierung dienen.
3. **Given** ein Zeitraum, **When** das Dashboard geöffnet wird, **Then** zeigt es den Trichter (Kontakte → Annahmen → Views → Antworten → Termine) als absolute Zahlen.

### Edge Cases

- Was passiert, wenn zwei Mitarbeiter gleichzeitig dieselbe Firma bearbeiten (kein Login, keine Nutzertrennung)? → Letzter Schreibvorgang gewinnt; kein Konfliktschutz in dieser Iteration — Konsequenz der bewussten Auth-Auslassung.
- Was passiert bei dem Versuch, eine Firma direkt in eine nicht unmittelbar folgende Pipeline-Stufe zu verschieben (z. B. "Recherchiert" direkt zu "Video raus")? → Nicht erlaubt; Stufen werden nur über die vorgesehenen Aktionen durchlaufen, kein freies Verschieben in der Oberfläche.
- Was passiert, wenn ein Mitarbeiter eine bereits abgeschlossene Firma erneut bearbeiten will? → Die Oberfläche bietet dafür einen "erneut aufnehmen"-Weg (neuer Durchlauf ab "Recherchiert"), verändert aber nicht die Historie der abgeschlossenen Sequenz.
- Was passiert bei einer Firma ohne Vakanz oder ohne Ansprechpartner in der Übersicht? → Sie wird trotzdem angezeigt, mit sichtbarem Hinweis auf die fehlende Angabe.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Das System MUSS alle aktiven Firmen gruppiert nach Pipeline-Stufe anzeigen.
- **FR-002**: Das System MUSS zu jeder Firma ein Detail mit Firmen-, Vakanz-, Kontakt- und Stufenverlaufsdaten anzeigen.
- **FR-003**: Das System MUSS die manuelle Erfassung einer neuen Firma mit Vakanz ermöglichen.
- **FR-004**: Das System MUSS die Erfassung und Bearbeitung von Ansprechpartnern zu einer Firma ermöglichen.
- **FR-005**: Das System MUSS das Setzen der Qualifizierungsentscheidung inklusive Ausschlussgrund ermöglichen.
- **FR-006**: Das System MUSS das Erfassen einer Vernetzungsanfrage und ihrer Annahme ermöglichen, jeweils mit automatischem Pipeline-Stufenwechsel.
- **FR-007**: Das System MUSS das Erfassen eines Video-Versands (Beobachtung, Loom-Link, Datum, Kanal) ermöglichen, mit automatischem Stufenwechsel auf "Video raus".
- **FR-008**: Das System MUSS das Erfassen eines Video-Aufrufs (ja/nein, Wiedergabedauer) ermöglichen.
- **FR-009**: Das System MUSS eine Liste aller an einem gegebenen Tag fälligen Follow-ups anzeigen.
- **FR-010**: Das System MUSS das Erfassen eines durchgeführten Follow-ups ermöglichen.
- **FR-011**: Das System MUSS das Erfassen einer Antwort ermöglichen, mit automatischem Stufenwechsel auf "Im Gespräch" und Entfernen aus der Follow-up-Liste.
- **FR-012**: Das System MUSS den Abschluss einer Sequenz (Termin/Absage/keine Reaktion) mit vorgeschlagenem Wiedervorlage- und Löschdatum ermöglichen.
- **FR-013**: Das System MUSS abgeschlossene Firmen aus der aktiven Pipeline-Übersicht entfernen, aber über eine separate Ansicht weiter auffindbar halten.
- **FR-014**: Das System MUSS ein Dashboard mit Annahmequote, View Rate, Antwortquote Video, Terminquote und dem Trichter (Kontakte → Annahmen → Views → Antworten → Termine) für einen wählbaren Zeitraum anzeigen.
- **FR-015**: Das System MUSS bei weniger als 60 Kontakten im gewählten Zeitraum einen Hinweis anzeigen, dass die Quoten nur eingeschränkt aussagekräftig sind.
- **FR-016**: Das System MUSS Pipeline-Stufenwechsel ausschließlich über die vorgesehenen Aktionen zulassen, nicht durch freies Verschieben zwischen beliebigen Stufen.
- **FR-017**: Das System MUSS einen erneuten Durchlauf für eine bereits abgeschlossene Firma ermöglichen, ohne die Historie der vorherigen Sequenz zu verändern.

### Key Entities

Diese Oberfläche zeigt und bearbeitet ausschließlich die bereits im Datenmodell (`specs/001-crm-datenmodell`) definierten Entities — Firma, Vakanz, Ansprechpartner, Pipeline-Status, Vernetzungsanfrage, Video-Event, Follow-up, Abschluss. Keine neuen Entities in dieser Spec.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Ein Mitarbeiter findet den aktuellen Pipeline-Status jeder aktiven Firma in unter 30 Sekunden, ohne jemanden fragen zu müssen.
- **SC-002**: Eine neue Firma inklusive Vakanz und Ansprechpartner ist in unter 3 Minuten erfasst.
- **SC-003**: Alle an einem Tag fälligen Follow-ups sind ohne manuelles Filtern oder Suchen vollständig einsehbar.
- **SC-004**: Das KPI-Dashboard zeigt alle Kennzahlen für einen gewählten Zeitraum in unter 5 Sekunden.
- **SC-005**: Der wöchentliche KPI-Termin (~20 Minuten) lässt sich vollständig aus dem Dashboard bestreiten, ohne zusätzliche manuelle Auszählung.

## Assumptions

- Kein Login/Auth in dieser Iteration (siehe `todo.md`, "Offen/später") — alle Mitarbeiter teilen sich denselben Zugriff, Aktionen werden nicht einer Person zugeordnet; gleichzeitige Bearbeitung derselben Firma ist nicht abgesichert.
- Die Pipeline-Übersicht zeigt nur aktive Sequenzen; abgeschlossene/wiedervorgelegte Firmen sind über eine separate Ansicht auffindbar, nicht hart gelöscht vor dem Löschdatum.
- Zeiträume im KPI-Dashboard sind frei wählbar; ein sinnvoller Standardzeitraum (aktuelle Woche) wird angenommen.
- Diese Oberfläche führt keine neuen fachlichen Regeln ein, sondern macht die im Datenmodell bereits etablierten (z. B. genau ein aktiver Ansprechpartner, keine zwei Kanäle parallel) bedienbar.
