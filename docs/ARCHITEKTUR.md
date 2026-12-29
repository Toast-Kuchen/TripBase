# Architektur

Stand: Version 6.7.0, Datenschema 3.

## Entscheidung: v5 ausbauen statt neu bauen

Der Auftrag nennt als Beispiel Vite und TypeScript. Der Auftraggeber hat sich ausdrücklich für den **Ausbau der vorhandenen Fassung (reiseplaner_5)** entschieden. Deshalb gilt:

- Vanilla-JavaScript mit ES-Modulen, **kein Framework, kein TypeScript, kein Bundler**.
- Die Dateien im Projektwurzelverzeichnis sind zugleich die ausgelieferten Dateien. Der „Build“ kopiert sie nach `dist/` und stempelt die Cache-Version (`scripts/build.mjs`).
- Drei Laufzeit-Abhängigkeiten, alle lokal eingebunden und ohne CDN: Leaflet 1.9.4 (`vendor/leaflet/`), seit 6.1.0 pdf.js 6.5.438 im Legacy-Build (`vendor/pdfjs/`, nur Hauptbibliothek und Worker) und seit 6.3.0 Tesseract.js 7.0.0 (`vendor/tesseract/`: Worker, Kern mit und ohne SIMD, deutsche Sprachdaten `4.0.0_best_int`, zusammen ca. 7 MB). pdf.js und Tesseract werden erst beim ersten Einlesen nachgeladen (dynamischer Import) und liegen im Precache, funktionieren also offline. Tesseract startet nur mit lokalen Pfaden (`workerPath`, `corePath`, `langPath`, `cacheMethod:'none'`); ohne diese Pfade würde es von einem CDN laden.
- Der frühere Einzeldatei-Code wurde in Module zerlegt, damit Fachlogik und Oberfläche getrennt testbar sind.

Folge: Es gibt keine Typprüfung. Die Absicherung liegt bei Unit-Tests für die Fachlogik, bei `npm run check` (Syntax, Imports, Precache-Liste) und bei den Browser-Tests.

## Schichten

```
┌──────────────────────────────────────────────────────────────┐
│ Oberfläche   app.js · tabs.js · plan.js · bookings.js ·      │
│              places.js · map.js · sheet.js · settings.js ·   │
│              share.js · reminders.js · extras.js · ui.js ·   │
│              icons.js                                        │
├──────────────────────────────────────────────────────────────┤
│ Fachlogik    lib.js   (rein, ohne DOM und ohne IndexedDB)    │
│              backup.js · zip.js (rein, nutzen nur Web-Crypto)│
├──────────────────────────────────────────────────────────────┤
│ Daten        db.js    (IndexedDB, Migrationen, Transaktionen)│
├──────────────────────────────────────────────────────────────┤
│ Hülle        index.html · manifest · sw.js · style.css       │
└──────────────────────────────────────────────────────────────┘
```

