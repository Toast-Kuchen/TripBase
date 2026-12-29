# CLAUDE.md

Hinweise für Claude Code zur Arbeit in diesem Repository.

## Projekt

**Reiseplaner** (Repo `tripbase`, npm-Name `reiseplaner`): persönliche, offline-fähige PWA zur Reiseplanung, iPhone-first.
Alle Nutzerdaten liegen lokal in IndexedDB. Kein Konto, kein eigener Server, keine Cloud, keine Telemetrie.
Version 6.7.0, Datenschema 3. Sprache von Oberfläche, Kommentaren, Doku und Commit-Texten: **Deutsch**.

## Technik – bewusste Entscheidungen (nicht ändern ohne Auftrag)

- **Vanilla-JavaScript mit ES-Modulen. Kein Framework, kein TypeScript, kein Bundler.** Keine neuen Laufzeit-Abhängigkeiten einführen.
- Die Dateien im Wurzelverzeichnis *sind* die ausgelieferten Dateien. Der Build kopiert sie nur nach `dist/` und stempelt die Service-Worker-Version.
- Laufzeit-Abhängigkeiten (alle lokal unter `vendor/`, kein CDN; neu erzeugen mit `npm run vendor`, `vendor/` nicht von Hand bearbeiten): Leaflet 1.9.4 (Karte) und seit 6.1.0 auf ausdrücklichen Wunsch pdf.js 6.5.438, Legacy-Build (PDF-Text für „Rechnung einlesen“) sowie seit 6.3.0 auf ausdrücklichen Wunsch Tesseract.js 7.0.0 mit Kern 7.0.0 (nur LSTM, mit und ohne SIMD) und den deutschen Sprachdaten (`@tesseract.js-data/deu`, `4.0.0_best_int`) für die Texterkennung von Fotos und Scans, alles unter `vendor/tesseract/` und im Precache (ca. 7 MB). Weitere nur auf Auftrag. Tesseract wird nur mit lokalen Pfaden gestartet (`workerPath`, `corePath`, `langPath`, `cacheMethod:'none'`), niemals ohne – sonst lädt es von einem CDN.
- `.npmrc` setzt `omit=optional`, damit pdf.js sein natives Canvas-Paket (nur für Node) nicht mitinstalliert. Nicht entfernen.
- Dev-Abhängigkeiten: `fake-indexeddb` (Unit-Tests), `playwright-core` (E2E, nutzt installiertes Chrome, lädt keine Browser).
- Node ≥ 20.

## Befehle

```bash
npm ci              # Abhängigkeiten (nur für Tests nötig)
npm start           # Dev-Server http://127.0.0.1:8080/ (--port, --host), Cache-Control: no-store, SW-Version aus Inhalt
npm run check       # Syntax, Imports, Precache-Liste, Versionsabgleich, Secret-Scan (braucht kein npm ci)
npm test            # Unit-Tests (node:test, tests/unit/*.test.mjs)
npm run test:e2e    # Browser-Tests in Chrome (tests/e2e/), ca. 1 min; Chrome-Pfad ggf. via CHROME_PATH=…
npm run build       # check + Kopie nach dist/ + Cache-Version stempeln (reproduzierbar)
npm run verify      # check + test + build
```

Einzelnen Test laufen lassen: `node --test tests/unit/lib.test.mjs`.
In dieser Cloud-Umgebung liegt Chromium unter `/opt/pw-browsers/chromium` → `CHROME_PATH=/opt/pw-browsers/chromium npm run test:e2e`.

Vor Abschluss einer Änderung mindestens `npm run check` und `npm test` ausführen; bei UI-Änderungen auch `npm run test:e2e`.

## Architektur

Schichten (Details: `docs/ARCHITEKTUR.md`):

