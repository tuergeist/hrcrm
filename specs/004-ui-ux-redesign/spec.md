# Feature Specification: UI/UX-Überarbeitung (Web-App)

**Feature Branch**: `004-ui-ux-redesign`

**Created**: 2026-08-15

**Status**: Draft

**Input**: User description: "UI/UX-Überarbeitung der Web-App (CRM-Kern, specs/003-web-app-crm-kern): [...] Ziel: ein sehr guter, benutzerfreundlicher Ablauf UND deutlich bessere Optik, für alle bestehenden Seiten (Pipeline, Firma anlegen/Detail, Follow-ups, Dashboard) in einem Durchgang. Kernidee: eine geführte 'Heute/diese Woche'-Startseite [...]; auf der Firmendetailseite der jeweils nächste sinnvolle Schritt hervorgehoben [...]; Pipeline-Karten mit Schnellaktionen [...]; einheitliches visuelles System [...]; KPI-Dashboard mit echten Visualisierungen [...]. Kein neues fachliches Verhalten, keine neuen Entities — nur Bedienung und Darstellung der bestehenden Funktionen verbessern."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Geführte Startseite "Heute/diese Woche" (Priority: P1)

Ein Mitarbeiter öffnet die App und sieht sofort, was heute ansteht — passend zum Wochenablauf: fällige Follow-ups, offene Vernetzungsanfragen, anstehender Videoblock, unqualifizierte Recherche-Firmen — jeweils mit direktem Zugriff auf die passende Aktion.

**Why this priority**: Der größte Reibungsverlust heute ist, dass man selbst herausfinden muss, was zu tun ist — das kostet in jeder Arbeitssession Zeit und Übersicht.

**Independent Test**: App mit Testdaten in unterschiedlichen Zuständen (fällige Follow-ups, offene Anfragen, anstehende Videos) öffnen und prüfen, dass alles korrekt priorisiert und direkt anklickbar erscheint.

**Acceptance Scenarios**:

1. **Given** eine Firma mit heute fälligem Follow-up, **When** die Startseite geöffnet wird, **Then** erscheint sie in einem "Heute fällig"-Bereich mit direktem Link zur Aktion.
2. **Given** eine qualifizierte Firma mit noch nicht gesendeter Vernetzungsanfrage, **When** die Startseite geöffnet wird, **Then** erscheint sie im Bereich "Vernetzungsanfragen offen".
3. **Given** eine Firma im Status "Vernetzt" ohne Video, **When** die Startseite geöffnet wird, **Then** erscheint sie im Bereich "Videoblock".
4. **Given** keine fälligen Aufgaben, **When** die Startseite geöffnet wird, **Then** wird das klar und positiv kommuniziert statt eines leeren, verwirrenden Layouts.

---

### User Story 2 - Nächster Schritt auf der Firmendetailseite hervorgehoben (Priority: P1)

Auf der Firmendetailseite ist sofort erkennbar, was als Nächstes zu tun ist; bereits erledigte Schritte sind kompakt zusammengefasst statt alle Formulare gleichrangig nebeneinander zu zeigen.

**Why this priority**: Die Seite zeigt aktuell alle Bereiche (Firma, Vakanz, Kontakte, Vernetzungsanfrage, Video, Abschluss, Verlauf) gleichwertig gleichzeitig — für die tägliche Arbeit muss man selbst herausfiltern, was relevant ist.

**Independent Test**: Firmen in unterschiedlichen Pipeline-Stufen öffnen und prüfen, dass jeweils nur die relevante nächste Aktion hervorgehoben ist, der Rest kompakt/eingeklappt bleibt.

**Acceptance Scenarios**:

1. **Given** eine Firma im Status "Recherchiert" ohne gesetzte Qualifizierung, **When** die Detailseite geöffnet wird, **Then** ist die Qualifizierungs-/Ansprechpartner-Erfassung hervorgehoben, alles andere unauffällig.
2. **Given** eine Firma im Status "Vernetzt", **When** die Detailseite geöffnet wird, **Then** ist die Video-Erfassung hervorgehoben.
3. **Given** ein bereits erfasster Schritt (z. B. Vernetzungsanfrage abgeschlossen), **When** die Detailseite geöffnet wird, **Then** ist er kompakt als erledigt sichtbar, ohne das zugehörige Formular erneut offen zu zeigen.

---

### User Story 3 - Pipeline-Karten mit Schnellaktionen (Priority: P2)

