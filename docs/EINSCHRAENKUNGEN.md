# Bekannte Einschränkungen und offene Punkte

Stand: Version 6.2.0. Diese Liste soll nichts beschönigen. Sie trennt (A) nicht Überprüftes, (B) Plattformgrenzen, (C) technische Grenzen der App und (D) bewusst nicht Umgesetztes.

## A. Nicht überprüft

1. **Kein Test auf echtem iPhone/Safari (WebKit).** Alle Browser-Tests laufen in Chrome (Linux, Viewport 390 × 844, Zeitzone Europe/Berlin). Die App nutzt nur Standard-Webtechnik (IndexedDB, Service Worker, Web-Crypto, `<dialog>`, Blob, Teilen über `navigator.share`/Download). Typische Safari-Unterschiede (Dialog-Verhalten, Teilen-Dialog, Datei-Download, Tastatur) sind **nicht** geprüft. Abnahmekriterium 16 („auf iPhone-Safari installiert und genutzt“) ist daher **offen**; die Checkliste dafür steht in der README.
   Bekannte Mindestvoraussetzung: Backups (und Reise-ZIPs) enthalten komprimierte Textdateien. Zum **Lesen** braucht der Browser `DecompressionStream` (Safari ab 16.4). Auf älterem iOS können Backups erstellt (dann unkomprimiert), aber von dort aus nicht aus einer komprimierten Datei wiederhergestellt werden; die App meldet das mit einem Hinweis.
2. **Externe Dienste nur mit nachgebildeten Antworten getestet** (Photon, Overpass, Wikipedia/Commons, Open-Meteo, frankfurter, OSM-Kacheln). Es gab hier keine Live-Abfragen an diese Dienste; die nachgebildeten Antworten folgen den dokumentierten Formaten, sind aber nicht gegen die echten Dienste geprüft. Ändert ein Dienst sein Format oder seine Bedingungen, kann die jeweilige Funktion ausfallen; die App meldet das und bleibt benutzbar.
3. **Google-Places-Proxy nie gegen die echte Google-API getestet** (kein Schlüssel). Getestet sind Anfrageprüfung, Herkunftsprüfung, Fehlerbehandlung und Antwortumwandlung mit nachgebildeten Antworten (Unit-Tests). Die erste echte Suche nach der Einrichtung ist der eigentliche Test.
4. **Keine Last-/Leistungsprüfung** mit sehr vielen Reisen, Einträgen oder großen Dokumenten. Alle Listen werden vollständig gerendert (keine Virtualisierung).
5. **Barrierefreiheit** (VoiceOver, Kontraste, Fokusführung) wurde nicht systematisch geprüft. Grundlagen sind vorhanden (echte Buttons/Labels, `<dialog>`, Hell/Dunkel), mehr nicht.
6. **Rechnungen einlesen (6.1.0): nur mit erfundenen Rechnungen getestet.** Die PDFs der Tests stammen aus eigenen HTML-Vorlagen (mit Chromium als PDF gedruckt), nicht aus echten Hotelprogrammen oder Buchungsportalen. Echte Layouts können abweichen, die Erkennung ist eine Heuristik. Außerdem ist pdf.js (Legacy-Build, Worker als Modul) **nicht auf iPhone/Safari geprüft**; fällt das Einlesen dort aus, meldet die App das und lässt die Felder von Hand ausfüllen.
7. **Neue Oberfläche (6.2.0): Optik nur in Chromium (hell und dunkel) von Hand angesehen.** Die Tests prüfen Struktur (Icons, Zähler, Kacheln, Menüs), nicht das Aussehen. Die Status-Schilder nutzen `color-mix()` (Safari ab 16.2; bei älteren Versionen bleibt ein neutrales graues Schild). Die Zähler an den Reitern kosten je Zeichnen fünf zusätzliche lokale Lesezugriffe; bei sehr großen Datenmengen nicht gemessen.
8. **Nur Deutsch.** Texte sind fest im Code; es gibt keine Sprachumschaltung. Das entspricht dem Auftrag („deutsche Oberfläche als erste Sprache“).

## B. Plattformgrenzen (iOS/Browser), die keine App beheben kann