| Schicht | Dateien |
|---|---|
| Oberfläche | `app.js` (Router, Startseite, Kalender, `boot`), `tabs.js` (Reiseansicht/Reiter), `plan.js`, `bookings.js`, `places.js`, `map.js`, `sheet.js` (Details, Bearbeiten, Löschen mit Aufräumen, Dokumente), `settings.js` (Einstellungen, Backup/Restore, Beispieldaten), `share.js`, `reminders.js`, `extras.js` (Wetter, Kurse, PDF), `ui.js` (gemeinsame Helfer: Formular, `pick`, `menu`, `card`, `bdg`, `sum`), `icons.js` (Icon-Satz), `readdoc.js`, `ocr.js`, `crop.js` (Dokument einlesen: PDF/Foto lesen, Bildaufbereitung und Tesseract, Zuschneideblatt) |
| Fachlogik (rein) | `lib.js` (kein DOM, kein IndexedDB, läuft in Node), `invoice.js` (Rechnungstext → Unterkunft, Adresse, Daten, Betrag, Nummer; Heuristik für DE/EN), `placesearch.js` (Ortssuche: Suchbegriff zerlegen, Kategorien, unscharfer Namensvergleich, Bewertung/Gruppen), `docparse.js` (Art raten, Flug/Zug/Mietwagen/Ticket/sonstig lesen), `imgprep.js` (Bildverarbeitung: Kontrast, Schräglage, Schärfe, Rahmen), `backup.js`, `zip.js` (nur Web-Crypto/CompressionStream) |
| Daten | `db.js` (IndexedDB, Stores, Migrationen, atomare Mehr-Store-Transaktionen) |
| Hülle | `index.html`, `manifest.webmanifest`, `sw.js`, `style.css`, Icons |
| Optionaler Proxy | `worker.js` + `wrangler.toml` (Cloudflare Worker für Google Places) |
| Werkzeuge | `scripts/` (`dev`, `build`, `check`, `test`, `vendor`, `sw-stamp`) |

- Hash-Router (`#/`, `#/trip/<id>/<tab>[?open=kind:id]`, `#/plan`, `#/cal/<JJJJ-MM>`, `#/settings`). `#app` trägt `data-busy`/`data-route`; E2E-Tests warten darauf statt auf feste Zeiten – beibehalten.
- Ansichten rendern HTML-Strings. Gemeinsamer Laufzeitzustand in `S` (`ui.js`).

## Wichtige Regeln und Fallstricke