| Modul | Aufgabe |
|---|---|
| `lib.js` | Zeitrechnung auf Datum-/Uhrzeit-Zeichenketten, Erweiterung mehrtägiger Einträge, Überschneidungen, Timeline-Layout, freie Zeitfenster, Stationszuordnung, Kosten und Summen je Währung, Erinnerungen, ICS-Erzeugung, Backup-Fälligkeit |
| `db.js` | Stores, Migrationen 1→2→3, `upgradeData` (dieselbe Umwandlung für lokale Datenbank und importierte Backups), atomare Operationen `deleteTrip`, `replaceAll`, `mergeAll` |
| `zip.js` | ZIP schreiben/lesen ohne Bibliothek (CRC-32, Größenlimit beim Lesen; Deflate über `CompressionStream`, ohne diese API wird unkomprimiert geschrieben, und komprimierte Einträge lassen sich dann nicht lesen) |
| `backup.js` | Backup-Format, optionale Verschlüsselung, Prüfung (`checkBackup`), Einlesen älterer JSON-Backups |
| `app.js` | Router, Startseite, Kalender (Tageszellen als Knöpfe, Punkte, Tagesliste), Start (`boot`) |
| `tabs.js` | Reiseansicht mit allen Reitern |
| `plan.js`, `bookings.js` | Reiseplan (kompakt/Timeline) und Buchungen mit Segmenten; Buchungen erzeugen verknüpfte Plan-Einträge. `bookings.js` enthält auch den Ablauf „Dokument einlesen“ (Prüfdialoge je Art, Speichern) |
| `invoice.js` | Rein (kein DOM, kein IndexedDB, läuft in Node): setzt Textteile mit Position (PDF-Textebene oder Wortkästen der Texterkennung) zu Zeilen zusammen (`layoutText`, Spalten durch Tabulator getrennt), liest Spaltenblöcke „ANREISE/ABREISE mit Tag, Monat, Wochentag und Uhrzeit untereinander“ (`colLines`; `docText` = beides) und erkennt aus dem Rechnungstext Name, Adresse, Check-in/-out mit Uhrzeit, Gesamtbetrag mit Währung, Nummer, Zahlstatus, Telefon und Website der Unterkunft |
| `docparse.js` | Rein (läuft in Node): `classify` rät die Art (Unterkunft, Flug, Zug, Mietwagen, Ticket, sonstig) aus gewichteten Stichwörtern, `parseFlight`/`parseTrain`/`parseRental`/`parseTicket`/`parseOther` lesen die Felder, `parseDocument` wählt; Unterkünfte gehen an `parseInvoice`. Datumsangaben ohne Jahr nutzen das Jahr der Reise |
| `imgprep.js` | Rein (läuft in Node): Graustufen, Verkleinern, Kontrast strecken, Hintergrund ausgleichen, Schärfen, Otsu-Schwelle, Tintenmaske, Schräglage (Projektionsprofil), Zeilenverhältnis (quer erkannt), Schärfemaß, Textrahmen, Rahmenrechnung des Zuschneideblatts |
| `ocr.js`, `crop.js`, `readdoc.js` | Browserteil: `ocr.js` lädt Bilder (EXIF-Ausrichtung), rendert gedreht/zugeschnitten/begradigt und ruft Tesseract auf (ein Worker je Lesevorgang, am Ende beendet); `crop.js` ist das Zuschneideblatt; `readdoc.js` entscheidet je Datei: PDF mit Text → direkt, Scan-PDF → Seiten rendern und lesen (bis 4 Seiten), Foto → Zuschneiden → Lesen. Fortschritt mit „Abbrechen“ |
| `places.js`, `map.js` | Ortssuche (Ablauf `findPlaces`, Dialog mit Karte, Trefferkarten und Vorschau; Photon/Overpass, optional Google-Proxy), Fotos, Titelbilder; Leaflet-Karte |
| `placesearch.js` | Rein (läuft in Node): Suchbegriff zerlegen (`parseQuery`: Kategorie + Ort), Kategorien mit OSM-Tags (`CATS`), unscharfer Namensvergleich (`sim`), Overpass-Abfragen bauen, Treffer vereinheitlichen, zusammenführen, bewerten und in „Passt genau“/„Ähnlich“ gruppieren (`rank`) |
| `sheet.js` | Detailansicht, Bearbeiten, Löschen **mit Aufräumen** abhängiger Verweise, Dokumentanhänge |
| `settings.js` | Einstellungen, Backup erstellen/prüfen/wiederherstellen, Beispieldaten |
| `share.js` | Reise als PDF oder ZIP teilen; Auswahl der Inhalte |
| `reminders.js` | Fällige/anstehende Erinnerungen, Timer und Mitteilungen solange die App läuft |
| `extras.js` | Wetter (Open-Meteo), Wechselkurse, PDF-Erzeugung |
| `ui.js` | Formular-Dialog, Auswahl `pick`, Menü `menu`, Listenkarte `card`, Status-Schild `bdg`, Summenzeile `sum`, Meldungen (Toast, Fehlerleiste), Router-Aufruf |
| `icons.js` | Eigener Icon-Satz (Linien-Icons im 24er Raster als Inline-SVG, Farbe über `currentColor`), Zuordnung Buchungs-/Plan-/Orts-/Info-Art → Icon. Rein, ohne Abhängigkeit; unbekannte Namen zeigen ein Etikett-Icon |

## Navigation

