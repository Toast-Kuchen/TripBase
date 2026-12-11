# Architektur

Stand: Version 6.2.0, Datenschema 3.

## Entscheidung: v5 ausbauen statt neu bauen

Der Auftrag nennt als Beispiel Vite und TypeScript. Der Auftraggeber hat sich ausdrücklich für den **Ausbau der vorhandenen Fassung (reiseplaner_5)** entschieden. Deshalb gilt:

- Vanilla-JavaScript mit ES-Modulen, **kein Framework, kein TypeScript, kein Bundler**.
- Die Dateien im Projektwurzelverzeichnis sind zugleich die ausgelieferten Dateien. Der „Build“ kopiert sie nach `dist/` und stempelt die Cache-Version (`scripts/build.mjs`).
- Zwei Laufzeit-Abhängigkeiten, beide lokal eingebunden und ohne CDN: Leaflet 1.9.4 (`vendor/leaflet/`) und seit 6.1.0 pdf.js 6.5.438 im Legacy-Build (`vendor/pdfjs/`, nur Hauptbibliothek und Worker). pdf.js wird erst beim ersten Einlesen einer Rechnung nachgeladen (dynamischer Import) und liegt im Precache, funktioniert also offline.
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
| `app.js` | Router, Startseite, Kalender, Start (`boot`) |
| `tabs.js` | Reiseansicht mit allen Reitern |
| `plan.js`, `bookings.js` | Reiseplan (kompakt/Timeline) und Buchungen mit Segmenten; Buchungen erzeugen verknüpfte Plan-Einträge. `bookings.js` enthält auch den Ablauf „Rechnung einlesen“ |
| `invoice.js` | Rein (kein DOM, kein IndexedDB, läuft in Node): setzt PDF-Textteile zu Zeilen zusammen und erkennt aus dem Rechnungstext Name, Adresse, Check-in/-out mit Uhrzeit, Gesamtbetrag mit Währung, Nummer, Zahlstatus, Telefon und Website der Unterkunft |
| `places.js`, `map.js` | Ortssuche (Photon/Overpass, optional Google-Proxy), Fotos, Titelbilder; Leaflet-Karte |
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
- **Nutzerdaten** liegen in IndexedDB (Reisen, Dokumente als Blob). Sie sind vollständig offline les- und schreibbar.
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

- **IndexedDB statt localStorage**: Dokumente als Blob, Transaktionen, Indizes.
- **Eigene ZIP-Implementierung**: kleine Abhängigkeitsliste, bekannte Grenzen (kein ZIP64) und Tests.
- **Wall-Clock-Zeiten**: Eine Reiseplanung arbeitet mit Orts­zeiten; Zeitzonenlogik wäre Fehlerquelle ohne Nutzen für den MVP.
- **Karte ohne Offline-Kacheln**: Die Nutzungsbedingungen der OSM-Kachelserver verbieten Massen-Download; echte Offline-Karten gehören zu Version 2 (eigene Quelle nötig).

## Ablauf „Rechnung einer Unterkunft einlesen“ (seit 6.1.0)

1. Buchungen → Knopf „Rechnung einlesen (PDF)“. Die Dateiauswahl startet direkt aus dem Tippen (Safari verlangt das).
2. `pdfText` (`bookings.js`) lädt pdf.js lokal, liest die ersten sechs Seiten und liefert Textteile mit Position. `layoutText` (`invoice.js`) macht daraus Zeilen, Spalten werden durch Tabulator getrennt.
3. `parseInvoice` erkennt die Felder. Es ist eine **Heuristik** für typische deutsche und englische Rechnungen und Bestätigungen, keine KI und keine Garantie.
4. Der Prüfdialog zeigt alle Felder vorbefüllt und nennt, was nicht erkannt wurde. Rahmendaten (Check-in/-out, Name, Preis …) werden hier vom Nutzer ergänzt oder korrigiert. Liest sich das PDF nicht (Scan, defekte Datei), bleiben die Felder leer, und das PDF wird trotzdem gespeichert.
5. Beim Speichern entstehen **in einer Transaktion** (`db.putAll`): der Ort (Art „Unterkunft“; ein vorhandener Ort mit gleichem Namen oder gleicher Adresse wird wiederverwendet), die Buchung (Art „Unterkunft“, mit `placeId`), die automatischen Plan-Einträge (`mkItems`) und das Dokument. Eine schon vorhandene Buchung (gleiche Nummer oder gleicher Name am gleichen Check-in) führt zu einer Rückfrage.
6. Die Position des Ortes wird danach wie bei jedem Ort online nachgeholt (`backfill`). Dabei gehen nur Name und Adresse hinaus, nie Rechnung, Preis oder Nummer.

## Oberfläche: Icons, Zähler, Kacheln, Menüs (seit 6.2.0)

- **Icons** kommen nur aus `icons.js` (`ic(name,größe)`, `typeIc(art)`, `badgeIc(art)`). Kein Icon-Font, keine Bibliothek, kein CDN; die Datei steht in der Precache-Liste. Emoji bleiben nur in Fließtext und Meldungen.
- **Reiter** (`TB`, `MORE` in `tabs.js`) tragen Icon und Zähler. `badges()` zählt nach jedem Zeichnen Orte, Buchungen, Dokumente, Infos und offene Aufgaben („Mehr“, farblich hervorgehoben); leere Zähler bleiben unsichtbar. Die Zähler lesen nur lokale Daten.
- **Übersicht**: vier Kacheln (Buchungen, Kosten, Aufgaben, Dokumente) mit Kurzfassung statt nur einer Zahl; jede Kachel öffnet den passenden Reiter. „Als Nächstes“ und „Noch offen“ zeigen Typ-Icons. Die Kosten-Kurzfassung (`costTxt`) rechnet wie die Kostenseite (EUR nur mit gespeicherten Kursen und eingeschalteter Umrechnung).
- **Listen** (`card` in `ui.js`): links Typ-Symbol oder Bild, rechts Status-Schild (`bdg`: `ok` grün, `wn` orange, `no` rot; Farben `--ok`, `--warn`, `--err`, in Hell und Dunkel). Unter jeder Überschrift steht eine Summenzeile (`sum`), die nur gefüllte Teile zeigt.
- **Menüs bündeln Aktionen**: das Reise-Menü (⋯ oben rechts, `#tmn`) ersetzt die sechs Knöpfe am Ende der Übersicht (Titelbild, Teilen/PDF, Kalender, Bearbeiten, Archivieren, Löschen); die Packliste hat ein Menü „Vorlagen“ (`#pm`). Beide nutzen `menu()` (Blatt in `#dlg2`, Einträge `data-m`). Das Detailblatt zeigt eine Icon-Leiste (`.acts`, Aktionen weiter über `data-a`) und ein Schließen-Kreuz.
- Die Navigation unten wird beim Start mit Icons versehen (`NAVI` in `app.js`); `index.html` bleibt unverändert.
