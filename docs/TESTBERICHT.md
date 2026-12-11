# Testbericht

Version 6.4.0 · Umgebung: Linux (Container), Node.js v22.23.5, Google Chrome for Testing 158.0.8127.107 (Playwright-core 1.49.1 steuert das installierte Chrome), Python 3.13 (nur für einen Gegentest der ZIP-Lesefunktion).

**Wichtigste Einschränkung:** Es wurde **nicht** auf einem iPhone, in Safari oder mit WebKit getestet. Alle externen Dienste (Photon, Overpass, Wikipedia/Commons, Open-Meteo, frankfurter, OSM-Kacheln) sind in den Browser-Tests durch feste Antworten ersetzt; der Google-Proxy wurde nur gegen nachgebildete Google-Antworten geprüft. Es gab keine Live-Abfragen.

## Ergebnisse der letzten Läufe

| Prüfung | Befehl | Ergebnis |
|---|---|---|
| Statische Prüfung (Syntax, Imports, Precache-Liste, Versionsabgleich, Schlüsselmuster) | `npm run check` | ok: 47 JS-Dateien, 23 App-Module, 46 Precache-Einträge |
| Unit-Tests (Node) | `npm test` | **103 von 103 bestanden** (lib 19, db 13, backup 6, zip 5, worker 5, invoice 25, icons 5, imgprep 11, docparse 14), ca. 1 s |
| Browser-Tests (Chrome, 390 × 844, Europe/Berlin) | `npm run test:e2e` | **75 von 75 bestanden** (ca. 100 s). Vollständiger Lauf ohne Ausfall (6.4.0); der früher gemeldete einmalige Ausfall des Tests „Läuft offline …“ (Version 6.1.0) ist damit nicht erklärt, nur nicht erneut aufgetreten |
| Produktionsbuild | `npm run build` | ok: 47 Dateien, 9502 KB (davon pdf.js ca. 1,9 MB, Tesseract ca. 7 MB), Cache-Version `reiseplaner-b8c9bf3b69be` |
| Reproduzierbarkeit | `dist/` gelöscht und zweimal gebaut, Prüfsumme über alle Dateien | **identisch** (SHA-256 über alle Dateien beginnt mit `32509daae1164834`) |

## Was die Tests abdecken