- **Neue Quelldatei ⇒ in die Precache-Liste `A` in `sw.js` eintragen.** Sonst startet die App offline nicht. `npm run check` prüft das (Imports ab `app.js` und Verweise in `index.html`).
- `const V='reiseplaner-dev'` und `const A=[…]` in `sw.js` werden per Regex von `scripts/sw-stamp.mjs` gelesen/ersetzt – Format dieser Zeilen nicht ändern.
- **Version** muss in `package.json` und `APP_VERSION` in `settings.js` übereinstimmen (prüft `check`).
- **Schema-Änderung**: `VERSION` in `db.js` erhöhen, IndexedDB-Migration in `MIGRATIONS` **und** reine Datenumwandlung in `upgradeData` ergänzen (importierte Backups laufen durch dieselbe Umwandlung). Unit-Tests in `tests/unit/db.test.mjs` erweitern; `docs/DATENMODELL.md` aktualisieren.
- Neuer Store mit Reisebezug: Feld `tripId` + Index `tripId`; Löschregeln (Aufräumen von Verweisen in `sheet.js`, `deleteTrip`) und Backup berücksichtigen.
- Mehrere Stores gemeinsam ändern ⇒ **eine** Transaktion (ganz oder gar nicht).
- **Zeiten** sind Ortszeiten am Reiseziel als Text (`JJJJ-MM-TT`, `HH:MM`), ohne Zeitzone. Rechnen über `toMin` (Date.UTC-basiert). Keine Zeitzonenlogik einführen.
- **Namensfalle `placeId`**: in `items`/`bookings`/`stations` = Verweis auf lokalen Ort (`places.id`); im Ort selbst = externe ID des Suchdienstes.
- **Sicherheit**: HTML-Ausgabe immer über `esc` (`ui.js`); Links nur ausgeben, wenn `httpUrl(u)` wahr ist (gilt auch für importierte Daten). Netzabfragen über `tfetch` (12-s-Zeitlimit).
- **Datenschutz**: An externe Dienste nur Suchbegriff, Ortsname, Koordinate, Währungscode oder (seit 6.7.0) öffentliche OSM-Kennungen von Treffern mit Namen in fremder Schrift senden – nie Buchungen, Notizen, Infos, Dokumente, Preise. Neue Hosts müssen in `tests/e2e/support.mjs` (`mockExternal`) nachgespielt und dokumentiert werden (README-Tabelle, Hinweistext in `settings.js`).
- **Google-Inhalte**: Google-Fotos nie speichern (nicht in DB, Backup oder PDF). Google-Orte nur mit Opt-in auf der OSM-Karte.
- **Keine Secrets im Repo.** Google-Schlüssel nur als Wrangler-Secret (`GOOGLE_PLACES_API_KEY`). `check` scannt nach Schlüsselmustern und bricht bei vorhandener `.env` ab.
- Service Worker beantwortet nur Anfragen derselben Herkunft (Cache-First); externe Dienste gehen direkt ins Netz – keine fremden Antworten cachen (OSM-Kachel-Richtlinie).
- Teilen (PDF/ZIP): Infos, Notizen, Aufgaben standardmäßig abgewählt lassen.
- **Dokument einlesen** (seit 6.3.0, vorher „Rechnung einlesen“; `bookings.js` `importDoc`/`review`/`saveDoc`, `readdoc.js`, `ocr.js`, `crop.js`, rein: `docparse.js`, `invoice.js`, `imgprep.js`): Dokumente (PDF, Foto, Scan) werden **nur auf dem Gerät** gelesen, nie an einen Dienst gesendet (auch keine Texterkennung über Cloud-Dienste). Das Ergebnis ist ein Vorschlag, der immer im Prüfdialog landet; die Art (Unterkunft, Flug, Zug, Mietwagen, Ticket, sonstig) wird geraten und ist dort änderbar. pdf.js nur per `import('./vendor/pdfjs/pdf.min.mjs')` laden und beide Dateien in der Precache-Liste lassen; `isEvalSupported:false`; aufräumen mit `task.destroy()` (nicht `doc.destroy()`). Tesseract nur über `ocr.js` starten: ESM-Build mit `.default.createWorker`, immer `workerPath`/`corePath`/`langPath` lokal (`vendor/tesseract/`), `workerBlobURL:false`, `cacheMethod:'none'`; ein Worker je Lesevorgang, im `finally` beenden. Die Dateiauswahl muss synchron aus dem Tippen starten (Safari). Ort, Buchung, Plan-Einträge und Dokument werden mit `D.putAll` in einer Transaktion geschrieben. Dokumentfelder `kind`, `date`, `text` sind optional (kein Schema-Sprung). Neue Formate: Beispiel in `tests/unit/invoice.test.mjs` bzw. `docparse.test.mjs` ergänzen (erfundene Daten, nie echte). Die Texterkennung liefert Wortkästen; daraus baut `docText` (`invoice.js`) Zeilen mit Tabulator zwischen Spalten und die Spaltenblöcke „Anreise: 14 Jul 15:00“ (`colLines`) – neue Layouts dort und in einem Unit-Test mit nachgebauten Wortpositionen ergänzen. Jahr für Angaben ohne Jahr kommt aus der Reise (`parseDocument(raw,{year})`). Test-Selektoren: `[data-inv]` (Knopf), `#crc`/`#crb`/`data-c` (Zuschneideblatt), `[name=kind]` (Art im Prüfdialog; Formularfeld mit `sw:1` schließt beim Wechsel mit `returnValue` „ok“).

