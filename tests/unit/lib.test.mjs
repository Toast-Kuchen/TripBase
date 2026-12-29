import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../../lib.js';

const row=(i,d=i.date,k='s',t=i.time||'')=>({i,d,k,t});

test('toMin ist unabhängig von Sommerzeit',()=>{
  assert.equal(L.toMin('2026-03-29','03:00')-L.toMin('2026-03-28','03:00'),1440);
  assert.equal(L.toMin('2026-10-25','03:00')-L.toMin('2026-10-24','03:00'),1440);
  assert.equal(L.toMin(''),null);
});
test('addDays über Monats- und Jahresgrenzen',()=>{
  assert.equal(L.addDays('2026-12-31',1),'2027-01-01');
  assert.equal(L.addDays('2026-03-01',-1),'2026-02-28');
  assert.equal(L.addDays('2028-02-28',1),'2028-02-29');
});
test('daysUntil und todayStr nutzen lokales Datum',()=>{
  assert.equal(L.daysUntil('2026-12-10','2026-12-03'),7);
  assert.equal(L.daysUntil('2026-12-01','2026-12-03'),-2);
  assert.equal(L.todayStr(new Date(2026,0,5,0,30)),'2026-01-05');
});
test('overlaps erkennt zeitliche Überschneidungen, ignoriert Ideen und Unterkünfte',()=>{
  const a={id:'a',type:'Aktivität',date:'2026-02-05',time:'09:00',end:'11:00'};
  const b={id:'b',type:'Aktivität',date:'2026-02-05',time:'10:30',end:'12:30'};
  const c={id:'c',type:'Aktivität',date:'2026-02-05',time:'12:30',end:'13:00'};
  const h={id:'h',type:'Unterkunft',date:'2026-02-05',time:'09:30',end:'10:30',endDate:'2026-02-08'};
  const i={id:'i',type:'Idee',date:'2026-02-05',time:'10:00'};
  assert.deepEqual([...L.overlaps([a,b,c,h,i])].sort(),['a','b']);
  const n={id:'n',type:'Flug',date:'2026-02-05',time:'22:00',end:'06:00',endDate:'2026-02-06'};
  const m={id:'m',type:'Transfer',date:'2026-02-06',time:'05:00',dur:30};
  assert.deepEqual([...L.overlaps([n,m])].sort(),['m','n']);
});
test('expand verteilt mehrtägige Einträge und lässt Ideen ohne Datum sichtbar',()=>{
  const hotel={id:'h',type:'Unterkunft',title:'Hotel',date:'2026-02-04',time:'14:00',endDate:'2026-02-07',end:'11:00'};
  const idee={id:'x',type:'Idee',title:'Nachtzug'};
  const act={id:'a',type:'Aktivität',title:'Tempel',date:'2026-02-05',time:'09:00'};
  const R=L.expand([idee,act,hotel]);
  assert.deepEqual(R.map(r=>[r.d,r.k,r.i.id]),[['2026-02-04','s','h'],['2026-02-05','c','h'],['2026-02-05','s','a'],['2026-02-06','c','h'],['2026-02-07','e','h'],['','s','x']]);
  assert.equal(L.rlabel(R[0]),'Check-in 14:00');assert.equal(L.rlabel(R[1]),'Übernachtung');assert.equal(L.rlabel(R[4]),'Check-out 11:00');
});
test('taskRows liefert nur offene Aufgaben mit Datum',()=>{
  const r=L.taskRows([{id:'1',title:'A',due:'2026-01-10'},{id:'2',title:'B',due:'2026-01-11',done:true},{id:'3',title:'C'}]);
  assert.equal(r.length,1);assert.equal(r[0].i.type,'Aufgabe');
});
test('dayGaps zeigt freie Zeitfenster ab 30 Minuten',()=>{
  const a=row({id:'a',type:'Aktivität',date:'2026-02-05',time:'09:00',end:'10:00'}),
        b=row({id:'b',type:'Aktivität',date:'2026-02-05',time:'12:30',end:'13:00'}),
        c=row({id:'c',type:'Aktivität',date:'2026-02-05',time:'13:10',end:'14:00'});
  const g=L.dayGaps([a,b,c]);
  assert.equal(g.get(b),150);assert.equal(g.has(c),false);assert.equal(g.has(a),false);
});
test('timelineLayout: Überlappungen nebeneinander, Einträge ohne Uhrzeit separat',()=>{
  const a=row({id:'a',type:'Aktivität',date:'2026-02-05',time:'09:00',end:'11:00'}),
        b=row({id:'b',type:'Aktivität',date:'2026-02-05',time:'10:30',end:'12:30'}),
        c=row({id:'c',type:'Aktivität',date:'2026-02-05',time:'14:00',end:'15:00'}),
        u=row({id:'u',type:'Aktivität',date:'2026-02-05'}),
        z=row({id:'z',type:'Idee',date:'2026-02-05',time:'08:00'});
  const T=L.timelineLayout([a,b,c,u,z]);
  assert.equal(T.untimed.length,2);
  const by=Object.fromEntries(T.blocks.map(x=>[x.r.i.id,x]));
  assert.equal(by.a.cols,2);assert.equal(by.b.cols,2);assert.notEqual(by.a.col,by.b.col);
  assert.equal(by.c.cols,1);assert.equal(by.c.col,0);
  assert.equal(T.lo,540);assert.equal(T.hi,900);
  assert.deepEqual(L.freeIntervals(T.blocks),[{from:750,to:840}]);
  const hot=row({id:'h',type:'Unterkunft',date:'2026-02-05',time:'14:00',endDate:'2026-02-08',end:'11:00'});
  assert.equal(L.timelineLayout([hot,a]).untimed.length,1,'Unterkunft stört die Timeline nicht');
});
test('Stationen: Zuordnung über Zeitraum, Override und Gruppierung',()=>{
  const st=[{id:'s1',name:'Bangkok',start:'2026-02-03',end:'2026-02-07'},{id:'s2',name:'Chiang Mai',start:'2026-02-08',end:'2026-02-12'},{id:'s3',name:'Ohne Zeit'}];
  assert.equal(L.stationFor('2026-02-09',st).id,'s2');assert.equal(L.stationFor('2026-03-01',st),null);
  const rows=[row({id:'1',date:'2026-02-04'}),row({id:'2',date:'2026-02-09'}),row({id:'3',date:'2026-02-09',stationId:'s3'}),row({id:'4',date:'2026-03-01'})];
  const g=L.groupByStation(rows,st);
  assert.deepEqual(g.map(x=>[x.title,x.rows.length]),[['Bangkok',1],['Chiang Mai',1],['Ohne Zeit',1],['Ohne Station',1]]);
  assert.deepEqual(L.sortStations([st[2],st[1],st[0]]).map(s=>s.id),['s1','s2','s3']);
});
test('guessKind ordnet OSM-Kategorien Ideen-Arten zu',()=>{
  assert.equal(L.guessKind('restaurant'),'Restaurant');assert.equal(L.guessKind('cafe'),'Café');
  assert.equal(L.guessKind('Hotel'),'Unterkunft');assert.equal(L.guessKind('museum'),'Sehenswürdigkeit');assert.equal(L.guessKind(''),'Sonstiges');
});
test('Erinnerungen: Abreise, Check-in/-out, Aufgaben; fällig und anstehend',()=>{
  const data={trips:[{id:'t',name:'Thailand',start:'2026-02-03',remind:'1440'}],
   items:[{id:'h',tripId:'t',type:'Unterkunft',title:'Hotel',date:'2026-02-04',time:'14:00',endDate:'2026-02-08',end:'11:00',remind:'60'},{id:'a',tripId:'t',type:'Aktivität',title:'Tempel',date:'2026-02-05',time:'09:00',remind:''}],
   tasks:[{id:'k',tripId:'t',title:'Pass',due:'2026-01-10',remind:'1440'},{id:'k2',tripId:'t',title:'fertig',due:'2026-01-10',remind:'60',done:true}]};
  const R=L.collectReminders(data);
  assert.deepEqual(R.map(r=>r.key),['k:k','t:t','i:h:s','i:h:e']);
  assert.equal(R.find(r=>r.key==='i:h:s').at,L.toMin('2026-02-04','13:00'));
  assert.equal(R.find(r=>r.key==='t:t').at,L.toMin('2026-02-02','08:00'));
  const now=L.toMin('2026-01-10','10:00')-1; // k:k ist 1 Minute vor Fälligkeit 09:00-1 Tag -> längst fällig
  const s=L.splitReminders(R,L.toMin('2026-01-09','10:00'),{});
  assert.deepEqual(s.due.map(r=>r.key),['k:k']);
  const s2=L.splitReminders(R,L.toMin('2026-01-09','10:00'),{ack:new Set(['k:k@'+L.toMin('2026-01-09','09:00')])});
  assert.equal(s2.due.length,0);
  assert.ok(s.upcoming.length===0&&now>0);
  const s3=L.splitReminders(R,L.toMin('2026-02-01','08:00'),{});
  assert.deepEqual(s3.upcoming.map(r=>r.key),['t:t','i:h:s']);
});
test('backupDue: erinnert ab 30 Tagen und nur bei vorhandenen Daten',()=>{
  const now=Date.UTC(2026,5,1);
  assert.equal(L.backupDue(null,true,now),true);assert.equal(L.backupDue(null,false,now),false);
  assert.equal(L.backupDue(now-10*864e5,true,now),false);assert.equal(L.backupDue(now-31*864e5,true,now),true);
});
test('parseMoney liest deutsche und englische Beträge, fmtNum zeigt sie deutsch mit zwei Nachkommastellen',()=>{
  for(const[i,o]of[['1.510,00',1510],['1510',1510],['1510,5',1510.5],['1 510,00 €',1510],['€ 1.510,00',1510],['1,510.00',1510],['12.50',12.5],['12,5',12.5],['1.510',1510],['1.510.000',1510000],['0.500',0.5],['12.345,67',12345.67],['1,510,000',1510000],['-45,90',-45.9],['  540  ',540],['1.5',1.5],['89,999',90],[1510,1510]])
   assert.equal(L.parseMoney(i),o,String(i));
  assert.equal(L.parseMoney(''),null);assert.equal(L.parseMoney('   '),null);assert.equal(L.parseMoney(null),null);
  for(const x of['abc','€','--','.,'])assert.ok(Number.isNaN(L.parseMoney(x)),x);
  assert.equal(L.fmtNum(1510),'1.510,00');assert.equal(L.fmtNum(0.5),'0,50');assert.equal(L.fmtNum(1234567.891),'1.234.567,89');
  assert.equal(L.parseMoney(L.fmtNum(1234567.89)),1234567.89,'Hin- und Rückweg');
});
test('Geld: Originalbetrag bleibt, EUR zusätzlich und abschaltbar',()=>{
  assert.equal(L.money(2500,'THB',{THB:0.0265}),'2.500,00 THB (ca. 66 €)');
  assert.equal(L.money(2500,'thb',{THB:0.0265},false),'2.500,00 THB');
  assert.equal(L.money(820,'EUR',{}),'820,00 EUR');assert.equal(L.money(1510.5,'EUR',{}),'1.510,50 EUR');assert.equal(L.money(null,'EUR'),'');
  const sums=L.sumByCurrency([{price:100,cur:'EUR'},{price:1000,cur:'THB'},{price:5,cur:'THB',status:'storniert'},{price:null}]);
  assert.deepEqual(sums,{EUR:100,THB:1000});
  assert.equal(Math.round(L.totalEur(sums,{THB:0.03})),130);assert.equal(L.totalEur(sums,{}),null);
});
test('ICS: gültige Struktur, Escaping, Faltung, Erinnerungen als VALARM',()=>{
  const ics=L.buildIcs({stamp:'20260101T000000Z',
   trips:[{id:'t',name:'Thailand, Rundreise',start:'2026-02-03',end:'2026-02-20',dest:'Thailand',remind:'1440'}],
   items:[{id:'a',title:'Tempel; Wat Arun '+'x'.repeat(100)+' Ä',date:'2026-02-05',time:'09:00',end:'11:00',remind:'60'},{id:'h',title:'Hotel',date:'2026-02-04',endDate:'2026-02-08'},{id:'i',title:'Idee'}],
   tasks:[{id:'k',title:'Pass',due:'2026-01-10',remind:'1440',desc:'Zeile1\nZeile2'}]});
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n')&&ics.endsWith('END:VCALENDAR\r\n'));
  const lines=ics.split('\r\n');
  for(const l of lines)assert.ok(new TextEncoder().encode(l).length<=75,'Zeile zu lang: '+l.length);
  assert.ok(ics.includes('SUMMARY:Thailand\\, Rundreise'));
  assert.ok(ics.includes('DTSTART:20260205T090000')&&ics.includes('DTEND:20260205T110000'));
  assert.ok(ics.includes('DTSTART;VALUE=DATE:20260204')&&ics.includes('DTEND;VALUE=DATE:20260209'));
  assert.ok(ics.includes('TRIGGER:-PT60M'));
  assert.ok(ics.includes('TRIGGER:-PT960M'),'Reise: 1 Tag vor 08:00 = -960 Min ab Mitternacht');
  assert.ok(ics.includes('TRIGGER:-PT900M'),'Aufgabe: 1 Tag vor 09:00');
  assert.ok(ics.includes('DESCRIPTION:Zeile1\\nZeile2'));
  assert.equal((ics.match(/BEGIN:VEVENT/g)||[]).length,(ics.match(/END:VEVENT/g)||[]).length);
  assert.ok(!ics.includes('Idee'),'Einträge ohne Datum werden nicht exportiert');
});

