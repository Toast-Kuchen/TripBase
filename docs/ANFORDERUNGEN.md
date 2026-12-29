# Abdeckung der Anforderungen (Entwicklungsauftrag „Persönliche Reiseplanungs-App“)

Legende: **ja, getestet** = umgesetzt und durch automatische Tests (Unit oder Browser/Chrome) abgedeckt · **ja, teils getestet** = umgesetzt, nur Teile automatisch geprüft · **ja, ungetestet** = umgesetzt, aber ohne gesonderten Test · **teilweise** · **nein**.
Alle Browser-Tests laufen in Chrome mit nachgebildeten externen Diensten; **nichts davon wurde auf einem iPhone geprüft** (siehe `EINSCHRAENKUNGEN.md`, Abschnitt A).

## MVP-Funktionen (Abschnitt 4)

| § | Anforderung | Status | Umsetzung / Test |
|---|---|---|---|
| 4.1 | Dashboard mit Reisekarten, bevorstehend/vergangen, Countdown, Sortierung, Reise anlegen (Pflichtfelder Name, Start, Ende, Ziel; optional Beschreibung, Cover) | ja, teils getestet | `app.js`, `tabs.js`. Test: Reise anlegen/bearbeiten/löschen. Countdown und Sortierung nicht gesondert getestet |
| 4.2 | Reiseübersicht: nächstes Ereignis, Wetter, offene Aufgaben, Buchungsstatus, wichtige Infos, Tagesvorschau mit freien Zeitfenstern | ja, teils getestet | `tabs.js` (`ovTab`). Tests: Übersicht mit Beispieldaten, Favoriten-Infos, Wetter (nachgebildet) |
| 4.3 | Stationen: Name, Zeitraum, Beschreibung, Ort/Adresse, **Bild** | **teilweise** | Alles außer **Stationsbild** umgesetzt. Test: Reise mit Stationen anlegen |
| 4.4 | Reiseplan chronologisch, nach Tagen und optional Stationen, kompakt/Timeline, Einträge ohne Uhrzeit, mehrtägige Einträge, Ideen ohne Datum später einplanen, Verknüpfung Buchung/Aktivität, Überschneidungen, freie Zeitfenster, keine Reisezeitberechnung | ja, getestet | `plan.js`, `lib.js`. Unit-Tests der Zeitlogik; Browser-Tests: Überschneidung, Timeline, Idee einplanen, mehrtägige Unterkunft, Gruppierung nach Station |
| 4.5 | Buchungen mit Segmenten, alle geforderten Arten, optionale Felder, Preis/Währung, Zahlungsstatus, Notizen, Dokumente, Integration in den Plan | ja, getestet | `bookings.js`. Test: Buchung mit zwei Segmenten erzeugt Plan-Einträge; Dokument am Segment; Löschen mit Aufräumen |
| 4.6 | Ortssuche online, Auswahl, manuell anlegen, Mehrfachverwendung, Ortsdaten, Google als bevorzugte Quelle über sicheren Proxy, Provider-Vorgaben | ja, teils getestet | `places.js`, `worker.js`. Test: Suche (nachgebildet), manuell anlegen, offline, Wiederverwendung. **Google nur mit Unit-Tests und nachgebildeten Antworten; nie live.** Ohne Proxy: OSM-Quellen (kaum Fotos, siehe Einschränkungen) |
| 4.7 | Ideen und Favoriten (Arten, Notizen, Link, Quelle, später einplanen) | ja, getestet | `tabs.js`, `sheet.js`. Test: Ort manuell mit Link/Quelle, Favoritenfilter, als Aktivität einplanen |
| 4.8 | Karte: Pins für Stationen und Orte, Verbindung der Stationen, Pin öffnet Details, offline abrufbare Adressen | ja, teils getestet | `map.js`. Test: Karte zeigt Orte und Stationen (Kacheln nachgebildet); offline bleiben Listen nutzbar. Kartenhintergrund nur online |
| 4.9 | Dokumente: PDF/Bild lokal anhängen, mehrere pro Buchung/Segment, Zuordnung, offline, eigener Bereich | ja, getestet | `sheet.js`, `db.js` (Bytes, seit 6.3.2). Test: Dokument an Segment hängen, offline öffnen; Backup mit Dokument-Bytes |
| 4.10 | Wichtige Informationen: schnell erreichbar, offline, bearbeitbar, suchbar, Favorit | ja, teils getestet | `tabs.js` (Suche `#isq`). Test: Info anlegen, Favorit in der Übersicht. Suche nicht gesondert getestet |
| 4.11 | Kosten pro Buchung, Originalbetrag/-währung, bezahlt/offen, Gesamt, Aufschlüsselung | ja, getestet | `tabs.js` (`costs`), `lib.js` (`sumByCurrency`). Unit- und Browser-Test (EUR-Anzeige) |
| 4.12 | Währungen: Original bleibt, ca.-EUR, abschaltbar, Kurs online, offline letzter Kurs mit Datum, EUR-Summe | ja, getestet | `extras.js`, `lib.js`. Test: EUR-Anzeige an/aus, Original bleibt. Kurse nachgebildet |
| 4.13 | Wetter pro Station, Temperatur/Niederschlag/Wetterlage, Stand, offline letzter Stand, einfache Hinweise | ja, teils getestet | `extras.js`. Test: Anzeige, Zeitlimit bei hängender Abfrage. Hinweis nur Regel „Regen ≥ 70 % bei Aktivität“. Live-Daten nicht geprüft |
| 4.14 | Globaler Kalender, Monats-/Agenda-Ansicht, Ereignis öffnet Datensatz, ICS-Export | ja, getestet | `app.js` (`cal`), `lib.js` (`buildIcs`). Tests: Kalender zeigt Reisezeitraum/Einträge, Deep Link, ICS mit Alarmen |
| 4.15 | Aufgaben je Reise: Titel, Beschreibung, Fälligkeit, Status, Erinnerung, Verknüpfung | ja, getestet | `sheet.js`. Test: Aufgabe anlegen/abhaken, erscheint im Plan |
| 4.16 | Packlisten mit Kategorien, Abhaken, Vorlagen, Anwenden als unabhängige Kopie | ja, getestet | `tabs.js`. Test: Vorlage anwenden, Vorlage bleibt unverändert |
| 4.17 | Erinnerungen für Abreise, Check-in/-out, Reservierungen, Aktivitäten, Aufgaben; Vorlauf pro Eintrag; iOS-Grenzen dokumentiert | ja, teils getestet | `reminders.js`, `lib.js`. Test: Hinweis in der App, ICS-Alarme. **Keine garantierten Hintergrund-Mitteilungen auf iOS** (dokumentiert) |
| 4.18 | Titelbild-Vorschläge online, Auswahl lokal speichern, offline Fallback, eigenes Bild, in Backup/Export | ja, teils getestet | `places.js` (`coverPicker`). Test: Titelbild im Backup/ZIP. Vorschläge nachgebildet; Qualität der echten Treffer nicht beurteilbar |
| 4.19 | Autosave, vollständiges Backup (ZIP + JSON + Dateien), optional Passwort, Vorschau/Bestätigung, Backup-Datum, Hinweis, Fehler sichtbar | ja, getestet | `backup.js`, `settings.js`, `db.js`. Unit- und Browser-Tests: Backup/Restore auf frischer Installation, Verschlüsselung, falsches Passwort, beschädigte Dateien, Altformat, Speicherfehler-Meldung |

