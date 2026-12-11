# Datenmodell

Datenbank `reiseplaner` (IndexedDB), **Schema-Version 3**. Alle Datensätze haben ein Feld `id` (UUID, Zeichenkette) als Schlüssel. Datensätze einer Reise tragen `tripId` (Index `tripId`).
Zeiten: `date`/`start`/`end` = `JJJJ-MM-TT`, `time` = `HH:MM`, jeweils **Ortszeit am Reiseziel** ohne Zeitzone.

Die Felder sind aus den Formularen und dem Code abgeleitet. Weitere Felder können intern vorkommen (z. B. Zwischenspeicher); maßgeblich sind `db.js` und die Formulare.

## Stores

| Store | Inhalt | Wichtige Felder |
|---|---|---|
| `trips` | Reise | `name`, `dest`, `start`, `end`, `desc`, `remind` (Minuten vorher), `img` (Titelbild als Data-URL), `imgSrc` (Quelle des Bildes), `imgTried`, `demo` (Beispieldaten) |
| `stations` | Station einer Reise | `tripId`, `name`, `start`, `end`, `order`, `address`, `desc`, `placeId` (Verweis auf einen gespeicherten Ort), `lat`, `lon` |
| `items` | Eintrag im Reiseplan | `tripId`, `type`, `title`, `date`, `time`, `endDate`, `end` (Endzeit), `dur`, `stationId`, `placeId`, `bookingId`, `auto` (von Buchung erzeugt), `remind` |
| `bookings` | Buchung | `tripId`, `type`, `title`, `provider`, `ref`, `status`, `date`, `time`, `endDate`, `end`, `price`, `cur`, `paid`, `placeId`, `remind`, `segs` |
| `places` | Ort | `tripId`, `title`, `kind`, `cat`, `address`, `lat`, `lon`, `url`, `link`, `source` (Quelle der Idee), `phone`, `hours`, `rating`, `fav`, `img`, `imgSrc`, `src` (`osm` oder Google), `placeId` (**externe** Orts-ID des Suchdienstes), `photoRef` (nur Verweis auf ein Google-Foto, nie das Bild), `updated` (Abrufzeitpunkt) |
| `tasks` | Aufgabe | `tripId`, `title`, `due`, `done`, `remind`, `bookingId`, `stationId` |
| `packing` | Packstück | `tripId`, `title`, `cat`, `done` |
| `infos` | Wichtige Information | `tripId`, `title`, `cat`, `text`, `docId`, `fav` |
| `docs` | Dokument (PDF/Bild) | `tripId`, `name`, `type`, `buf` (Datei als ArrayBuffer; seit 6.3.2, im Arbeitsspeicher als `blob`) samt `size` (Bytes), `bookingId`, `segId`; optional (seit 6.3.0, ohne Schema-Änderung): `kind` (Art, z. B. Rechnung, Buchungsbestätigung, Ticket), `date` (Datum des Dokuments), `text` (erkannter Text, höchstens 20000 Zeichen, durchsuchbar) |
| `notes` | Notiz | `tripId`, `text`, `refType`, `refId` (Bezug auf Eintrag/Buchung/Ort/…), `created` |
| `settings` | Schlüssel-Wert (`{id, v}`) | siehe unten |

**Achtung, Namensgleichheit:** `placeId` bedeutet in `items`, `bookings`, `stations` den Verweis auf einen *lokalen* Ort (`places.id`), im Ort selbst dagegen die *externe* ID des Suchdienstes.

**Dokument einlesen (seit 6.1.0 als „Rechnung einlesen“, seit 6.3.0 für mehrere Arten):** Der Ablauf braucht keine Schema-Änderung; die optionalen Dokumentfelder `kind`, `date` und `text` haben keinen Index, ältere Dokumente und Backups ohne sie bleiben gültig. Er legt in einer Transaktion je nach Art an: bei einer Unterkunft einen Ort (`kind` und `cat` „Unterkunft“, `src` „manual“), eine Buchung (`type` „Unterkunft“, `placeId` = lokale Orts-ID), deren automatische Plan-Einträge und ein Dokument (`bookingId`); bei Flug, Zug, Mietwagen oder Ticket die Buchung (Flug/Zug mit Segmenten), die Plan-Einträge und das Dokument; bei einem sonstigen Dokument nur das Dokument.

### Buchungssegmente (`bookings.segs[]`)
`{id, from, to, date, time, endDate, end, nr}` – Abfahrtsort, Ziel, Abfahrt Datum/Zeit, Ankunft Datum/Zeit, Nummer (Flug, Zug …). Die Segment-`id` ist stabil; Dokumente verweisen mit `segId` darauf. Typen mit Segmenten: Flug, Zug, Bus, Fähre, Transfer.
Pro Segment (und für Unterkunft/Mietwagen als Start und Rückgabe/Check-out) erzeugt die App Plan-Einträge (`items` mit `auto:true`, `bookingId`). Beim Speichern der Buchung werden sie aktualisiert, beim Löschen der Buchung entfernt.

### Einstellungen (`settings`)
| id | Inhalt |
|---|---|
| `eur`, `proxy`, `googleMap` | EUR-Umrechnung, Adresse des Google-Proxys, Google-Orte auf der Karte (**gerätebezogen**, bleiben beim „Alles ersetzen“ erhalten) |
| `lastBackup` | Zeitpunkt des letzten Backups |
| `rates` | letzte Wechselkurse mit Datum |
| `tpl` | Packlisten-Vorlagen |
| `remAck` | quittierte Erinnerungen |
| `wx:<tripId>` | Wetter-Zwischenspeicher je Reise (wird **nicht** gesichert) |