Hash-Router (`location.hash`), damit Zurück-Taste und Deep Links auch im Home-Bildschirm-Modus funktionieren.

| Hash | Ansicht |
|---|---|
| `#/` | Startseite: Reisen, Sortierung, Backup-Hinweis, Erinnerungen |
| `#/trip/<id>/<tab>` | Reise mit Reiter `ov, items, places, map, bookings, docs, infos, more, stations, tasks, packing, notes, costs` |
| `#/trip/<id>/<tab>?open=kind:id` | Reiter und öffnet gleich den Datensatz (Kalender, Erinnerungen) |
| `#/plan` | Reiseplan der aktuellen oder zuletzt geöffneten Reise |
| `#/cal/<JJJJ-MM>` | Kalender |
| `#/settings` | Einstellungen |

Der Router serialisiert Aufrufe (läuft einer, wird danach genau einmal neu gerendert). `#app` trägt `data-busy` und `data-route`; die Browser-Tests warten darauf statt auf feste Zeiten.

## Datenfluss

1. **Start (`boot`)**: Fehlerbehandler für Schreibfehler setzen → Datenbank öffnen (bei Fehler klare Meldung statt leerer Seite) → Einstellungen laden → Service Worker registrieren → persistenten Speicher anfragen → Router.
2. **Lesen**: Ansichten lesen pro Reise über den Index `tripId` und rendern HTML-Zeichenketten (mit Escaping über `ui.js`).
3. **Schreiben**: Jede Änderung ist eine eigene IndexedDB-Transaktion. Mehrere Stores gemeinsam (Reise löschen, Backup ersetzen/hinzufügen) laufen in **einer** Transaktion: ganz oder gar nicht.
4. **Fehler beim Schreiben** (z. B. Speicher voll) werden vom Datenbank-Layer an einen Handler gemeldet, der eine sichtbare Fehlerleiste mit Hinweis auf ein Backup zeigt.
5. **Externe Daten** werden nur auf Anforderung geladen, mit Zeitlimit von 12 s je Abfrage (`tfetch` in `ui.js`); bei Fehler erscheint ein Hinweis, die App bleibt benutzbar. Ergebnisse, die offline gebraucht werden (Ortsdaten, Titelbilder, letzter Kurs, letzte Wettervorhersage), werden lokal abgelegt (`places`, `trips.img`, `settings` mit Schlüssel `rates` bzw. `wx:<tripId>`).

## Offline-Strategie

- **App-Hülle**: Der Service Worker legt beim Installieren alle Dateien der Liste `A` (`sw.js`) in den Cache (`caches.addAll`). Anfragen derselben Herkunft werden zuerst aus dem Cache beantwortet (Cache-First). Navigationsanfragen ohne Treffer fallen auf `index.html` zurück.
- **Version**: `V` wird beim Build/Dev-Start aus einem Hash über alle Dateien gesetzt. Eine geänderte Datei ergibt einen neuen Cache; alte Caches werden beim Aktivieren gelöscht. Nutzer bekommen eine neue Fassung beim nächsten Start (kein erzwungenes Neuladen während der Arbeit).
- **Externe Dienste** laufen **am Service Worker vorbei** direkt ins Netz (Karten, Suche, Wetter, Kurse). Es werden keine fremden Antworten im Cache Storage abgelegt. Dadurch gibt es auch keine Offline-Kartenkacheln.
- **Nutzerdaten** liegen in IndexedDB (Reisen, Dokumente als Bytes/ArrayBuffer – Safari speichert Blobs in IndexedDB nicht zuverlässig; `db.js` wandelt beim Schreiben und Lesen). Sie sind vollständig offline les- und schreibbar.
- **Persistenz**: `navigator.storage.persist()` wird angefragt. Ob iOS dies gewährt, lässt sich nicht erzwingen; deshalb Backup-Hinweis.
- `npm run check` stellt sicher, dass jede importierte Datei auch in der Precache-Liste steht. Fehlt eine, würde die App offline nicht starten.

## Zeit und Zeitzonen

