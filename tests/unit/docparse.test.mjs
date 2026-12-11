// Dokumente erkennen (docparse.js): ausschließlich erfundene Beispiele (Namen, Nummern, Preise), nie echte Belege.
import test from 'node:test';
import assert from 'node:assert/strict';
import{classify,parseDocument,parseFlight,parseTrain,parseRental,parseTicket,parseOther,dates,keepText,KINDS,DOC_KINDS}from '../../docparse.js';

const FLUG=`Buchungsbestätigung
Buchungscode (PNR): XK4P2Q
Passagier: MUSTERMANN/ERIKA FRAU
Flug LH 1234
Abflug: Frankfurt (FRA)   Fr, 16.07.2027   07:25
Ankunft: Lissabon (LIS)   Fr, 16.07.2027   09:40
Flug LH 1235
Abflug: Lissabon (LIS)    Fr, 23.07.2027   16:10
Ankunft: Frankfurt (FRA)  Fr, 23.07.2027   20:25
Handgepäck inklusive
Gesamtpreis: 312,40 EUR`;
const FLUG_EN=`Your e-ticket itinerary
Booking reference: 7QZ3MN
Passenger MUSTERMAN/MAX MR
FR 8123  21 Aug 2027
BER 06:15 → PMI 08:55
FR 8124  28 Aug 2027
PMI 09:30 → BER 12:10
Total amount paid: EUR 148.90`;
const ZUG=`Online-Ticket
Hinfahrt am 16.07.2027
Berlin Hbf\t16.07.\tab 08:04\tGl. 14
ICE 1601
München Hbf\t16.07.\tan 12:09\tGl. 22
Rückfahrt am 23.07.2027
München Hbf\t23.07.\tab 15:51\tGl. 21
ICE 1606
Berlin Hbf\t23.07.\tan 19:56\tGl. 12
Auftragsnummer: Q7W3K9
Sitzplatz: Wagen 5, Platz 61
Gesamtpreis: 119,80 €`;
const MIET=`Mietwagen-Bestätigung
Anbieter: Sixt
Reservierungsnummer: 8847-221-903
Abholung: Lissabon Flughafen (LIS)  Fr, 16.07.2027 um 10:00 Uhr
Rückgabe: Lissabon Flughafen (LIS)  Fr, 23.07.2027 um 10:00 Uhr
Fahrzeug: VW Polo oder ähnlich
Fahrzeugklasse: Kleinwagen, Vollkasko mit Haftungsreduzierung
Gesamtpreis 214,00 EUR`;
const TICKET=`E-Ticket
Veranstaltung: Oceanário de Lisboa
Datum: 18.07.2027
Einlass: 10:00 Uhr
Beginn: 10:30 Uhr
Ort: Esplanada D. Carlos I, Lissabon
Bestellnummer: 4711-0815
2 x Erwachsene à 19,00 EUR
Gesamt: 38,00 EUR`;
const HOTEL=`Hotel Seeblick Beispiel
Musterstraße 12 · 12345 Beispielstadt
Rechnung Nr. RE-2027-0815
Anreise: 14.07.2027
Abreise: 18.07.2027
2 Zimmer, 4 Nächte inkl. Frühstück
Gesamtbetrag: 482,50 EUR`;
const VERS=`Reiseversicherung Mustertarif
Versicherungsschein vom 12.06.2027
Police Nr. 99-123456
Auslandsreise-Krankenversicherung für 2 Personen`;

test('classify: erkennt die Art, sonst „sonstig“',()=>{
 for(const[t,k]of[[FLUG,'flug'],[FLUG_EN,'flug'],[ZUG,'zug'],[MIET,'mietwagen'],[TICKET,'ticket'],[HOTEL,'unterkunft'],[VERS,'sonstig'],['',  'sonstig'],['Einkaufsliste: Brot, Milch','sonstig']])
  assert.equal(classify(t).kind,k,`${k}: ${JSON.stringify(classify(t).scores)}`)});

test('dates: Angaben ohne Jahr bekommen das übergebene Jahr, mit Jahr bleibt unberührt',()=>{
 assert.deepEqual(dates('ab 16.07. und 18.07.2027',2027).map(x=>x.d),['2027-07-16','2027-07-18']);
 assert.deepEqual(dates('ab 16.07.',0).map(x=>x.d),[])});