Außerhalb der Datenbank, im `localStorage` des Geräts (und damit **nicht** im Backup): `theme` (Hell/Dunkel/Automatisch) und `tripSort` (Sortierung der Startseite).

## Beziehungen und Löschregeln

```
trips 1─n stations, items, bookings, places, tasks, packing, infos, docs, notes
bookings 1─n segs (eingebettet);  bookings 1─n items (auto);  bookings 1─n docs
places ─ items / bookings / stations (placeId)
stations ─ items / tasks (stationId)
infos ─ docs (docId);  notes ─ beliebiger Datensatz (refType, refId)
```

- **Reise löschen**: alle Datensätze mit `tripId` und der Wetter-Zwischenspeicher in **einer** Transaktion.
- **Ort löschen**: Verweise `placeId` in Einträgen, Buchungen, Stationen werden geleert, Einträge bleiben. Zugehörige Notizen entfallen.
- **Buchung löschen**: automatisch erzeugte Plan-Einträge entfallen; Verweise von Aufgaben/Dokumenten werden geleert (Dokumente bleiben an der Reise).
- **Station löschen**: Verweise in Einträgen/Aufgaben werden geleert.
- **Dokument löschen**: Verweis `docId` in Infos wird geleert.
- Notizen mit Bezug auf den gelöschten Datensatz werden mitgelöscht.

Diese Regeln prüft ein Browser-Test („Löschen mit Aufräumen“, „Reise löschen“ ohne Reste in allen Stores).

## Migrationen

| Von → Nach | Änderung |
|---|---|
| 1 → 2 | Ein Datum je Eintrag wird zu Start/Ende mit Datum und Uhrzeit; Buchungen bekommen Segmente; neuer Store `notes` |
| 2 → 3 | Stationen werden eigene Datensätze (vorher Textliste in der Reise); Segmente erhalten stabile IDs; Textfeld `note` an Einträgen/Buchungen/Orten wird zu einer Notiz im Store `notes` |

Die Umwandlung der Datenstruktur (`upgradeData`, `up1to2`, `up2to3`) ist von IndexedDB getrennt. Dadurch durchlaufen **importierte Backups älterer Schemas dieselbe Umwandlung** wie die lokale Datenbank. Unit-Tests decken beides ab (inkl. Backup mit Schema 2 und `note`-Feldern). Eine neuere Schema-Version in einem Backup wird abgelehnt (mit Hinweis, die App zu aktualisieren).

## Backup-Format

ZIP-Datei (oder verschlüsselt, siehe unten):

```
manifest.json   {format:'reiseplaner-backup', formatVersion:1, schema:3, app, exportedAt, counts:{store:n}, files:n}
data.json       {trips:[…], stations:[…], items:[…], … settings:[…]}   (ohne Dateien und ohne Bild-Data-URLs)
LIESMICH.txt    Kurzbeschreibung für Menschen
files/docs/<id>-<name>   Dokumente als Originaldateien
files/img/<store>-<id>.<ext>   lokal gespeicherte Bilder (Reisen, Orte und Stationen, soweit vorhanden)
```

- In `data.json` verweisen `docs[].file` und `*.imgFile` auf die Dateien im ZIP. Beim Einlesen werden daraus wieder Blobs bzw. Data-URLs.
- **Verschlüsselt** (`.rpbk`): `"RPBK"` (4 Byte) · Version (1 Byte) · Iterationen (4 Byte) · Salz (16 Byte) · IV (12 Byte) · AES-256-GCM-Chiffretext mit Tag des kompletten ZIP. Schlüssel: PBKDF2-SHA-256, 250.000 Runden (beim Lesen sind 1 bis 5 Mio. zulässig). Falsches Passwort oder beschädigte Datei → Fehlermeldung, nichts wird verändert.
- **Altformat** (`.json`, Schema 1/2 der Vorversion) wird erkannt, migriert und wie ein Backup behandelt.
- **Nicht** gesichert: Wetter-Zwischenspeicher (`wx:*`), Google-Fotos (nur `photoRef` als Verweis).
- **Prüfung vor dem Import**: Beim Entpacken muss jeder in `data.json` genannte Anhang im ZIP liegen (sonst Fehler mit Namen). `checkBackup` prüft Format, Formatversion, Schema ≤ 3, dass jeder Bereich ein Array ist, dass jeder Datensatz eine ID hat, dass Reisen Name sowie Start und Ende im Format `JJJJ-MM-TT` haben. Datensätze ohne zugehörige Reise werden mit Warnung verworfen, ungültige Datumsangaben in Einträgen/Buchungen/Aufgaben geleert (Warnung). Nicht geprüft werden: Eindeutigkeit der IDs und Übereinstimmung mit `manifest.counts` (dieses dient nur der Information). Ergebnis: Vorschau (Reisen, Zahl der Datensätze, Dokumentgröße) oder verständliche Fehlermeldung.
- **Übernehmen**: *Hinzufügen* (`mergeAll`: vorhandene Reisen mit gleicher ID bleiben samt Inhalt unverändert; nur Neues kommt hinzu; Packlisten-Vorlagen werden zusammengeführt) oder *Alles ersetzen* (`replaceAll`: Löschen und Schreiben in einer Transaktion). Gerätebezogene Einstellungen bleiben erhalten.
- **Einzelne Reise teilen** (`share.js`): gleiches Format mit nur dieser Reise.

Grenzen: kein ZIP64 (einzelne Datei und Gesamtgröße < 4 GB), Backup wird im Arbeitsspeicher aufgebaut, beim Einlesen gilt ein Limit von 1,5 GB entpackter Größe.