Alle Zeiten sind **Ortszeiten am Reiseziel als Text** (`JJJJ-MM-TT`, `HH:MM`). Es gibt keine Umrechnung. Rechnungen (Dauer, Überschneidung, Reihenfolge) laufen über „Minuten seit Epoche, als wäre es UTC“ (`toMin`), damit Sommerzeit des Geräts keinen Einfluss hat. Ein Flug, der um 22:00 in Berlin startet und um 14:00 in Bangkok ankommt, wird mit diesen beiden Ortszeiten gespeichert; die tatsächliche Flugdauer wird **nicht** berechnet.
ICS-Dateien enthalten „schwebende“ Zeiten ohne `TZID`: Der Kalender zeigt dieselbe Uhrzeit, in der Zeitzone, in der das Gerät gerade steht.

## Sicherheit und Datenschutz

- Keine Konten, kein eigener Server, keine Telemetrie.
- Der einzige mögliche Schlüssel (Google) liegt als **Secret im Cloudflare-Worker** und nie im Client. `scripts/check.mjs` sucht im Quelltext nach Schlüsselmustern.
- Anfragen an externe Dienste enthalten nur Suchbegriff/Koordinate/Währungscode. Die Browser-Tests prüfen, dass nur die dokumentierten Hosts kontaktiert werden und dass ausgewählte Markierungstexte aus Buchungen, Notizen und Infos (Testdaten) in keiner Anfrage vorkommen. Das ist eine Stichprobe, kein Beweis für alle Eingaben.
- Ausgabe in HTML wird escaped. Weblinks (Website, weiterer Link, Bildquelle) werden nur ausgegeben, wenn sie mit `http://` oder `https://` beginnen (`httpUrl` in `ui.js`); das gilt auch für Daten aus importierten Backups. Ein Browser-Test prüft das mit manipulierten Daten.
- Inhalte in PDF/ZIP zum Teilen: Infos, Notizen und Aufgaben sind **standardmäßig abgewählt**.
- Verschlüsselung des Backups: AES-256-GCM, Schlüssel per PBKDF2-SHA-256 (250.000 Runden, zufälliges Salz), Header `RPBK`. Das ist **keine** ZIP-Verschlüsselung; die Datei lässt sich nur mit dieser App (oder eigenem Skript nach dem dokumentierten Aufbau) öffnen.

## Warum so

- **IndexedDB statt localStorage**: Dokumente als ArrayBuffer (`buf`, im Speicher als `blob`), Transaktionen, Indizes.
- **Eigene ZIP-Implementierung**: kleine Abhängigkeitsliste, bekannte Grenzen (kein ZIP64) und Tests.
- **Wall-Clock-Zeiten**: Eine Reiseplanung arbeitet mit Orts­zeiten; Zeitzonenlogik wäre Fehlerquelle ohne Nutzen für den MVP.
- **Karte ohne Offline-Kacheln**: Die Nutzungsbedingungen der OSM-Kachelserver verbieten Massen-Download; echte Offline-Karten gehören zu Version 2 (eigene Quelle nötig).

## Ablauf „Dokument einlesen“ (seit 6.3.0; Vorgänger „Rechnung einlesen“ seit 6.1.0)

