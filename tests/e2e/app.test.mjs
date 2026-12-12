// End-to-End-Test im echten Browser: kompletter Ablauf eines Nutzers. Externe Dienste werden nachgespielt (siehe support.mjs).
import{describe,it,before,after,beforeEach}from'node:test';
import assert from'node:assert/strict';
import{readFileSync,writeFileSync,mkdtempSync}from'node:fs';
import{tmpdir}from'node:os';
import{join}from'node:path';
import{launch,addDays,today,fill,submit,goto,hash,dbAll,PDF,outbound,setOffline,settle,tripAct,newBooking}from'./support.mjs';
import{unzip}from'../../zip.js';

let env,page,base,T0,START,END,TRIP,tmp;
const dec=new TextDecoder();
const ok=(c,m)=>assert.ok(c,m);
const txt=async(sel='#app')=>(await page.locator(sel).first().innerText()).replace(/\s+/g,' ');
const toast=async()=>txt('#toast');
const tab=async t=>{await goto(page,base,`/trip/${TRIP}/${t}`);await settle(page)};
const dl=async fn=>{const[d]=await Promise.all([page.waitForEvent('download'),fn()]);const p=join(tmp,d.suggestedFilename());await d.saveAs(p);return{name:d.suggestedFilename(),buf:readFileSync(p),path:p}};
const dismissIfOpen=async()=>{for(const s of['#dlg','#dlg2'])if(await page.locator(`${s}[open]`).count())await page.keyboard.press('Escape')};