**Unit-Tests** (`tests/unit/`)
- `lib`: Zeitrechnung (unabhängig von Sommerzeit), Erweiterung mehrtägiger Einträge, Überschneidungen, Timeline und freie Zeitfenster, Stationszuordnung, Gruppierung, Kosten und Summen je Währung, Erinnerungen, ICS-Erzeugung (Struktur, Escaping, Zeilenfaltung, Alarme), Backup-Fälligkeit Seit 6.4.0 außerdem: Buchungsgruppen (alle elf Arten genau einmal), `carryBooking` (Datum ↔ erstes Segment), `daysBetween`, `slimRow` (Unterkunft/Mietwagen als schlanke Zeilen).
- `db` (9): Fehlerursache (`errOf`: Fehler der Anfrage vor dem der Transaktion); Migrationen 1→2→3 über echte IndexedDB-Upgrades (fake-indexeddb), Umwandlung älterer Backups, atomares Ersetzen/Hinzufügen/Löschen Seit 6.4.0: Gleichklang von `BOOK_GROUPS` (lib) und `D.SEG`.
- `backup`: Packen/Entpacken, Verschlüsselung (richtiges/falsches Passwort), Prüfung und Ablehnung beschädigter oder zu neuer Dateien, Altformat
- `zip`: Rundlauf (Umlaute, leere Datei, Binärdaten, Kompression), Prüfsummenfehler, abgeschnittene Dateien, **Lesen eines mit Python (`zipfile`, Deflate) erzeugten ZIPs**
- `invoice` (24): Rechnungstext lesen (alle Beispiele erfunden): deutsche Hotelrechnung mit Briefkopf, Absenderzeile mit Zeitraum und „bezahlt“, englische Plattform-Bestätigung, Spaltenüberschriften mit Daten darunter, Datumsformate, Zeitraum über den Jahreswechsel, Zahlen (deutsch/englisch), Gesamtbetrag gegen Einzelposten, Steuer und Anzahlung, Buchungs- gegen Rechnungsnummer, Name und Adresse (Briefkopf, Fuß, Gast wird nicht verwechselt), unlesbarer Text, Zeilenbildung aus PDF-Textteilen, Adresse mit Leerzeile zwischen Straße und Ort (so liefert es die Texterkennung); Spaltenlayout eines Buchungsportals mit nachgebauten Wortpositionen (`colLines`: Anreise/Abreise mit Uhrzeit, verlesener Monat; Name neben Spaltenköpfen, Adresse über zwei Zeilen, Preis „Preis € 1.510“ statt Zimmerpreis oder Satz aus dem Kleingedruckten); Datumsangaben ohne Jahr mit Reisejahr und Jahreswechsel
- `imgprep` (11): reine Bildverarbeitung auf künstlichen Bildern: Graustufen und Verkleinern, Kontrast strecken, Hintergrundausgleich (Schatten), Schärfen, Otsu-Schwelle, Tintenmaske auch bei hellem Text auf dunklem Grund, Schräglage (Vorzeichen und Größe), Zeilenverhältnis (Seite liegt quer), Schärfemaß (scharf gegen verwischt), Textrahmen, Rahmenrechnung des Zuschneideblatts (Ziehen, Mindestgröße, Drehen)
- `docparse` (14): Art erraten (Unterkunft, Flug, Zug, Mietwagen, Ticket, sonstig; Stichwortgewichte, Gleichstand), Datumsformate mit und ohne Jahr, Flug (mehrere Flüge, IATA-Codes, Ankunft am Folgetag, doppelte Flüge), Zug (Zeilen „Bahnhof Datum ab/an“), Mietwagen (Abholung/Rückgabe), Ticket (Veranstaltung, Datum, Beginn, Ort), sonstiges Dokument (Art, Datum, Titel), Textkürzung für die Suche; alle Beispiele erfunden
- `icons` (5): jedes Icon ist ein gültiges, dekoratives SVG; unbekannter Name fällt auf das Etikett-Icon zurück; alle Zuordnungen verweisen auf vorhandene Icons; jede Buchungs- und Plan-Art hat ein Icon
- `worker`: Anfrageprüfung, Herkunftsprüfung (CORS), Fehlerfälle, Antwortumwandlung mit nachgebildeten Google-Antworten