test('Buchungsgruppen: fünf Gruppen decken alle gespeicherten Arten genau einmal ab',()=>{
  assert.equal(L.BOOK_GROUPS.length,5);
  const arts=L.BOOK_GROUPS.flatMap(g=>g.t.map(x=>x[0]));
  assert.deepEqual([...arts].sort(),['Aktivität','Bus','Eintrittskarte','Fähre','Flug','Mietwagen','Restaurantreservierung','Sonstige Buchung','Transfer','Unterkunft','Zug'].sort());
  assert.equal(new Set(arts).size,arts.length);
  assert.deepEqual(L.BOOK_GROUPS.filter(g=>g.seg).flatMap(g=>g.t.map(x=>x[0])).sort(),['Bus','Fähre','Flug','Transfer','Zug'].sort(),'Teilstrecken-Arten wie db.SEG');
  assert.equal(L.bookGroup('Fähre').g,'Bahn, Bus, Fähre');assert.equal(L.bookGroup('Eintrittskarte').g,'Restaurant, Aktivität, Sonstiges');
  assert.equal(L.bookGroup('gibt-es-nicht').g,'Unterkunft','Unbekanntes fällt auf Unterkunft zurück');
});
test('carryBooking nimmt Eingaben mit: Datum ↔ erstes Segment, Ortsfeld nur wo es existiert',()=>{
  const a=L.carryBooking({type:'Unterkunft',title:'X',provider:'P',date:'2027-02-04',time:'14:00',endDate:'2027-02-08',end:'11:00',placeId:'p1'},'Flug');
  assert.equal(a.type,'Flug');assert.deepEqual(a.segs,[{date:'2027-02-04',time:'14:00'}]);
  for(const k of['date','time','endDate','end','placeId'])assert.ok(!(k in a),k+' entfällt');
  assert.equal(a.title,'X');assert.equal(a.provider,'P');
  const b=L.carryBooking({type:'Zug',title:'T',segs:[{from:'A',to:'B',date:'2027-03-01',time:'08:00'},{from:'B',to:'A',date:'2027-03-05'}]},'Sonstige Buchung');
  assert.equal(b.date,'2027-03-01');assert.equal(b.time,'08:00');assert.deepEqual(b.segs,[]);assert.equal(b.endDate,'');
  const c=L.carryBooking({type:'Unterkunft',placeId:'p1',date:'2027-02-04'},'Mietwagen');assert.ok(!('placeId' in c),'Mietwagen hat kein Ortsfeld');
  const d=L.carryBooking({type:'Aktivität',placeId:'p1',date:'2027-02-04'},'Unterkunft');assert.equal(d.placeId,'p1');assert.equal(d.date,'2027-02-04');
  const e=L.carryBooking({type:'Flug',title:'F',segs:[]},'Unterkunft');assert.equal(e.date,'');assert.deepEqual(e.segs,[]);
});