## Navigation, Design, Architektur (Abschnitte 5–7)

| § | Anforderung | Status | Anmerkung |
|---|---|---|---|
| 5 | Hauptnavigation und Navigation in der Reise | ja, getestet | Hash-Router; durch alle Browser-Tests genutzt |
| 6 | Design: mobil, hell/dunkel, große Bedienelemente, Bildwirkung | ja, teils getestet | Dark Mode getestet. Layout nur im Chrome-Viewport 390 × 844 per Screenshot geprüft, **nicht** auf iPhone/iPad; „Bildwirkung“ ist Geschmackssache und hängt von den gewählten Fotos ab |
| 7 | Datenmodell/Architektur, Migrationen | ja, getestet | `DATENMODELL.md`, `ARCHITEKTUR.md`; Migrationstests |

## Export und Teilen (Abschnitt 10)

| § | Anforderung | Status | Anmerkung |
|---|---|---|---|
| 10.1 | Reise teilen (PDF), Vertrauliches nicht vorausgewählt | ja, getestet | Test: Vertrauliches nicht vorausgewählt, PDF wird erzeugt (das Aussehen in einem PDF-Betrachter wurde nicht geprüft) |
| 10.2 | App-Importformat für einzelne Reise | ja, getestet | Test: Einzel-Reise-ZIP lässt sich importieren |
| 10.3 | Vollständiges Backup | ja, getestet | siehe 4.19 |

## Erweiterungen nach dem Auftrag (ab 6.1.0)