- **Dokumente in IndexedDB nie als Blob (seit 6.3.2)**: Safari/iOS lehnt Blobs/Files in IndexedDB ab („UnknownError – Error preparing Blob/File data to be stored in object store“, WebKit-Fehler 188438/268037; auf echtem iPhone bestätigt). `db.js` legt `docs`-Dateien deshalb als `buf` (ArrayBuffer, plus `size`, `type`) ab und baut beim Lesen (`all`/`get`/`byTrip`) das Feld `blob` wieder auf – im übrigen Code bleibt `blob` (Blob) der Weg. Alle Schreibwege (`put`, `putAll`, `replaceAll`, `mergeAll`) laufen über `enBlob`; neue Schreibwege für `docs` müssen das ebenso tun. Ältere Datensätze mit echtem Blob werden weiter gelesen und beim nächsten Speichern umgewandelt. Der E2E-Test „Safari-Modus“ lässt Blob-Speichern fehlschlagen wie Safari.
- **Beträge (seit 6.3.2)**: Preisfelder sind Formularfeld-Typ `money` (`ui.js`): Text mit `inputmode=decimal`, Anzeige „1.510,00“ (`L.fmtNum`), Eingabe wird mit `L.parseMoney` gelesen (deutsch und englisch, einzelner Punkt mit drei Ziffern = Tausenderpunkt), Unlesbares sperrt das Speichern. `L.money` zeigt Beträge ebenfalls mit zwei Nachkommastellen.
- **Dateien und Datenbankfehler (seit 6.3.1, erster iPhone-Test)**: Eine gewählte Datei sofort mit `memFile` (`ui.js`) in den Arbeitsspeicher kopieren, bevor sie gelesen oder in IndexedDB gelegt wird (Safari verliert manchmal den Bezug zu Dateien aus der Auswahl). In `db.js` immer `errOf(ev,t)` verwenden: bei Fehlern einer Anfrage ist `t.error` noch leer, die Ursache steckt in `ev.target.error`; `dbErrMsg` nennt Name und Text des Fehlers. **Dialoge**: Höhe nur relativ zum sichtbaren Bereich (`max-height:calc(100% - …)`), nie in `vh` – auf dem iPhone ist `vh` größer als der sichtbare Bereich, ein hohes Formular rutscht sonst mit negativem Rand oben aus dem Bild und lässt sich nicht erreichen.

- **Oberfläche (seit 6.2.0)**: Icons nur über `icons.js` (`ic`, `typeIc`, `badgeIc`), keine Emoji als Bedienelement, keine Icon-Bibliothek. Neues Icon ⇒ Eintrag in `P` und Test läuft. Drei oder mehr gleichrangige Knöpfe nebeneinander ⇒ als Menü (`menu()` in `ui.js`) oder Icon-Leiste bündeln. Listenkarten mit `card(…, pre, post)`: Typ-Symbol links, Status-Schild (`bdg`) rechts; unter Überschriften eine Summenzeile (`sum`). Test-Selektoren: `#tmn` (Reise-Menü), `#pm` (Vorlagen), `data-m` (Menüeinträge), `data-a` (Detailblatt); Helfer `tripAct`, `packAct` in `tests/e2e/support.mjs`.

