# Feature Specification: CRM-Datenmodell

**Feature Branch**: `001-crm-datenmodell`

**Created**: 2026-08-15

**Status**: Draft

**Input**: User description: "Datenmodell für das CRM: Firmen, Kontakte, Vakanzen, Pipeline-Stufen, Video-Events, Follow-ups. Siehe readme.md für den vollständigen Prozess (Recherche → Ansprechpartner → Qualifizieren → Vernetzungsanfrage → Videoblock → Follow-ups → Abschluss) und die dort je Schritt erfassten Daten. Pipeline-Stufen: Recherchiert → Angefragt → Vernetzt → Video raus → Im Gespräch → Angebot. Zusätzlich: Löschkonzept/DSGVO-Fristen als Teil des Datenmodells (Löschdatum, Wiedervorlage)."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Firma aus der Recherche erfassen (Priority: P1)

Ein Vertriebsmitarbeiter findet am Montag über die BA-Jobbörse eine passende offene Vakanz und legt die Firma mit den recherchierten Eckdaten (Website, Ort, Mitarbeiterzahl, Vakanz, Anzeigen-URL, Quelle) im CRM an, damit sie in die Pipeline aufgenommen werden kann.

**Why this priority**: Ohne erfasste Firma mit Vakanz existiert kein Startpunkt für den gesamten Outreach-Workflow — alles andere baut darauf auf.

**Independent Test**: Eine Firma samt Vakanz anlegen und in der Liste der recherchierten Firmen wiederfinden — liefert für sich genommen bereits Wert (strukturierte Ablage statt Tabelle/Zettel).

**Acceptance Scenarios**:

1. **Given** eine neu gefundene, noch nicht erfasste Firma, **When** der Mitarbeiter Firma und Vakanz mit den recherchierten Daten anlegt, **Then** erscheint die Firma mit Status "Recherchiert" in der Pipeline.
2. **Given** eine Firma mit mehreren offenen Vakanzen bei derselben BfA-Recherche, **When** die Vakanzen erfasst werden, **Then** sind alle Vakanzen der Firma zugeordnet und einzeln nachvollziehbar.

---

### User Story 2 - Ansprechpartner erfassen und Firma qualifizieren (Priority: P1)

Der Mitarbeiter ermittelt über LinkedIn den passenden Ansprechpartner (Geschäftsführung bei <100 MA, HR-Leitung ab 100 MA) und entscheidet anhand der Ausschlusskriterien, ob die Firma qualifiziert ist.

**Why this priority**: Erst mit Ansprechpartner und Qualifizierungsentscheidung ist eine Firma outreach-fähig; ohne das bleibt die Recherche aus Story 1 ungenutzt.

**Independent Test**: Zu einer erfassten Firma einen Ansprechpartner hinzufügen und die Qualifizierung (ja/nein, ggf. Ausschlussgrund) setzen — kann unabhängig von Video/Follow-up-Funktionen geprüft werden.

**Acceptance Scenarios**:

1. **Given** eine Firma mit weniger als 100 Mitarbeitenden, **When** ein Ansprechpartner erfasst wird, **Then** kann er als Geschäftsführung markiert werden.
2. **Given** eine Firma, die eines der Ausschlusskriterien erfüllt (eigenes Recruiting-Team, Konzern, bereits beauftragter Vermittler, 5+ parallele Vakanzen), **When** der Mitarbeiter die Firma als nicht qualifiziert markiert, **Then** wird ein Ausschlussgrund erfasst und die Firma taucht nicht mehr in der aktiven Outreach-Liste auf.

---

### User Story 3 - Pipeline-Fortschritt verfolgen (Priority: P1)

Der Mitarbeiter bewegt eine qualifizierte Firma durch die Pipeline-Stufen (Recherchiert → Angefragt → Vernetzt → Video raus → Im Gespräch → Angebot) und hält je Stufe die relevanten Daten fest: Vernetzungsanfrage (Datum, Status, Annahmedatum), Video (Beobachtung, Loom-Link, Versanddatum, Kanal) und Follow-ups (Tag 4, Tag 10, Videoaufruf, Wiedergabedauer, Antwort, Termin).

**Why this priority**: Das ist der Kern des Produkts — ohne Pipeline-Tracking bleibt das CRM eine reine Kontaktliste ohne Prozessunterstützung. Gemeinsam mit Story 1 und 2 bildet das bereits ein nutzbares MVP.

**Independent Test**: Eine qualifizierte Firma manuell durch alle Stufen bewegen und je Stufe die zugehörigen Daten erfassen — für sich allein bereits nutzbar, um den wöchentlichen Ablauf abzubilden, auch ohne automatische KPI-Auswertung.

**Acceptance Scenarios**:

