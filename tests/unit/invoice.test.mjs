import test from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../../invoice.js';

// Alle Beispiele sind erfunden (Namen, Adressen, Nummern); sie bilden typische Aufbauten nach.
const HOTEL_DE=`Hotel Seeblick GmbH
Seestraße 12
83700 Rottach-Egern
Tel. +49 8022 12345 · info@seeblick.example · www.seeblick.example

Herr Max Mustermann
Beispielweg 5
10115 Berlin

Rechnung
Rechnungsnummer: 2026-00123 Rechnungsdatum: 05.08.2026
Anreise: 01.08.2026 ab 15:00 Uhr Abreise: 05.08.2026 bis 11:00 Uhr
Doppelzimmer 4 Nächte x 120,00 € 480,00 €
Frühstück 4 x 15,00 € 60,00 €
Summe netto 504,67 €
MwSt 7 % 35,33 €
Gesamtbetrag 540,00 €
Bitte überweisen Sie den Betrag innerhalb von 14 Tagen.
Hotel Seeblick GmbH · Geschäftsführer Anna Beispiel · USt-IdNr. DE123456789`;

const PENSION=`Pension Alpenblick · Dorfstr. 3 · 87561 Oberstdorf
Frau Erika Muster
Musterstraße 1
80331 München
Rechnung Nr. 4711
Aufenthalt: 14.09.-18.09.2026 (4 Übernachtungen)
Übernachtung mit Frühstück 4 x 114,00 EUR 456,00 EUR
Rechnungsbetrag: EUR 456,00
Der Betrag wurde bezahlt.`;

const BOOKING=`Booking.com
Confirmation number: 1234567890
Property: Sukhumvit Boutique Hotel
Address: 123 Sukhumvit Road, Khlong Toei, Bangkok 10110, Thailand
Phone: +66 2 123 4567
Check-in Fri, 14 Aug 2026 from 15:00
Check-out Tue, 18 Aug 2026 until 11:00
Total price THB 12,800
You will pay at the property.`;

const TABELLE=`Villa Sonnenhof
Sonnenweg 7
79098 Freiburg
Anreise\tAbreise\tNächte
03.10.2026\t06.10.2026\t3
Position\tNetto\tMwSt\tBrutto
Zimmer\t300,00\t21,00\t321,00
Summe brutto\t\t389,50`;

test('parseInvoice: deutsche Hotelrechnung mit Briefkopf', () => {
  const r = V.parseInvoice(HOTEL_DE);
  assert.equal(r.name, 'Hotel Seeblick GmbH');
  assert.equal(r.address, 'Seestraße 12, 83700 Rottach-Egern');
  assert.equal(r.inDate, '2026-08-01'); assert.equal(r.inTime, '15:00');
  assert.equal(r.outDate, '2026-08-05'); assert.equal(r.outTime, '11:00');
  assert.equal(r.price, 540); assert.equal(r.cur, 'EUR');
  assert.equal(r.ref, '2026-00123');
  assert.equal(r.url, 'https://www.seeblick.example');
  assert.equal(r.phone, '+49 8022 12345');
  assert.equal(r.paid, false);
  assert.deepEqual(r.missing, []);
});

test('parseInvoice: Absenderzeile, Zeitraum und „bezahlt“', () => {
  const r = V.parseInvoice(PENSION);
  assert.equal(r.name, 'Pension Alpenblick');
  assert.equal(r.address, 'Dorfstr. 3, 87561 Oberstdorf');
  assert.equal(r.inDate, '2026-09-14'); assert.equal(r.outDate, '2026-09-18');
  assert.equal(r.price, 456); assert.equal(r.cur, 'EUR');
  assert.equal(r.ref, '4711');
  assert.equal(r.paid, true);
});

test('parseInvoice: englische Bestätigung einer Plattform', () => {
  const r = V.parseInvoice(BOOKING);
  assert.equal(r.name, 'Sukhumvit Boutique Hotel');
  assert.equal(r.address, '123 Sukhumvit Road, Khlong Toei, Bangkok 10110, Thailand');
  assert.equal(r.provider, 'Booking.com');
  assert.equal(r.ref, '1234567890');
  assert.equal(r.inDate, '2026-08-14'); assert.equal(r.inTime, '15:00');
  assert.equal(r.outDate, '2026-08-18'); assert.equal(r.outTime, '11:00');
  assert.equal(r.price, 12800); assert.equal(r.cur, 'THB');
  assert.equal(r.paid, false, '„pay at the property“ ist nicht bezahlt');
  assert.equal(r.url, '');
});

