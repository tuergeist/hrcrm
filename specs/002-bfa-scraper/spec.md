# Feature Specification: BfA-Scraper (Worker)

**Feature Branch**: `002-bfa-scraper`

**Created**: 2026-08-15

**Status**: Draft

**Input**: User description: "BfA-Scraper (Worker): Client für die Bundesagentur-für-Arbeit Jobsuche-API, der offene Vakanzen findet, die die Qualifizierungskriterien erfüllen, und sie als recherchierte Firmen/Vakanzen ins Datenmodell (siehe specs/001-crm-datenmodell) einspeist. [...] Läuft als separater Worker-Prozess (nicht in Next.js request handlers), schreibt direkt in dieselbe Postgres-DB. Dedup gegen bereits erfasste Firmen. Kein UI/API in dieser Spec — nur der Scraper/Import-Layer."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Wöchentlicher Lauf befüllt die Recherche-Liste automatisch (Priority: P1)

Statt am Montag manuell durch die BA-Jobbörse zu suchen, findet ein automatischer Lauf offene Vakanzen, prüft die mechanisch feststellbaren Kriterien und legt neue Firmen samt Vakanz direkt im CRM an (Status "Recherchiert").

**Why this priority**: Das ist der eigentliche Zweck des Scrapers — ohne automatisch befüllte Firmen bleibt der Montags-Recherche-Schritt weiterhin reine Handarbeit.

**Independent Test**: Einen Lauf gegen die BfA-API ausführen und prüfen, dass neue, passende Firmen mit Vakanz im Status "Recherchiert" im CRM erscheinen — unabhängig von Dedup- oder Ausschluss-Verhalten testbar.

**Acceptance Scenarios**:

1. **Given** die BfA-Jobbörse enthält eine passende, noch nicht erfasste offene Vakanz, **When** ein Lauf ausgeführt wird, **Then** wird die Firma mit ihren Eckdaten und die Vakanz mit Stellentitel, Anzeigen-URL und Datum "online seit" im CRM angelegt.
2. **Given** eine gefundene Vakanz ohne erkennbares Veröffentlichungsdatum, **When** der Lauf sie verarbeitet, **Then** wird die Firma trotzdem angelegt, aber nicht automatisch als "länger als 45 Tage online" bestätigt — das bleibt Teil der manuellen Prüfung.
3. **Given** ein Arbeitgeber ohne hinterlegtes Logo, **When** der Lauf die Firma anlegt, **Then** wird die Firma ohne Logo angelegt, der Lauf bricht dafür nicht ab.
4. **Given** eine gefundene Vakanz mit bekanntem Veröffentlichungsdatum, das weniger als 45 Tage zurückliegt, **When** der Lauf sie verarbeitet, **Then** wird für diese Vakanz keine Vakanz im CRM angelegt.

---

### User Story 2 - Wiederholte Läufe erzeugen keine Duplikate (Priority: P1)

Derselbe Lauf, wöchentlich wiederholt, darf bereits erfasste Firmen und Vakanzen nicht erneut anlegen — unabhängig davon, ob sie ursprünglich vom Scraper oder manuell erfasst wurden.

**Why this priority**: Ohne verlässliche Dedup-Erkennung würde jeder Lauf die Pipeline mit Duplikaten verstopfen und Story 1 wäre in der Praxis unbrauchbar.

**Independent Test**: Denselben Lauf zweimal hintereinander ausführen (bzw. gegen eine bereits manuell erfasste Firma laufen lassen) und prüfen, dass keine zweite Firma/Vakanz entsteht.

**Acceptance Scenarios**:

1. **Given** eine Firma wurde bereits durch einen früheren Lauf erfasst, **When** derselbe Lauf erneut ausgeführt wird und dieselbe Vakanz wieder findet, **Then** entsteht keine doppelte Firma und keine doppelte Vakanz.
2. **Given** eine Firma wurde bereits manuell im CRM erfasst (nicht vom Scraper), **When** ein Lauf dieselbe Firma über die BfA-Jobbörse findet, **Then** wird die bestehende Firma wiedererkannt statt dupliziert.
3. **Given** eine bereits erfasste Firma hat eine neue, bisher unbekannte zweite Vakanz, **When** der Lauf sie findet, **Then** wird die neue Vakanz zusätzlich zur bestehenden Firma angelegt, ohne die Firma zu duplizieren.

---

### User Story 3 - Firmen mit zu vielen parallelen Vakanzen automatisch ausschließen (Priority: P2)

