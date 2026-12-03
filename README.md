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

## Datenmodell (Schema v2, Object Stores)
`trips`, `places` (zentrale Orte & Ideen), `items` (Reiseplan; Felder date/time/endDate/end, optional `placeId`, `bookingId`), `bookings` (Segmente als Array; erzeugen ihre Plan-Einträge automatisch), `notes` (Bezug: item/booking/place oder allgemein), `tasks`, `packing`, `infos`, `docs` (Blobs, optional zu Buchung), `settings`.
Migration v1→v2 wandelt alte Notizfelder in Notizen um; Buchungen ohne Plan-Einträge werden beim ersten Start nachgezogen.
Zeiten sind Ortszeiten (keine Zeitzonenrechnung). Das Theme (Auto/Hell/Dunkel) wird pro Gerät gespeichert.

## Ortssuche (ohne Einrichtung, kostenlos)
Standardmäßig nutzt die App **Photon** (Namens-/Adresssuche) und **Overpass** (Kategorie-Suche, z. B. „Restaurant in Bangkok“, „Café in Chiang Mai“) mit OpenStreetMap-Daten, ohne Schlüssel und ohne Konto. Fotos kommen – wenn ein passender Artikel in der Nähe existiert – aus **Wikipedia/Wikimedia Commons** (frei lizenziert, Quelle wird angezeigt, lokal gespeichert). Für Restaurants o. ä. gibt es meist kein freies Foto: dort „Foto wählen“ (eigenes Bild, lokal).
Pflichtangabe: „© OpenStreetMap-Mitwirkende“ (steht in der App). Es werden nur Suchbegriffe an Photon/Overpass/Wikipedia gesendet, keine Reisedaten. Bitte die öffentlichen Server nicht übermäßig belasten (Fair Use); bei Bedarf eigene Instanz betreiben.

### Optional: Google Places
`worker.js` als Cloudflare Worker deployen (`wrangler secret put GOOGLE_PLACES_API_KEY`), URL in Einstellungen eintragen. Dann nutzt die Suche Google. Kosten und Bedingungen (Kartenpflicht, Speicherbegrenzung) beachten.

## Wetter / Kurse
Open-Meteo (Geocoding + Vorhersage, ohne Schlüssel, 16 Tage) und frankfurter.app. Letzte Daten bleiben offline mit Zeitstempel. Prüfe die Nutzungsbedingungen von Open-Meteo bei kommerzieller Nutzung.

## Backup
Einstellungen → Backup exportieren (JSON inkl. Dokumente). Wiederherstellung mit Validierung und Bestätigung. iOS kann PWA-Daten löschen – extern sichern.

## Stand und offene Punkte
Vorhanden: Reisen (Überschneidungswarnung, Titelbild-Upload lokal), Plan (Zeitkonflikte), Buchungen, Orte (manuell + kostenlose Suche + Fotos), Karte (einfache Offline-Punktansicht, keine Kacheln), Dokumente, Aufgaben, Packliste + Vorlagen, Infos, Kosten + Kurs, Wetter + Regenhinweise, globaler Kalender, ICS je Reise, PDF über Druckdialog („Als PDF sichern“), Backup/Restore, Beispieldaten.
Neu in dieser Version: Ort-zuerst-Ablauf (Suche → Plan/Unterkunft), Buchungen mit Segmenten und Check-in/-out über mehrere Tage, Notizen pro Eintrag + zentrale Notizliste, Titelbild automatisch (Wikimedia Commons, Zielname), feste Reiter-Leiste, Theme in den Einstellungen. Fehlt: echte Kartenkacheln, Online-Titelbildvorschläge, Erinnerungen/Push, ZIP-Export einzelner Reisen mit Auswahl, Backup-Passwort, Segmente als eigene Plan-Einträge, Timeline mit freien Zeitfenstern, Geräte-Tests (iPhone/iPad). Ungetestet im Browser: bitte auf dem iPhone prüfen.
