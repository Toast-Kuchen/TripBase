# Testbericht

Version 6.0.0 · Umgebung: Linux (Container), Node.js v22.23.5, Google Chrome for Testing 158.0.8127.88 (Playwright-core 1.49.1 steuert das installierte Chrome), Python 3.13 (nur für einen Gegentest der ZIP-Lesefunktion).

**Wichtigste Einschränkung:** Es wurde **nicht** auf einem iPhone, in Safari oder mit WebKit getestet. Alle externen Dienste (Photon, Overpass, Wikipedia/Commons, Open-Meteo, frankfurter, OSM-Kacheln) sind in den Browser-Tests durch feste Antworten ersetzt; der Google-Proxy wurde nur gegen nachgebildete Google-Antworten geprüft. Es gab keine Live-Abfragen.

## Ergebnisse der letzten Läufe

| Prüfung | Befehl | Ergebnis |
|---|---|---|
| Statische Prüfung (Syntax, Imports, Precache-Liste, Versionsabgleich, Schlüsselmuster) | `npm run check` | ok: 33 JS-Dateien, 16 App-Module, 30 Precache-Einträge |
| Unit-Tests (Node) | `npm test` | **38 von 38 bestanden** (lib 14, db 8, backup 6, zip 5, worker 5), ca. 0,5 s |
| Browser-Tests (Chrome, 390 × 844, Europe/Berlin) | `npm run test:e2e` | **43 von 43 bestanden**, zweimal hintereinander (je ca. 48 s), 0 übersprungen |
| Produktionsbuild | `npm run build` | ok: 31 Dateien, 321 KB, Cache-Version `reiseplaner-4fe73469c76c` |
| Reproduzierbarkeit | `dist/` gelöscht und zweimal gebaut, Prüfsumme über alle Dateien | **identisch** (SHA-256 `9d74f4c5…7637`) |

## Was die Tests abdecken

**Unit-Tests** (`tests/unit/`)
- `lib`: Zeitrechnung (unabhängig von Sommerzeit), Erweiterung mehrtägiger Einträge, Überschneidungen, Timeline und freie Zeitfenster, Stationszuordnung, Gruppierung, Kosten und Summen je Währung, Erinnerungen, ICS-Erzeugung (Struktur, Escaping, Zeilenfaltung, Alarme), Backup-Fälligkeit
- `db`: Migrationen 1→2→3 über echte IndexedDB-Upgrades (fake-indexeddb), Umwandlung älterer Backups, atomares Ersetzen/Hinzufügen/Löschen
- `backup`: Packen/Entpacken, Verschlüsselung (richtiges/falsches Passwort), Prüfung und Ablehnung beschädigter oder zu neuer Dateien, Altformat
- `zip`: Rundlauf (Umlaute, leere Datei, Binärdaten, Kompression), Prüfsummenfehler, abgeschnittene Dateien, **Lesen eines mit Python (`zipfile`, Deflate) erzeugten ZIPs**
- `worker`: Anfrageprüfung, Herkunftsprüfung (CORS), Fehlerfälle, Antwortumwandlung mit nachgebildeten Google-Antworten

**Browser-Tests** (`tests/e2e/`): 43 Tests in 3 Dateien
- `app.test.mjs` (21): Start und Service Worker, Reise anlegen mit Stationen, Ortssuche (nachgebildet) und Einplanen, Plan mit Überschneidung/Timeline, Buchung mit zwei Segmenten, Dokument am Segment, Aufgabe/Info/Notiz, Erinnerungen und ICS, Karte, Teilen (Vertrauliches nicht vorausgewählt, PDF), Backup erstellen, Wiederherstellen nach Löschen (inkl. Dokument-Bytes), „Hinzufügen“ ändert Vorhandenes nicht, verschlüsseltes Backup, beschädigte Dateien, Altformat, Offline-Betrieb, Ortssuche ohne Netz, Reise löschen ohne Reste, **Datenschutz** (nur dokumentierte Hosts; Markierungstexte aus Buchungen/Notizen/Infos erscheinen in keiner Anfrage), keine Konsolenfehler
- `features.test.mjs` (18): Reise bearbeiten, Einträge ohne Uhrzeit, mehrtägige Unterkunft, Gruppierung nach Station, Ort manuell/Link/Quelle/Favoriten, Wiederverwenden von Orten, Kalender mit Deep Link und Check-out, EUR-Anzeige an/aus, Dark Mode, Packlisten-Vorlagen, Aufgaben und Favoriten-Infos, Löschen mit Aufräumen, Speicherfehler-Meldung, Offline bearbeiten, **manipulierte Import-Daten ohne `javascript:`-Links/Markup**, **hängende Netzabfrage mit Zeitlimit**, Reise löschen, keine Konsolenfehler
- `fresh-install.test.mjs` (4): leere Startseite, vollständige Wiederherstellung auf frischer Installation, Einzel-Reise-ZIP auf anderem „Gerät“, Abbrechen verändert nichts

Der Test „manipulierte Import-Daten“ wurde durch ein Gegenexperiment geprüft: Mit entferntem Schutz schlägt er fehl, mit Schutz besteht er.

## Während der Entwicklung gefundene und behobene Fehler (Auswahl)

- Alte Backups (Schema 2): Textfeld `note` ging verloren → wird jetzt zu Notiz migriert (Unit-Test)
- Karte: Fehler `_leaflet_pos` nach Reiterwechsel → Größenneuberechnung nur noch bei verbundenem Container, ohne Animation
- Wetter: Absturz beim Seitenwechsel während des Ladens → Prüfung auf verbundenes Element
- Buchungen: EUR-Werte erschienen erst nach Besuch der Kostenseite → Kurse werden beim Öffnen geladen
- Netzabfragen hatten kein Zeitlimit → 12 s je Abfrage (`tfetch`), mit Test
- Links aus importierten Daten wurden nicht auf `http(s)` geprüft, Titelbild nicht escaped → behoben, mit Test
- Test-Stabilität: mehrere Wartebedingungen in den Browser-Tests ersetzt (auf `data-route`/`data-busy` statt feste Zeiten); danach in 20+ Läufen hintereinander keine Ausfälle, in den beiden letzten Läufen ebenfalls keine

## Nicht getestet

Siehe `EINSCHRAENKUNGEN.md`, Abschnitt A. Insbesondere: iPhone/Safari/iPad, echte externe Dienste, echte Google-Antworten, Last und große Datenmengen, Barrierefreiheit, Darstellung des PDFs in verschiedenen Betrachtern, Verhalten bei sehr kleinem freien Gerätespeicher (nur ein simulierter Schreibfehler ist getestet).

## Prüfung der ZIP-Datei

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