Findet ein Lauf eine Firma mit 5 oder mehr gleichzeitig offenen Vakanzen, markiert er sie automatisch als nicht qualifiziert mit dem entsprechenden Ausschlussgrund, statt sie der manuellen Prüfung zu überlassen.

**Why this priority**: Spart der manuellen Qualifizierung (Datenmodell-Spec, Story 2) unnötige Arbeit bei einem Kriterium, das rein aus den Suchergebnissen ablesbar ist — aber der Kern-Nutzen (Story 1+2) funktioniert auch ohne dieses Feintuning.

**Independent Test**: Einen Lauf gegen eine Firma mit 5+ gefundenen offenen Vakanzen ausführen und prüfen, dass sie mit Ausschlussgrund "5+ parallele Vakanzen" angelegt wird, ohne dass ein Mitarbeiter das manuell nachträgt.

**Acceptance Scenarios**:

1. **Given** ein Lauf findet 5 oder mehr offene Vakanzen derselben Firma, **When** die Firma angelegt wird, **Then** ist sie sofort als nicht qualifiziert markiert mit Ausschlussgrund "5+ parallele Vakanzen".
2. **Given** ein Lauf findet 4 oder weniger offene Vakanzen einer Firma, **When** die Firma angelegt wird, **Then** bleibt ihre Qualifizierung offen (weder automatisch qualifiziert noch ausgeschlossen) — die anderen Ausschlusskriterien (eigenes Recruiting-Team, Konzern, bereits beauftragter Vermittler) prüft weiterhin ein Mitarbeiter.

### Edge Cases

- Was passiert, wenn die BfA-API während eines Laufs nicht erreichbar ist oder einen Fehler liefert? → Der Lauf bricht kontrolliert ab, bereits in dieser Ausführung importierte Firmen/Vakanzen bleiben erhalten (kein Rollback), der Fehler wird protokolliert.
- Was passiert, wenn eine Vakanz keine Mitarbeiterzahl-Angabe liefert? → Die Firma wird trotzdem angelegt; die Mitarbeiterzahl bleibt wie im bisherigen Prozess eine Schätzung, die im manuellen Recherche-/Qualifizierungsschritt ergänzt wird.
- Was passiert bei einer Vakanz, die zwar über die Suche gefunden, aber deren Detailabruf fehlschlägt? → Diese einzelne Vakanz wird übersprungen und protokolliert, der restliche Lauf läuft weiter.
- Was passiert, wenn zwei parallele Läufe gleichzeitig starten (z. B. manueller Anstoß während der geplante Lauf noch läuft)? → Der zweite Lauf darf keine Duplikate erzeugen; überlappende Läufe müssen sich auf dieselbe Dedup-Prüfung verlassen können wie zeitlich getrennte Läufe.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Das System MUSS die BfA-Jobsuche-API nach offenen Vakanzen durchsuchen, eingegrenzt auf konfigurierbare Region und auf Vakanzen, deren Anzeige seit mehr als 45 Tagen online ist.
- **FR-002**: Das System MUSS zu jeder in Frage kommenden Vakanz die vollständigen Detaildaten (Anzeigentext, Arbeitgeberdaten) abrufen.
- **FR-003**: Das System MUSS pro Lauf erkennen, wenn eine Firma 5 oder mehr parallele offene Vakanzen hat, und diese Firma automatisch als nicht qualifiziert mit Ausschlussgrund "5+ parallele Vakanzen" anlegen.
- **FR-004**: Das System MUSS jede gefundene, noch nicht erfasste Firma mit ihren Eckdaten (Name, Ort, Quelle "BA") sowie der zugehörigen Vakanz (Stellentitel, Anzeige online seit, Anzeigen-URL) anlegen.
- **FR-005**: Das System MUSS eine bereits erfasste Firma — unabhängig davon, ob ursprünglich vom Scraper oder manuell angelegt — beim erneuten Fund wiedererkennen und darf sie nicht doppelt anlegen.
- **FR-006**: Das System MUSS eine bereits erfasste Vakanz derselben Firma beim erneuten Fund wiedererkennen und darf sie nicht doppelt anlegen.
- **FR-007**: Das System MUSS bei einer bereits erfassten Firma eine neu gefundene, bisher unbekannte Vakanz zusätzlich anlegen.
- **FR-008**: Das System MUSS das Arbeitgeber-Logo abrufen, wenn verfügbar; ein fehlendes Logo darf den Import der Firma nicht verhindern.
- **FR-009**: Das System MUSS jeden Lauf protokollieren: Zeitpunkt, Anzahl gefundener Vakanzen, Anzahl neu angelegter Firmen, Anzahl automatisch ausgeschlossener Firmen, Anzahl übersprungener Duplikate, Erfolg/Fehlschlag.
- **FR-010**: Das System MUSS bei einem Fehler der externen API den laufenden Lauf kontrolliert abbrechen, bereits importierte Daten dieses Laufs behalten (kein Rollback) und den Fehler im Lauf-Protokoll festhalten.
- **FR-011**: Das System MUSS unabhängig vom Web-App-Request-Zyklus laufen (eigener Prozess, kein Teil einer Nutzeranfrage).
- **FR-012**: Das System MUSS wiederholt ausgeführt werden können (z. B. wöchentlich), ohne dass frühere Läufe manuell aufgeräumt werden müssen.
- **FR-013**: Das System MUSS bei gleichzeitig laufenden Läufen dieselbe Dedup-Garantie einhalten wie bei zeitlich getrennten Läufen.