**Browser-Tests** (`tests/e2e/`): 75 Tests in 6 Dateien
- `app.test.mjs` (22; neu 6.4.0: Plan-Plus öffnet das Formular, Ort dort suchen, ohne Ort speichern, Datum leer = Idee): Start und Service Worker, Reise anlegen mit Stationen, Ortssuche (nachgebildet) und Einplanen, Plan mit Überschneidung/Timeline, Buchung mit zwei Segmenten, Dokument am Segment, Aufgabe/Info/Notiz, Erinnerungen und ICS, Karte, Teilen (Vertrauliches nicht vorausgewählt, PDF), Backup erstellen, Wiederherstellen nach Löschen (inkl. Dokument-Bytes), „Hinzufügen“ ändert Vorhandenes nicht, verschlüsseltes Backup, beschädigte Dateien, Altformat, Offline-Betrieb, Ortssuche ohne Netz, Reise löschen ohne Reste, **Datenschutz** (nur dokumentierte Hosts; Markierungstexte aus Buchungen/Notizen/Infos erscheinen in keiner Anfrage), keine Konsolenfehler
- `features.test.mjs` (19; neu 6.4.0: Tagesblock der Planung, Kalender mit Punkten/Tageswahl, Unterkunft als schlanke Zeile): Reise bearbeiten, Einträge ohne Uhrzeit, mehrtägige Unterkunft, Gruppierung nach Station, Ort manuell/Link/Quelle/Favoriten, Wiederverwenden von Orten, Kalender mit Deep Link und Check-out, EUR-Anzeige an/aus, Dark Mode, Packlisten-Vorlagen, Aufgaben und Favoriten-Infos, Löschen mit Aufräumen, Speicherfehler-Meldung, Offline bearbeiten, **manipulierte Import-Daten ohne `javascript:`-Links/Markup**, **hängende Netzabfrage mit Zeitlimit**, Reise löschen, keine Konsolenfehler
- `invoice.test.mjs` (7, seit 6.3.0 mit dem Knopf „Dokument einlesen“): echte, mit Chromium aus HTML erzeugte PDFs (erfundene Daten). Einlesen **ohne Netz** (pdf.js kommt aus dem Cache), Prüfdialog vorbefüllt, Speichern von Ort/Buchung/Plan-Eintrag/Dokument, es werden nur Name und Adresse an einen Suchdienst gesendet (nie Preis, Nummer, Dateiname), dieselbe Rechnung noch einmal (Rückfrage, Ort wird wiederverwendet), englische Bestätigung (Plattform, THB, Uhrzeiten, „Zahlung vor Ort“), Scan ohne Text, defektes PDF, Datum außerhalb der Reise
- `ui.test.mjs` (13): Neue Buchung 6.4.0 (Plus öffnet das Formular, fünf Gruppen, Eingaben wandern mit, gespeicherte Art Bus/Restaurant, letzte Art vorbelegt, beim Bearbeiten nur Unterauswahl), Oberfläche 6.2.0, Preisfeld 6.3.2 (zeigt 1.510,00, liest deutsch/englisch, meldet Unlesbares, Karte und Bearbeiten zeigen den Betrag deutsch) und Dialoghöhe 6.3.1 (hohes Formular bei 390 × 520: Oberkante und Unterkante sichtbar, scrollt bis zum Speichern): Icons in Navigation und Reitern, Zähler an den Reitern (auch „Mehr“ = offene Aufgaben, leere Zähler unsichtbar), vier Kacheln in der Übersicht und ihre Ziele, Typ-Icons und Status-Schilder in der Buchungsliste, Reise-Menü (sechs Einträge, Archivieren/Reaktivieren, keine losen Aktionsknöpfe), Vorlagen-Menü der Packliste, Icon-Leiste und Schließen-Kreuz im Detailblatt, Icons im Auswahlblatt „Art der Buchung“, Zusammenfassungen unter „Mehr“; keine Konsolenfehler
- `dokument.test.mjs` (10; neu 6.3.2: „Safari-Modus“ – Blob-Speichern in IndexedDB schlägt fehl wie in Safari, Foto und PDF landen trotzdem als Bytes, das Detailblatt zeigt das Vorschaubild; gegen den alten Stand gegengeprüft: schlägt dort fehl; der Portal-Test liest ein erfundenes Bild im Spaltenlayout eines Buchungsportals über die ganze Kette: Name, Adresse, Daten mit Uhrzeit, Preis, Nummer; davon einer für 6.3.1: Datei nicht lesbar gibt einen Hinweis; ein erzwungener ConstraintError erscheint mit Namen und die Buchung wird nicht halb angelegt): Dokument einlesen (6.3.0), alle Dateien erfunden. Foto einer Unterkunfts-Rechnung **ohne Netz**: Zuschneideblatt (Rahmen ziehen, Drehen, „Automatisch“), Lesen mit Tesseract aus dem Cache, Prüfdialog, Speichern; Flug-PDF mit zwei Flügen (Art, Segmente, Plan-Einträge, Titel „A ⇄ B“); Scan-PDF (nur Bild) eines Mietwagens; quer liegendes Foto einer Eintrittskarte wird von selbst gedreht; sonstiges Dokument (Art und Datum geraten, Zuordnung, Suche im erkannten Text, Detailansicht); Art im Dialog ändern liest neu, Abbrechen speichert nichts; leeres Foto gibt einen Hinweis. Geprüft wird auch, dass kein Inhalt des Dokuments in einer ausgehenden Anfrage steht (alle fremden Hosts sind in den Tests gesperrt oder nachgebildet)
- `fresh-install.test.mjs` (4): leere Startseite, vollständige Wiederherstellung auf frischer Installation, Einzel-Reise-ZIP auf anderem „Gerät“, Abbrechen verändert nichts