1. Buchungen oder Dokumente → Knopf „Dokument einlesen“ (`data-inv`). Die Dateiauswahl startet direkt aus dem Tippen (Safari verlangt das). Erlaubt sind PDF und Bilder. Die gewählte Datei wird sofort mit `memFile` in den Arbeitsspeicher kopiert (Safari verliert sonst manchmal den Bezug zur Datei, und das Speichern in IndexedDB schlägt fehl); lässt sie sich nicht lesen, erscheint ein Hinweis.
2. `readDoc` (`readdoc.js`): Ein **PDF mit Textebene** (mindestens 20 Zeichen) wird mit pdf.js gelesen; `layoutText` (`invoice.js`) macht aus den Textteilen Zeilen. Ein **Scan-PDF** wird Seite für Seite (bis 4) zu einem Bild gerendert und per Texterkennung gelesen. Ein **Foto** läuft zuerst durch das Zuschneideblatt (`crop.js`: Rahmen ziehen, links/rechts drehen, „Automatisch“, „Ganzes Bild“) und danach durch `readImage` (`ocr.js`).
3. `readImage`: Bild aufbereiten (Graustufen, Kontrast, Hintergrund ausgleichen), Ausrichtung prüfen (liegt die Seite quer, werden 90° und 270° auf kleiner Auflösung verglichen, ebenso 180° bei zu wenig lesbaren Wörtern), Schräglage ab 0,4° begradigen, Tesseract (deutsche Sprachdaten, nur lokal) lesen lassen. Aus den Wortkästen (Position und Sicherheit je Wort) entsteht derselbe Zeilentext wie bei PDFs (`docText`): Spalten stehen mit Tabulator in einer Zeile, Wörter mit sehr geringer Sicherheit fallen aus dem Text, bleiben aber für die Spaltenblöcke erhalten. Ergebnis: Text, mittlere Sicherheit, Hinweise („kaum Text erkannt“, „unscharf“, „unsicher gelesen“).
4. `parseDocument` rät die **Art** und liest die Felder (bei Unterkünften mit dem Jahr der Reise für Angaben ohne Jahr wie „14 Juli“; liegt das Ende vor dem Anfang, gilt es als Jahreswechsel). Es ist eine **Heuristik**, keine KI und keine Garantie.
5. Der Prüfdialog gehört zur Art (Unterkunft, Flug/Zug mit Segmenten, Mietwagen, Eintrittskarte, sonstiges Dokument) und zeigt alle Felder vorbefüllt. Das Feld „Art des Dokuments“ wechselt die Art; dann wird der Text neu gelesen (`importDoc`). Rahmendaten ergänzt oder korrigiert der Nutzer hier. Liest sich nichts, bleiben die Felder leer, und die Datei wird trotzdem gespeichert.
6. Beim Speichern entstehen **in einer Transaktion** (`db.putAll`, `saveDoc`): bei Unterkünften der Ort (ein vorhandener Ort mit gleichem Namen oder gleicher Adresse wird wiederverwendet), die Buchung, die automatischen Plan-Einträge (`mkItems`) und das Dokument; sonstige Dokumente legen nur das Dokument an. Das Dokument trägt `kind` (Rechnung, Buchungsbestätigung, Ticket …), `date` und `text` (erkannter Text, wird im Reiter Dokumente durchsucht). Eine schon vorhandene Buchung (gleiche Nummer, oder gleicher Name bzw. gleiche erste Segmentnummer am gleichen Tag) führt zu einer Rückfrage.
7. Die Position eines neuen Ortes wird danach wie bei jedem Ort online nachgeholt (`backfill`). Dabei gehen nur Name und Adresse hinaus, nie Dokument, Preis oder Nummer.

## Oberfläche: Icons, Zähler, Kacheln, Menüs (seit 6.2.0)

- **Icons** kommen nur aus `icons.js` (`ic(name,größe)`, `typeIc(art)`, `badgeIc(art)`). Kein Icon-Font, keine Bibliothek, kein CDN; die Datei steht in der Precache-Liste. Emoji bleiben nur in Fließtext und Meldungen.
- **Reiter** (`TB`, `MORE` in `tabs.js`) tragen Icon und Zähler. `badges()` zählt nach jedem Zeichnen Orte, Buchungen, Dokumente, Infos und offene Aufgaben („Mehr“, farblich hervorgehoben); leere Zähler bleiben unsichtbar. Die Zähler lesen nur lokale Daten.
- **Übersicht**: vier Kacheln (Buchungen, Kosten, Aufgaben, Dokumente) mit Kurzfassung statt nur einer Zahl; jede Kachel öffnet den passenden Reiter. „Als Nächstes“ und „Noch offen“ zeigen Typ-Icons. Die Kosten-Kurzfassung (`costTxt`) rechnet wie die Kostenseite (EUR nur mit gespeicherten Kursen und eingeschalteter Umrechnung).
- **Listen** (`card` in `ui.js`): links Typ-Symbol oder Bild, rechts Status-Schild (`bdg`: `ok` grün, `wn` orange, `no` rot; Farben `--ok`, `--warn`, `--err`, in Hell und Dunkel). Unter jeder Überschrift steht eine Summenzeile (`sum`), die nur gefüllte Teile zeigt.
- **Menüs bündeln Aktionen**: das Reise-Menü (⋯ oben rechts, `#tmn`) ersetzt die sechs Knöpfe am Ende der Übersicht (Titelbild, Teilen/PDF, Kalender, Bearbeiten, Archivieren, Löschen); die Packliste hat ein Menü „Vorlagen“ (`#pm`). Beide nutzen `menu()` (Blatt in `#dlg2`, Einträge `data-m`). Das Detailblatt zeigt eine Icon-Leiste (`.acts`, Aktionen weiter über `data-a`) und ein Schließen-Kreuz.
- Die Navigation unten wird beim Start mit Icons versehen (`NAVI` in `app.js`); `index.html` bleibt unverändert.