- **Buchung, Plan, Planung, Kalender (seit 6.4.0)**: *Buchung*: Das Plus öffnet `bookingForm(t)` gleich als Formular, kein Vorab-Menü. Die Art ist das erste Feld `__g` (Select mit `sw:1`, nur bei neuer Buchung) mit fünf Gruppen aus `lib.js` (`BOOK_GROUPS`: Unterkunft, Flug, Bahn/Bus/Fähre, Mietwagen, Restaurant/Aktivität/Sonstiges); bei Gruppen mit mehreren Arten kommt daneben die Unterauswahl `type` („Verkehrsmittel“/„Genauer“). Gespeichert werden weiter die elf alten `type`-Werte (`BT` in `bookings.js`, `D.SEG`; kein Schema-Sprung). Beim Wechsel der Gruppe öffnet sich das Formular neu und `carryBooking` nimmt die Eingaben mit (Datum ↔ erstes Segment); `__g` vor dem Speichern entfernen. Letzte Art in localStorage `bookType`. Neue Art ⇒ in `BOOK_GROUPS` eintragen (Unit-Test prüft Abdeckung und Gleichklang mit `D.SEG`). *Plan*: Das Plus öffnet `itemForm(t)` direkt; Ort ist optional (Select mit „＋ Ort suchen / anlegen …“), Datum leer = Idee. *Planung* (`planTab`): je Tag `section.pd` mit `h2`, schlanken Zeilen `.pds` (`L.slimRow`: Unterkunft/Mietwagen alle Tage, Zwischentage anderer Mehrtages-Einträge) und Karte `.pdl` mit Zeilen `.pdr` (Zeitspalte `.pdt`, entfällt per `.nt`, Warnrand `.pdw`, Freizeit `.pdg`); oben Kurzchips `.pdchips .pdc` (`.wn` = Überschneidung). Timeline-Blöcke `.tb` unverändert. *Kalender* (`cal` in `app.js`): Tageszellen sind Knöpfe `.dc` (`data-d`, `data-dot`, Klassen `tr` Reisetag, `se` Start/Ende, `ov2`, `td` heute, `sel`), Terminliste `#cl` mit `.ce`-Zeilen, `#cx` hebt die Tageswahl auf; Unterkunft gibt keinen Punkt. Test-Hilfen in `support.mjs`: `newBooking`, `pickArt`.
- **Ortssuche (seit 6.5.0)**: Logik rein in `placesearch.js` (Unit-Tests `placesearch.test.mjs`), Ablauf `findPlaces`/`placeDetails`/`wikiInfo` und Dialog (`searchDlg`) in `places.js`. Der Ort im Suchbegriff gilt vor dem Reiseziel; das Reiseziel ist nur ein weicher Hinweis, nie ein Filter. Neue Kategorien/Wörter in `CATS` (Wörter gefaltet = klein, ohne Umlaute; Kurzwörter ≤4 Zeichen nur als ganzes Wort; keine Ortsnamen wie „Essen“ oder „Wat“ aufnehmen) und im Test abdecken. Treffer gehen erst mit „Diesen Ort übernehmen“ (`#pt`) in die Datenbank; das Wikipedia-Foto wird erst dann gespeichert. Gesendet wird nur Suchbegriff/Ortsname, Kategorie + Umkreis, Namensmuster oder die OSM-Kennung des angetippten Treffers; keine neuen Hosts (Photon, Overpass, de.wikipedia.org, upload.wikimedia.org, OSM-Kacheln). E2E-Mocks mit erfundener Teststadt „Beispielsee“ in `support.mjs` (`OVP`), Tests in `tests/e2e/suche.test.mjs`; Selektoren `#sq`, `#sg`, `#sar` (Bereich), `#sr .psc` (Trefferkarte), `#psm` (Karte), `#pt` (Übernehmen), `#pb` (Zurück), `#sw` („Überall suchen“). Klassen `ps*` (`.psm`, `.psc`, `.psn`, `.psx`, `.psi`).
- **Kartensprache und Namen (seit 6.7.0)**: Kacheln kommen über `tiles(Lf,m)` (`ui.js`) von `https://tile.openstreetmap.de/` (Beschriftung deutsch/lateinisch neben der Schrift vor Ort), nicht mehr von `tile.openstreetmap.org` (nur Schrift vor Ort); kein Anbieter mit API-Schlüssel (CARTO, MapTiler, Stadia …), denn Schlüssel gehören nicht ins Repo. Neue Karte ⇒ immer `tiles(…)` benutzen, keine eigene `tileLayer`. Namenswahl rein in `placesearch.js`: `pickName` nimmt bei nichtlateinischem Namen vor Ort `name:de`, `name:en`, `int_name`, `name:xx-Latn`, sonst den Namen vor Ort; lateinische Namen bleiben (nur `name:de` geht vor, wie bei Photon `lang=de`); der Name vor Ort steht in `local`, weitere Namen in `alt` (zählen beim Ranking mit). Photon liefert nur einen Namen: `latin()` in `places.js` fragt für Treffer mit `nonLatin(name)` einmal gebündelt Overpass nach den OSM-Kennungen (`qIds`, höchstens 30) und ruft `applyNames`; Fehler werden still ignoriert (dann bleibt der Name vor Ort). Adressen (Straße, Ort, Stadtteil) nehmen `:de`/`:en`, wenn der Wert vor Ort nichtlateinisch ist. Ort speichert `local` (optional, kein Schema-Sprung), Ortsblatt zeigt „Name vor Ort“, Vorschau „Vor Ort: …“. Neue Quelle mit Namen ⇒ ebenfalls über `pickName`/`applyNames` führen, nie nur `tags.name` lesen. Mock: Host `tile.openstreetmap.de` und Teststadt „Wat Arun“ (Thai, OSM-Weg 778) in `support.mjs`; Test in `suche.test.mjs`.
- **Mehrtägig, Verbindungen, Packliste, Aufgaben (seit 6.6.0)**: *Rahmen-Eintrag* (`L.isFrame`) = mehrtägiger Eintrag, der kein Verkehrsmittel ist (Ausflug mit Übernachtung): `L.overlaps` vergleicht Rahmen nur mit Rahmen, der Kalender (`app.js`) zeigt ihn an jedem Tag („läuft: …“, „Ende: …“), der Plan nennt die Nächte; Nachtflüge bleiben beim Starttag. Das Buchungsformular hat Enddatum für **alle** Gruppen ohne Teilstrecken (Restaurant wird beim Speichern auf einen Tag gekürzt). *Verbindungen* rein in `lib.js`: `stopovers` (Anschluss: Ankunftsort = Abgangsort unscharf verglichen, höchstens eine Nacht und 30 h, nicht zurück zum Start), `chains`, `segTitle` (Titel „A → B → C“ oder „A ⇄ B“), `stopLabel`, `stopSummary`, `bookingEnd`, `connMap` (Plan-Eintrag → Verbindung; Plan, Detailblatt, Buchungsliste und PDF nutzen sie; es wird nichts gespeichert, kein Schema-Sprung). Neue Anzeige-Klasse `.cnl`. *Packliste*: `L.packGroups` (Kategorien alphabetisch, „Sonstiges“ zuletzt, Groß-/Kleinschreibung egal), Kategorien sind `<details class="pkg" data-g>`; der Zustand steckt in localStorage `packClosed:<reiseId>` und überlebt das Neuzeichnen beim Abhaken. Teilen: `sharePacking` in `share.js` (Text über `navigator.share`, sonst Zwischenablage, sonst Textdatei; PDF über `makePdf`), Reise-PDF hat „Packliste“ (standardmäßig abgewählt). *Aufgaben*: `taskForm` setzt **kein** `__t` mehr, damit das Fälligkeitsdatum vor Reisebeginn liegen darf (Reisepass, Visum); Plan, Kalender, Erinnerungen und ICS kannten solche Aufgaben schon. Aufgabenliste gruppiert über `L.taskPhase` (vor/auf/nach der Reise, ohne Termin, erledigt; Überschriften nur bei mehr als einer Gruppe). Test-Selektoren: `.pkg`/`.pks`/`.pkc`, `#ps` (Teilen), `#pa` (alle ein-/ausklappen), `.cnl`; Tests in `tests/e2e/planung.test.mjs` (Teilen-Menü des Geräts wird per `addInitScript` nachgespielt).
- **CSS ist global – Klassennamen vorher mit `grep` prüfen (seit 6.4.0)**: Die verrückten Zahlen im Kalender kamen von `.ev` (Plan-Ereignis, `display:flex`), das auch auf Kalenderzellen wirkte. Neue Klassen mit eigenem Kürzel (`pd*`, `dc`, `ce`). Auch Spezifität beachten: `.row>div:first-child` (0,2,1) schlägt `.plc .seg2` (0,2,0); Rasterspalten mit `minmax(0,1fr)` statt `1fr`, sonst sprengen Felder mit Löschknopf das Blatt.