test('parseInvoice: Spaltenüberschriften mit Daten in der Zeile darunter', () => {
  const r = V.parseInvoice(TABELLE);
  assert.equal(r.name, 'Villa Sonnenhof');
  assert.equal(r.inDate, '2026-10-03'); assert.equal(r.outDate, '2026-10-06');
  assert.equal(r.price, 389.5, 'größter Betrag der Summenzeile, nicht die Steuer');
});

test('Rechnungsdatum und Fälligkeit werden nicht als Aufenthalt gelesen', () => {
  const s = V.stay('Rechnungsdatum: 10.08.2026\nZahlbar bis 24.08.2026\nAnreise: 01.08.2026\nAbreise: 05.08.2026');
  assert.equal(s.in, '2026-08-01'); assert.equal(s.out, '2026-08-05');
  const o = V.stay('Rechnungsdatum 10.08.2026 bis 24.08.2026');
  assert.equal(o.in, ''); assert.equal(o.out, '');
});

test('Abreise aus Anreise und Nächten ableiten', () => {
  const s = V.stay('Anreise: 28.12.2026\n5 Nächte');
  assert.equal(s.out, '2027-01-02'); assert.equal(s.nights, 5);
});

test('Datumsformate', () => {
  const f = t => V.findDates(t).map(d => d.d);
  assert.deepEqual(f('1. August 2026'), ['2026-08-01']);
  assert.deepEqual(f('01.08.26'), ['2026-08-01']);
  assert.deepEqual(f('2026-08-01'), ['2026-08-01']);
  assert.deepEqual(f('01/08/2026'), ['2026-08-01'], 'europäisch: Tag/Monat');
  assert.deepEqual(f('08/21/2026'), ['2026-08-21'], 'zweite Zahl über 12: Monat/Tag');
  assert.deepEqual(f('Fr., 14. Aug. 2026'), ['2026-08-14']);
  assert.deepEqual(f('Aug 14, 2026'), ['2026-08-14']);
  assert.deepEqual(f('3rd March 2027'), ['2027-03-03']);
  assert.deepEqual(f('31.02.2026'), [], 'ungültiges Datum');
  assert.deepEqual(f('Version 1.2.3'), []);
  assert.equal(V.iso(2026, 2, 29), ''); assert.equal(V.iso(2028, 2, 29), '2028-02-29');
});

test('Zeitraum ohne Jahr beim ersten Datum, auch über den Jahreswechsel', () => {
  assert.deepEqual(V.stay('Aufenthalt 28.12.-02.01.2027'), { in: '2026-12-28', out: '2027-01-02', inT: '', outT: '', nights: 0 });
  assert.equal(V.stay('Zeitraum: 05.08. bis 09.08.2026').in, '2026-08-05');
});

test('Zahlen in deutscher und englischer Schreibweise', () => {
  const c = [['480,00', 480], ['480.00', 480], ['1.234,50', 1234.5], ['1,234.50', 1234.5], ['4.800', 4800], ['4,800', 4800], ['12,800', 12800], ["1'234.50", 1234.5], ['1.234.567', 1234567], ['5', 5], ['0,5', 0.5]];
  for (const [s, v] of c) assert.equal(V.num(s), v, s);
  assert.equal(V.num('abc'), null);
});

test('Betrag: Währungszeichen, Gesamtzeile gewinnt gegen Einzelposten und Steuer', () => {
  assert.deepEqual(V.total('Zimmer 120,00 €\nFrühstück 15,00 €\nGesamt 135,00 €'), { price: 135, cur: 'EUR' });
  assert.deepEqual(V.total('Total: $1,234.50 incl. VAT 19.00'), { price: 1234.5, cur: 'USD' });
  assert.deepEqual(V.total('Gesamtbetrag\n2.480,00 CHF'), { price: 2480, cur: 'CHF' }, 'Betrag in der Zeile darunter');
  assert.deepEqual(V.total('Anzahlung 100,00 €\nGesamtbetrag 400,00 €'), { price: 400, cur: 'EUR' });
  assert.deepEqual(V.total('Summe netto 100,00 €'), { price: 100, cur: 'EUR' }, 'ohne Gesamtzeile: größter Betrag mit Währung');
  assert.deepEqual(V.total('Hallo Welt'), { price: null, cur: '' });
});