describe('Reiseplaner im Browser',()=>{
 before(async()=>{env=await launch();page=env.page;base=env.base;tmp=mkdtempSync(join(tmpdir(),'rp-e2e-'));
  await page.goto(base);T0=await today(page);START=addDays(T0,7);END=addDays(T0,17)});
 after(async()=>{await env.close()});
 beforeEach(async()=>{if(page)await dismissIfOpen()});

 it('startet ohne Fehler, zeigt die leere Startseite und installiert den Service Worker',async()=>{
  await page.waitForSelector('h1');
  assert.equal(await page.locator('h1').innerText(),'Meine Reisen');
  ok((await txt()).includes('Noch keine kommende Reise'));
  await page.evaluate(()=>navigator.serviceWorker.ready);
  const n=await page.evaluate(async()=>{const k=await caches.keys();return k.length?(await(await caches.open(k[0])).keys()).length:0});
  ok(n>=25,'Precache enthält alle App-Dateien, gefunden: '+n)});

 it('legt eine Reise mit Stationen an, Überschneidungen werden abgefragt',async()=>{
  await page.click('#new');
  await fill(page,{name:'Thailand',dest:'Thailand',start:START,end:END,stationsText:'Bangkok, Chiang Mai',remind:'10080'});
  await submit(page);
  await page.waitForSelector('#dlg2[open] #cx');                       // Titelbild-Vorschläge
  await page.waitForSelector('#dlg2 .ci');
  await page.click('#dlg2 .ci');                                      // Nutzer wählt ein Bild aus
  await page.waitForSelector('#tabs');
  TRIP=(await hash(page)).split('/')[2];ok(TRIP);
  await page.waitForSelector('img.ph');
  ok((await txt()).includes('Abreise in 7 Tagen'),'Countdown: '+(await txt()).slice(0,200));
  const img=await page.locator('img.ph').getAttribute('src');ok(img.startsWith('data:image/jpeg'),'Titelbild lokal gespeichert');
  // Zweite, überlappende Reise: Rückfrage, Abbruch → nicht gespeichert
  await goto(page,base,'/');await page.waitForSelector('#new');
  let asked='';page.once('dialog',d=>{asked=d.message();d.dismiss()});
  await page.click('#new');await fill(page,{name:'Konflikt',dest:'Irgendwo',start:addDays(START,2),end:addDays(START,4)});await submit(page);
  await page.waitForTimeout(500);
  ok(asked.includes('Überschneidung mit: Thailand'),'Rückfrage: '+asked);
  await dismissIfOpen();
  assert.equal((await dbAll(page,'trips')).length,1)});

 it('Ort suchen, speichern, als Aktivität einplanen',async()=>{
  await tab('places');await page.click('[data-fab]');
  await page.fill('#sq','Wat Pho');await page.click('#sg');
  await page.waitForSelector('#sr .psc');await page.click('#sr .psc');await page.waitForSelector('#pt');await page.click('#pt');
  await page.waitForSelector('#dlg[open] [data-a=plan]');
  await page.click('#dlg[open] [data-a=plan]');
  await page.waitForSelector('#dlg[open] [name=title]');
  assert.equal(await page.inputValue('#dlg [name=title]'),'Wat Pho');
  await fill(page,{date:addDays(START,2),time:'09:00',end:'11:00'});await submit(page);
  await tab('items');
  ok((await txt()).includes('Wat Pho'));
  const pl=await dbAll(page,'places');assert.equal(pl.length,1);assert.equal(pl[0].src,'osm');ok(pl[0].lat>13&&pl[0].lat<14)});

 it('Plan: Plus öffnet das Formular; Ort lässt sich dort suchen, ohne Ort geht es auch; Datum leer = Idee',async()=>{
  await tab('items');await page.click('[data-fab]');await page.waitForSelector('#dlg[open] [name=title]');
  assert.equal(await page.locator('#dlg2[open]').count(),0,'kein Vorab-Menü');
  assert.match(await page.locator('#dlg h2').innerText(),/^Neuer/);
  assert.match(await page.locator('#dlg label:has([name=date])').innerText(),/leer = Idee/);
  const n0=(await dbAll(page,'places')).length;
  await page.selectOption('#dlg [name=placeId]','__s');                  // Ort suchen mitten im Formular
  await page.waitForSelector('#sq');await page.fill('#sq','Wat Pho');await page.click('#sg');
  await page.waitForSelector('#sr .psc');await page.click('#sr .psc');await page.waitForSelector('#pt');await page.click('#pt');
  await page.waitForFunction(()=>document.querySelector('#dlg[open] [name=placeId]')?.value&&document.querySelector('#dlg[open] [name=placeId]').value!=='__s');
  assert.equal(await page.inputValue('#dlg [name=title]'),'Wat Pho','Titel kommt vom Ort');
  await fill(page,{date:''});await submit(page);await settle(page);
  const pl=await dbAll(page,'places'),it=(await dbAll(page,'items')).find(i=>i.title==='Wat Pho'&&!i.date);
  ok(pl.length>=n0&&pl.length<=n0+1,'Ort ist gespeichert (oder war schon da)');ok(it&&it.placeId===pl.find(p=>p.title==='Wat Pho').id,'Idee ohne Datum mit Ort gespeichert');
  await page.click('[data-fab]');await page.waitForSelector('#dlg[open] [name=title]');   // und ganz ohne Ort
  await fill(page,{title:'Nur ein Gedanke',date:''});await submit(page);await settle(page);
  const it2=(await dbAll(page,'items')).find(i=>i.title==='Nur ein Gedanke');ok(it2&&!it2.placeId&&!it2.date);
  assert.equal((await dbAll(page,'places')).length,pl.length,'ohne Ort wird kein Ort gespeichert')});

 it('Plan: Überschneidung, Timeline mit freien Zeitfenstern',async()=>{
  await tab('items');await page.click('[data-fab]');                  // Plus öffnet gleich das Formular
  await page.waitForSelector('#dlg[open] [name=title]');assert.equal(await page.locator('#dlg2[open]').count(),0,'kein Vorab-Menü');
  await fill(page,{title:'Bootstour',date:addDays(START,2),time:'10:30',end:'12:30'});await submit(page);
  await page.click('[data-fab]');
  await page.waitForSelector('#dlg[open] [name=title]');
  await fill(page,{title:'Abendessen',type:'Restaurant',date:addDays(START,2),time:'19:30',dur:90});await submit(page);
  await tab('items');
  ok(await page.locator('.pdc.wn').count()===1&&(await page.locator('.pdr.pdw').count())>=2,'Überschneidung wird markiert (Chip und Zeilen)');
  ok((await txt()).includes('Frei:'),'Kompaktansicht zeigt freie Zeit');
  await page.click('[data-pv=t]');await page.waitForTimeout(300);
  assert.equal(await page.locator('.tl .tb').count(),3);
  ok(await page.locator('.tl .tf').count()>=1,'freies Zeitfenster in der Timeline');
  const a=await page.locator('.tl .tb',{hasText:'Wat Pho'}).boundingBox(),b=await page.locator('.tl .tb',{hasText:'Bootstour'}).boundingBox();
  ok(a.x+a.width<=b.x+1||b.x+b.width<=a.x+1,'parallele Einträge liegen nebeneinander');
  await page.click('[data-pv=c]')});

 it('Buchung mit zwei Segmenten erzeugt Plan-Einträge',async()=>{
  await tab('bookings');await newBooking(page,'Flug');
  await page.waitForSelector('#dlg[open] .seg');
  await fill(page,{title:'Hinflug',provider:'Thai Airways',ref:'ABC123',price:820,cur:'eur',remind:'180'});
  await page.fill('#dlg [name=sf]','FRA');await page.fill('#dlg [name=sto]','DOH');await page.fill('#dlg [name=sd]',START);await page.fill('#dlg [name=sz]','13:10');await page.fill('#dlg [name=se]',START);await page.fill('#dlg [name=sy]','20:40');
  await page.click('#sa');
  const seg2=page.locator('#dlg .seg').nth(1);
  await seg2.locator('[name=sf]').fill('DOH');await seg2.locator('[name=sto]').fill('BKK');await seg2.locator('[name=sd]').fill(addDays(START,1));await seg2.locator('[name=sz]').fill('02:05');await seg2.locator('[name=se]').fill(addDays(START,1));await seg2.locator('[name=sy]').fill('12:40');
  await page.check('#dlg [name=paid]');await submit(page);
  await page.waitForSelector('.card[data-k=booking]');
  const bk=await dbAll(page,'bookings');assert.equal(bk.length,1);assert.equal(bk[0].segs.length,2);ok(bk[0].segs.every(s=>s.id),'Segmente haben IDs');
  const items=(await dbAll(page,'items')).filter(i=>i.bookingId===bk[0].id);
  assert.equal(items.length,2,'je Segment ein Plan-Eintrag');ok(items.every(i=>i.auto&&i.remind==='180'),'Erinnerung wird übernommen');
  // Unterkunft in THB
  await newBooking(page,'Unterkunft');
  await page.waitForSelector('#dlg[open] [name=title]');
  await fill(page,{title:'Riverside Hotel',date:addDays(START,1),time:'14:00',endDate:addDays(START,4),end:'11:00',price:36000,cur:'THB'});await submit(page);
  await tab('items');ok((await txt()).includes('Riverside Hotel'));ok((await txt()).includes('FRA'));
  await tab('costs');const c=await txt();ok(c.includes('THB')&&c.includes('EUR'),'Kosten je Währung: '+c.slice(0,200));
  ok(/ca\. [\d.]+ €/.test(c)||c.includes('Kurs'),'EUR-Umrechnung bzw. Hinweis: '+c)});

 it('Dokument an ein Segment hängen, offline-fähig öffnen',async()=>{
  await tab('bookings');await page.click('.card[data-k=booking] >> nth=0');
  await page.waitForSelector('#dlg[open] [data-a=attach]');
  const[fc]=await Promise.all([page.waitForEvent('filechooser'),page.click('#dlg[open] [data-a=attach]')]);
  await fc.setFiles({name:'Ticket FRA-DOH.pdf',mimeType:'application/pdf',buffer:PDF});
  await page.waitForSelector('#dlg[open] [name=name]');
  const bk=(await dbAll(page,'bookings')).find(b=>b.title==='Hinflug');
  await fill(page,{segId:bk.segs[1].id});await submit(page);
  await page.waitForSelector('#dlg[open] .seg-doc');
  ok((await txt('#dlg')).includes('Ticket FRA-DOH.pdf'),'Dokument erscheint unter dem Segment');
  await page.click('#dlg [data-a^="od:"]');
  await page.waitForSelector('#dlg[open] a.btn.pri[href^="blob:"]');
  const bytes=await page.evaluate(async()=>{const u=document.querySelector('#dlg a.btn.pri').href;return[...new Uint8Array(await(await fetch(u)).arrayBuffer())]});
  assert.deepEqual(Buffer.from(bytes),PDF,'Dokument unverändert');
  const docs=await dbAll(page,'docs');assert.equal(docs.length,1);assert.equal(docs[0].segId,bk.segs[1].id);
  await page.click('#dlg [data-a=x]');await tab('docs');ok((await txt()).includes('Ticket FRA-DOH.pdf'))});

 it('Aufgabe mit Fälligkeit erscheint im Plan, Info und Notiz lassen sich anlegen',async()=>{
  await tab('tasks');await page.click('[data-fab]');
  await fill(page,{title:'Reisepass prüfen',due:addDays(START,1)});await submit(page);
  await tab('items');ok((await txt()).includes('Reisepass prüfen'),'Aufgabe im Plan');
  await tab('infos');await page.click('[data-fab]');
  await fill(page,{title:'Notruf',text:'Touristenpolizei 1155',cat:'Notfall',fav:true});await submit(page);
  await tab('infos');await page.fill('#isq','polizei');
  assert.equal(await page.locator('#il>[data-s]:visible').count(),1);
  await tab('notes');await page.click('[data-fab]');await fill(page,{text:'Sonnencreme nicht vergessen'});await submit(page);
  await tab('notes');ok((await txt()).includes('Sonnencreme'));
  await tab('packing');await page.click('[data-fab]');await fill(page,{title:'Ladekabel',cat:'Technik'});await submit(page);
  await tab('packing');ok((await txt()).includes('Ladekabel'))});

 it('Erinnerungen: Hinweis in der App, ICS enthält Alarme',async()=>{
  await goto(page,base,'/');await page.waitForSelector('h1');await page.waitForTimeout(300);
  const home=await txt();ok(home.includes('Erinnerungen')&&home.includes('Abreise: Thailand'),'Karte auf der Startseite: '+home.slice(0,300));
  const ack=page.locator('[data-ack]').first();
  if(await ack.count()){const before=await page.locator('[data-ack]').count();await ack.click();await page.waitForTimeout(400);ok(await page.locator('[data-ack]').count()<before,'bestätigte Erinnerung verschwindet')}
  await tab('ov');
  const f=await dl(()=>tripAct(page,'ics'));ok(f.name.endsWith('.ics'));
  const ics=f.buf.toString();ok(ics.startsWith('BEGIN:VCALENDAR')&&ics.includes('BEGIN:VALARM')&&ics.includes('SUMMARY:'),'ICS mit Alarm');
  ok(ics.includes('\r\n'),'CRLF-Zeilenenden')});

 it('Karte zeigt Orte und Stationen (Positionen werden nachgeholt)',async()=>{
  await tab('stations');await page.waitForTimeout(600);await tab('map');
  await page.waitForSelector('.leaflet-container');await page.waitForTimeout(600);
  ok(await page.locator('.stw').count()>=2,'Stationen-Pins: '+await page.locator('.stw').count());
  ok(await page.locator('.pinw').count()>=1,'Orts-Pin');
  const st=await dbAll(page,'stations');ok(st.every(s=>typeof s.lat==='number'),'Stationen haben Koordinaten')});

 it('Teilen: Vertrauliches ist nicht vorausgewählt, PDF wird erzeugt',async()=>{
  await tab('ov');await tripAct(page,'sh');await page.waitForSelector('#dlg2[open] #sp');
  for(const k of['infos','notes','tasks'])assert.equal(await page.isChecked('#o_'+k),false,k+' darf nicht vorausgewählt sein');
  for(const k of['plan','bookings','places'])assert.equal(await page.isChecked('#o_'+k),true);
  await page.selectOption('#o_fmt','d');
  const f=await dl(()=>page.click('#sp'));
  ok(f.name.endsWith('.pdf')&&f.buf.subarray(0,5).toString()==='%PDF-','PDF-Datei');
  const body=f.buf.toString('latin1');ok(body.includes('Wat Pho')&&!body.includes('Touristenpolizei'),'Infos nicht im PDF')});

 let backup,backupCounts;
 it('Backup: ZIP mit Manifest, Daten und Dokument; Einstellungen merken das Datum',async()=>{
  await goto(page,base,'/settings');await page.click('#bx');
  await page.waitForSelector('#dlg[open] [name=pw]');
  backup=await dl(async()=>{await submit(page)});
  ok(/^reiseplaner-backup-\d{4}-\d\d-\d\d\.zip$/.test(backup.name),backup.name);
  const M=await unzip(new Uint8Array(backup.buf)),man=JSON.parse(dec.decode(M.get('manifest.json'))),data=JSON.parse(dec.decode(M.get('data.json')));
  assert.equal(man.format,'reiseplaner-backup');assert.equal(man.schema,3);assert.equal(man.counts.trips,1);assert.equal(man.counts.docs,1);backupCounts=man.counts;
  ok([...M.keys()].some(k=>k.startsWith('files/docs/')&&k.endsWith('.pdf')),'Dokument liegt als Datei im ZIP');
  assert.deepEqual(Buffer.from(M.get(data.docs[0].file)),PDF);
  ok(data.trips[0].imgFile&&!data.trips[0].img,'Titelbild als Datei, nicht als Data-URL');
  ok(!data.settings.some(s=>String(s.id).startsWith('wx:')),'Wetter-Cache nicht im Backup');
  await page.waitForTimeout(300);ok((await txt()).includes('Letztes Backup:')&&!(await txt()).includes('noch nie'))});

 it('Wiederherstellen nach Löschen: alles ist wieder da (inkl. Dokument-Bytes und Segment-Zuordnung)',async()=>{
  await tab('ov');page.once('dialog',d=>d.accept());await tripAct(page,'dt');
  await page.waitForSelector('h1');await page.waitForTimeout(400);
  for(const s of['trips','items','bookings','docs','places','stations','tasks','notes','infos','packing'])assert.equal((await dbAll(page,s)).length,0,s+' leer nach Löschen');
  await goto(page,base,'/settings');
  await page.setInputFiles('#fi',backup.path);
  await page.waitForSelector('#dlg2[open] [data-a=replace]');
  ok((await txt('#dlg2')).includes('Thailand'),'Vorschau nennt die Reise');
  assert.equal(await page.locator('#dlg2 [data-a=merge]').count(),0,'ohne Bestand kein „Hinzufügen“');
  await page.click('#dlg2 [data-a=replace]');await page.waitForTimeout(700);
  for(const s of['trips','stations','items','bookings','places','tasks','packing','infos','docs','notes'])assert.equal((await dbAll(page,s)).length,backupCounts[s],'Anzahl '+s+' wie im Backup');
  const d=await dbAll(page,'docs');assert.equal(d.length,1);assert.equal(d[0].size,PDF.length);ok(!('blob'in d[0])&&'buf'in d[0],'Datei als Bytes (buf), kein Blob in der Datenbank');
  const bk=(await dbAll(page,'bookings')).find(b=>b.title==='Hinflug');assert.equal(d[0].segId,bk.segs[1].id,'Segment-Zuordnung erhalten');
  assert.equal((await dbAll(page,'stations')).length,2);ok((await dbAll(page,'trips'))[0].img.startsWith('data:image/jpeg'),'Titelbild wiederhergestellt');
  TRIP=(await dbAll(page,'trips'))[0].id});

 it('Wiederherstellen mit vorhandenen Daten: „Hinzufügen“ ändert vorhandene Reisen nicht',async()=>{
  await tab('notes');await page.click('[data-fab]');await fill(page,{text:'Nur lokal vorhanden'});await submit(page);
  await goto(page,base,'/settings');await page.setInputFiles('#fi',backup.path);
  await page.waitForSelector('#dlg2[open] [data-a=merge]');
  await page.click('#dlg2 [data-a=merge]');await page.waitForTimeout(600);
  assert.equal((await dbAll(page,'trips')).length,1,'keine doppelte Reise');
  ok((await dbAll(page,'notes')).some(n=>n.text==='Nur lokal vorhanden'),'lokale Änderung bleibt');
  ok((await toast()).includes('schon vorhanden'),await toast())});

 it('Verschlüsseltes Backup: Passwort nötig, falsches wird abgelehnt, nichts wird dabei verändert',async()=>{
  await goto(page,base,'/settings');await page.click('#bx');await page.waitForSelector('#dlg[open] [name=pw]');
  await fill(page,{pw:'geheim-123',pw2:'geheim-123'});
  const enc=await dl(()=>submit(page));ok(enc.name.endsWith('.rpbk'));
  assert.equal(enc.buf.subarray(0,4).toString(),'RPBK');
  ok(!enc.buf.toString('latin1').includes('Thailand'),'Klartext kommt in der Datei nicht vor');
  const before=JSON.stringify(await dbAll(page,'trips'));
  await page.setInputFiles('#fi',enc.path);
  await page.waitForSelector('#dlg[open] [name=pw]');await fill(page,{pw:'falsch'});await submit(page);
  await page.waitForSelector('#dlg[open] [name=pw]');                 // fragt erneut
  ok((await toast()).includes('Falsches Passwort'),await toast());
  await fill(page,{pw:'geheim-123'});await submit(page);
  await page.waitForSelector('#dlg2[open] [data-a=merge]');
  ok((await txt('#dlg2')).includes('Thailand'));
  await page.click('#dlg2 .opt:last-child');                          // Abbrechen
  await page.waitForTimeout(300);assert.equal(JSON.stringify(await dbAll(page,'trips')),before)});

 it('Beschädigte oder fremde Dateien werden abgelehnt, ohne Daten zu verändern',async()=>{
  const before=JSON.stringify([await dbAll(page,'trips'),await dbAll(page,'items')]);
  await goto(page,base,'/settings');
  const msgs=[];page.on('dialog',d=>{msgs.push(d.message());d.accept()});
  await page.setInputFiles('#fi',{name:'kaputt.zip',mimeType:'application/zip',buffer:Buffer.from('PK\x03\x04das ist kein zip')});await page.waitForTimeout(500);
  await page.setInputFiles('#fi',{name:'fremd.json',mimeType:'application/json',buffer:Buffer.from('{"hallo":1}')});await page.waitForTimeout(500);
  // Gültiges ZIP mit zu neuem Schema
  const M=await unzip(new Uint8Array(backup.buf)),man=JSON.parse(dec.decode(M.get('manifest.json')));man.schema=99;
  const{zip}=await import('../../zip.js'),z=await zip([...M].map(([name,data])=>({name,data:name==='manifest.json'?Buffer.from(JSON.stringify(man)):data})));
  await page.setInputFiles('#fi',{name:'neu.zip',mimeType:'application/zip',buffer:Buffer.from(z)});await page.waitForTimeout(500);
  page.removeAllListeners('dialog');
  assert.equal(msgs.length,3,'drei Fehlermeldungen: '+msgs.join(' | '));ok(msgs.every(m=>m.includes('nichts verändert')),msgs.join(' | '));
  ok(msgs[2].includes('Datenschema 99'),msgs[2]);
  assert.equal(JSON.stringify([await dbAll(page,'trips'),await dbAll(page,'items')]),before)});

 it('Alte Backups (JSON, Schema 2) lassen sich lesen und werden migriert',async()=>{
  const legacy={app:'reiseplaner',schema:2,exported:'2025-01-01T00:00:00Z',data:{trips:[{id:'old1',name:'Alt',dest:'Italien',start:'2025-05-01',end:'2025-05-05',stations:['Rom','Florenz']}],items:[{id:'i1',tripId:'old1',title:'Kolosseum',type:'Aktivität',date:'2025-05-02',time:'10:00',note:'früh da sein'}],bookings:[{id:'b1',tripId:'old1',type:'Flug',title:'Flug',date:'2025-05-01'}],places:[],tasks:[],packing:[],infos:[],docs:[],settings:[]}};
  await goto(page,base,'/settings');await page.setInputFiles('#fi',{name:'alt.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(legacy))});
  await page.waitForSelector('#dlg2[open] [data-a=merge]');ok((await txt('#dlg2')).includes('altes Format'));
  await page.click('#dlg2 [data-a=merge]');await page.waitForTimeout(600);
  const st=(await dbAll(page,'stations')).filter(s=>s.tripId==='old1').map(s=>s.name).sort();assert.deepEqual(st,['Florenz','Rom']);
  ok((await dbAll(page,'notes')).some(n=>n.refId==='i1'&&n.text==='früh da sein'),'Notiz-Feld wurde zur Notiz');
  ok(!(await dbAll(page,'trips')).find(t=>t.id==='old1').stations,'alte Stationsliste entfernt');
  assert.equal((await dbAll(page,'trips')).length,2)});

 it('Läuft offline: Seite neu laden, Daten, Dokument und Karte bleiben nutzbar',async()=>{
  await goto(page,base,'/');await page.evaluate(()=>navigator.serviceWorker.ready);
  await setOffline(env.ctx,true);
  await page.reload();await page.waitForSelector('.card.trip');
  ok((await txt()).includes('Thailand'),'Startseite offline');
  await page.click('.card.trip >> text=Thailand');await page.waitForSelector('#tabs');
  ok((await txt()).includes('Reise läuft')||(await txt()).includes('Abreise in'));
  await tab('items');ok((await txt()).includes('Wat Pho'));
  await tab('docs');await page.click('.card[data-k=doc]');await page.waitForSelector('#dlg[open] a.btn.pri[href^="blob:"]');
  const len=await page.evaluate(async()=>(await(await fetch(document.querySelector('#dlg a.btn.pri').href)).arrayBuffer()).byteLength);assert.equal(len,PDF.length);
  await page.click('#dlg [data-a=x]');
  await tab('map');await page.waitForSelector('.leaflet-container');ok(await page.locator('.stw').count()>=2,'Pins offline');
  await tab('costs');ok(/ca\.|Kurs/.test(await txt()),'Kosten offline: '+(await txt()).slice(0,160));
  await goto(page,base,'/settings');ok((await txt()).includes('Backup'));
  await setOffline(env.ctx,false)});

 it('Ortssuche ohne Netz meldet das verständlich und erlaubt manuelles Anlegen',async()=>{
  await tab('places');await setOffline(env.ctx,true);
  await page.click('[data-fab]');await page.fill('#sq','Irgendwas');await page.click('#sg');
  await page.waitForFunction(()=>/nur online/.test(document.querySelector('#sr').textContent));
  ok(await page.locator('#sm').isVisible());await page.click('#sx');await setOffline(env.ctx,false)});

 it('Löschen einer Reise entfernt alle zugehörigen Daten',async()=>{
  await tab('ov');page.once('dialog',d=>d.accept());await tripAct(page,'dt');await page.waitForSelector('h1');await page.waitForTimeout(400);
  for(const s of['items','bookings','docs','places','stations','tasks','notes','infos','packing']){
   const left=(await dbAll(page,s)).filter(r=>r.tripId===TRIP);assert.equal(left.length,0,s+' ohne Reste')}
  assert.equal((await dbAll(page,'trips')).filter(t=>t.id===TRIP).length,0)});

 it('Datenschutz: gesendet werden nur Suchbegriffe, Orte und Währungscodes',async()=>{
  const hosts=new Set(outbound.map(o=>new URL(o.url).hostname));
  const allowed=/^(photon\.komoot\.io|overpass-api\.de|.*wikipedia\.org|commons\.wikimedia\.org|upload\.wikimedia\.org|geocoding-api\.open-meteo\.com|api\.open-meteo\.com|api\.frankfurter\.(dev|app)|open\.er-api\.com|.*tile\.openstreetmap\.org)$/;
  for(const h of hosts)ok(allowed.test(h),'unerwarteter Host: '+h);
  const secrets=['Touristenpolizei','ABC123','Sonnencreme','Ticket FRA','geheim'];
  for(const o of outbound)for(const s of secrets)ok(!(o.url+o.body).includes(s),`„${s}“ darf nie gesendet werden (${o.url})`)});

 it('keine Fehler in der Konsole und keine unbehandelten Ausnahmen',async()=>{
  const real=env.errors.filter(e=>!/ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(e));
  assert.deepEqual(real,[])});
});