1. **Erinnerungen sind nicht garantiert.** Eine PWA ohne eigenen Push-Server kann auf iOS im Hintergrund nichts auslösen. Was die App tut: fällige und anstehende Erinnerungen als Karten in der App; Mitteilungen/Timer nur, solange die App geöffnet ist; **Alarme in den ICS-Dateien**, die die Kalender-App zuverlässig auslöst. Für echte Pushes bräuchte es einen Server und Web-Push (Version 2+).
2. **Lokaler Speicher kann verschwinden.** Safari kann Website-Daten bei Speichermangel oder Inaktivität entfernen; installierte Home-Bildschirm-Apps sind laut Apple von der Löschung nach 7 Tagen ohne Nutzung ausgenommen, bei knappem Gerätespeicher aber nicht gegen Bereinigung geschützt. Nutzer können Website-Daten jederzeit löschen. Die App fragt `navigator.storage.persist()` an (Ergebnis liegt beim Browser), zeigt einen Backup-Hinweis nach 30 Tagen und meldet Schreib-/Speicherfehler sichtbar. **Ein Backup ist die einzige echte Absicherung.**
3. **Home-Bildschirm-App und Safari-Tab haben getrennten Speicher.** Daten, die im Tab angelegt wurden, fehlen in der installierten App (Lösung: Backup → Wiederherstellen).
4. **Kein Hintergrund-Sync, keine Geräte-Synchronisation, keine Konten.** Zwei Geräte bleiben unabhängig; Abgleich nur manuell über Backup/Reise-ZIP.
5. **Karten brauchen Internet.** Kartenkacheln werden nicht gespeichert (Nutzungsbedingungen des OSM-Kachelservers). Pins, Adressen, Koordinaten sind offline in den Listen verfügbar, nicht auf der Karte.
6. **Dateiablage auf iOS:** Backups werden über den Teilen-Dialog bzw. Download abgelegt; wohin Safari sie schreibt, bestimmt das Gerät.

## C. Technische Grenzen der App