test('Datumszahlen werden nicht als Betrag gelesen', () => {
  assert.deepEqual(V.total('Gesamtbetrag zum 05.08.2026: 540,00 EUR'), { price: 540, cur: 'EUR' });
  assert.deepEqual(V.amounts('01.08.2026'), []);
});

test('Buchungsnummer hat Vorrang vor der Rechnungsnummer', () => {
  assert.equal(V.parseInvoice('Rechnungsnummer: R-2026-77\nBuchungsnummer: BK99812').ref, 'BK99812');
  assert.equal(V.parseInvoice('Rechnungsnummer: R-2026-77').ref, 'R-2026-77');
  assert.equal(V.parseInvoice('Rechnungsnummer: Datum').ref, '', 'ohne Ziffer keine Nummer');
});

test('Name: Beschriftung und Briefkopf, Empfänger wird nicht verwechselt', () => {
  const r = V.place('Rechnung\nHerr Hans Hotelier\nHauptstraße 1\n10115 Berlin\nUnterkunft: Haus Meerblick');
  assert.equal(r.name, 'Haus Meerblick');
  assert.equal(r.address, '', 'die Anschrift des Gastes ist keine Adresse der Unterkunft');
});

test('Adresse im Fuß der Rechnung, wenn der Briefkopf keine hat', () => {
  const r = V.place('Gästehaus Rosengarten\nRechnung\nFrau Eva Gast\nGartenweg 2\n12345 Musterstadt\n\nPosition Preis\n\nGästehaus Rosengarten, Rosenstraße 9\n98765 Beispieldorf\nIBAN DE00 0000 0000 0000 0000 00');
  assert.equal(r.name, 'Gästehaus Rosengarten');
  assert.equal(r.address, 'Rosenstraße 9, 98765 Beispieldorf');
});

test('Unlesbarer Text: nichts erkannt, kein Absturz', () => {
  for (const t of ['', '   ', '%%%\n§§§', null, undefined]) {
    const r = V.parseInvoice(t);
    assert.equal(r.inDate, ''); assert.equal(r.price, null); assert.equal(r.paid, false);
    assert.ok(r.missing.includes('Preis'));
  }
});

test('layoutText: Zeilen nach Höhe, Spalten nach Abstand', () => {
  const it = (str, x, y, w = str.length * 5, h = 10) => ({ str, x, y, w, h });
  const t = V.layoutText([[it('Gesamt', 50, 600), it('540,00', 400, 600), it('Hotel', 50, 700), it('Seeblick', 85, 700), it('Seestraße 12', 50, 680), it('x', 50, 660, 5, 10)]]);
  assert.equal(t, 'Hotel Seeblick\nSeestraße 12\nx\nGesamt\t540,00\n');
  assert.equal(V.layoutText([[it('Rech', 50, 700), it('nung', 70, 700)]]), 'Rechnung\n', 'nahtlos anschließende Teile bleiben ein Wort');
  assert.equal(V.layoutText([[it('Zeile', 50, 700.8), it('eins', 90, 700)]]), 'Zeile eins\n', 'leichte Höhenabweichung bleibt in einer Zeile');
});

test('layoutText und parseInvoice zusammen', () => {
  const rows = [['Hotel Test', 50, 780], ['Teststraße 1', 50, 765], ['10115 Berlin', 50, 750], ['Anreise', 50, 700], ['01.08.2026', 150, 700], ['Abreise', 300, 700], ['05.08.2026', 380, 700], ['Gesamtbetrag', 50, 650], ['99,00 €', 400, 650]];
  const r = V.parseInvoice(V.layoutText([rows.map(([str, x, y]) => ({ str, x, y, w: str.length * 5, h: 10 }))]));
  assert.equal(r.name, 'Hotel Test'); assert.equal(r.address, 'Teststraße 1, 10115 Berlin');
  assert.equal(r.inDate, '2026-08-01'); assert.equal(r.outDate, '2026-08-05'); assert.equal(r.price, 99);
});