Ein Mitarbeiter kann die häufigsten Aktionen direkt auf der Pipeline-Karte ausführen, ohne auf die Detailseite wechseln zu müssen.

**Why this priority**: Baut auf Story 1+2 auf und reduziert Klicks für die häufigsten Fälle — der Kernnutzen (Übersicht + geführter nächster Schritt) funktioniert aber auch ohne diese Schnellaktionen.

**Independent Test**: Aus der Pipeline-Ansicht heraus eine Schnellaktion ausführen und prüfen, dass sich Status und Karte ohne vollständigen Seitenwechsel aktualisieren.

**Acceptance Scenarios**:

1. **Given** eine Firma im Status "Angefragt", **When** der Mitarbeiter direkt auf der Karte die Annahme markiert, **Then** wechselt die Karte in die Spalte "Vernetzt", ohne dass die Detailseite geöffnet werden musste.
2. **Given** eine Karte, für die es in ihrer aktuellen Stufe keine sinnvolle Schnellaktion gibt, **When** die Pipeline angezeigt wird, **Then** zeigt die Karte weiterhin einen Link zur Detailseite.

---

### User Story 4 - Einheitliches visuelles System (Priority: P2)

Alle Seiten folgen einem konsistenten, ruhigen visuellen System: erkennbare Farbe je Pipeline-Stufe, einheitliche Abstände und Typografie, klare Leer-/Lade-/Fehlerzustände statt nackter "0"-Anzeigen oder stiller Fehlschläge.

**Why this priority**: Betrifft die ganze App und macht den Unterschied zwischen "funktioniert" und "macht Spaß zu benutzen" — der Tagesbetrieb funktioniert aber bereits ohne diese Politur, anders als bei Story 1–3.

**Independent Test**: Jede bestehende Seite öffnen, auch mit leeren Daten, und prüfen, dass sie demselben visuellen System folgt und verständlich bleibt.

**Acceptance Scenarios**:

1. **Given** keine Firmen in einer Pipeline-Stufe, **When** die Übersicht geöffnet wird, **Then** wird das als "keine Firmen in dieser Stufe" dargestellt statt einer bloßen "0".
2. **Given** eine fehlgeschlagene Aktion (z. B. ungültige Eingabe), **When** der Mitarbeiter sie ausführt, **Then** erscheint eine verständliche Fehlermeldung statt eines stillen Fehlschlags.
3. **Given** zwei beliebige Seiten der App, **When** sie nacheinander geöffnet werden, **Then** wirken Typografie, Abstände und Farbgebung konsistent.

---

### User Story 5 - KPI-Dashboard mit echten Visualisierungen (Priority: P3)

Das Dashboard zeigt Kennzahlen und Trichter als Diagramme statt reiner Zahlenkacheln, sodass Entwicklung und Verhältnisse auf einen Blick verständlich sind.

**Why this priority**: Wertvoll für den wöchentlichen KPI-Termin, aber nachgelagert — die Zahlen selbst sind laut `specs/003-web-app-crm-kern` bereits korrekt berechnet, hier geht es nur um die Darstellung.

**Independent Test**: Dashboard mit vorhandenen Daten öffnen und prüfen, dass Trichter und Quoten als Diagramm erkennbar und korrekt sind.

**Acceptance Scenarios**:

1. **Given** Daten aus mehreren Pipeline-Stufen, **When** das Dashboard geöffnet wird, **Then** wird der Trichter (Kontakte → Annahmen → Views → Antworten → Termine) als Diagramm dargestellt, nicht nur als Zahlenliste.
2. **Given** die vier Quoten (Annahmequote, View Rate, Antwortquote Video, Terminquote), **When** das Dashboard geöffnet wird, **Then** sind sie visuell auf einen Blick vergleichbar, nicht nur als isolierte Prozentzahlen.

### Edge Cases