1. **Zeiten ohne Zeitzonenlogik.** Orts­zeit am Reiseziel als Text; keine Umrechnung, keine Berechnung von Flugdauer über Zeitzonen. Über Mitternacht und mehrtägige Einträge wird korrekt gerechnet. ICS: „schwebende“ Zeiten (kein `TZID`).
2. **Kalender** zeigt Einträge am Starttag, mehrtägige Unterkünfte/Mietwagen zusätzlich am Check-out-/Rückgabetag; nicht an jedem Tag dazwischen. Keine Wochenansicht, keine Synchronisation mit Kalender-Apps (nur ICS-Export).
3. **Keine automatische Reisezeitberechnung** (laut Auftrag). Transferzeiten fließen nur ein, wenn sie als Eintrag oder Dauer erfasst sind.
4. **Wetter:** Vorhersage bis 16 Tage im Voraus (Open-Meteo); liegt die Reise weiter in der Zukunft, werden die nächsten Tage gezeigt (mit Hinweis). Der Hinweis auf Wetteränderungen ist eine einfache Regel: Regenwahrscheinlichkeit ≥ 70 % an einem der nächsten 7 Tage bei Aktivität, Sehenswürdigkeit oder Ticket.
5. **Wechselkurse** sind Referenzkurse (Europäische Zentralbank über frankfurter bzw. Reservedienst), keine Zahlungs- oder Kartenkurse. Anzeige mit „ca.“. Nicht alle Währungen sind abgedeckt; fehlt ein Kurs, wird das angezeigt und die EUR-Summe entfällt.
6. **Kosten** gibt es nur an Buchungen (Betrag, Originalwährung, bezahlt/offen, Aufschlüsselung nach Buchungsart). Keine freien Ausgaben, kein Budget, kein Soll-Ist.
7. **PDF** ist ein einfaches Text-PDF (Helvetica, WinAnsi). Zeichen außerhalb von Latin-1 (Thai, Arabisch, Emoji …) werden weggelassen, „€“ erscheint als „EUR“. Kein Bildersatz im PDF.
8. **Backup:** vollständig im Arbeitsspeicher, kein ZIP64 (< 4 GB, praktisch deutlich weniger auf dem iPhone); Entpacklimit 1,5 GB. Die Verschlüsselung ist ein eigenes Format (AES-GCM, siehe `DATENMODELL.md`), **keine** ZIP-Verschlüsselung. Ein vergessenes Passwort lässt sich nicht zurücksetzen.
9. **Stationen** haben kein eigenes Bild (im Auftrag als optional genannt, **nicht umgesetzt**). Stationen lassen sich beim Anlegen einer Reise als kommagetrennte Liste erfassen und danach einzeln bearbeiten.
10. **Titelbild-Vorschläge** kommen aus Wikipedia/Wikimedia Commons über eine Suche nach dem Hauptziel. Die Treffer sind nicht immer „hochwertige Reisefotografie“; die Auswahl liegt beim Nutzer, eigene Bilder sind möglich. Lizenz-Link wird gespeichert und angezeigt.
11. **Ortssuche ohne Google:** Photon/Overpass liefern selten Fotos, Bewertungen und Öffnungszeiten. Für Fotos des konkreten Ortes ist der optionale Google-Proxy nötig (eigener Schlüssel, eigene Kosten). Google-Fotos werden nie gespeichert; offline erscheint stattdessen ein Wikipedia-Foto oder ein eigenes Bild, falls vorhanden (siehe README, Nutzungsbedingungen).
12. **Leaflet** hängt als globales Objekt `L` im Fenster (Bibliotheksstil). Der Karten-Code kapselt das in `map.js`.
13. **Mehrere offene Tabs/Fenster derselben App** werden nicht abgeglichen; bei einer Schema-Änderung schließt der ältere Tab seine Verbindung. Gleichzeitiges Bearbeiten in zwei Tabs kann Änderungen überschreiben (letzter Schreibvorgang gewinnt).
14. **Updates der App** kommen beim nächsten Start nach dem Neuveröffentlichen an (neuer Cache). Eine aktive Sitzung wird nicht zwangsweise neu geladen.
15. **Importierte Daten werden validiert, aber nicht inhaltlich bereinigt:** Ein manipuliertes Backup kann große oder unsinnige Texte enthalten. Weblinks aus Daten werden nur als `http(s)` ausgegeben; sonstiger Text wird escaped.
16. **Kein Rechte-/Zugriffsschutz in der App** (keine PIN). Wer das entsperrte Gerät benutzt, sieht die Daten; Dokumente liegen unverschlüsselt im Browser-Speicher. Backups können mit Passwort geschützt werden.
17. **Rechnung einlesen:** nur PDFs mit Textebene (kein Scan, kein Foto, keine OCR); nur die ersten sechs Seiten; Texte auf Deutsch und Englisch; Datumsangaben brauchen ein Jahr; je Rechnung eine Unterkunft. Beträge: größter Betrag der Gesamtzeile, bei mehreren Währungen entscheidet die Zeile. „Bezahlt“ wird nur aus Stichwörtern geraten. Name und Adresse stammen aus Briefkopf, Absenderzeile oder Fuß; die Anschrift des Gastes wird meist, aber nicht immer ausgeschlossen. Jede erkannte Angabe ist nur ein Vorschlag und muss geprüft werden. pdf.js macht die App um ca. 1,9 MB größer (liegt im Precache).

## D. Bewusst nicht umgesetzt (Version 2 und später laut Auftrag)

- Import von Buchungsbestätigungen per E-Mail, OCR für Fotos und Scans, andere Buchungsarten als Unterkunft (PDF mit Text: seit 6.1.0, siehe C.17)
- Offline-Karten, Offline-Routing, automatische Reisezeiten, Tagesrouten-Optimierung
- Budgetplanung, Soll-Ist-Vergleich, detaillierte Ausgabenverwaltung, Teilen von Kosten
- Bidirektionale Kalendersynchronisation
- Konten, Mehrgeräte-Sync, Zusammenarbeit mehrerer Personen, serverseitige Speicherung
- Push-Benachrichtigungen über einen Server
- Weitere Sprachen, Einheitenumschaltung (es gelten metrische Einheiten)