Der Test „manipulierte Import-Daten“ wurde durch ein Gegenexperiment geprüft: Mit entferntem Schutz schlägt er fehl, mit Schutz besteht er.

## Während der Entwicklung gefundene und behobene Fehler (Auswahl)

- Dritter iPhone-Test (6.4.0, Rückmeldung mit Bildschirmfotos): Kalenderzahlen „verrückt“ → Ursache war die Klassen-Kollision `.ev` (Plan-Ereignis mit `display:flex` wirkte auf Kalenderzellen); Zellen sind jetzt eigene Knöpfe. Beim Prüfen der Buchungsmaske fiel auf, dass Datum/Uhrzeit mit Löschknopf rechts aus dem Blatt ragten (`1fr` ohne `minmax(0,…)`), und dass die Ansichtswahl der Planung „Nach Stationen“ überlappte (`.row>div:first-child` hat höhere Spezifität als `.plc .seg2`).

- Zweiter iPhone-Test (6.3.1): Die Fehlermeldung nannte jetzt die Ursache: „UnknownError – Error preparing Blob/File data to be stored in object store“. Safari lehnt Blobs in IndexedDB ab (bekannter WebKit-Fehler). 6.3.2 legt Dokumente als ArrayBuffer ab und baut das Blob beim Lesen wieder auf (`enBlob`/`deBlob` in `db.js`, gilt auch für Wiederherstellen und Zusammenführen von Backups). Hinweis: Der Test-Helfer `dbAll` hatte für jeden Datensatz einen Schlüssel `blob` angelegt (auch ohne Blob), daher musste er angepasst werden, bevor „kein Blob in der Datenbank“ prüfbar war.
- Dieselbe Buchungsbestätigung als anderes Bild (JPEG-Fassung, 6.3.1 → 6.3.2): Anreise wurde gelesen, Abreise fehlte, weil das Monatswort der Abreise stark verlesen war („JUuLr“, Sicherheit 0). Monate werden jetzt unscharf gelesen (ähnlichster Monatsname, gleicher Anfangsbuchstabe, höchstens zwei Fehler, eindeutig) und fehlende Monate aus der Gegenseite ergänzt (Abreise im selben oder nächsten Monat). Gegenprobe mit dem Bild in 1,5- und 2-facher Größe: Daten und Zeiten stimmen; bei 3-facher Größe fehlen die Uhrzeiten (die Texterkennung liefert sie dort nicht), bei 2-facher die Buchungsnummer. Bei halber Größe (ca. 450 px breit) ist das Bild zu klein zum Lesen.
- Preisfeld (6.3.2): zeigte „1510“ statt „1.510,00“, weil ein Zahlenfeld keine Tausenderpunkte anzeigen kann → Feldtyp `money` (Text mit Dezimaltastatur), `parseMoney`/`fmtNum` in `lib.js` mit Unit-Test; `L.money` zeigt jetzt überall zwei Nachkommastellen.
- Echte Buchungsbestätigung eines Portals (vom Nutzer gezeigt, nicht im Repository): Texterkennung war gut (Sicherheit 82), aber Spalten wurden quer zusammengelesen (Name mit „14 25 2 11“ in einer Zeile), Tag und Monat standen untereinander, das Jahr fehlte, und ein Satz aus dem Kleingedruckten („wie und wann Sie zahlen müssen“) galt als Gesamtbetrag → Wortpositionen statt Fließtext, `colLines`, Jahr der Reise, Sätze zählen nicht als Beschriftung. Danach stimmten Name, Adresse, Telefon, Nummer, Anreise/Abreise mit Uhrzeit und Preis; nachgebaut als erfundener Test
- Erster iPhone-Test (6.3.0): „Speichern fehlgeschlagen: Datenbankfehler“ ohne Ursache, weil bei Anfragefehlern `t.error` leer ist → `errOf` liest `ev.target.error`. Hohe Formulare rutschten oben aus dem Bild: `max-height:88vh` ist auf dem iPhone größer als der sichtbare Bereich, die automatischen Ränder wurden negativ (im Test mit Chromium nachgestellt: Oberkante −78 px) → Höhe jetzt relativ zum sichtbaren Bereich
- Texterkennung (6.3.0): `tesseract.js` 7.0.0 braucht den Kern ^7.0.0 (erst mit 6.1.2 geplant, daher Fehler beim Start); der ESM-Build hat nur einen Default-Export; `.wasm` wurde vom Dev-Server als `octet-stream` geliefert; Leerzeilen zwischen Straße und Ort der Texterkennung brachen die Adressfindung; ein Mietwagen-Beleg wurde wegen „Hbf“ als Zug geraten (Stichwortgewichte ergänzt); der Zuschneide-Rahmen ließ sich im Test in der abgerundeten Ecke des Blattes nicht greifen (Test zieht jetzt am Griff)
- Alte Backups (Schema 2): Textfeld `note` ging verloren → wird jetzt zu Notiz migriert (Unit-Test)
- Karte: Fehler `_leaflet_pos` nach Reiterwechsel → Größenneuberechnung nur noch bei verbundenem Container, ohne Animation
- Wetter: Absturz beim Seitenwechsel während des Ladens → Prüfung auf verbundenes Element
- Buchungen: EUR-Werte erschienen erst nach Besuch der Kostenseite → Kurse werden beim Öffnen geladen
- Netzabfragen hatten kein Zeitlimit → 12 s je Abfrage (`tfetch`), mit Test
- Links aus importierten Daten wurden nicht auf `http(s)` geprüft, Titelbild nicht escaped → behoben, mit Test
- Test-Stabilität: mehrere Wartebedingungen in den Browser-Tests ersetzt (auf `data-route`/`data-busy` statt feste Zeiten); danach in 20+ Läufen hintereinander keine Ausfälle, in den beiden letzten Läufen ebenfalls keine