test('daysBetween zählt Kalendertage, auch über Sommerzeit',()=>{
  assert.equal(L.daysBetween('2027-02-04','2027-02-08'),4);assert.equal(L.daysBetween('2027-03-27','2027-03-29'),2);assert.equal(L.daysBetween('2027-02-08','2027-02-04'),-4);
});
test('slimRow: Unterkunft und Mietwagen als schlanke Zeilen, Zwischentage anderer Einträge, sonst null',()=>{
  const h={id:'h',type:'Unterkunft',title:'Hotel',date:'2027-02-04',time:'14:00',endDate:'2027-02-06',end:'11:00'};
  const R=L.expand([h]);assert.equal(R.length,3);
  assert.deepEqual(L.slimRow(R[0]),{lead:'Check-in 14:00',tail:'2 Nächte'});
  assert.deepEqual(L.slimRow(R[1]),{lead:'Übernachtung',tail:'Nacht 2 von 2'});
  assert.deepEqual(L.slimRow(R[2]),{lead:'Check-out 11:00',tail:''});
  const one=L.expand([{...h,endDate:'2027-02-05'}]);assert.equal(L.slimRow(one[0]).tail,'1 Nacht');
  const m=L.expand([{id:'m',type:'Mietwagen',title:'Auto',date:'2027-02-04',time:'10:00',endDate:'2027-02-07',end:'09:00'}]);
  assert.deepEqual(m.map(L.slimRow),[{lead:'Abholung 10:00',tail:'3 Tage'},{lead:'Mietwagen',tail:'Tag 2 von 3'},{lead:'Mietwagen',tail:'Tag 3 von 3'},{lead:'Rückgabe 09:00',tail:''}]);
  const x=L.expand([{id:'x',type:'Aktivität',title:'Trek',date:'2027-02-04',time:'08:00',endDate:'2027-02-06',end:'16:00'}]);
  assert.equal(L.slimRow(x[0]),null,'Start bleibt normale Zeile');assert.deepEqual(L.slimRow(x[1]),{lead:'läuft',tail:''});assert.equal(L.slimRow(x[2]),null,'Ende bleibt normale Zeile');
  assert.equal(L.slimRow({i:{id:'e',type:'Unterkunft',date:'2027-02-04',time:'15:00'},d:'2027-02-04',k:'s'}),null,'eintägig = normale Zeile');
  assert.equal(L.slimRow({i:{_task:true,type:'Aufgabe',date:'2027-02-04'},d:'2027-02-04',k:'s'}),null);
});