| § | Anforderung | Status | Anmerkung |
|---|---|---|---|
| E1 | Rechnung/Bestätigung einer Unterkunft (PDF mit Text) einlesen und als Ort, Buchung, Plan-Einträge und Dokument ablegen (Erweiterung 6.1.0, Wunsch des Nutzers) | ja, getestet, mit Einschränkungen | `invoice.js`, `bookings.js`. Unit-Tests mit erfundenen Rechnungen; Browser-Tests mit echten, in Chromium erzeugten PDFs (offline, Duplikat, Scan, defektes PDF, Datum außerhalb der Reise, Datenschutz der gesendeten Anfragen). Seit 6.3.0 auch Fotos und Scans, siehe E3 |
| E2 | Oberfläche übersichtlicher: Icons, Zähler an den Reitern, Übersicht mit Kacheln, Status-Schilder, gebündelte Menüs (Erweiterung 6.2.0, Wunsch des Nutzers; weitere Stufen geplant: weniger Reiter, Optik-Feinschliff, gegliederte Einstellungen) | ja, getestet (Struktur), Optik nur von Hand angesehen | `icons.js`, `ui.js`, `tabs.js`, `bookings.js`, `plan.js`, `sheet.js`, `style.css`. Browser-Tests `ui.test.mjs`, Unit-Tests `icons.test.mjs`. Kein Test auf iPhone-Safari |
| E3 | „Dokument einlesen“ (Erweiterung 6.3.0, Wunsch des Nutzers): Foto, Scan oder PDF; Buchungsbestätigung Flug/Zug/Mietwagen, Unterkunfts-Rechnung, Eintrittskarte, sonstige Dokumente (nur ablegen, Art und Datum raten, Text durchsuchbar); Bildaufbereitung automatisch plus Zuschneiden und Drehen; Texterkennung nur auf dem Gerät, Dateien mit der App im Precache; ein Knopf | ja, getestet (erfundene Dokumente, Chromium), mit Einschränkungen | `readdoc.js`, `ocr.js`, `crop.js`, `imgprep.js`, `docparse.js`, `bookings.js`, `tabs.js`, `sheet.js`, `vendor/tesseract/`. Unit-Tests `imgprep`, `docparse`, `invoice`; Browser-Tests `dokument.test.mjs` (Foto offline mit Zuschneideblatt, Flug-PDF, Scan-PDF, quer liegendes Foto, sonstiges Dokument mit Suche, Art ändern, leeres Foto). Kein Test auf iPhone-Safari, keine echten Dokumente, siehe `EINSCHRAENKUNGEN.md` |

## Nicht umgesetzt (Abschnitte 8 und 9)

Version 2 und spätere Ausbaustufen sind nicht Teil des MVP und **nicht implementiert**: Import von Buchungsbestätigungen per E-Mail, Handschrift- und Cloud-Texterkennung (PDF mit Text seit 6.1.0, Fotos und Scans auf dem Gerät seit 6.3.0, siehe E1 und E3), Offline-Karten und Routing, erweiterte Planung, Budget, erweiterte Datenübernahme.

## Abnahmekriterien (Abschnitt 11)

| # | Kriterium | Status | Beleg |
|---|---|---|---|
| 1 | Reise anlegen, bearbeiten, löschen | erfüllt | Browser-Tests |
| 2 | mehrere Stationen | erfüllt, ohne Stationsbild | Browser-Test |
| 3 | Plan chronologisch und nach Tagen | erfüllt | Unit- und Browser-Tests |
| 4 | Einträge ohne Uhrzeit sichtbar | erfüllt | Browser-Test |
| 5 | Buchungen mit mehreren Segmenten, im Plan (seit 6.6.0 auch als Verbindung mit Zwischenstopp, z. B. über Nacht) | erfüllt | Unit- und Browser-Tests |
| 6 | Orte online suchen (seit 6.5.0 mit Karte, Kategorie + Umkreis, unscharfem Namen, Vorschau), auswählen, manuell anlegen | erfüllt mit nachgebildeter Suche | Browser-Tests; keine Live-Abfrage |
| 7 | gespeicherte Orte offline abrufbar | erfüllt | Browser-Test (offline) |
| 8 | Karte mit Orten/Stationen, wenn online | erfüllt mit nachgebildeten Kacheln | Browser-Test |
| 9 | PDF/Bilder anhängen, offline öffnen | erfüllt | Browser-Test |
| 10 | Infos offline schnell zugänglich | erfüllt | Browser-Tests |
| 11 | Kosten und Originalwährungen | erfüllt | Unit- und Browser-Tests |
| 12 | Kalender navigiert zum Datensatz | erfüllt | Browser-Test |
| 13 | Aufgaben (auch vor Reisebeginn) und Packlisten (einklappbar, als Ganzes teilbar, seit 6.6.0) | erfüllt | Unit- und Browser-Tests |
| 14 | Daten offline anzeigen und bearbeiten | erfüllt | Browser-Test (offline bearbeiten) |
| 15 | Backup erstellen, auf frischer Installation wiederherstellen | erfüllt (Chrome) | Browser-Tests `fresh-install` |
| 16 | auf iPhone-Safari installiert und genutzt | **offen, nicht geprüft** | siehe README-Checkliste |
| 17 | keine Schlüssel/persönlichen Daten in öffentlichen Dateien | erfüllt (geprüft) | `npm run check` (Schlüsselmuster) und Durchsicht des Pakets; Beispieldaten entstehen erst auf Knopfdruck in der App |
| 18 | Einschränkungen dokumentiert | erfüllt | `EINSCHRAENKUNGEN.md`, README |
| 19 | Produktionsbuild reproduzierbar | erfüllt | zweifacher Build, gleiche Prüfsumme (siehe Testbericht) |
| 20 | ZIP bereitgestellt | siehe Übergabe | wird nach dem Packen mit Entpack-, Installations-, Test- und Build-Lauf geprüft (siehe Testbericht) |