test('Überschrift vor der Gattungszeile ist der Name, Adresse mit Land, „Reservation: 123“', () => {
  const r = V.parseInvoice('CASA DEL MAR\nHotel & Restaurant · Calle Mayor 14 · 29600 Marbella, Spain\nReservation: 556677 | Confirmation of booking\nArrival: 2026-11-02 Departure: 2026-11-06\nTotal EUR 528.00');
  assert.equal(r.name, 'CASA DEL MAR');
  assert.equal(r.address, 'Calle Mayor 14, 29600 Marbella, Spain');
  assert.equal(r.ref, '556677');
  assert.equal(r.inDate, '2026-11-02'); assert.equal(r.outDate, '2026-11-06'); assert.equal(r.price, 528);
});

test('Mietvertragsnummer, Anzahlung wird nicht der Gesamtbetrag, „Paid by credit card“', () => {
  const r = V.parseInvoice('Objekt: Ferienwohnung Möwenblick\nAnreise: Sa., 05. September 2026, ab 16:00 Uhr\nAbreise: Sa., 12. September 2026, bis 10:00 Uhr\nGesamtpreis: 770,00 €\nMietvertrag Nr. FW-2026-17\nAnzahlung 150,00 € erhalten, Restbetrag bei Anreise.');
  assert.equal(r.ref, 'FW-2026-17'); assert.equal(r.price, 770); assert.equal(r.inTime, '16:00'); assert.equal(r.outTime, '10:00');
  assert.equal(V.parseInvoice('Grand Total THB 18,832.00\nPaid by credit card.').paid, true);
});

test('Texterkennung: Leerzeile zwischen Straße und Ort stört die Adresse nicht', () => {
  const r = V.parseInvoice('Hotel Seeblick Beispiel\n\nMusterstrasse 12\n\n12345 Beispielstadt\nRechnung Nr. RE-2027-0815\nAnreise: 04.02.2027\nAbreise: 08.02.2027\nGesamtbetrag: 482,50 EUR');
  assert.equal(r.address, 'Musterstrasse 12, 12345 Beispielstadt'); assert.equal(r.name, 'Hotel Seeblick Beispiel'); assert.equal(r.price, 482.5);
});

// ---- Spaltenlayout wie bei Buchungsportalen: ANREISE/ABREISE mit Tag, Monat, Wochentag und Uhrzeit untereinander (erfundene Angaben)
const booking = () => {
  // Wörter mit Position (y nach oben, wie im PDF); die Köpfe sind kleiner als die Zahlen darunter, ein Monat ist verlesen („JuLr“)
  const w = (str, x, y, wd = str.length * 7, h = 10) => ({ str, x, y, w: wd, h });
  return [
    w('Booking.com:', 20, 980), w('Bestätigung', 100, 980), w('Buchungsbestätigung', 560, 940, 150, 14),
    w('BUCHUNGSNUMMER:', 560, 920), w('2042.746.628', 680, 920, 80),
    w('ANREISE', 520, 850, 40, 7), w('ABREISE', 660, 850, 40, 7), w('NÄCHTE', 800, 850, 40, 7),
    w('VA', 60, 826, 14), w('Hotel', 190, 826, 35, 18), w('Hornung', 230, 826, 70, 18),
    w('14', 525, 826, 36, 24), w('25', 660, 826, 36, 24), w('2', 780, 826, 14, 24), w('11', 810, 826, 28, 24),
    w('Adresse:', 190, 800), w('Mornewegstr.', 250, 800, 80), w('43,', 335, 800, 20), w('64293', 360, 800, 40),
    w('JULI', 530, 799, 30, 9), w('JuLr', 668, 799, 30, 9),
    w('Darmstadt,', 190, 786, 70), w('Deutschland', 265, 786, 70), w('Samstag', 520, 779, 55, 10), w('Mittwoch', 655, 779, 55, 10),
    w('Telefon:', 190, 770), w('+49', 240, 770, 25), w('6151', 270, 770, 28), w('9266', 302, 770, 28),
    w('15:00', 515, 750, 32, 9), w('-', 552, 750, 5, 9), w('22:00', 563, 750, 32, 9), w('06:00', 653, 750, 32, 9), w('-', 692, 750, 5, 9), w('11:00', 702, 750, 32, 9),
    w('PREIS', 20, 700), w('2', 20, 680, 7), w('Zimmer', 30, 680, 45), w('€', 780, 680, 8), w('1411,21', 790, 680, 45),
    w('Preis', 20, 650, 50, 20), w('€', 770, 650, 12, 20), w('1.510', 785, 650, 60, 20),
    w('Wann', 20, 600), w('Sie', 55, 600, 20), w('zahlen', 80, 600, 40), w('müssen.', 125, 600, 45),
    w('Zimmer', 20, 560, 45), w('€', 780, 560, 8), w('755', 790, 560, 25)];
};

