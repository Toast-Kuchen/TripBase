# Reiseplaner – persönliche Reiseplanungs-App (PWA, iPhone-first)

Offline-fähige Web-App zur Planung eigener Reisen: Reisen mit Stationen, chronologischer Reiseplan mit Timeline, Buchungen mit Segmenten, Dokumente einlesen (Rechnungen, Flug-/Zug-/Mietwagen-Bestätigungen, Tickets; als PDF, Foto oder Scan, Texterkennung auf dem Gerät), Orte (Suche, Ideen, Favoriten), Karte, Dokumente, wichtige Informationen, Kosten mit Währungen, Wetter, Kalender, Aufgaben, Packlisten, Erinnerungen, Backup/Wiederherstellung und PDF-Export. Seit 6.6.0: mehrtägige Aktivitäten (Ausflug mit Übernachtung), Flüge mit Zwischenstopp als Verbindung, einklappbare und teilbare Packliste, Aufgaben vor Reisebeginn. Seit 6.2.0 mit Icons, Zählern an den Reitern, einer Übersicht mit Kacheln (Buchungen, Kosten, Aufgaben, Dokumente), Status-Schildern und gebündelten Menüs.

**Alle Daten liegen lokal im Browser (IndexedDB) auf deinem Gerät.** Es gibt kein Benutzerkonto, keinen Server und keine Cloud. Deshalb sind regelmäßige Backups wichtig (siehe [Backup und Wiederherstellung](#backup-und-wiederherstellung)).

Stand: Version 6.7.0, Datenschema 3. Technik: Vanilla-JavaScript (ES-Module), IndexedDB, Service Worker, Leaflet für die Karte, pdf.js zum Lesen von PDFs, Tesseract.js (lokal) für die Texterkennung von Fotos und Scans. Kein Framework, kein TypeScript, kein Bundler.

> Wichtig vorab: Die App wurde in einer Linux-Umgebung mit Chrome getestet (Unit- und End-to-End-Tests, siehe `docs/TESTBERICHT.md`). **Ein Test auf echtem iPhone-Safari steht noch aus.** Bitte nach der Installation die Checkliste unter [iPhone-Test](#iphone-test-checkliste) durchgehen.

## Inhalt

1. [Voraussetzungen](#voraussetzungen)
2. [Installation der Abhängigkeiten](#installation-der-abhängigkeiten)
3. [Lokale Konfiguration](#lokale-konfiguration)
4. [Start im Entwicklungsmodus](#start-im-entwicklungsmodus)
5. [Tests](#tests)
6. [Produktionsbuild](#produktionsbuild)
7. [Deployment und Hosting](#deployment-und-hosting)
8. [Installation auf dem iPhone (Safari)](#installation-auf-dem-iphone-safari)
9. [Backup und Wiederherstellung](#backup-und-wiederherstellung)
10. [Externe APIs und ihre Konfiguration](#externe-apis-und-ihre-konfiguration)
11. [Projektstruktur](#projektstruktur)
12. [Bekannte Einschränkungen](#bekannte-einschränkungen)
13. [Nicht umgesetzt (Version 2 und später)](#nicht-umgesetzt-version-2-und-später)
14. [Weitere Dokumentation](#weitere-dokumentation)

## Voraussetzungen

| Wofür | Was |
|---|---|
| Entwicklung, Tests, Build | **Node.js ≥ 20** und npm (getestet mit Node 22) |
| End-to-End-Tests | Ein installiertes **Google Chrome oder Chromium**. Liegt es nicht unter einem Standardpfad, gib ihn an: `CHROME_PATH=/pfad/zu/chrome npm run test:e2e` |
| Betrieb auf dem iPhone | Ein **HTTPS**-Hosting (Service Worker und „Zum Home-Bildschirm“ brauchen HTTPS; nur `localhost` ist davon ausgenommen), iOS/Safari aktuell |
| Optional: Google-Orte und -Fotos | Ein Google-Cloud-Konto mit aktivierter *Places API (New)* und ein Cloudflare-Konto für den Proxy |

Die App selbst braucht **keinen** API-Schlüssel.

## Installation der Abhängigkeiten

```bash
npm ci
```

`npm ci` installiert exakt die Versionen aus `package-lock.json` (Laufzeit: Leaflet 1.9.4, pdf.js 6.5.438 und Tesseract.js 7.0.0 samt Kern und deutschen Sprachdaten; Entwicklung: fake-indexeddb, playwright-core). Playwright lädt dabei **keine** Browser herunter, es wird dein installiertes Chrome verwendet.

Leaflet und pdf.js (Legacy-Build für ältere Safari-Versionen, nur Hauptbibliothek und Worker) werden nach `vendor/leaflet/` bzw. `vendor/pdfjs/` kopiert, damit die App ohne CDN und offline läuft. Tesseract.js (Worker, Kern mit und ohne SIMD, deutsche Sprachdaten, zusammen ca. 7 MB) liegt in `vendor/tesseract/`. Die Ordner liegen bereits im Projekt. Willst du sie neu erzeugen: `npm run vendor`. Die Datei `.npmrc` (`omit=optional`) verhindert, dass pdf.js ein natives Canvas-Paket mitinstalliert, das nur für Node gedacht ist und hier nicht gebraucht wird.

## Lokale Konfiguration

Für die App ist **keine** Konfiguration nötig. Es gibt keine Umgebungsvariablen für den Browser-Code.

`.env.example` listet nur die Variablen des *optionalen* Google-Proxys (`worker.js`): `GOOGLE_PLACES_API_KEY` und `ALLOWED_ORIGIN`. Kopiere sie bei Bedarf nach `.dev.vars` (für `wrangler dev`) und trage nie echte Schlüssel in Dateien ein, die ins Repository oder in ein ZIP gehören. `.env`, `.dev.vars` und `node_modules` sind in `.gitignore`. `npm run check` bricht ab, wenn ein Schlüssel im Quelltext gefunden wird.

Einstellungen innerhalb der App (Reiter *Einstellungen*): Darstellung (Automatisch/Hell/Dunkel), EUR-Umrechnung ein/aus, Mitteilungen, Adresse des Google-Proxys, Anzeige von Google-Orten auf der Karte, Backup, Beispieldaten.

## Start im Entwicklungsmodus

```bash
npm start
```

Öffnet einen kleinen statischen Server auf <http://127.0.0.1:8080/> (Port ändern: `npm start -- --port 3000`, Netzwerkzugriff: `npm start -- --host 0.0.0.0`).
Der Dev-Server liefert nur die App-Dateien aus (nicht `package.json`, `tests/` oder `node_modules/`), sendet `Cache-Control: no-store` und setzt die Cache-Version des Service Workers aus dem Dateiinhalt – Änderungen an Dateien greifen also nach einem Neuladen sofort. Im Browser unter *Entwicklertools → Application → Service Workers* siehst du den Service Worker.

Den Zugriff vom iPhone im Heimnetz (`--host 0.0.0.0`) kannst du zum Ansehen nutzen; **Installation und Offline-Betrieb funktionieren auf dem iPhone nur über HTTPS** (siehe Deployment).

Kein Server nötig für reine Syntaxprüfung: `npm run check`.

## Tests

```bash
npm run check       # Syntax, Imports, Precache-Liste, Versionsabgleich, Secret-Scan
npm test            # 62 Unit-Tests (Node, ohne Browser): Fachlogik, ZIP, Backup, Datenbank/Migrationen, Proxy
npm run test:e2e    # 60 End-to-End-Tests in echtem Chrome (ca. 1 Minute)
npm run verify      # check + test + build
```

Die E2E-Tests starten den Dev-Server und Chrome (mobiler Viewport 390×844, Zeitzone Europe/Berlin) und spielen alle externen Dienste (Photon, Overpass, Wikipedia, Wikimedia, Open-Meteo, frankfurter, OSM-Kacheln) mit festen Antworten nach. Es gehen also keine Anfragen ins echte Netz. Was getestet wird und was nicht, steht in `docs/TESTBERICHT.md`.

## Produktionsbuild

```bash
npm run build
```

Erzeugt `dist/` – genau die Dateien, die ein Server ausliefern muss. Der Build

1. führt `npm run check` aus,
2. kopiert die in `sw.js` (Liste `A`) genannten Dateien nach `dist/`,
3. setzt die Cache-Version des Service Workers aus einem Hash über alle Inhalte,
4. prüft, dass jede vorab zu ladende Datei in `dist/` vorhanden ist.

Der Build ist **reproduzierbar**: Gleiche Quellen ergeben byte-gleiche Ausgabe und dieselbe Cache-Version. Ändert sich eine Datei, ändert sich die Version, und installierte Apps laden die neue Fassung beim nächsten Start.

Für eine Änderung am Code gibt es nichts weiter zu tun, als `npm run build` erneut auszuführen und `dist/` neu zu veröffentlichen.

## Deployment und Hosting

`dist/` ist eine rein statische Website. Sie läuft auf jedem HTTPS-Webspace, auch in einem Unterverzeichnis (`start_url` und `scope` sind relativ).

**Cloudflare Pages (Beispiel):**
```bash
npm run build
npx wrangler pages deploy dist --project-name reiseplaner
```
**GitHub Pages:** Inhalt von `dist/` in den veröffentlichten Branch bzw. Ordner legen. **Netlify, eigener Server (nginx/Apache):** `dist/` als Dokumentenwurzel.

Hinweise:
- Dateien dürfen **nicht** aggressiv vom Server gecacht werden, besonders `sw.js` und `index.html` (am besten `Cache-Control: no-cache`), sonst kommen Updates verzögert an.
- Die Seite muss über **HTTPS** erreichbar sein. Der MIME-Typ für `manifest.webmanifest` sollte `application/manifest+json` sein (die meisten Hoster tun das).
- Die App enthält keine Reisedaten und keine Schlüssel. Deine Daten bleiben auf dem Gerät, auf dem du sie eingibst.
- Zugriffsschutz: Die App-Dateien sind öffentlich abrufbar (sie enthalten nur Code). Wer die Adresse kennt, sieht eine leere App, nicht deine Daten. Willst du die Adresse nicht öffentlich machen, schütze sie z. B. mit Cloudflare Access oder Basic-Auth des Hosters.

## Installation auf dem iPhone (Safari)

1. Die Adresse deiner Installation **in Safari** öffnen (nicht in einem anderen Browser oder in der Vorschau eines Messengers).
2. Unten auf **Teilen** (Quadrat mit Pfeil) tippen, dann **„Zum Home-Bildschirm“** wählen und bestätigen.
3. Die App **einmal mit Internet vom Home-Bildschirm-Symbol starten**. Dabei lädt der Service Worker alle App-Dateien in den Cache. Danach läuft die App auch ohne Netz.
4. Optional: In den Einstellungen *Mitteilungen erlauben* (nur sinnvoll, solange die App geöffnet ist – siehe Einschränkungen) und gleich ein erstes **Backup** erstellen.

Die Daten einer Home-Bildschirm-App liegen getrennt von den Daten derselben Adresse in Safari. Wer die App erst im Safari-Tab nutzt und dann installiert, beginnt mit leerem Bestand: Dann ein **Backup** im Tab erstellen und in der installierten App **wiederherstellen**.

### iPhone-Test-Checkliste

Das war in dieser Umgebung nicht möglich. Bitte einmal prüfen:
- [ ] Installation über „Zum Home-Bildschirm“, Icon und Name stimmen, Start im Vollbild
- [ ] Flugmodus an, App neu starten: Reisen, Plan, Dokumente und Infos sind da
- [ ] Reise anlegen, Ort suchen, einplanen; Buchung mit zwei Segmenten
- [ ] 6.7.0 auf dem iPhone: Karte mit dem Testdatensatz Thailand (nach dem Update zweimal neu laden): Ortsnamen deutsch bzw. in lateinischer Umschrift, daneben Thai; Ortssuche „Wat Arun“ oder „Restaurant Bangkok“: Namen englisch statt Thai, in der Vorschau „Vor Ort: …“, im Ortsblatt „Name vor Ort“; Straße englisch, wenn OSM sie so führt; dasselbe für Russland (Kyrillisch); Karte im Flugmodus (Kacheln fehlen, der Rest bleibt bedienbar)
- [ ] 6.6.0 auf dem iPhone: Flug mit Zwischenstopp über Nacht (Buchung mit zwei Teilstrecken: Plan zeigt „Teil 1 von 2“, Zwischenstopp-Hinweis und „Anschluss ab …“); gebuchte Aktivität mit Enddatum (Kalender zeigt jeden Tag); Packliste: Kategorien auf- und zuklappen, „Teilen“ (Text über das Teilen-Menü, PDF); Aufgabe mit Datum vor Reisebeginn anlegen und im Plan/Kalender wiederfinden
- [ ] PDF/Foto als Dokument anhängen und im Flugmodus öffnen
- [ ] Buchungen → „Dokument einlesen“: PDF mit Text wählen, Felder prüfen, speichern; danach auch im Flugmodus wiederholen (pdf.js und sein Worker laufen auf Safari noch ungetestet)
- [ ] „Dokument einlesen“ mit Foto (Kamera oder Fotos) einer Rechnung: Zuschneideblatt (Rahmen ziehen, Drehen, Automatisch), Lesen, Prüfdialog, Speichern; auch im Flugmodus. Prüfen: Dauer pro Seite, ob die Seite bei einem großen Foto neu lädt (Speicher), ob die Texterkennung auf Safari startet (WebAssembly, Worker; ohne SIMD wird der einfache Kern geladen)
- [ ] Hohe Formulare (Neue Buchung: Unterkunft, Reise bearbeiten) auf dem iPhone: Oberkante und Titel sichtbar, mit und ohne Tastatur bis zum Speichern scrollbar (6.3.1 behebt das Abschneiden oben)
- [ ] „Dokument einlesen“ mit Foto **und** PDF bis zum Speichern auf dem iPhone (6.3.2 legt Dokumente als Bytes ab, weil Safari Blobs in IndexedDB ablehnt); danach im Reiter Dokumente öffnen, auch im Flugmodus
- [ ] Preisfelder (Neue Buchung, Rechnung prüfen): zeigt „1.510,00“, auch beim Tippen mit der iPhone-Zahlentastatur (Komma oder Punkt)
- [ ] „Dokument einlesen“ mit Scan-PDF (nur Bild), Flug-/Zug-/Mietwagen-Bestätigung und Eintrittskarte; „Art des Dokuments“ im Prüfdialog wechseln; sonstiges Dokument ablegen und im Reiter Dokumente über den erkannten Text suchen
- [ ] Backup erstellen (Teilen-Dialog → „In Dateien sichern“) und mit einer zweiten Installation wiederherstellen
- [ ] Karte (online), Wetter, Kurse
- [ ] Hell/Dunkel, Tastatur verdeckt keine Eingabefelder, Dialoge lassen sich bedienen
- [ ] Oberfläche 6.2.0: Icons in Navigation und Reitern sichtbar, Zähler an den Reitern, Kacheln der Übersicht, Reise-Menü (⋯ oben rechts), Icon-Leiste im Detailblatt, Farben der Status-Schilder in Hell und Dunkel
- [ ] Ortssuche 6.5.0 auf dem iPhone, **live**: „Freibad Schluchsee“ (Treffer mit anderem Namen, z. B. „aqua fun“, unter „Passt genau“; Karte mit nummerierten Pins; Tippen öffnet die Vorschau mit Webseite, Telefon, Zeiten, Wikipedia-Foto/-Text; „Diesen Ort übernehmen“), „Aquafun Schluchsee“, „Wat Pho“ im Bereich „Automatisch“ und „Überall“, „Restaurant“ ohne Ort, Suche ohne Netz
- [ ] Oberfläche 6.4.0 auf dem iPhone: Neue Buchung (Plus) öffnet gleich das Formular, „Art“ wechseln nimmt Eingaben mit; Plan-Plus öffnet „Neuer Eintrag“, „Ort suchen“ im Formular; Planung mit Tagesblöcken und schlanken Unterkunftszeilen (hell/dunkel); Kalender: Zahlen ausgerichtet, Pfeil-Icons, Tag antippen, Punkte, Start/Ende farbig

## Backup und Wiederherstellung

**Backup erstellen:** *Einstellungen → Backup erstellen*. Optional ein Passwort angeben (dann AES-256-GCM, Schlüssel per PBKDF2-SHA-256, 250.000 Runden; das Passwort kann **nicht** wiederhergestellt werden). Auf dem iPhone öffnet sich der Teilen-Dialog: „In Dateien sichern“ oder an dich selbst senden. Ohne Passwort entsteht eine normale ZIP-Datei `reiseplaner-backup-JJJJ-MM-TT.zip`, mit Passwort `….rpbk`.

Inhalt: alle Reisen, Stationen, Plan-Einträge, Buchungen samt Segmenten, Orte, Aufgaben, Packlisten, Infos, Notizen, Dokumente als echte Dateien (`files/docs/…`), lokal gespeicherte Bilder (`files/img/…`) und Einstellungen. Dazu `manifest.json` (Formatversion, Schema, Zählung) und `LIESMICH.txt`. Backup und Wiederherstellung funktionieren **ohne Internet**.

**Wiederherstellen:** *Einstellungen → Wiederherstellen* und Datei wählen. Die App

1. fragt bei verschlüsselten Dateien nach dem Passwort (falsches Passwort verändert nichts),
2. prüft die Datei vollständig (Format, Version, Pflichtfelder, fehlende Anhänge) und zeigt eine **Vorschau** mit allen enthaltenen Reisen,
3. bietet bei vorhandenen Daten **„Hinzufügen“** (vorhandene Reisen bleiben unverändert, nur Neues kommt dazu) oder **„Alles ersetzen“** (mit Rückfrage und Angebot, vorher ein Backup der aktuellen Daten zu sichern),
4. schreibt in **einer** Transaktion: Entweder wird alles übernommen oder nichts.

Ältere Backups der Vorversion (`.json`, Schema 2) lassen sich ebenfalls einlesen und werden migriert.

**Einzelne Reise weitergeben:** *Reise → Übersicht → Teilen / PDF → „Als App-Datei (ZIP)“*. Auf dem anderen Gerät wie ein Backup wiederherstellen (am besten mit „Hinzufügen“). Die PDF-Optionen im selben Dialog: kompakt oder ausführlich; **Infos, Notizen und Aufgaben sind standardmäßig nicht ausgewählt**.

**Backup-Hinweis:** Ist das letzte Backup älter als 30 Tage oder fehlt es, zeigt die Startseite einen Hinweis. Das Datum des letzten Backups steht in den Einstellungen.

## Externe APIs und ihre Konfiguration

Die App kontaktiert nur diese Dienste, und nur online. Gesendet werden ausschließlich Suchbegriffe, Orts-/Stationsnamen, Koordinaten oder Währungscodes, **nie** Buchungen, Dokumente, Notizen, Infos oder Preise. Dokumente (PDF, Foto, Scan) werden nur auf dem Gerät gelesen, auch die Texterkennung läuft lokal (Tesseract wird nur mit lokalen Pfaden gestartet); für die Position der Unterkunft werden anschließend ihr Name und ihre Adresse wie bei jedem Ort gesucht. Ohne Internet funktioniert alles Gespeicherte weiter.

| Dienst | Zweck | Gesendet | Schlüssel? | Hinweise |
|---|---|---|---|---|
| **Photon** (photon.komoot.io, OpenStreetMap-Daten) | Ortssuche, Positionen für Stationen | Suchbegriff, Ortsname, Position nur als Gewichtung | nein | Öffentlicher Server, bitte fair nutzen; keine Suche beim Tippen, nur auf „Suchen“/Eingabe. Pflichtangabe „© OpenStreetMap-Mitwirkende“ steht in der App. |
| **Overpass** (overpass-api.de) | Kategoriesuche („Freibad Schluchsee“, „Restaurant in Bangkok“), Namensmuster, Webseite/Telefon/Zeiten eines angetippten Treffers, deutsche/englische Namen von Treffern mit Namen in fremder Schrift (seit 6.7.0) | Koordinate oder Rahmen + Kategorie, Namensmuster, OSM-Kennung des Treffers (bei fremder Schrift: die Kennungen dieser Treffer, höchstens 30, in einer Abfrage) | nein | Öffentlicher Server, Fair Use |
| **Wikipedia / Wikimedia Commons** | Ortsfoto und Kurzbeschreibung (Vorschau), Titelbild-Vorschläge | Koordinate, Ortsname bzw. Wikipedia-Titel aus OSM, Reiseziel | nein | Das Foto wird erst nach „Diesen Ort übernehmen“ lokal gespeichert, der Text (CC BY-SA) nur angezeigt; die Quelle (Lizenzseite) wird angezeigt und im Backup mitgeführt |
| **Open-Meteo** | Wettervorhersage pro Station (16 Tage), Geocoding | Koordinate bzw. Stationsname | nein | Für private, nicht kommerzielle Nutzung frei; bei kommerzieller Nutzung die Bedingungen prüfen |
| **frankfurter.app** (Reserve: open.er-api.com) | Wechselkurse zu EUR | Währungscode | nein | Letzter Kurs wird offline mit Datum verwendet |
| **OpenStreetMap-Kacheln** (tile.openstreetmap.de, OpenStreetMap Deutschland / FOSSGIS) | Kartenhintergrund; Namen deutsch bzw. in lateinischer Umschrift, daneben die Schrift vor Ort (Thai, Kyrillisch …) | Kartenausschnitt (Kachel-Koordinaten) | nein | Nur online. Spendenfinanzierter Dienst; laut OSM-Wiki sind gewerbliche und stark belastende Nutzung eingeschränkt (die Nutzungsbedingungen von FOSSGIS konnten bei der Umstellung nicht eingesehen werden, bitte selbst prüfen: https://www.fossgis.de/arbeitsgruppen/osm-server/nutzungsbedingungen/). Seit 6.7.0; vorher tile.openstreetmap.org (nur Schrift vor Ort) |
| **Google Places (New)** über **eigenen Proxy** | Optional: Orte mit Google-Fotos, Bewertung, Öffnungszeiten | Suchbegriff | ja, **nur im Proxy** | siehe unten |

**Ortssuche bedienen (seit 6.5.0):** Suchbegriff mit Kategorie und Ort eingeben („Freibad Schluchsee“, „Restaurant in Bangkok“) oder einen Namen („Aquafun Schluchsee“, „Wat Pho“). Gesucht wird zuerst um den Ort im Suchbegriff; ohne Ort ist das Reiseziel nur ein Hinweis (Nahes steht oben, nichts wird ausgeschlossen). „Bereich“ stellt auf „Überall“ oder eine Station um. Treffer erscheinen als Karte mit nummerierten Pins und als Liste in „Passt genau“ und „Ähnlich / in der Nähe“ (mit Begründung und Entfernung); auch andere Schreibweisen („Aquafun“ = „aqua fun“) und Orte mit ganz anderem Namen als die Kategorie werden gefunden. Antippen öffnet die Vorschau (Karte, Webseite, Telefon, Zeiten – wenn in OpenStreetMap eingetragen –, Foto und Kurzbeschreibung aus Wikipedia, wenn vorhanden), „Diesen Ort übernehmen“ speichert.

### Optional: Google Places über einen eigenen Proxy

Der Proxy `worker.js` läuft als Cloudflare Worker, hält den Schlüssel geheim, **speichert nichts** und prüft die Herkunft (`ALLOWED_ORIGIN`).

1. In der Google Cloud Console ein Projekt anlegen, *Places API (New)* aktivieren, einen API-Schlüssel erzeugen und ihn auf diese API **beschränken** sowie ein **Budget-/Quotenlimit** setzen (Kostenkontrolle!).
2. `wrangler.toml`: `ALLOWED_ORIGIN` auf die Adresse deiner App setzen (z. B. `https://meine-reisen.pages.dev`).
3. Schlüssel als Secret hinterlegen und deployen:
   ```bash
   npx wrangler secret put GOOGLE_PLACES_API_KEY
   npx wrangler deploy
   ```
4. In der App *Einstellungen → Google Places* die Worker-Adresse (`https://….workers.dev`) eintragen und speichern.

Danach nutzt die Ortssuche zuerst Google (mit Foto des konkreten Ortes, Bewertung, Öffnungszeiten) und fällt bei Fehlern auf OpenStreetMap zurück (mit Hinweis).

**Umgang mit Google-Inhalten (Nutzungsbedingungen):**
- **Google-Fotos werden nie gespeichert**, auch nicht im Backup oder PDF. Sie werden nur online über den Proxy geladen. Offline erscheint stattdessen ein eigenes Foto, falls du eines gewählt hast.
- Gespeichert werden Name, Adresse, Koordinaten, Kategorie, Telefon, Website, Öffnungszeiten, Bewertung, die Google-Orts-ID und der Abrufzeitpunkt (so bleibt der Ort offline nutzbar).
- Google-Orte erscheinen **nicht** auf der OpenStreetMap-Karte, solange du das nicht ausdrücklich in den Einstellungen einschaltest. Die Bedingungen von Google beschränken die Darstellung von Places-Daten auf Google-Karten; ob die Anzeige auf einer anderen Karte für dich zulässig ist, musst du selbst prüfen.
- Die Proxy-Funktion wurde **nicht gegen die echte Google-API getestet** (kein Schlüssel verfügbar), sondern mit Unit-Tests gegen nachgebildete Antworten. Bitte nach der Einrichtung einmal eine Suche ausprobieren.

## Projektstruktur

```
index.html, manifest.webmanifest, sw.js, style.css, icon-*.png   PWA-Hülle
app.js          Einstiegspunkt: Router, Startseite, Kalender, Start
tabs.js         Reise-Ansicht und Reiter (Übersicht, Orte, Infos, Aufgaben, Packliste, Notizen, Kosten …)
plan.js         Reiseplan (kompakt/Timeline, Stationsgruppen) und Plan-Formular
bookings.js     Buchungen mit Segmenten, Erzeugung der Plan-Einträge, „Dokument einlesen“ (Prüfdialoge je Art, Speichern in einer Transaktion)
readdoc.js      Dokument lesen: PDF-Text (pdf.js), Scan-PDF und Foto per Texterkennung, Fortschrittsdialog
ocr.js          Bildaufbereitung im Browser und Tesseract (lokal, Worker pro Lesevorgang)
crop.js         Zuschneideblatt (Rahmen, Drehen, Automatisch)
imgprep.js      reine Bildverarbeitung (Grau, Kontrast, Hintergrund, Schärfe, Schräglage, Rahmen)
docparse.js     reine Erkennung der Art (Unterkunft, Flug, Zug, Mietwagen, Ticket, sonstig) und der Felder
invoice.js      reine Erkennung von Unterkunft, Adresse, Daten, Betrag und Nummer aus dem Rechnungstext
places.js       Ortssuche (Ablauf, Dialog mit Karte/Liste/Vorschau; OSM/Google), Fotos, Titelbild-Auswahl
placesearch.js  Ortssuche, reine Logik (Kategorien, unscharfer Namensvergleich, Bewertung)
map.js          Karte (Leaflet)
sheet.js        Detailansichten, Bearbeiten/Löschen mit Aufräumen, Dokumente
settings.js     Einstellungen, Backup/Wiederherstellung, Beispieldaten
share.js        PDF- und ZIP-Export einer Reise
reminders.js    Erinnerungen (in der App, Mitteilungen, ICS)
extras.js       Wetter, Wechselkurse, PDF-Erzeugung
ui.js           gemeinsame UI-Bausteine (Formular, Dialoge, Menü, Status-Schilder, Meldungen)
icons.js        eigener Icon-Satz als Inline-SVG (ohne Abhängigkeit), Zuordnung Art → Icon
lib.js          reine Fachlogik ohne Browserbezug (Zeiten, Timeline, Kosten, ICS …)
db.js           IndexedDB, Schema-Version, Migrationen, Transaktionen
zip.js          ZIP lesen/schreiben (ohne Bibliothek)
backup.js       Backup-Format, Verschlüsselung, Prüfung
worker.js, wrangler.toml, .env.example   optionaler Google-Proxy
vendor/leaflet/ Leaflet 1.9.4 (BSD-2-Clause, Lizenz liegt bei)
vendor/pdfjs/   pdf.js 6.5.438, Legacy-Build (Apache-2.0, Lizenz liegt bei)
vendor/tesseract/  Tesseract.js 7.0.0, Kern 7.0.0 (nur LSTM) und deutsche Sprachdaten (Apache-2.0, Lizenzen und Hinweis liegen bei)
scripts/        dev.mjs, build.mjs, check.mjs, vendor.mjs, test.mjs, sw-stamp.mjs
tests/unit/     Unit-Tests (Node)       tests/e2e/   Browser-Tests (Chrome)
docs/           Architektur, Datenmodell, Einschränkungen, Testbericht, Anforderungsabdeckung
```

Dateien im Wurzelverzeichnis werden unverändert ausgeliefert (kein Bundler). Neue Quelldateien müssen in der Liste `A` in `sw.js` stehen, sonst läuft die App offline nicht; `npm run check` prüft das.

## Bekannte Einschränkungen

Die vollständige Liste mit Begründungen steht in [`docs/EINSCHRAENKUNGEN.md`](docs/EINSCHRAENKUNGEN.md). Die wichtigsten:

- **Kein Test auf echtem iPhone/Safari** in dieser Umgebung (nur Chrome). Siehe Checkliste oben.
- **Erinnerungen sind nicht garantiert.** Eine PWA ohne Server kann auf iOS nicht im Hintergrund benachrichtigen. Fällige Erinnerungen erscheinen in der App; Mitteilungen kommen nur, solange die App läuft. Verlässlich sind die Alarme in der **ICS-Datei** (Kalender-App).
- **Lokaler Speicher kann gelöscht werden** (iOS bei Speichermangel oder Systembereinigung, Nutzer beim Löschen der Website-Daten). Ein Backup ist deshalb Pflicht, nicht Kür. Es gibt keine Synchronisation zwischen Geräten.
- **Kartenkacheln brauchen Internet.** Pins, Adressen und Koordinaten bleiben offline verfügbar, der Kartenhintergrund nicht.
- **Zeiten sind Ortszeiten des Reiseziels** wie eingegeben; es gibt keine Zeitzonenumrechnung. Die ICS-Datei enthält „schwebende“ Zeiten (ohne Zeitzone).
- **PDF:** einfaches Text-PDF; Zeichen außerhalb von Latin-1 (z. B. Thai-Schrift) werden weggelassen.
- **Große Backups** werden im Arbeitsspeicher aufgebaut (kein ZIP64). Für sehr viele oder sehr große Dokumente (mehrere hundert MB) ist ein iPhone ungeeignet.
- Externe Dienste und Google wurden hier nur mit nachgebildeten Antworten getestet, nicht live.

## Nicht umgesetzt (Version 2 und später)

Bewusst **nicht** Teil des MVP und nicht implementiert: Import von Buchungsbestätigungen per E-Mail, Handschrift und Cloud-Texterkennung (Fotos und Scans werden seit 6.3.0 auf dem Gerät gelesen), Offline-Karten und Routing, automatische Reisezeitberechnung, Budgetplanung/Soll-Ist, bidirektionale Kalendersynchronisation, Mehrgeräte-Sync, Konten/Zusammenarbeit, echte Push-Benachrichtigungen über einen Server, Optimierung von Tagesrouten. Details: `docs/EINSCHRAENKUNGEN.md`.

## Weitere Dokumentation

- `docs/ARCHITEKTUR.md` – Aufbau, Datenfluss, Offline-Strategie, Entscheidungen
- `docs/DATENMODELL.md` – Entitäten, Felder, Beziehungen, Migrationen, Backup-Format
- `docs/ANFORDERUNGEN.md` – Abdeckung der Anforderungen aus dem Entwicklungsauftrag, mit Teststatus
- `docs/EINSCHRAENKUNGEN.md` – Einschränkungen und offene Punkte
- `docs/TESTBERICHT.md` – tatsächliche Testergebnisse

## Lizenzen

Leaflet: BSD-2-Clause (`vendor/leaflet/LICENSE`). pdf.js: Apache-2.0 (`vendor/pdfjs/LICENSE`). Tesseract.js, Tesseract-Kern und die deutschen Sprachdaten (`tessdata_best`): Apache-2.0 (`vendor/tesseract/`). Kartendaten und Ortssuche: © OpenStreetMap-Mitwirkende (ODbL). Fotos aus Wikimedia Commons stehen unter den jeweiligen Lizenzen (Link zur Quelle in der App). Für den Code dieses Projekts ist keine Lizenz festgelegt; Rechte und Nutzung liegen beim Auftraggeber.
