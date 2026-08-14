# CRM for HR

Dieses CRM soll people done right GbmH helfen, Kunden zu gewinnen.

Wir wollen mind folgende Stufen abbilden können:

- identifiziert
- angeschrieben
- angenommen
- video gesendet
- video gesehen
- geantwortet
- termin gemacht
- vertrag

Workflow den wir gerade umsetzen wollen skizziert

# Outbound-Workflow people.done.right

Kurzübersicht: Prozessschritte und die Daten, die je Schritt erfasst werden.

---

## 1. Recherche (Montag, ~90 Min)

Quelle: BA-Jobbörse. Filter: Region, 20–200 MA, Anzeige > 45 Tage.
Ziel: 20 Firmen.

**Daten:**
- Firma
- Website
- Ort
- Mitarbeiterzahl (geschätzt)
- Vakanz / Stellentitel
- Anzeige online seit (Datum)
- Anzeigen-URL
- Screenshot / PDF der Anzeige
- Quelle (BA, Karriereseite, …)

---

## 2. Ansprechpartner (Montag/Dienstag)

Über LinkedIn. Bei < 100 MA: Geschäftsführung. Ab 100 MA: HR-Leitung.

**Daten:**
- Name
- Position
- LinkedIn-URL
- E-Mail (falls vorhanden)
- Telefon (falls vorhanden)

---

## 3. Qualifizieren

Raus: eigenes Recruiting-Team, Konzern, bereits beauftragte Vermittler,
5+ parallele Vakanzen.
Prüfung nur Ja/Nein: bietet die Anzeige Angriffsfläche?

**Daten:**
- Qualifiziert (ja/nein)
- Ausschlussgrund

---

## 4. Vernetzungsanfrage (Dienstag/Mittwoch)

LinkedIn, mit Notiz, kein Pitch.

**Daten:**
- Datum Anfrage
- Status: angefragt
- Datum Annahme

---

## 5. Videoblock (Freitagvormittag, ~1 Std)

Nur für Angenommene der laufenden Woche. Loom, 90 Sek.
Analyse der Anzeige erst hier.

**Daten:**
- Beobachtung / Aufhänger (1 Punkt)
- Loom-Link
- Datum Versand
- Kanal (LinkedIn / E-Mail)

---

## 6. Follow-ups

Tag 4: neuer Inhalt. Tag 10: Abschluss mit Whitepaper.
Bei Antwort sofort raus aus der Sequenz.

**Daten:**
- Datum FU1
- Datum FU2
- Videoaufruf (ja/nein)
- Wiedergabedauer
- Antwort (ja/nein)
- Antwortdatum
- Termin vereinbart (ja/nein)

---

## 7. Abschluss

Kein Interesse → Wiedervorlage in 3 Monaten.

**Daten:**
- Ergebnis: Termin / Absage / keine Reaktion
- Wiedervorlage am
- Löschdatum (DSGVO)

---

## Pipeline-Stufen (Odoo CRM)

Recherchiert → Angefragt → Vernetzt → Video raus → Im Gespräch → Angebot

Stufe "Vernetzt" = Aufnahmeliste für den Freitagsblock.

---

## KPIs (Freitag, 20 Min)

| Kennzahl | Berechnung | Erwartung |
|---|---|---|
| Annahmequote | Annahmen ÷ Anfragen | 30–40 % |
| View Rate | Aufrufe ÷ Videos | 50–70 % |
| Antwortquote Video | Antworten ÷ Aufrufe | 20–30 % |
| Terminquote | Termine ÷ Antworten | ~50 % |
| Minuten pro Kontakt | gestoppt | < 25 Min |

Trichter bei 20 Kontakten: 20 → 7 Annahmen → 5 Views → 1–2 Antworten → ~1 Termin

Quoten erst ab 60–80 Kontakten interpretieren. Vorher nur zählen.

---

## Rahmen

- Kalt-Mail nur mit Einwilligung (§ 7 UWG) → Erstkontakt über LinkedIn
- Whitepaper-Formular um Einwilligungs-Checkbox ergänzen
- Info nach Art. 14 DSGVO beim Erstkontakt, Löschkonzept pflegen
- Nie zwei Kanäle parallel
- Nach 4 Kontakten Schluss


