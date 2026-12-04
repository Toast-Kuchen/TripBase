import test from 'node:test';
import assert from 'node:assert/strict';
import{packBackup,unpackBackup,readBackup,checkBackup,encryptBytes,decryptBytes,isEncrypted}from'../../backup.js';
import{unzip}from'../../zip.js';
import{VERSION}from'../../db.js';

const PNG='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const sample=()=>({
  trips:[{id:'t1',name:'Thailand',dest:'Thailand',start:'2026-02-03',end:'2026-02-20',img:PNG,remind:'1440'}],
  stations:[{id:'s1',tripId:'t1',name:'Bangkok',start:'2026-02-03',end:'2026-02-07'}],
  items:[{id:'i1',tripId:'t1',title:'Wat Arun',type:'Aktivität',date:'2026-02-05',time:'09:00'}],
  bookings:[{id:'b1',tripId:'t1',type:'Flug',title:'FRA→BKK',price:820,cur:'EUR',segs:[{id:'g1',from:'FRA',to:'BKK',date:'2026-02-03'}]}],
  places:[{id:'p1',tripId:'t1',title:'Wat Arun',img:PNG}],tasks:[],packing:[],infos:[{id:'n1',tripId:'t1',title:'Notruf',text:'1155'}],notes:[],
  docs:[{id:'d1',tripId:'t1',bookingId:'b1',segId:'g1',name:'Ticket ü.pdf',type:'application/pdf',blob:new Blob([Uint8Array.from([37,80,68,70,45,49,46,52,10,0,255,128])],{type:'application/pdf'})}],
  settings:[{id:'tpl',v:{Strand:[{title:'Sonnencreme',cat:'Hygiene'}]}}]});

test('Backup: ZIP-Struktur mit Manifest, Daten und Anhängen',async()=>{
  const z=await packBackup(sample(),{now:new Date('2026-12-03T10:00:00Z')});
  const m=await unzip(z);
  assert.deepEqual([...m.keys()].filter(k=>!k.startsWith('files/')).sort(),['LIESMICH.txt','data.json','manifest.json']);
  const mf=JSON.parse(new TextDecoder().decode(m.get('manifest.json')));
  assert.equal(mf.format,'reiseplaner-backup');assert.equal(mf.schema,VERSION);assert.equal(mf.counts.trips,1);assert.equal(mf.exportedAt,'2026-12-03T10:00:00.000Z');
  assert.ok([...m.keys()].some(k=>k.startsWith('files/docs/d1-')));assert.ok([...m.keys()].some(k=>k==='files/img/trips-t1.png'));
  const dj=new TextDecoder().decode(m.get('data.json'));assert.ok(!dj.includes('base64'),'Bilder stehen nicht als Base64 in data.json');
});
test('Backup: Hin- und Rückweg erhält alle Daten, Dokumente und Bilder',async()=>{
  const z=await packBackup(sample());const{manifest,data}=await unpackBackup(z);
  assert.equal(data.trips[0].img,PNG);assert.equal(data.places[0].img,PNG);
  const b=data.docs[0].blob;assert.equal(b.size,12);assert.deepEqual([...new Uint8Array(await b.arrayBuffer())],[37,80,68,70,45,49,46,52,10,0,255,128]);
  assert.equal(data.docs[0].type,'application/pdf');assert.equal(data.docs[0].segId,'g1');
  assert.deepEqual(data.settings,sample().settings);
  const c=checkBackup({manifest,data});assert.deepEqual(c.errors,[]);
  assert.equal(c.summary.trips[0].counts.items,1);assert.equal(c.summary.trips[0].counts.docs,1);assert.equal(c.summary.docBytes,12);
});
test('Verschlüsselung: Passwort nötig, falsches Passwort wird erkannt, Inhalt nicht lesbar',async()=>{
  const z=await packBackup(sample()),e=await encryptBytes(z,'geheim 123',{iterations:1000});
  assert.ok(isEncrypted(e));assert.ok(!new TextDecoder('latin1').decode(e).includes('Thailand'));
  await assert.rejects(()=>readBackup(e),err=>err.code==='PASSWORD');
  await assert.rejects(()=>readBackup(e,'falsch'),err=>err.code==='BAD_PASSWORD');
  const{data}=await readBackup(e,'geheim 123');assert.equal(data.trips[0].name,'Thailand');
  const tam=e.slice();tam[60]^=1;await assert.rejects(()=>decryptBytes(tam,'geheim 123'),err=>err.code==='BAD_PASSWORD');
});
test('Altes JSON-Backup (Schema 2, Base64-Dokumente) wird gelesen und auf Schema 3 gebracht',async()=>{
  const legacy={app:'reiseplaner',schema:2,exported:'2026-09-01T00:00:00Z',data:{trips:[{id:'t1',name:'Alt',dest:'X',start:'2026-05-01',end:'2026-05-05',stations:['Rom','Neapel']}],
   items:[],bookings:[{id:'b1',tripId:'t1',type:'Flug',title:'F',segs:[{from:'A',to:'B',date:'2026-05-01'}]}],places:[],tasks:[],packing:[],infos:[],notes:[],
   docs:[{id:'d1',tripId:'t1',name:'x.png',type:'image/png',blob:PNG}],settings:[]}};
  const r=await readBackup(new TextEncoder().encode(JSON.stringify(legacy)));
  assert.equal(r.manifest.legacy,true);assert.ok(r.data.docs[0].blob instanceof Blob);
  const c=checkBackup(r);assert.deepEqual(c.errors,[]);
  assert.deepEqual(c.data.stations.map(s=>s.name).sort(),['Neapel','Rom']);assert.equal(c.data.trips[0].stations,undefined);assert.ok(c.data.bookings[0].segs[0].id);
});
test('checkBackup lehnt Unbrauchbares ab und warnt bei Waisen',async()=>{
  const ok=async(d)=>({manifest:{format:'reiseplaner-backup',formatVersion:1,schema:VERSION},data:d});
  assert.match(checkBackup({manifest:{format:'x'},data:{}}).errors[0],/Format/);
  assert.match(checkBackup({manifest:{format:'reiseplaner-backup',formatVersion:1,schema:VERSION+1},data:{}}).errors.join(' '),/aktualisieren/);
  assert.match(checkBackup(await ok({trips:'kaputt'})).errors[0],/beschädigt/);
  assert.match(checkBackup(await ok({trips:[{id:'t',name:'A',start:'kein',end:'2026-01-01'}]})).errors[0],/Datum/);
  assert.match(checkBackup(await ok({items:[{title:'ohne id'}]})).errors[0],/ID/);
  const w=checkBackup(await ok({trips:[{id:'t',name:'A',start:'2026-01-01',end:'2026-01-02'}],items:[{id:'i',tripId:'weg',title:'Waise'},{id:'j',tripId:'t',title:'ok',date:'31.12.2026'}]}));
  assert.deepEqual(w.errors,[]);assert.equal(w.data.items.length,1);assert.equal(w.data.items[0].date,'');assert.equal(w.warnings.length,2);
});
test('Müll als Backup-Datei',async()=>{
  await assert.rejects(()=>readBackup(new TextEncoder().encode('kein backup')),/nicht lesbar|kein Reiseplaner/i);
  await assert.rejects(()=>readBackup(new TextEncoder().encode('{"foo":1}')),/kein Reiseplaner/i);
});