1. **Given** eine qualifizierte Firma im Status "Recherchiert", **When** die Vernetzungsanfrage über LinkedIn verschickt wird, **Then** wechselt der Status auf "Angefragt" mit erfasstem Anfragedatum.
2. **Given** eine angenommene Vernetzungsanfrage, **When** das Freitags-Video verschickt wird, **Then** wechselt der Status auf "Video raus" mit Loom-Link, Versanddatum und Kanal.
3. **Given** ein verschicktes Video, **When** der Kontakt antwortet, **Then** wechselt der Status auf "Im Gespräch" und Antwortdatum wird erfasst; die Follow-up-Sequenz für diesen Kontakt endet.
4. **Given** ein verschicktes Video ohne Reaktion, **When** Tag 4 bzw. Tag 10 erreicht ist, **Then** kann der jeweilige Follow-up mit Datum erfasst werden, ohne den Pipeline-Status zu verändern.

---

### User Story 4 - Abschluss und Löschkonzept (Priority: P2)

Der Mitarbeiter erfasst das Ergebnis einer abgeschlossenen Sequenz (Termin / Absage / keine Reaktion) und das System hält Wiedervorlage- und Löschdatum gemäß DSGVO fest.

**Why this priority**: Rechtlich notwendig (Löschkonzept, Art. 14 DSGVO) und schließt den Prozess sauber ab, ist aber für den täglichen Outreach-Betrieb nicht blockierend — kann nach dem Kern-Pipeline-Tracking (Story 1–3) ergänzt werden.

**Independent Test**: Eine Firma mit Ergebnis "keine Reaktion" abschließen und prüfen, dass Wiedervorlage- und Löschdatum gesetzt werden — unabhängig vom Rest testbar.

**Acceptance Scenarios**:

1. **Given** eine Firma ohne Reaktion nach Abschluss der Follow-up-Sequenz, **When** der Mitarbeiter das Ergebnis "keine Reaktion" erfasst, **Then** wird automatisch eine Wiedervorlage in 3 Monaten sowie ein Löschdatum gemäß Löschkonzept vorgeschlagen.
2. **Given** eine Firma mit Ergebnis "Termin", **When** das Ergebnis erfasst wird, **Then** bleibt die Firma ohne automatische Löschfrist in der Pipeline (Stufe "Angebot") sichtbar.

### Edge Cases

- Was passiert, wenn ein Kontakt antwortet, nachdem bereits Tag-10-Follow-up und Löschfrist gesetzt wurden? → Antwort muss die Sequenz jederzeit stoppen und die Löschfrist zurücksetzen können.
- Wie wird eine Firma behandelt, die zwei parallele Kanäle nutzt (Regelverstoß laut "Rahmen": nie zwei Kanäle parallel)? → Das Datenmodell muss pro Kontaktversuch genau einen Kanal (LinkedIn/E-Mail) festhalten, damit ein Verstoß im Nachhinein erkennbar ist.
- Was passiert bei einer Firma mit mehreren Ansprechpartnern über die Zeit (z. B. Wechsel der HR-Leitung)? → Frühere Ansprechpartner bleiben zu Dokumentationszwecken erhalten, es gibt aber genau einen aktiven Ansprechpartner je Pipeline-Durchlauf.
- Was passiert, wenn eine Firma nach 4 Kontaktversuchen (Rahmen-Regel "Nach 4 Kontakten Schluss") noch nicht reagiert hat, aber die Follow-up-Sequenz laut Prozess nur 2 Follow-ups vorsieht? → Die vier zählenden Kontaktversuche (Vernetzungsanfrage, Video, FU1, FU2) sind im Modell einzeln nachvollziehbar, damit die Grenze prüfbar ist.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Das System MUSS Firmen mit den recherchierten Eckdaten erfassen: Name, Website, Ort, geschätzte Mitarbeiterzahl, Quelle (BA, Karriereseite, …).
- **FR-002**: Das System MUSS zu einer Firma eine oder mehrere Vakanzen erfassen: Stellentitel, Datum "online seit", Anzeigen-URL, Screenshot/PDF der Anzeige.
- **FR-003**: Das System MUSS zu einer Firma einen oder mehrere Ansprechpartner erfassen: Name, Position, LinkedIn-URL, E-Mail (optional), Telefon (optional); genau einer davon ist zu jedem Zeitpunkt der aktive Ansprechpartner für die laufende Pipeline.
- **FR-004**: Das System MUSS eine Qualifizierungsentscheidung je Firma festhalten (qualifiziert ja/nein) inklusive Ausschlussgrund bei "nein" (eigenes Recruiting-Team, Konzern, bereits beauftragter Vermittler, 5+ parallele Vakanzen, sonstiges).
- **FR-005**: Das System MUSS den Pipeline-Status einer Firma aus der festen Stufenfolge Recherchiert → Angefragt → Vernetzt → Video raus → Im Gespräch → Angebot abbilden und den Zeitpunkt jedes Stufenwechsels festhalten.
- **FR-006**: Das System MUSS Vernetzungsanfragen erfassen: Datum der Anfrage, Datum der Annahme.
- **FR-007**: Das System MUSS Video-Versand-Events erfassen: Beobachtung/Aufhänger, Loom-Link, Versanddatum, Kanal (LinkedIn/E-Mail).
- **FR-008**: Das System MUSS Video-Aufrufe erfassen: ob aufgerufen (ja/nein), Wiedergabedauer.
- **FR-009**: Das System MUSS Follow-ups erfassen: Datum FU1 (Tag 4), Datum FU2 (Tag 10), sowie ob/wann eine Antwort erfolgte.
- **FR-010**: Das System MUSS erfassen, ob und wann ein Termin vereinbart wurde.
- **FR-011**: Das System MUSS beim Abschluss einer Sequenz ein Ergebnis festhalten (Termin / Absage / keine Reaktion).
- **FR-012**: Das System MUSS bei Ergebnis "keine Reaktion" oder "Absage" automatisch ein Wiedervorlagedatum (3 Monate) und ein Löschdatum gemäß Löschkonzept vorschlagen.
- **FR-013**: Das System MUSS jeden Kontaktversuch (Vernetzungsanfrage, Video, FU1, FU2) einzeln nachvollziehbar machen, damit die Regel "nie zwei Kanäle parallel" und "nach 4 Kontakten Schluss" prüfbar sind.
- **FR-014**: Das System MUSS eine Antwort eines Kontakts jederzeit erfassen können und dabei laufende Follow-up-Sequenz sowie gesetzte Löschfristen stoppen bzw. zurücksetzen.
- **FR-015**: Das System MUSS frühere Ansprechpartner einer Firma zu Dokumentationszwecken erhalten, auch wenn ein neuer aktiver Ansprechpartner gesetzt wird.