test('Flug (deutsch): zwei Flüge mit Flughäfen, Datum, Zeiten, Code, Preis',()=>{
 const r=parseFlight(FLUG);
 assert.equal(r.kind,'flug');assert.equal(r.type,'Flug');assert.equal(r.segs.length,2);
 assert.deepEqual(r.segs[0],{from:'Frankfurt (FRA)',to:'Lissabon (LIS)',date:'2027-07-16',time:'07:25',endDate:'2027-07-16',end:'09:40',nr:'LH 1234'});
 assert.deepEqual(r.segs[1],{from:'Lissabon (LIS)',to:'Frankfurt (FRA)',date:'2027-07-23',time:'16:10',endDate:'2027-07-23',end:'20:25',nr:'LH 1235'});
 assert.equal(r.ref,'XK4P2Q');assert.equal(r.provider,'Lufthansa');assert.equal(r.price,312.4);assert.equal(r.cur,'EUR');assert.deepEqual(r.missing,[])});

test('Flug (englisch): Route „BER 06:15 → PMI 08:55“, Datum „21 Aug 2027“, bezahlt',()=>{
 const r=parseFlight(FLUG_EN);
 assert.equal(r.segs.length,2);
 assert.deepEqual(r.segs[0],{from:'BER',to:'PMI',date:'2027-08-21',time:'06:15',endDate:'2027-08-21',end:'08:55',nr:'FR 8123'});
 assert.equal(r.segs[1].date,'2027-08-28');assert.equal(r.ref,'7QZ3MN');assert.equal(r.provider,'Ryanair');
 assert.equal(r.price,148.9);assert.equal(r.paid,true)});

test('Flug: Nachtflug rollt das Ankunftsdatum, doppelte Flugnummer zählt einmal, Lücken werden gemeldet',()=>{
 const n=parseFlight('Flug LH 400  Fr, 16.07.2027\nFrankfurt (FRA) 22:50\nTokio (HND) 17:40\nZusammenfassung: LH 400');
 assert.equal(n.segs.length,1);assert.equal(n.segs[0].endDate,'2027-07-17');
 const l=parseFlight('Flug LH 77\nirgendwas');assert.ok(l.missing.includes('Datum')&&l.missing.includes('Abflugzeit')&&l.missing.includes('Flughäfen'));
 assert.ok(parseFlight('kein Flug hier').missing.includes('Flüge'))});

test('Zug: Fahrten aus „Bahnhof Datum ab/an Zeit“ mit Zugnummer, Auftragsnummer, Preis; Jahr aus dem Text',()=>{
 const r=parseTrain(ZUG);
 assert.equal(r.type,'Zug');assert.equal(r.segs.length,2);
 assert.deepEqual(r.segs[0],{from:'Berlin Hbf',to:'München Hbf',date:'2027-07-16',time:'08:04',endDate:'2027-07-16',end:'12:09',nr:'ICE 1601'});
 assert.deepEqual(r.segs[1],{from:'München Hbf',to:'Berlin Hbf',date:'2027-07-23',time:'15:51',endDate:'2027-07-23',end:'19:56',nr:'ICE 1606'});
 assert.equal(r.ref,'Q7W3K9');assert.equal(r.price,119.8);assert.equal(r.cur,'EUR');assert.equal(r.provider,'')});

test('Zug: Ersatz „A → B“ mit den ersten beiden Uhrzeiten, Jahr aus dem Aufruf',()=>{
 const r=parseTrain('Zugfahrt\nHamburg Hbf → Hannover Hbf\n12.03.2028\n09:12 / 10:20\nRB 4711',{});
 assert.equal(r.segs.length,1);assert.equal(r.segs[0].from,'Hamburg Hbf');assert.equal(r.segs[0].to,'Hannover Hbf');
 assert.deepEqual([r.segs[0].date,r.segs[0].time,r.segs[0].end,r.segs[0].nr],['2028-03-12','09:12','10:20','RB 4711']);
 const y=parseTrain('Bonn Hbf 05.04. ab 07:00\nKöln Hbf 05.04. an 07:30',{year:2029});
 assert.equal(y.segs[0].date,'2029-04-05')});