## Nicht getestet

Siehe `EINSCHRAENKUNGEN.md`, Abschnitt A. Insbesondere: iPhone/Safari/iPad, echte externe Dienste, echte Google-Antworten, Last und große Datenmengen, Barrierefreiheit, Darstellung des PDFs in verschiedenen Betrachtern, Verhalten bei sehr kleinem freien Gerätespeicher (nur ein simulierter Schreibfehler ist getestet).

## Prüfung der ZIP-Datei (Auslieferung 6.0.0)

Dieser Abschnitt beschreibt die Prüfung der ZIP-Auslieferung von Version 6.0.0 und wurde für 6.1.0 nicht wiederholt: Seit 6.1.0 liegt der Stand im Git-Repository, geprüft wird mit `npm run verify` und `npm run test:e2e` (siehe Tabelle oben).

Datei: `reiseplaner-6.0.0.zip` (ca. 190 KB, 58 Dateien, Ordner `reiseplaner-6.0.0/`; ohne `node_modules`, `.git`, `dist`).

Vor der Übergabe wurde die ZIP in ein **neues, leeres Verzeichnis** entpackt und dort geprüft:

| Schritt | Ergebnis |
|---|---|
| `unzip -t` | keine Fehler |
| Durchsuchen aller Dateien (außer `vendor/`) nach Schlüsselmustern (`AIza…`, `sk-…`, private Schlüssel, GitHub-/Slack-Token) und nach persönlichen Angaben (Namen, E-Mail-Adressen, Telefonnummern) | keine Treffer; keine `.env`, `.dev.vars`, Logs, temporären Dateien |
| `npm ci` | 3 Pakete installiert, 0 Schwachstellen gemeldet (Lockfile verweist nur auf registry.npmjs.org) |
| `npm run check` | ok |
| `npm test` | 38 von 38 bestanden |
| `npm run build` | ok, 31 Dateien, gleiche Cache-Version und **gleiche Prüfsumme** wie der Build im Entwicklungsverzeichnis |
| `npm run test:e2e` | 43 von 43 bestanden |

Der Abschnitt „Prüfung der ZIP-Datei“ selbst kam erst nach diesem Lauf hinzu. Die endgültige ZIP unterscheidet sich vom geprüften Verzeichnis nur in dieser Datei (`docs/TESTBERICHT.md`); sie wurde danach erneut mit `unzip -t` geprüft und Datei für Datei mit dem geprüften Verzeichnis verglichen.