### Key Entities

- **Firma**: Recherchierte Firma mit Eckdaten (Website, Ort, Mitarbeiterzahl, Quelle) und Qualifizierungsstatus; Trägerin des Pipeline-Status.
- **Vakanz**: Offene Stelle einer Firma aus der BfA-Recherche (Stellentitel, Anzeige online seit, Anzeigen-URL, Screenshot); eine Firma kann mehrere Vakanzen haben.
- **Ansprechpartner**: Person bei einer Firma (Name, Position, LinkedIn-URL, Kontaktdaten); genau einer je Firma ist zu jedem Zeitpunkt aktiv, frühere bleiben erhalten.
- **Pipeline-Status**: Aktuelle Stufe einer Firma in der festen Stufenfolge, mit Historie der Stufenwechsel samt Zeitpunkt.
- **Vernetzungsanfrage**: LinkedIn-Kontaktversuch mit Anfrage- und Annahmedatum.
- **Video-Event**: Verschicktes Loom-Video mit Beobachtung, Link, Versanddatum, Kanal, sowie Aufruf-Status und Wiedergabedauer.
- **Follow-up**: Nachfass-Kontaktversuch (Tag 4 / Tag 10) mit Datum und Antwortstatus.
- **Abschluss**: Ergebnis einer Sequenz (Termin/Absage/keine Reaktion) mit Wiedervorlage- und Löschdatum.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Eine neu recherchierte Firma kann inklusive Vakanz und Ansprechpartner in unter 3 Minuten erfasst werden.
- **SC-002**: Der aktuelle Pipeline-Status jeder aktiven Firma ist ohne Rückfrage beim Bearbeiter erkennbar (0 externe Nachfragen zum "wo stehen wir bei Firma X" nötig).
- **SC-003**: Für 100 % der Firmen im Status "Video raus" oder später lassen sich Versanddatum, Kanal und Aufruf-Status verlustfrei rekonstruieren.
- **SC-004**: Alle vier möglichen Kontaktversuche (Vernetzungsanfrage, Video, FU1, FU2) sind pro Firma einzeln zählbar, sodass die "4-Kontakte-Regel" automatisiert geprüft werden kann.
- **SC-005**: Bei Abschluss ohne Reaktion wird in 100 % der Fälle automatisch ein Löschdatum vorgeschlagen, ohne dass der Bearbeiter es manuell berechnen muss.

## Assumptions

- Der Pipeline-Status wird pro Firma geführt (nicht pro Ansprechpartner) — bei einem Wechsel des aktiven Ansprechpartners bleibt der Status erhalten.
- Eine Firma hat zu jedem Zeitpunkt genau eine laufende Outreach-Sequenz; ein zweiter Durchlauf (z. B. nach Wiedervorlage) beginnt wieder bei "Recherchiert".
- Mehrere Vakanzen derselben Firma teilen sich Pipeline-Status und Ansprechpartner; die auslösende Vakanz wird nicht gesondert markiert.
- KPI-Berechnungen (Annahmequote, View Rate, Terminquote) sind nicht Teil dieses Datenmodells, sondern werden aus den hier erfassten Rohdaten in der Web-App abgeleitet (siehe Spec "Web-App (CRM-Kern)" in `todo.md`).
- Löschfristen und Wiedervorlage werden vom System vorgeschlagen, aber vom Bearbeiter bestätigt/angepasst — keine automatische Hard-Löschung ohne Bestätigung.