## Ortssuche (seit 6.5.0)

- **Ablauf** (`findPlaces` in `places.js`): Der Suchbegriff wird zerlegt (`parseQuery`). Nennt er eine Kategorie („Freibad“, „Schwimmbad“, „Therme“ … deutsch und englisch) und einen Ort, wird der Ort über Photon bestimmt und Overpass nach allen benannten Orten der Kategorie im Umkreis (5 km) bzw. im Rahmen des Ortes gefragt. Ohne Kategorie wird ein angehängter Ort erkannt („Aquafun Schluchsee“) und der Name als Muster ohne Rücksicht auf Leerzeichen/Umlaute im Umkreis gesucht. Zusätzlich läuft immer die Photon-Volltextsuche (ohne Gebiet im Suchtext, nur als Gewichtung); fehlen gute Namenstreffer, kommt ein Namensmuster im Umkreis des Reiseziels dazu, und ohne Treffer werden Abwandlungen versucht (zusammengeschrieben, ohne letztes Wort).
- **Bereich** (Auswahl im Dialog): „Automatisch“ = Ort im Suchbegriff gilt, sonst ist das Reiseziel nur ein Hinweis (nichts wird ausgeschlossen, Nahes steht weiter oben); „Überall“ = kein Bezug; oder eine Station (starker Bezug).
- **Bewertung** (`rank`): Kategorie-Treffer (OSM-Tag), Namensähnlichkeit (`sim`) und Nähe ergeben eine Punktzahl; Gruppe „Passt genau“ (Kategorie und höchstens 3 km vom genannten Ort, oder Name passt) und „Ähnlich / in der Nähe“. Jeder Treffer trägt eine Begründung (`why`), z. B. „Schwimmbad · 750 m von Beispielsee“.
- **Dialog**: Karte mit nummerierten Pins (Leaflet, nur bei OSM-Treffern oder gesetztem „Google-Orte auf der Karte“), darunter Trefferkarten; Tippen öffnet die Vorschau (Karte, Webseite/Telefon/Zeiten aus OSM über `placeDetails`, Wikipedia-Foto und -Kurzbeschreibung über `wikiInfo`), erst „Diesen Ort übernehmen“ speichert (`savePlace`, das Foto wird jetzt lokal abgelegt). Google-Treffer (Proxy) erscheinen in derselben Liste ohne Gruppen.
- **Gesendet wird**: Suchbegriff und Ortsname (Photon), Position nur als Gewichtung, Kategorie-Tags + Umkreis/Rahmen bzw. Namensmuster (Overpass), die OSM-Kennung des angetippten Treffers (Overpass), Position/Titel (Wikipedia). Keine neuen Hosts.

## Kartensprache und Namen in lateinischer Schrift (seit 6.7.0)

- **Kacheln**: `tiles(Lf,m)` in `ui.js` ist die einzige Stelle, die einen Kachelserver nennt (`https://tile.openstreetmap.de/{z}/{x}/{y}.png`, Beschriftung deutsch bzw. lateinisch umschrieben, die Schrift vor Ort steht daneben). `map.js` und die beiden Karten der Ortssuche (`places.js`) benutzen sie. Der Service Worker cacht keine Kacheln (fremde Herkunft).
- **Namenswahl** (`placesearch.js`, rein): `nonLatin`, `pickName(tags)` → `{name,local,alt}`, `applyNames(hits,elemente)`; `fromOverpass` und `merge` führen den Namen vor Ort in `local`, andere Namen in `alt`; `rank` vergleicht den Suchbegriff mit allen. `qName` sucht auch in `name:de`, `name:en`, `int_name`, damit ein englischer Suchbegriff den Treffer findet.
- **Photon-Treffer** haben nur einen Namen. `latin()` (`places.js`) sammelt die Treffer mit nichtlateinischem Namen und fragt Overpass **einmal** nach deren Kennungen (`qIds`, höchstens 30). Scheitert die Abfrage, bleibt es beim Namen vor Ort. `placeDetails` tauscht außerdem Name und Adresse, wenn die Einzelabfrage Besseres liefert.
- **Gespeichert**: Ort.`local` (optional); Ortsblatt „Name vor Ort“, Vorschau „Vor Ort: …“.