### Key Entities

- **Firma / Vakanz**: Bereits im CRM-Datenmodell definiert (`specs/001-crm-datenmodell`) — der Scraper ist ein weiterer Schreiber dieser Entities, keine neuen Felder außer der bereits vorhandenen Quellenkennzeichnung "BA".
- **Scraper-Lauf**: Protokolleintrag eines Durchlaufs mit Zeitpunkt, verwendeten Suchkriterien, Ergebniszahlen (gefunden/neu angelegt/automatisch ausgeschlossen/übersprungene Duplikate) und Status (erfolgreich/fehlgeschlagen mit Fehlermeldung).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Ein Lauf liefert regelmäßig mindestens 20 neue, prüfbereite Firmen pro Woche (Zielgröße aus dem bisherigen manuellen Recherche-Schritt).
- **SC-002**: Wiederholte Läufe mit überlappenden Suchergebnissen erzeugen 0 doppelte Firmen oder Vakanzen.
- **SC-003**: Firmen mit 5 oder mehr parallelen Vakanzen sind in 100 % der Fälle automatisch als nicht qualifiziert markiert, ohne manuelles Eingreifen.
- **SC-004**: Nach einem fehlgeschlagenen Lauf befindet sich die Datenbank in einem konsistenten Zustand, der einen Folgelauf nicht verfälscht.
- **SC-005**: Ergebnis und Zeitpunkt des letzten Laufs sind für einen Betreiber über die Datenbank (`ScraperRun`-Tabelle) bzw. die Lauf-Logs nachvollziehbar, ohne Rückfrage an zusätzliche Technik. Eine Ansicht, die das auch einem nicht-technischen Mitarbeiter direkt im CRM zeigt, ist nicht Teil dieser Spec — siehe das noch nicht spezifizierte "KPI-Dashboard" in `todo.md` unter "Spec: Web-App (CRM-Kern)".

## Assumptions

- Die Mitarbeiterzahl ist über die BfA-API nicht zuverlässig verfügbar (im bisherigen Prozess laut `readme.md` ohnehin eine "geschätzte" Größe) — der Scraper filtert nicht hart danach; die Einschätzung bleibt Teil der manuellen Qualifizierung.
- "Eigenes Recruiting-Team", "Konzern" und "bereits beauftragter Vermittler" lassen sich nicht zuverlässig aus API-Daten ableiten und bleiben Teil des manuellen Qualifizierungsschritts (Datenmodell-Spec, Story 2) — nur das zählbare Kriterium "5+ parallele Vakanzen" wird automatisiert.
- Region und weitere Suchkriterien sind konfigurierbar, aber ein sinnvoller Default wird einmalig vom Betreiber festgelegt; eine Konfigurations-UI ist nicht Teil dieser Spec.
- Das genaue Zusammenspiel der BfA-API-Parameter (was serverseitig filterbar ist vs. was nach dem Abruf clientseitig geprüft werden muss, z. B. "seit wann online") ist eine technische Detailfrage der Planungsphase, nicht der fachlichen Anforderung.
- Der Trigger-Mechanismus für wiederkehrende Läufe (Scheduling) ist ein technisches Detail der Planungsphase; fachlich ist nur gefordert, dass wiederholte, unbeaufsichtigte Läufe möglich sind.