- Was passiert, wenn an einem Tag nichts fällig ist? → Siehe Story 1, Szenario 4: klare positive Bestätigung statt leerer Fläche.
- Was passiert bei sehr vielen fälligen Aufgaben an einem Tag? → Liste bleibt lesbar und nach Dringlichkeit sortiert, statt unstrukturiert zu wachsen.
- Was passiert bei einer Firma, die in mehrere "heute fällig"-Kategorien gleichzeitig fällt (z. B. Follow-up UND Video fällig)? → Erscheint in jeder zutreffenden Kategorie, nicht nur der ersten.
- Was passiert bei einem schmalen Browserfenster? → Layout bleibt nutzbar, auch wenn es primär ein Desktop-Tool ist.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Die Startseite MUSS eine priorisierte "Heute/diese Woche"-Übersicht zeigen, gruppiert nach Aufgabentyp (Follow-ups fällig, Vernetzungsanfragen offen, Videoblock fällig, unqualifizierte Recherche-Firmen).
- **FR-002**: Jeder Eintrag in dieser Übersicht MUSS einen direkten Zugriff auf die passende Aktion bieten.
- **FR-003**: Das System MUSS anzeigen, wenn keine Aufgaben fällig sind, statt eine leere oder verwirrende Ansicht zu zeigen.
- **FR-004**: Die Firmendetailseite MUSS den jeweils nächsten sinnvollen Schritt abhängig vom Pipeline-Status visuell hervorheben.
- **FR-005**: Die Firmendetailseite MUSS bereits erledigte Schritte kompakt zusammenfassen statt sie als offene Formulare gleichrangig zu zeigen.
- **FR-006**: Pipeline-Karten MÜSSEN für die häufigsten Statuswechsel eine direkte Aktion ohne vollständigen Seitenwechsel anbieten.
- **FR-007**: Pipeline-Karten ohne sinnvolle Schnellaktion MÜSSEN weiterhin einen Link zur Detailseite anbieten.
- **FR-008**: Alle Seiten MÜSSEN ein gemeinsames visuelles System verwenden (Farbe je Pipeline-Stufe, konsistente Abstände und Typografie).
- **FR-009**: Das System MUSS Leer-, Lade- und Fehlerzustände verständlich und einheitlich darstellen.
- **FR-010**: Das Dashboard MUSS den Trichter und die vier Quoten als Diagramme darstellen, nicht nur als Zahlen.
- **FR-011**: Eine Firma, die in mehrere "heute fällig"-Kategorien gleichzeitig fällt, MUSS in jeder zutreffenden Kategorie erscheinen.
- **FR-012**: Die Startseite MUSS bei einer großen Zahl fälliger Aufgaben lesbar und nach Dringlichkeit sortiert bleiben.
- **FR-013**: Das Layout MUSS auch bei kleineren Fensterbreiten nutzbar bleiben.

### Key Entities

Keine neuen Entities — diese Spec verändert ausschließlich Bedienung und Darstellung der bereits in `specs/001-crm-datenmodell` definierten und in `specs/003-web-app-crm-kern` bedienbar gemachten Daten.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Ein Mitarbeiter erkennt beim Öffnen der App in unter 10 Sekunden, was heute zu tun ist, ohne sich durch mehrere Seiten klicken zu müssen.
- **SC-002**: Die Zahl der Klicks für die häufigste tägliche Aktion (Vernetzungsanfrage-Annahme erfassen) sinkt gegenüber dem bisherigen Stand um mindestens die Hälfte.
- **SC-003**: Auf der Firmendetailseite ist der nächste Schritt ohne Scrollen oder Suchen erkennbar.
- **SC-004**: In einem informellen Test mit den tatsächlichen Nutzern wird die Oberfläche als "angenehm zu benutzen" beschrieben, nicht nur als "funktioniert".
- **SC-005**: Das Dashboard lässt sich ohne Erklärung verstehen — Trichter und Quoten sind auf den ersten Blick lesbar.

## Assumptions

- Kein neues fachliches Verhalten und keine neuen Entities — ausschließlich Bedienung und Darstellung der bereits in `specs/001-crm-datenmodell` und `specs/003-web-app-crm-kern` umgesetzten Funktionen.
- "Diese Woche" orientiert sich am Ablauf aus `readme.md` (Mo Recherche, Di/Mi Anfragen, Fr Video, Tag 4/10 Follow-ups), aber die Kategorien auf der Startseite sind nicht strikt an Wochentage gebunden — eine fällige Aufgabe erscheint, sobald sie fällig ist.
- Weiterhin kein Auth (wie in `specs/003-web-app-crm-kern` angenommen) — die Startseite zeigt Aufgaben für alle Firmen, nicht personalisiert nach Bearbeiter.
- Visuelle Qualität ("angenehm zu benutzen") wird durch informelles Nutzer-Feedback bewertet, nicht durch ein formales Usability-Testverfahren.