## Mehrtägiges, Verbindungen, Packliste, Aufgaben (seit 6.6.0)

- **Mehrtägige Aktivitäten**: Das Buchungsformular zeigt „Ende am“ für alle Gruppen ohne Teilstrecken (Unterkunft, Mietwagen, Restaurant/Aktivität/Sonstiges; bei Restaurant wird das Ende beim Speichern gelöscht). Ein mehrtägiger Eintrag, der kein Verkehrsmittel ist, heißt *Rahmen-Eintrag* (`isFrame`): Überschneidungen werden nur zwischen Rahmen geprüft, der Kalender zeigt ihn an jedem Tag, der Plan nennt die Nächte. Plan-Zeilen je Tag (Start, „läuft“, Ende) und ICS kannten mehrtägige Einträge schon.
- **Verbindungen** (reine Funktionen in `lib.js`, nichts wird gespeichert): `stopovers` erkennt Anschlüsse zwischen aufeinanderfolgenden Teilstrecken einer Buchung (gleicher Ort, höchstens eine Nacht und 30 Stunden, nicht zurück zum Startort), `chains` bildet daraus Ketten, `connMap` ordnet die Plan-Einträge zu. Anzeige: Plan („Teil 1 von 2“, Hinweiszeile `.cnl` bei Ankunft und Anschluss), Buchungsliste (Zeitraum, „Zwischenstopp in … über Nacht“), Detailblatt (Verbindung, Zwischenstopp je Teilstrecke), PDF.
- **Packliste**: Kategorien als `<details>`, Zustand je Reise in localStorage; Teilen als Text oder PDF (`sharePacking`), außerdem als Abschnitt im Reise-PDF.
- **Aufgaben**: Das Fälligkeitsdatum ist nicht auf die Reise begrenzt; die Liste gruppiert vor/auf/nach der Reise.

## Buchung, Plan, Planung, Kalender (seit 6.4.0)

- **Neue Buchung ohne Vorab-Menü**: Das Plus öffnet das Formular. „Art“ ist das erste Feld und kennt fünf Gruppen (`BOOK_GROUPS` in `lib.js`); bei Bahn/Bus/Fähre/Transfer und bei Restaurant/Aktivität/Ticket/Sonstiges wählt eine zweite Auswahl die gespeicherte Art. Ein Wechsel der Gruppe öffnet das Formular neu und nimmt die Eingaben mit (`carryBooking`: Datum ↔ erstes Segment). Das Datenmodell bleibt unverändert (elf `type`-Werte, Schema 3).
- **Neuer Plan-Eintrag**: Das Plus öffnet `itemForm` direkt. Ein Ort wird nur gespeichert, wenn man ihn über die Auswahl sucht oder anlegt; Datum leer = Idee.
- **Planung**: Tagesblock statt gleich großer Karten. Mehrtägige Unterkünfte und Mietwagen erscheinen an jedem Tag als schlanke Zeile (`L.slimRow`: „Check-in 14:00 · 4 Nächte“, „Nacht 2 von 4“, „Check-out 11:00“), die eigentlichen Einträge stehen in einer Karte mit Zeitspalte. Oben fassen Kurzchips (Tage geplant, Überschneidungen, Ideen) zusammen.
- **Kalender**: Start und Ende der Reise kräftig, übrige Reisetage hell, Punkt an Tagen mit Terminen (Unterkunft zählt nicht), Tippen auf einen Tag zeigt nur dessen Termine, ohne Auswahl die Monatsliste nach Tagen gruppiert. Vor/Zurück sind Icon-Knöpfe.