## Code-Stil

- Sehr kompakter Stil wie im Bestand: kurze Namen, wenig Leerzeichen, Arrow-Functions, Einrückung mit einem Leerzeichen. Bestehenden Stil der jeweiligen Datei übernehmen, nicht umformatieren.
- Kommentare und JSDoc-Kurzbeschreibungen auf Deutsch; UI-Texte Deutsch (`de-DE`-Formatierung).
- Fachlogik ohne Browserbezug gehört nach `lib.js` und bekommt Unit-Tests.

## Tests

- Unit (`tests/unit/`): `node:test` + `assert/strict`; `db`-Tests mit `fake-indexeddb`.
- E2E (`tests/e2e/`): Playwright-core gegen Dev-Server, Viewport 390×844, `de-DE`, `Europe/Berlin`. Alle externen Dienste sind gemockt; unbekannte externe Hosts schlagen fehl. Hilfen in `support.mjs` (`launch`, `fill`, `setOffline`, `outbound`).
- Kein Test auf echtem iPhone/Safari vorhanden (siehe README-Checkliste).

## Dokumentation

`README.md` (Bedienung, Deployment, APIs), `docs/ARCHITEKTUR.md`, `docs/DATENMODELL.md`, `docs/ANFORDERUNGEN.md`, `docs/EINSCHRAENKUNGEN.md`, `docs/TESTBERICHT.md`. Bei Änderungen an Verhalten, Datenmodell oder Testzahlen die betroffenen Dokumente mitpflegen.

Hinweis: README erwähnt `.env.example`, die Datei fehlt weiter im Repository (`.gitignore` gibt es seit 6.1.0). `dist/` und `node_modules/` nicht committen.