test('Mietwagen: Abholung/Rückgabe mit Ort, Datum, Zeit; Anbieter, Nummer, Fahrzeug, Preis',()=>{
 const r=parseRental(MIET);
 assert.equal(r.type,'Mietwagen');assert.deepEqual([r.date,r.time,r.endDate,r.end],['2027-07-16','10:00','2027-07-23','10:00']);
 assert.equal(r.provider,'Sixt');assert.equal(r.ref,'8847-221-903');assert.equal(r.price,214);
 assert.equal(r.title,'Sixt Mietwagen: Lissabon Flughafen (LIS), VW Polo oder ähnlich');assert.deepEqual(r.missing,[])});

test('Mietwagen: verschiedene Rückgabeorte, Ort in der Folgezeile, fehlende Angaben',()=>{
 const r=parseRental('Rental confirmation\nPick-up location\nPorto Airport\nPick-up date: 01.09.2027 09:30\nDrop-off: Faro Airport 08.09.2027 18:00\nTotal: 330,00 EUR');
 assert.equal(r.title,'Mietwagen: Porto Airport → Faro Airport');assert.deepEqual([r.date,r.time,r.endDate,r.end],['2027-09-01','09:30','2027-09-08','18:00']);
 const m=parseRental('Mietwagen\nirgendwas');assert.ok(m.missing.includes('Abholdatum')&&m.missing.includes('Rückgabedatum')&&m.missing.includes('Ort'))});

test('Ticket: Veranstaltung, Datum, Beginn (vor Einlass), Ort, Bestellnummer, Gesamtpreis',()=>{
 const r=parseTicket(TICKET);
 assert.equal(r.type,'Eintrittskarte');assert.equal(r.title,'Oceanário de Lisboa (Esplanada D. Carlos I, Lissabon)');
 assert.deepEqual([r.date,r.time,r.ref,r.price,r.cur],['2027-07-18','10:30','4711-0815',38,'EUR']);assert.deepEqual(r.missing,[])});

test('Ticket ohne Beschriftung: erste sinnvolle Zeile wird Titel, Anbieter wird erkannt',()=>{
 const r=parseTicket('GetYourGuide\nStadtführung Altstadt Beispielburg\n03.10.2027 um 14:00 Uhr\nTicket-Nr. GYG55X91\nPreis: 25,00 €');
 assert.equal(r.provider.toLowerCase(),'getyourguide');assert.deepEqual([r.date,r.time,r.ref,r.price],['2027-10-03','14:00','GYG55X91',25])});

test('Sonstiges: Art und Datum raten, Text bleibt durchsuchbar',()=>{
 const r=parseOther(VERS);assert.equal(r.kind,'sonstig');assert.equal(r.docKind,'Versicherung');assert.equal(r.date,'2027-06-12');assert.ok(r.title.startsWith('Reiseversicherung'));
 assert.equal(parseOther('nur Text ohne Hinweise').docKind,'Sonstiges');assert.ok(DOC_KINDS.includes(r.docKind));
 const k=keepText('Zeile  eins\r\n\r\n\r\nZeile\tzwei '+'x'.repeat(30000));assert.ok(k.length<=20000&&k.startsWith('Zeile eins\nZeile zwei'))});

test('parseDocument: wählt den Erkenner, Unterkunft läuft über die Rechnungs-Erkennung, Art lässt sich vorgeben',()=>{
 assert.equal(parseDocument(FLUG).kind,'flug');assert.equal(parseDocument(FLUG).segs.length,2);
 const h=parseDocument(HOTEL);assert.equal(h.kind,'unterkunft');assert.equal(h.type,'Unterkunft');
 assert.deepEqual([h.name,h.inDate,h.outDate,h.price,h.cur],['Hotel Seeblick Beispiel','2027-07-14','2027-07-18',482.5,'EUR']);
 assert.equal(parseDocument(HOTEL,{kind:'sonstig'}).kind,'sonstig');
 assert.equal(parseDocument(VERS).kind,'sonstig');assert.equal(KINDS.sonstig[0],null);assert.equal(KINDS.ticket[0],'Eintrittskarte')});

test('Erkennungsfehler der Texterkennung (Leerzeichen, Kleinbuchstaben) bringen nichts zum Absturz',()=>{
 for(const t of['', ' ', '\n\n', 'LH', 'LH 1', '(FRA)', 'ab 08:04', 'Abholung:', 'Datum:', '12.13.2027 99:99','\u0000�'+'x'.repeat(5000)])
  for(const k of['flug','zug','mietwagen','ticket','sonstig','unterkunft'])assert.doesNotThrow(()=>parseDocument(t,{kind:k}),`${k}: ${JSON.stringify(t).slice(0,30)}`)});