test('colLines: stark verlesene Monate („JUuLr“) und fehlende Monate werden über die Gegenseite ergänzt', () => {
  const mit = (a, b) => booking().map(p => (p.str === 'JULI' ? { ...p, str: a } : p.str === 'JuLr' ? { ...p, str: b } : p));
  const soll = 'Anreise: 14 Jul 15:00\nAbreise: 25 Jul 11:00';
  assert.equal(V.colLines([mit('JULI', 'JUuLr')]), soll, 'zwei Zeichen daneben, eindeutig Juli');
  assert.equal(V.colLines([mit('JULI', 'Xq%')]), soll, 'Abreise-Monat unlesbar: wie die Anreise');
  assert.equal(V.colLines([mit('Xq%', 'JULI')]), soll, 'Anreise-Monat unlesbar: wie die Abreise');
  assert.equal(V.colLines([mit('DEZ', 'Xq%')]).split('\n')[1], 'Abreise: 25 Dez 11:00');
  assert.equal(V.colLines([mit('Xq', 'Zz')]), '', 'beide unlesbar: nichts erfinden');
  // Wochentage und andere Wörter werden nicht für Monate gehalten
  assert.equal(V.colLines([mit('Samstag', 'Mittwoch')]), '');
});

test('colLines: Anreise und Abreise aus Spalten mit Tag, Monat, Wochentag, Uhrzeit (Abreise: Ende des Zeitraums)', () => {
  assert.equal(V.colLines([booking()]), 'Anreise: 14 Jul 15:00\nAbreise: 25 Jul 11:00');
  assert.equal(V.colLines([[{ str: 'Hallo', x: 1, y: 1, w: 30, h: 10 }]]), '', 'ohne Spaltenkopf nichts');
});

test('Spaltenlayout: Name, Adresse über zwei Zeilen, Daten mit Reisejahr, Preis aus „Preis € 1.510“', () => {
  const t = V.docText([booking()]), o = V.parseInvoice(t, { year: 2027 });
  assert.equal(o.name, 'Hotel Hornung', 'die Zelle mit „Hotel“, nicht das Rauschen links davon');
  assert.equal(o.address, 'Mornewegstr. 43, 64293 Darmstadt');
  assert.equal(o.phone, '+49 6151 9266'); assert.equal(o.ref, '2042.746.628');
  assert.deepEqual([o.inDate, o.inTime, o.outDate, o.outTime], ['2027-07-14', '15:00', '2027-07-25', '11:00']);
  assert.deepEqual([o.price, o.cur], [1510, 'EUR'], 'weder ein Satz aus dem Kleingedruckten noch ein Zimmerpreis');
  assert.deepEqual(o.missing, []);
});

test('findDates mit Jahr: „14 Juli“ und „14.07.“ ohne Jahr, nur wenn ein Jahr bekannt ist', () => {
  assert.deepEqual(V.findDates('Anreise: 14 Juli', 2027).map(x => x.d), ['2027-07-14']);
  assert.deepEqual(V.findDates('Anreise: 14.07.', 2027).map(x => x.d), ['2027-07-14']);
  assert.deepEqual(V.findDates('Anreise: 14 Juli'), [], 'ohne Jahr bleibt es ohne Datum');
  assert.deepEqual(V.findDates('Anreise: 14 Juli 2026', 2027).map(x => x.d), ['2026-07-14'], 'ein genanntes Jahr gilt');
  const o = V.parseInvoice('Hotel Test\nAnreise: 29 Dez\nAbreise: 3 Jan', { year: 2027 });
  assert.deepEqual([o.inDate, o.outDate], ['2027-12-29', '2028-01-03'], 'Jahreswechsel');
});

test('total: Sätze mit „Sie zahlen“ sind kein Gesamtbetrag; „Preis“ gilt nur ohne bessere Angabe', () => {
  assert.equal(V.total('Wie und wann Sie zahlen müssen.\nZimmer\t€ 755\nPreis\t€ 1.510').price, 1510);
  assert.equal(V.total('Preis pro Nacht\t€ 89,00\nGesamtbetrag\t€ 356,00').price, 356);
  assert.equal(V.total('Preis pro Nacht\t89,00 EUR').price, 89, 'ohne besseres: größter Betrag mit Währung');
});
