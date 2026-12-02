# Reiseplaner (PWA, offline-first)

Reisezentrierte Planungs-App für iPhone/iPad/Desktop. Alle Daten liegen lokal in IndexedDB; kein Konto, keine Cloud.

## Technik-Entscheidung
Vanilla JavaScript (ES-Module) + IndexedDB + Service Worker, **ohne Build-Schritt und ohne Abhängigkeiten**.
Begründung: minimale Wartungslast, offline sofort lauffähig, Projektordner = Produktionsversion. Bei wachsendem Umfang ist ein Umstieg auf Vite + TypeScript möglich; `db.js` kapselt den Datenzugriff.

## Start (lokal)
```
cd reiseplaner
python3 -m http.server 8080      # oder: npx serve .
```
Öffnen: http://localhost:8080 (Service Worker läuft auf localhost/HTTPS).

## Deployment
Den Ordner unverändert auf einen HTTPS-Static-Host laden (GitHub Pages, Netlify, Cloudflare Pages, eigener Server).
iPhone: Safari öffnen → Teilen → „Zum Home-Bildschirm“. Danach einmal online starten, damit die App-Shell gecacht wird.
Bei Änderungen an Dateien `V` in `sw.js` erhöhen.

## Projektstruktur (alle Dateien auf einer Ebene)
`index.html`, `manifest.webmanifest`, `sw.js` (Offline-Shell; bei Änderungen `V` erhöhen), `app.js` (UI + Fachlogik), `db.js` (IndexedDB, `VERSION`, `MIGRATIONS`), `style.css`, `icon-*.png`, `worker.js` + `wrangler.toml` (Places-Proxy), `.env.example`.

## Datenmodell (Object Stores)
`trips`, `items`, `bookings` (Segmente als Textliste), `places`, `tasks`, `packing`, `infos`, `docs` (Blobs), `settings` (Wechselkurse, Wetter-Cache, Vorlagen, Proxy-URL, Backup-Zeitpunkt).

## Ortssuche (Google Places) einrichten
1. `npm i -g wrangler`, `wrangler secret put GOOGLE_PLACES_API_KEY`, `ALLOWED_ORIGIN` in `wrangler.toml` setzen, `wrangler deploy`.
2. Worker-URL in der App unter Einstellungen → Ortssuche-Proxy eintragen.
Place ID, Name, Adresse, Koordinaten werden gespeichert. Fotos werden nur online über den Proxy geladen (nicht gespeichert). **Prüfe die aktuellen Google-Bedingungen** (u. a. zeitliche Begrenzung beim Speichern von Koordinaten und Pflicht zur Quellenangabe) und passe das ggf. an; ich habe sie hier nicht abschließend geprüft.

## Wetter / Kurse
Open-Meteo (Geocoding + Vorhersage, ohne Schlüssel, 16 Tage) und frankfurter.app. Letzte Daten bleiben offline mit Zeitstempel. Prüfe die Nutzungsbedingungen von Open-Meteo bei kommerzieller Nutzung.

## Backup
Einstellungen → Backup exportieren (JSON inkl. Dokumente). Wiederherstellung mit Validierung und Bestätigung. iOS kann PWA-Daten löschen – extern sichern.

## Stand und offene Punkte
Vorhanden: Reisen (Überschneidungswarnung, Titelbild-Upload lokal), Plan (Zeitkonflikte), Buchungen, Orte (manuell + Places-Suche), Karte (einfache Offline-Punktansicht, keine Kacheln), Dokumente, Aufgaben, Packliste + Vorlagen, Infos, Kosten + Kurs, Wetter + Regenhinweise, globaler Kalender, ICS je Reise, PDF über Druckdialog („Als PDF sichern“), Backup/Restore, Beispieldaten.
Fehlt: echte Kartenkacheln, Online-Titelbildvorschläge, Erinnerungen/Push, ZIP-Export einzelner Reisen mit Auswahl, Backup-Passwort, Segmente als eigene Plan-Einträge, Timeline mit freien Zeitfenstern, Geräte-Tests (iPhone/iPad). Ungetestet im Browser: bitte auf dem iPhone prüfen.