// ---------------------------------------------------------------- 6.6.0: mehrtägige Aktivitäten, Verbindungen, Packliste, Aufgaben vor der Reise
test('Rahmen-Eintrag: mehrtägiger Ausflug überschneidet sich nicht mit Einträgen darin, wohl aber mit anderen Ausflügen',()=>{
  const x={id:'x',type:'Aktivität',date:'2027-02-12',time:'08:00',endDate:'2027-02-14',end:'16:00'};
  const d={id:'d',type:'Restaurant',date:'2027-02-13',time:'19:00',dur:90};
  const y={id:'y',type:'Aktivität',date:'2027-02-13',time:'09:00',endDate:'2027-02-15',end:'12:00'};
  assert.ok(L.isFrame(x)&&!L.isFrame(d));
  assert.deepEqual([...L.overlaps([x,d])],[],'Abendessen während des Ausflugs ist kein Widerspruch');
  assert.deepEqual([...L.overlaps([x,y])].sort(),['x','y'],'zwei Ausflüge zur selben Zeit schon');
  const n={id:'n',type:'Flug',date:'2027-02-12',time:'22:00',endDate:'2027-02-13',end:'06:00'},m={id:'m',type:'Transfer',date:'2027-02-13',time:'05:00',dur:30};
  assert.ok(!L.isFrame(n),'Nachtflug ist kein Rahmen');assert.deepEqual([...L.overlaps([n,m])].sort(),['m','n']);
});
test('mehrtägige Aktivität: Nächte, Zeilen je Tag und Beschriftung',()=>{
  const x={id:'x',type:'Aktivität',title:'Trekking',date:'2027-02-12',time:'08:00',endDate:'2027-02-14',end:'16:00'};
  assert.equal(L.nightsOf(x),2);assert.equal(L.nightsOf({date:'2027-02-12'}),0);
  const R=L.expand([x]);assert.deepEqual(R.map(r=>r.d+r.k),['2027-02-12s','2027-02-13c','2027-02-14e']);
  assert.equal(L.rlabel(R[0]),'ab 08:00');assert.equal(L.rlabel(R[1]),'läuft');assert.equal(L.rlabel(R[2]),'Ende 16:00');
  assert.equal(L.rlabel(L.expand([{...x,type:'Flug'}])[2]),'Ankunft 16:00');
  assert.deepEqual(L.slimRow(R[1]),{lead:'läuft',tail:''});
});
test('Zwischenstopp: Anschluss am selben Ort, über Nacht oder am selben Tag; Rückreise und Tagesausflug sind keiner',()=>{
  const nacht=[{from:'FRA',to:'DOH',date:'2027-03-01',time:'22:00',endDate:'2027-03-02',end:'05:30'},{from:'DOH',to:'BKK',date:'2027-03-03',time:'08:00',endDate:'2027-03-03',end:'17:10'}];
  const so=L.stopovers(nacht);assert.equal(so.length,1);assert.deepEqual(so[0],{i:0,at:'DOH',gap:1590,nights:1,night:true});
  assert.equal(L.stopLabel(so[0]),'Zwischenstopp in DOH · über Nacht · 26 h 30 min');
  assert.equal(L.stopSummary(nacht),'Zwischenstopp in DOH über Nacht');assert.deepEqual(L.chains(nacht),[[0,1]]);
  assert.equal(L.segTitle('Flug',nacht),'Flug: FRA → DOH → BKK');
  const tag=[{from:'FRA',to:'IST',date:'2027-03-01',time:'08:00',endDate:'2027-03-01',end:'12:00'},{from:'Istanbul (IST)',to:'BKK',date:'2027-03-01',time:'14:30'}];
  assert.equal(L.stopovers(tag)[0].gap,150,'Namen werden unscharf verglichen');assert.equal(L.stopovers(tag)[0].night,false);assert.equal(L.stopLabel(L.stopovers(tag)[0]),'Zwischenstopp in IST · 2 h 30 min');
  const hin=[{from:'A',to:'B',date:'2027-03-01',time:'08:00'},{from:'B',to:'A',date:'2027-03-10',time:'08:00'}];
  assert.deepEqual(L.stopovers(hin),[]);assert.equal(L.segTitle('Flug',hin),'Flug: A ⇄ B');
  const tagesausflug=[{from:'A',to:'B',date:'2027-03-01',time:'08:00',end:'09:00'},{from:'B',to:'A',date:'2027-03-01',time:'18:00'}];
  assert.deepEqual(L.stopovers(tagesausflug),[],'zurück zum Start ist keine Verbindung');
  const wochenende=[{from:'A',to:'B',date:'2027-03-05',time:'18:00'},{from:'B',to:'A',date:'2027-03-06',time:'20:00'}];assert.deepEqual(L.stopovers(wochenende),[]);
  const lang=[{from:'A',to:'B',date:'2027-03-01',time:'08:00'},{from:'B',to:'C',date:'2027-03-04',time:'08:00'}];assert.deepEqual(L.stopovers(lang),[],'drei Nächte sind ein Aufenthalt');
  assert.equal(L.segTitle('Flug',[]),'Flug');assert.equal(L.segTitle('Zug',[{from:'X',to:'Y',date:'2027-01-01'}]),'Zug: X → Y');
  const hr=[...nacht,{from:'BKK',to:'DOH',date:'2027-03-20',time:'01:00',endDate:'2027-03-20',end:'05:00'},{from:'DOH',to:'FRA',date:'2027-03-20',time:'09:00'}];
  assert.deepEqual(L.chains(hr),[[0,1],[2,3]]);assert.equal(L.segTitle('Flug',hr),'Flug: FRA ⇄ BKK');
  assert.equal(L.stopSummary(hr),'2 Zwischenstopps (1 über Nacht)');
});
test('Buchungsende und Zuordnung Plan-Eintrag → Verbindung',()=>{
  const b={id:'b1',type:'Flug',status:'bestätigt',segs:[{from:'FRA',to:'DOH',date:'2027-03-01',time:'22:00',endDate:'2027-03-02',end:'05:30'},{from:'DOH',to:'BKK',date:'2027-03-03',time:'08:00',endDate:'2027-03-03',end:'17:10'}]};
  assert.equal(L.bookingEnd(b),'2027-03-03');assert.equal(L.bookingEnd({date:'2027-03-01'}),'');assert.equal(L.bookingEnd({date:'2027-03-01',endDate:'2027-03-04'}),'2027-03-04');
  const it=[{id:'i0',bookingId:'b1',auto:1,seg:0},{id:'i1',bookingId:'b1',auto:1,seg:1},{id:'z',bookingId:'b1',seg:1}];
  const M=L.connMap([b],it);assert.equal(M.size,2);
  assert.equal(M.get('i0').pos,1);assert.equal(M.get('i0').n,2);assert.equal(M.get('i0').next.at,'DOH');assert.equal(M.get('i0').nd,'2027-03-03');assert.equal(M.get('i0').nt,'08:00');assert.equal(M.get('i0').prev,null);
  assert.equal(M.get('i1').prev.at,'DOH');assert.equal(M.get('i1').next,null);
  assert.equal(L.connMap([{...b,status:'storniert'}],it).size,0);assert.equal(L.connMap([{id:'b2',segs:[{from:'A',to:'B',date:'2027-01-01'}]}],[]).size,0);
});
test('Packliste: Gruppen nach Kategorie, Sonstiges zuletzt, Text zum Teilen',()=>{
  const pk=[{title:'Zahnbürste',cat:'',done:true},{title:'T-Shirts',cat:'Kleidung'},{title:'Jacke',cat:'kleidung',done:true},{title:'Reisepass',cat:'Papiere'},{title:'Ladekabel',cat:'Sonstiges'}];
  const G=L.packGroups(pk);assert.deepEqual(G.map(g=>[g.cat,g.done,g.total]),[['Kleidung',1,2],['Papiere',0,1],['Sonstiges',1,2]]);
  assert.deepEqual(G[0].items.map(x=>x.title),['Jacke','T-Shirts']);assert.deepEqual(L.packGroups([]),[]);
  const t={name:'Thailand',start:'2027-02-03',end:'2027-02-20'};
  assert.equal(L.packText(t,pk),['Packliste: Thailand','03.02.2027 – 20.02.2027','2 von 5 gepackt','','Kleidung (1/2)','☑ Jacke','☐ T-Shirts','','Papiere (0/1)','☐ Reisepass','','Sonstiges (1/2)','☐ Ladekabel','☑ Zahnbürste'].join('\n'));
  assert.equal(L.packText(t,pk,{open:true}),['Packliste: Thailand','03.02.2027 – 20.02.2027','3 von 5 noch einzupacken','','Kleidung (1 offen)','☐ T-Shirts','','Papiere (1 offen)','☐ Reisepass','','Sonstiges (1 offen)','☐ Ladekabel'].join('\n'));
  assert.equal(L.packText(null,[]).split('\n')[0],'Packliste');
});
test('Aufgaben vor, auf und nach der Reise einordnen',()=>{
  const t={start:'2027-02-03',end:'2027-02-20'};
  assert.equal(L.taskPhase('2027-01-10',t),'vor');assert.equal(L.taskPhase('2027-02-03',t),'auf');assert.equal(L.taskPhase('2027-02-20',t),'auf');assert.equal(L.taskPhase('2027-02-21',t),'nach');assert.equal(L.taskPhase('',t),'ohne');
  assert.equal(L.taskLead('2027-01-10',t),'24 Tage vor Abreise');assert.equal(L.taskLead('2027-02-02',t),'1 Tag vor Abreise');assert.equal(L.taskLead('2027-02-03',t),'');assert.equal(L.taskLead('',t),'');
  // Aufgaben vor Reisebeginn erscheinen im Plan, im Kalender-ICS und bei den Erinnerungen
  const tk=[{id:'k',tripId:'t',title:'Visum',due:'2027-01-10',remind:'1440'}];
  const R=L.expand([],L.taskRows(tk));assert.equal(R[0].d,'2027-01-10');
  assert.equal(L.collectReminders({tasks:tk})[0].title,'Aufgabe: Visum');
  assert.ok(L.buildIcs({tasks:tk,stamp:'20270101T000000Z'}).includes('DTSTART;VALUE=DATE:20270110'));
});
