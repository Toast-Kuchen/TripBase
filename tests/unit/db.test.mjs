import 'fake-indexeddb/auto';
import test from 'node:test';
import assert from 'node:assert/strict';
import*as D from '../../db.js';
import*as L from '../../lib.js';

const wipe=async()=>{await D.close();await new Promise((res,rej)=>{const r=indexedDB.deleteDatabase('reiseplaner');r.onsuccess=res;r.onerror=()=>rej(r.error)})};
const raw=(name,ver,up)=>new Promise((res,rej)=>{const r=indexedDB.open(name,ver);r.onupgradeneeded=()=>up(r.result,r.transaction);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
const putRaw=(db,s,v)=>new Promise((res,rej)=>{const t=db.transaction(s,'readwrite');t.objectStore(s).put(v);t.oncomplete=res;t.onerror=()=>rej(t.error)});

// Bestand wie in reiseplaner_5 (Schema 2) anlegen
async function seedV2(){
 const db=await raw('reiseplaner',2,db=>{for(const s of['trips','items','bookings','places','tasks','packing','infos','docs','notes','settings']){const o=db.createObjectStore(s,{keyPath:'id'});if(s!=='trips'&&s!=='settings')o.createIndex('tripId','tripId')}});
 await putRaw(db,'trips',{id:'t1',name:'Thailand',dest:'Thailand',start:'2026-02-03',end:'2026-02-20',stations:['Bangkok','Chiang Mai',' ','Phuket']});
 await putRaw(db,'trips',{id:'t2',name:'Ohne Stationen',dest:'X',start:'2026-05-01',end:'2026-05-02'});
 await putRaw(db,'bookings',{id:'b1',tripId:'t1',type:'Flug',title:'F',segs:[{from:'FRA',to:'BKK',date:'2026-02-03'},{from:'BKK',to:'CNX',date:'2026-02-08'}]});
 await putRaw(db,'bookings',{id:'b2',tripId:'t1',type:'Unterkunft',title:'Hotel',segs:[]});
 await putRaw(db,'items',{id:'i1',tripId:'t1',title:'Tempel',date:'2026-02-05'});
 db.close();
}

test('Migration Schema 2 -> 3: Stationen werden eigene Datensätze, Segmente erhalten IDs, übrige Daten bleiben',async()=>{
 await wipe();await seedV2();
 const trips=await D.all('trips'),st=await D.byTrip('stations','t1'),bk=await D.all('bookings');
 assert.equal(trips.find(t=>t.id==='t1').stations,undefined);
 assert.deepEqual(st.sort((a,b)=>a.order-b.order).map(s=>s.name),['Bangkok','Chiang Mai','Phuket']);
 assert.equal((await D.byTrip('stations','t2')).length,0);
 const f=bk.find(b=>b.id==='b1');assert.equal(f.segs.length,2);assert.ok(f.segs.every(s=>s.id)&&f.segs[0].id!==f.segs[1].id);
 assert.deepEqual(bk.find(b=>b.id==='b2').segs,[]);
 assert.equal((await D.get('items','i1')).title,'Tempel');
 await D.put('stations',{tripId:'t2',name:'Neu'});assert.equal((await D.byTrip('stations','t2')).length,1);
});
test('Neuinstallation legt alle Stores mit tripId-Index an',async()=>{
 await wipe();const db=await D.open();
 assert.deepEqual([...db.objectStoreNames].sort(),[...D.STORES].sort());
 for(const s of D.TRIP_STORES)assert.ok(db.transaction(s).objectStore(s).indexNames.contains('tripId'),s);
});
test('upgradeData (Backups) und IndexedDB-Migration liefern dasselbe Ergebnis',()=>{
 const d=D.upgradeData({trips:[{id:'t',name:'A',start:'2026-01-01',end:'2026-01-02',stations:['X','Y']}],bookings:[{id:'b',tripId:'t',segs:[{from:'a'}]}]},2);
 assert.deepEqual(d.stations.map(s=>s.name),['X','Y']);assert.equal(d.trips[0].stations,undefined);assert.ok(d.bookings[0].segs[0].id);
 for(const s of D.STORES)assert.ok(Array.isArray(d[s]));
 const old=D.upgradeData({items:[{id:'i',tripId:'t',title:'a',date:'2026-01-01',note:'Notiz'}],bookings:[],trips:[]},1);
 assert.equal(old.notes[0].text,'Notiz');assert.equal(old.items[0].note,undefined);
});
test('replaceAll ist atomar: ein Fehler lässt den alten Bestand unverändert',async()=>{
 await wipe();await D.put('trips',{id:'t1',name:'Alt',start:'2026-01-01',end:'2026-01-02'});await D.put('items',{id:'i1',tripId:'t1',title:'alt'});
 const bad={trips:[{id:'n1',name:'Neu'}],items:[{id:'i2',tripId:'n1'},{id:'i2',tripId:'n1',tripIdX:1},{noId:true}]}; // Datensatz ohne Schlüssel -> DataError
 await assert.rejects(()=>D.replaceAll(bad));
 assert.deepEqual((await D.all('trips')).map(t=>t.id),['t1']);assert.deepEqual((await D.all('items')).map(t=>t.id),['i1']);
 await D.replaceAll({trips:[{id:'n1',name:'Neu'}],items:[{id:'i2',tripId:'n1'}]});
 assert.deepEqual((await D.all('trips')).map(t=>t.id),['n1']);assert.deepEqual((await D.all('items')).map(t=>t.id),['i2']);
});
test('mergeAll fügt nur Neues hinzu und lässt vorhandene Reisen samt Inhalt unverändert',async()=>{
 await wipe();
 await D.put('trips',{id:'t1',name:'Vorhanden',start:'2026-01-01',end:'2026-01-02'});await D.put('items',{id:'i1',tripId:'t1',title:'bleibt'});
 await D.put('settings',{id:'rates',v:{THB:1}});await D.put('settings',{id:'tpl',v:{A:[{title:'a'}]}});
 const r=await D.mergeAll({trips:[{id:'t1',name:'ÜBERSCHRIEBEN'},{id:'t2',name:'Neu',start:'2026-03-01',end:'2026-03-02'}],
  items:[{id:'i1',tripId:'t1',title:'ÜBERSCHRIEBEN'},{id:'i9',tripId:'t1',title:'fremd zu t1'},{id:'i2',tripId:'t2',title:'neu'}],
  settings:[{id:'rates',v:{THB:9}},{id:'proxy',v:'https://x'},{id:'wx:t2',v:1},{id:'tpl',v:{B:[{title:'b'}],A:[{title:'ÜBERSCHRIEBEN'}]}}]});
 assert.deepEqual(r.skippedTrips,['ÜBERSCHRIEBEN']);
 assert.equal((await D.get('trips','t1')).name,'Vorhanden');assert.equal((await D.get('trips','t2')).name,'Neu');
 assert.deepEqual((await D.all('items')).map(i=>i.id).sort(),['i1','i2']);assert.equal((await D.get('items','i1')).title,'bleibt');
 assert.deepEqual((await D.get('settings','rates')).v,{THB:1});assert.equal((await D.get('settings','proxy')).v,'https://x');assert.equal(await D.get('settings','wx:t2'),undefined);
 assert.deepEqual(Object.keys((await D.get('settings','tpl')).v).sort(),['A','B']);assert.equal((await D.get('settings','tpl')).v.A[0].title,'a');
});
test('deleteTrip entfernt Reise und alle Unterdaten, andere Reisen bleiben',async()=>{
 await wipe();
 for(const t of['t1','t2']){await D.put('trips',{id:t,name:t});for(const s of D.TRIP_STORES)await D.put(s,{id:s+t,tripId:t})}
 await D.put('settings',{id:'wx:t1',v:1});await D.deleteTrip('t1');
 assert.deepEqual((await D.all('trips')).map(t=>t.id),['t2']);
 for(const s of D.TRIP_STORES)assert.deepEqual((await D.all(s)).map(r=>r.id),[s+'t2'],s);
 assert.equal(await D.get('settings','wx:t1'),undefined);
});
test('Schreibfehler werden dem Fehler-Handler gemeldet',async()=>{
 await wipe();const errs=[];D.setErrorHandler(e=>errs.push(e));
 await assert.rejects(()=>D.put('items',{id:'x'}).then(()=>D.put('nichtda',{id:'y'})));
 assert.equal(errs.length,1);D.setErrorHandler(null);
});

test('Backups im Schema 2 mit altem „note“-Feld: Notiz wird übernommen, Eingabe bleibt unverändert',()=>{
 const input={trips:[{id:'t',name:'A',start:'2026-01-01',end:'2026-01-02'}],items:[{id:'i',tripId:'t',title:'a',note:'früh da sein'}],bookings:[],places:[{id:'p',tripId:'t',title:'x',note:'  '}]};
 const d=D.upgradeData(input,2);
 assert.equal(d.notes.length,1);assert.deepEqual([d.notes[0].text,d.notes[0].refType,d.notes[0].refId],['früh da sein','item','i']);
 assert.equal('note'in d.items[0],false);
 assert.equal(input.items[0].note,'früh da sein','Eingabe wird nicht verändert');
 assert.equal(d.places[0].note,'  ','leere Notizen erzeugen nichts');
 assert.equal(D.upgradeData(input,3).notes.length,0,'ab Schema 3 wird nichts mehr umgewandelt')});

test('errOf: nimmt den Fehler der Anfrage, sonst den der Transaktion, sonst einen Standardfehler', () => {
 const req=new Error('Blob nicht lesbar'),tr=new Error('abgebrochen');
 assert.equal(D.errOf({target:{error:req}},{error:null}),req,'Anfragefehler: t.error ist an dieser Stelle noch leer');
 assert.equal(D.errOf({target:{error:null}},{error:tr}),tr);
 assert.equal(D.errOf(undefined,{error:tr}),tr);
 assert.equal(D.errOf({target:{}},{error:null}).message,'Datenbankfehler')});

// ---- Dokumente als Bytes (Safari/iOS speichert Blobs in IndexedDB unzuverlässig) ----
const getRaw=async(s,id)=>{const db=await raw('reiseplaner',D.VERSION,()=>{});try{return await new Promise((res,rej)=>{const q=db.transaction(s).objectStore(s).get(id);q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)})}finally{db.close()}};
const bytesOf=async b=>[...new Uint8Array(await b.arrayBuffer())];
const mkdoc=(id,bytes)=>({id,tripId:'t1',name:id+'.pdf',type:'application/pdf',blob:new Blob([new Uint8Array(bytes)],{type:'application/pdf'}),bookingId:'',segId:''});

test('Dokumente liegen als ArrayBuffer in der Datenbank, nicht als Blob – gelesen werden sie wieder zum Blob',async()=>{
 await wipe();const d=mkdoc('d1',[1,2,3,250]);
 const r=await D.put('docs',d);
 assert.ok(r.blob instanceof Blob,'der Datensatz im Speicher behält sein Blob');
 const s=await getRaw('docs','d1');
 assert.ok(s.buf instanceof ArrayBuffer,'abgelegt als ArrayBuffer');assert.equal('blob'in s,false,'kein Blob in der Datenbank');
 assert.deepEqual([s.size,s.type],[4,'application/pdf']);
 for(const g of[await D.get('docs','d1'),(await D.all('docs'))[0],(await D.byTrip('docs','t1'))[0]]){
  assert.ok(g.blob instanceof Blob);assert.equal('buf'in g,false);assert.equal(g.blob.type,'application/pdf');assert.deepEqual(await bytesOf(g.blob),[1,2,3,250])}
 const g=await D.get('docs','d1');g.name='neu.pdf';await D.put('docs',g); // Umbenennen: lesen, ändern, speichern
 assert.deepEqual(await bytesOf((await D.get('docs','d1')).blob),[1,2,3,250]);assert.equal((await D.get('docs','d1')).name,'neu.pdf');
 await D.put('docs',{id:'d2',tripId:'t1',name:'ohne'}); // Datensatz ohne Datei
 assert.equal((await D.get('docs','d2')).blob,undefined)});

test('putAll, replaceAll und mergeAll legen Dokumente ebenfalls als Bytes ab',async()=>{
 await wipe();
 await D.putAll([['trips',{id:'t1',name:'A',start:'2026-01-01',end:'2026-01-02'}],['docs',mkdoc('a',[9,8])],['bookings',{id:'b1',tripId:'t1',title:'x'}]]);
 assert.ok((await getRaw('docs','a')).buf instanceof ArrayBuffer);assert.deepEqual(await bytesOf((await D.get('docs','a')).blob),[9,8]);
 await D.replaceAll({trips:[{id:'t1',name:'A',start:'2026-01-01',end:'2026-01-02'}],docs:[mkdoc('b',[7]),mkdoc('c',[6,6])]});
 const s=await getRaw('docs','c');assert.ok(s.buf instanceof ArrayBuffer&&!('blob'in s));assert.deepEqual((await D.all('docs')).map(x=>x.id).sort(),['b','c']);
 await D.mergeAll({trips:[{id:'t2',name:'B',start:'2026-02-01',end:'2026-02-02'}],docs:[{...mkdoc('e',[5]),tripId:'t2'}]});
 assert.ok((await getRaw('docs','e')).buf instanceof ArrayBuffer);assert.deepEqual(await bytesOf((await D.get('docs','e')).blob),[5])});

test('enBlob/deBlob: Datensätze ohne Blob bleiben unverändert, ein Blob-Fehler wird gemeldet und weitergegeben',async()=>{
 const x={id:'q',name:'n'};assert.equal(await D.enBlob(x),x);assert.equal(D.deBlob(x),x);assert.equal(D.deBlob(null),null);
 await wipe();const errs=[];D.setErrorHandler(e=>errs.push(e));
 const kaputt={id:'k',tripId:'t1',blob:{arrayBuffer:async()=>{throw new Error('Datei nicht lesbar')}}};
 await assert.rejects(()=>D.put('docs',kaputt),/Datei nicht lesbar/);assert.equal(errs.length,1);D.setErrorHandler(null)});

test('Buchungsgruppen (lib) und Teilstrecken-Arten (db.SEG) stimmen überein',()=>{
  assert.deepEqual(L.BOOK_GROUPS.filter(g=>g.seg).flatMap(g=>g.t.map(x=>x[0])).sort(),[...D.SEG].sort());
});
