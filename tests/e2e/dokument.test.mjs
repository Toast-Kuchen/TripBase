// Dokument einlesen: Fotos und Scans (Texterkennung auf dem Gerät), Zuschneiden/Drehen, Flug, Mietwagen, Ticket, Unterkunft, sonstige Dokumente.
// Alle Bilder und PDFs werden im Test erzeugt (Chromium), alle Angaben sind erfunden.
import{describe,it,before,after,beforeEach}from'node:test';
import assert from'node:assert/strict';
import{launch,fill,submit,goto,dbAll,settle,setOffline,addDays,outbound}from'./support.mjs';

let env,page,base,TRIP,START,END;
const ok=(c,m)=>assert.ok(c,m);
const txt=async(sel='#app')=>(await page.locator(sel).first().innerText()).replace(/\s+/g,' ');
const tab=async t=>{await goto(page,base,`/trip/${TRIP}/${t}`);await settle(page)};
const de=d=>d.split('-').reverse().join('.');
const val=n=>page.inputValue(`#dlg[open] [name="${n}"]`);
const closeDlg=async()=>{for(const s of['#dlg','#dlg2'])if(await page.locator(`${s}[open]`).count())await page.keyboard.press('Escape')};

/** Foto einer Seite: Zeilen als Text auf Papier (leicht geneigt), optional um 90° gedreht; liefert PNG-Bytes. */
const shot=async(lines,{rot=0,tilt=0}={})=>{
 const g=await env.browser.newPage();
 const b64=await g.evaluate(({lines,rot,tilt})=>{
  const c=document.createElement('canvas');c.width=1000;c.height=1300;const x=c.getContext('2d');x.fillStyle='#cfc9bd';x.fillRect(0,0,1000,1300);
  x.save();x.translate(500,650);x.rotate(tilt*Math.PI/180);x.translate(-440,-580);x.fillStyle='#fbfaf6';x.fillRect(0,0,880,1160);x.fillStyle='#222';x.font='34px Arial, "Liberation Sans", sans-serif';
  lines.forEach((t,i)=>x.fillText(t,40,90+i*78));x.restore();
  if(!rot)return c.toDataURL('image/png').split(',')[1];
  const o=document.createElement('canvas');o.width=1300;o.height=1000;const y=o.getContext('2d');y.translate(rot===90?1300:0,rot===90?0:1000);y.rotate(rot*Math.PI/180);y.drawImage(c,0,0);
  return o.toDataURL('image/png').split(',')[1]},{lines,rot,tilt});
 await g.close();return Buffer.from(b64,'base64')};
const pdf=async html=>{const g=await env.browser.newPage();await g.setContent(`<meta charset="utf-8"><style>body{font:12pt Arial;margin:20mm}</style>${html}`);const b=await g.pdf({format:'A4'});await g.close();return b};


/** Erfundene Buchungsbestätigung im Spaltenlayout eines Buchungsportals (Anreise/Abreise mit Tag, Monat, Wochentag, Uhrzeit untereinander), als Bild. */
const MONTHS=['JANUAR','FEBRUAR','MÄRZ','APRIL','MAI','JUNI','JULI','AUGUST','SEPTEMBER','OKTOBER','NOVEMBER','DEZEMBER'];
const portal=async(inD,outD)=>{
 const g=await env.browser.newPage({viewport:{width:900,height:860}}),pa=d=>({d:+d.slice(8),m:MONTHS[+d.slice(5,7)-1]});
 const col=(l,d,wd,t)=>`<div class="c"><small>${l}</small><b>${pa(d).d}</b><u>${pa(d).m}</u><i>${wd}</i><span>${t}</span></div>`;
 await g.setContent(`<meta charset="utf-8"><style>body{margin:0;background:#fff;font:15px Arial,'Liberation Sans',sans-serif;color:#111}.w{width:880px;padding:10px}.r{display:flex;justify-content:space-between}
  .box{border:2px solid #555;background:#f3f6f9;margin-top:14px;padding:12px;display:flex}.c{width:136px;text-align:center;border-left:1px solid #bbb;padding:0 4px}.c small{display:block;font-size:11px;color:#444}.c b{display:block;font-size:34px}.c u{text-decoration:none;font-size:12px;display:block}.c i{display:block;font-size:12px}.c span{display:block;font-size:12px;margin-top:6px}
  .p{display:flex;justify-content:space-between;font-size:12px}.big{font-size:26px}</style><div class="w">
  <div class="r"><div style="font-size:42px;font-weight:bold;color:#0b3a8c">Portal.com</div><div style="text-align:right"><div style="font-size:24px">Buchungsbestätigung</div><div style="font-size:12px">BUCHUNGSNUMMER: <b style="font-size:16px;color:#06c">1234.567.890</b></div><div style="font-size:12px">PIN-CODE: <b style="font-size:16px;color:#06c">4711</b></div></div></div>
  <div class="box"><div style="width:115px;height:115px;background:linear-gradient(#789,#cde);margin-right:14px"></div>
   <div style="width:330px"><div style="font-size:21px;font-weight:bold;margin-bottom:4px">Hotel Seeblick Beispiel</div><div><b>Adresse:</b> Musterweg 12, 12345<br>Beispielstadt, Deutschland</div><div style="margin-top:4px"><b>Telefon:</b> +49 30 1234567</div></div>
   ${col('ANREISE',inD,'Samstag','15:00 - 22:00')}${col('ABREISE',outD,'Mittwoch','06:00 - 11:00')}<div class="c"><small>ZIMMER NÄCHTE</small><b>2 / 4</b></div></div>
  <div style="margin:16px 0 4px;font-size:20px;font-weight:bold">PREIS</div><div class="p"><span>2 Zimmer</span><span>€ 1.176,00</span></div><div class="p"><span>7 % Mehrwertsteuer</span><span>€ 58,00</span></div>
  <div class="r big" style="margin-top:4px"><span>Preis</span><span>€ 1.234</span></div><div style="font-size:12px">(für 4 Gäste)</div>
  <p style="font-size:12px;margin:12px 0">Der angezeigte Endpreis ist der Betrag, den Sie an die Unterkunft zahlen müssen.<br>Sehen Sie sich unsere Fragen an, um zu erfahren, wie und wann Sie zahlen müssen.</p>
  <div class="r big"><span style="font-size:20px">Zimmer mit Doppelbett</span><span>€ 640</span></div></div>`);
 const b=await g.screenshot({type:'png'});await g.close();return b};

/** Datei wählen (Knopf „Dokument einlesen“ in Buchungen). */
const choose=async(name,buf,mime)=>{const[fc]=await Promise.all([page.waitForEvent('filechooser'),page.click('[data-inv]')]);await fc.setFiles({name,mimeType:mime,buffer:buf})};
/** Foto wählen, im Zuschneideblatt „Lesen“ tippen und auf den Prüfdialog warten. */
const photo=async(name,buf,sheet)=>{await choose(name,buf,'image/png');await page.waitForSelector('#dlg2[open] #crc');if(sheet)await sheet();await page.click('#dlg2[open] [data-c=ok]');await page.waitForSelector('#dlg[open] [name=docName]',{timeout:60000})};
const file=async(name,buf)=>{await choose(name,buf,'application/pdf');await page.waitForSelector('#dlg[open] [name=docName]',{timeout:60000})};
const title=()=>page.locator('#dlg[open] h2').innerText();
const docs=()=>page.evaluate(()=>new Promise(res=>{const r=indexedDB.open('reiseplaner');r.onsuccess=()=>{const q=r.result.transaction('docs').objectStore('docs').getAll();q.onsuccess=()=>res(q.result.map(d=>({id:d.id,name:d.name,type:d.type,bookingId:d.bookingId,kind:d.kind,date:d.date,text:d.text,size:d.size??d.blob?.size,buf:d.buf instanceof ArrayBuffer,blob:d.blob!=null})))}}));

describe('Dokument einlesen (Foto, Scan, PDF)',()=>{
 before(async()=>{env=await launch();page=env.page;base=env.base;
  await page.goto(base);await goto(page,base,'/settings');await page.click('#ds');await page.waitForTimeout(500);
  const t=(await dbAll(page,'trips'))[0];TRIP=t.id;START=t.start;END=t.end});
 after(async()=>{await env.close()});
 beforeEach(async()=>{if(page)await closeDlg()});

 it('Foto einer Unterkunfts-Rechnung, offline: Zuschneideblatt, Lesen, Prüfdialog, Speichern',async()=>{
  const img=await shot(['Hotel Seeblick Beispiel','Musterstrasse 12','12345 Beispielstadt','Rechnung Nr. RE-2027-0815',`Anreise: ${de(addDays(START,1))}`,`Abreise: ${de(addDays(START,5))}`,'2 Zimmer, 4 Naechte','Gesamtbetrag: 482,50 EUR'],{tilt:3});
  await goto(page,base,'/');await page.evaluate(()=>navigator.serviceWorker.ready);await page.reload();await page.waitForSelector('.card.trip');
  await setOffline(env.ctx,true);await page.reload();await page.waitForSelector('.card.trip');
  await tab('bookings');outbound.length=0;
  const n0=(await dbAll(page,'bookings')).length;
  await photo('IMG_0001.png',img,async()=>{
   const h=await page.locator('#crb [data-h=nw]').boundingBox(),cx=h.x+h.width/2,cy=h.y+h.height/2;
   await page.mouse.move(cx,cy);await page.mouse.down();await page.mouse.move(cx+8,cy+10,{steps:4});await page.mouse.up();
   const left=await page.locator('#crb').evaluate(e=>parseFloat(e.style.left));ok(left>0,'Rahmen lässt sich ziehen: '+left);
   await page.click('#dlg2[open] [data-c=rr]');await page.click('#dlg2[open] [data-c=rl]');
   await page.click('#dlg2[open] [data-c=au]');
   const w=await page.locator('#crb').evaluate(e=>parseFloat(e.style.width));ok(w<100&&w>30,'Automatisch setzt einen Rahmen: '+w)});
  assert.equal(await title(),'Rechnung prüfen');
  ok((await txt('#dlg')).includes('Per Texterkennung gelesen'),(await txt('#dlg')).slice(0,200));
  assert.equal(await val('title'),'Hotel Seeblick Beispiel');ok((await val('address')).startsWith('Musterstrasse 12'),await val('address'));
  assert.equal(await val('date'),addDays(START,1));assert.equal(await val('endDate'),addDays(START,5));
  assert.equal(await val('price'),'482,50');assert.equal(await val('ref'),'RE-2027-0815');assert.equal(await val('docName'),'IMG_0001.png');
  await submit(page);await settle(page);
  const b=(await dbAll(page,'bookings')).find(x=>x.title==='Hotel Seeblick Beispiel');ok(b,'Buchung gespeichert');assert.equal((await dbAll(page,'bookings')).length,n0+1);
  assert.equal(b.type,'Unterkunft');assert.equal(b.price,482.5);
  const d=(await docs()).find(x=>x.bookingId===b.id);ok(d,'Foto hängt an der Buchung');assert.equal(d.type,'image/png');assert.equal(d.kind,'Rechnung');ok(d.text.includes('Seeblick')&&d.text.includes('RE-2027-0815'),'erkannter Text gespeichert');
  assert.equal(d.size,img.length,'Original bleibt unverändert');
  await page.waitForTimeout(400);
  const out=outbound.map(o=>o.url+' '+o.body).join('\n');ok(!/482|RE-2027|Rechnung|IMG_0001|\.png|Gesamtbetrag/i.test(out),'gesendet wurde: '+out.slice(0,300));
  await setOffline(env.ctx,false)});

 it('Buchungsbestätigung im Spaltenlayout eines Portals: Name, Adresse, Anreise/Abreise mit Uhrzeit und Preis stimmen',async()=>{
  const inD=addDays(START,1),outD=addDays(START,5);
  await tab('bookings');await photo('Portal.png',await portal(inD,outD));
  assert.equal(await title(),'Rechnung prüfen');
  assert.equal(await val('title'),'Hotel Seeblick Beispiel');ok((await val('address')).startsWith('Musterweg 12, 12345'),await val('address'));
  ok((await val('address')).includes('Beispielstadt'),'Ort aus der zweiten Zeile: '+await val('address'));
  assert.equal(await val('date'),inD);assert.equal(await val('time'),'15:00');assert.equal(await val('endDate'),outD);assert.equal(await val('end'),'11:00');
  assert.equal(await val('price'),'1.234,00','Preis aus „Preis € 1.234“, nicht Zimmerpreis oder Satz');assert.equal(await val('ref'),'1234.567.890');
  ok((await txt('#dlg')).includes('Alles gefunden')||!(await txt('#dlg')).includes('nicht erkannt'),(await txt('#dlg')).slice(0,240));
  await page.keyboard.press('Escape')});

 it('Flugbestätigung als PDF: Art Flug, zwei Flüge im Prüfdialog, Plan-Einträge',async()=>{
  const a=addDays(START,1),b=addDays(START,6);
  const f=await pdf(`<h2>Buchungsbestätigung</h2><p>Buchungscode (PNR): <b>XK4P2Q</b></p><p>Passagier: MUSTERMANN/ERIKA FRAU</p>
   <p>Flug LH 1234<br>Abflug: Frankfurt (FRA) Fr, ${de(a)} 07:25<br>Ankunft: Lissabon (LIS) Fr, ${de(a)} 09:40</p>
   <p>Flug LH 1235<br>Abflug: Lissabon (LIS) Do, ${de(b)} 16:10<br>Ankunft: Frankfurt (FRA) Do, ${de(b)} 20:25</p><p>Gesamtpreis: 312,40 EUR</p>`);
  await tab('bookings');const n0=(await dbAll(page,'bookings')).length;
  await file('Flug Lissabon.pdf',f);
  assert.equal(await title(),'Flug prüfen');ok((await txt('#dlg')).includes('Alles gefunden'),(await txt('#dlg')).slice(0,200));
  assert.equal(await page.locator('#dlg[open] .seg').count(),2);
  assert.equal(await page.locator('#dlg[open] [name=sf]').nth(0).inputValue(),'Frankfurt (FRA)');assert.equal(await page.locator('#dlg[open] [name=sn]').nth(1).inputValue(),'LH 1235');
  assert.equal(await page.locator('#dlg[open] [name=sd]').nth(1).inputValue(),b);assert.equal(await page.locator('#dlg[open] [name=sz]').nth(0).inputValue(),'07:25');
  assert.equal(await val('ref'),'XK4P2Q');assert.equal(await val('provider'),'Lufthansa');assert.equal(await val('price'),'312,40');
  await submit(page);await settle(page);
  const bk=(await dbAll(page,'bookings')),x=bk.find(y=>y.type==='Flug'&&y.ref==='XK4P2Q');ok(x,'Flug gespeichert');assert.equal(bk.length,n0+1);assert.equal(x.segs.length,2);ok(x.segs.every(s=>s.id),'Segmente mit Kennung');
  assert.equal(x.title,'Flug: Frankfurt (FRA) ⇄ Lissabon (LIS)');
  const it=(await dbAll(page,'items')).filter(i=>i.bookingId===x.id&&i.auto);assert.equal(it.length,2);ok(it.some(i=>i.date===a&&i.time==='07:25'),'Plan-Eintrag Hinflug');
  const d=(await docs()).find(y=>y.bookingId===x.id);ok(d&&d.kind==='Buchungsbestätigung'&&d.type==='application/pdf'&&/XK4P2Q/.test(d.text),'Dokument mit Text')});

 it('Scan-PDF (nur Bild) eines Mietwagens: Texterkennung, Prüfdialog „Mietwagen“',async()=>{
  const a=addDays(START,2),b=addDays(START,4);
  const img=await shot(['Mietwagen-Bestätigung','Anbieter: Sixt','Reservierungsnummer: 8847-221-903',`Abholung: Lissabon Flughafen  ${de(a)} 10:00 Uhr`,`Rückgabe: Lissabon Flughafen  ${de(b)} 18:30 Uhr`,'Fahrzeug: VW Polo oder ähnlich','Gesamtpreis 214,00 EUR']);
  const sc=await pdf(`<img src="data:image/png;base64,${img.toString('base64')}" style="width:170mm">`);
  await tab('bookings');await file('Scan Mietwagen.pdf',sc);
  assert.equal(await title(),'Mietwagen prüfen');ok((await txt('#dlg')).includes('Per Texterkennung gelesen'),(await txt('#dlg')).slice(0,200));
  assert.equal(await val('date'),a);assert.equal(await val('time'),'10:00');assert.equal(await val('endDate'),b);assert.equal(await val('end'),'18:30');
  assert.equal(await val('ref'),'8847-221-903');assert.equal(await val('provider'),'Sixt');assert.equal(await val('price'),'214,00');
  ok((await val('title')).startsWith('Sixt Mietwagen'),await val('title'));
  await submit(page);await settle(page);
  const x=(await dbAll(page,'bookings')).find(y=>y.type==='Mietwagen'&&y.ref==='8847-221-903');ok(x);assert.equal(x.date,a);assert.equal(x.endDate,b);
  const it=(await dbAll(page,'items')).filter(i=>i.bookingId===x.id);ok(it.length>=1&&it.every(i=>i.auto),'Plan-Eintrag vorhanden')});

 it('Quer liegendes Foto einer Eintrittskarte wird von selbst gedreht',async()=>{
  const d=addDays(START,3);
  const img=await shot(['E-Ticket','Veranstaltung: Oceanario de Lisboa',`Datum: ${de(d)}`,'Einlass: 10:00 Uhr','Beginn: 10:30 Uhr','Ort: Esplanada Dom Carlos','Bestellnummer: 4711-0815','Gesamt: 38,00 EUR'],{rot:90});
  await tab('bookings');await photo('Ticket quer.png',img);
  assert.equal(await title(),'Eintrittskarte prüfen');
  ok((await val('title')).startsWith('Oceanario de Lisboa'),await val('title'));assert.equal(await val('date'),d);assert.equal(await val('time'),'10:30');
  assert.equal(await val('ref'),'4711-0815');assert.equal(await val('price'),'38,00');
  await submit(page);await settle(page);
  const x=(await dbAll(page,'bookings')).find(y=>y.type==='Eintrittskarte'&&y.ref==='4711-0815');ok(x);assert.equal(x.date,d);
  ok((await dbAll(page,'items')).some(i=>i.bookingId===x.id&&i.type==='Ticket'),'Plan-Eintrag als Ticket')});

 it('Sonstiges Dokument: Art und Datum geraten, Zuordnung im Dialog, Text durchsuchbar',async()=>{
  const dd=addDays(START,-20);
  const img=await shot(['Reiseversicherung Mustertarif',`Versicherungsschein vom ${de(dd)}`,'Police Nr. 99-123456','Auslandsreise-Krankenversicherung','fuer 2 Personen']);
  await tab('docs');
  const[fc]=await Promise.all([page.waitForEvent('filechooser'),page.click('[data-inv]')]);await fc.setFiles({name:'Police.png',mimeType:'image/png',buffer:img});
  await page.waitForSelector('#dlg2[open] #crc');await page.click('#dlg2[open] [data-c=ok]');await page.waitForSelector('#dlg[open] [name=docName]',{timeout:60000});
  assert.equal(await title(),'Dokument ablegen');assert.equal(await val('docKind'),'Versicherung');assert.equal(await val('date'),dd);
  const bk=(await dbAll(page,'bookings')).find(y=>y.type==='Flug');await page.selectOption('#dlg[open] [name=bookingId]',bk.id);
  await submit(page);await settle(page);
  const x=(await docs()).find(y=>y.name==='Police.png');ok(x,'Dokument gespeichert');assert.equal(x.kind,'Versicherung');assert.equal(x.date,dd);assert.equal(x.bookingId,bk.id);ok(/Auslandsreise/.test(x.text),x.text);
  // Suche im erkannten Text
  await page.fill('#dsq','auslandsreise');ok(await page.locator('#dl [data-k=doc]:visible').count()===1,'Treffer im Text');
  await page.fill('#dsq','zzzxyz');ok(await page.locator('#dl [data-k=doc]:visible').count()===0,'kein Treffer');
  await page.fill('#dsq','');
  await page.locator('#dl [data-k=doc]',{hasText:'Police.png'}).click();
  ok((await txt('#dlg[open]')).includes('Erkannter Text'),'Detailblatt zeigt den Text');ok((await txt('#dlg[open]')).includes('Versicherung'));
  await page.keyboard.press('Escape')});

 it('Art im Dialog ändern liest das Dokument neu; Abbrechen speichert nichts',async()=>{
  const f=await pdf(`<p>Flug LH 77<br>Abflug: Berlin (BER) ${de(addDays(START,1))} 06:00<br>Ankunft: Wien (VIE) ${de(addDays(START,1))} 07:30</p><p>Buchungscode: ABC123</p>`);
  await tab('bookings');const b0=(await dbAll(page,'bookings')).length,d0=(await docs()).length;
  await file('Flug.pdf',f);assert.equal(await title(),'Flug prüfen');
  await page.selectOption('#dlg[open] [name=kind]','sonstig');
  await page.waitForFunction(()=>document.querySelector('#dlg[open] h2')?.textContent==='Dokument ablegen');
  assert.equal(await val('docName'),'Flug.pdf');await page.keyboard.press('Escape');
  assert.equal((await dbAll(page,'bookings')).length,b0);assert.equal((await docs()).length,d0);
  // Zuschneideblatt abbrechen
  await choose('x.png',await shot(['Irgendein Text hier']),'image/png');await page.waitForSelector('#dlg2[open] #crc');await page.click('#dlg2[open] [data-c=no]');
  await page.waitForTimeout(300);ok(!(await page.locator('#dlg[open]').count()),'kein Prüfdialog nach Abbruch');assert.equal((await docs()).length,d0)});

 it('Datei nicht lesbar: Hinweis statt Absturz; Datenbankfehler nennt die echte Ursache und speichert nichts halb',async()=>{
  await tab('bookings');
  // 1) Datei lässt sich nicht in den Speicher lesen (Safari verliert manchmal den Bezug zur Datei)
  await page.evaluate(()=>{window.__ab=Blob.prototype.arrayBuffer;Blob.prototype.arrayBuffer=()=>Promise.reject(new Error('NotReadableError-Test'))});
  await choose('kaputt.png',await shot(['Text']),'image/png');await page.waitForSelector('#toast, .toast',{timeout:5000}).catch(()=>{});
  await page.evaluate(()=>{Blob.prototype.arrayBuffer=window.__ab});
  ok((await txt('body')).includes('lässt sich nicht lesen'),'Hinweis fehlt');ok(!(await page.locator('#dlg2[open], #dlg[open]').count()),'kein Dialog');
  // 2) Fehler einer Datenbankanfrage (hier ein ConstraintError) erscheint mit Namen, die Buchung wird nicht halb angelegt
  const old=(await docs())[0];ok(old,'es gibt schon ein Dokument');
  const f=await pdf(`<p>Flug LH 88<br>Abflug: Berlin (BER) ${de(addDays(START,2))} 06:00<br>Ankunft: Wien (VIE) ${de(addDays(START,2))} 07:30</p><p>Buchungscode: ZZZ999</p>`);
  const b0=(await dbAll(page,'bookings')).length;
  await file('Flug88.pdf',f);
  await page.evaluate(id=>{window.__put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(v){return this.name==='docs'?this.add({...v,id}):window.__put.call(this,v)}},old.id);
  await submit(page);await page.waitForSelector('#err',{timeout:5000});
  await page.evaluate(()=>{IDBObjectStore.prototype.put=window.__put});
  const m=await txt('#err');ok(/ConstraintError/.test(m),m);ok(/Speichern fehlgeschlagen/.test(m),m);
  assert.equal((await dbAll(page,'bookings')).length,b0,'ganz oder gar nicht');await page.click('#err button');env.errors.length=0});

 it('Safari-Modus: Blobs lassen sich nicht in IndexedDB speichern – Foto und PDF landen trotzdem als Bytes in der Datenbank',async()=>{
  await tab('bookings');
  // Safari/iOS: „Error preparing Blob/File data to be stored in object store“ (UnknownError) sobald ein Blob/File im Datensatz steckt
  await page.evaluate(()=>{window.__p1=IDBObjectStore.prototype.put;window.__a1=IDBObjectStore.prototype.add;
   const guard=o=>function(v,...r){if(v&&typeof v==='object'&&Object.values(v).some(x=>x instanceof Blob))throw new DOMException('Error preparing Blob/File data to be stored in object store','UnknownError');return o.call(this,v,...r)};
   IDBObjectStore.prototype.put=guard(window.__p1);IDBObjectStore.prototype.add=guard(window.__a1)});
  try{
   const n0=(await docs()).length;
   await photo('safari.png',await shot(['Beispieltext für Safari']));
   ok(/Dokument ablegen|prüfen/.test(await title()),await title());await submit(page);await settle(page);
   ok(!(await page.locator('#err').count()),'keine Fehlermeldung: '+(await txt('body')).slice(0,200));
   const f=await pdf('<p>Beispiel Safari PDF</p>');await tab('bookings');await file('safari.pdf',f);await submit(page);await settle(page);
   ok(!(await page.locator('#err').count()),'keine Fehlermeldung beim PDF');
   const d=await docs();assert.equal(d.length,n0+2);
   for(const n of['safari.png','safari.pdf']){const x=d.find(y=>y.name===n);ok(x,n+' fehlt');ok(x.buf&&!x.blob,n+': als Bytes abgelegt');ok(x.size>100,n+': Größe')}
   // Anzeigen: das Blob wird beim Lesen wieder aufgebaut (Dokumentenreiter, Detailblatt mit Vorschaubild)
   const x=d.find(y=>y.name==='safari.png');await tab('docs');await page.goto(base+`#/trip/${TRIP}/docs?open=doc:${x.id}`);
   await page.waitForSelector('#dlg[open] img.ph',{timeout:5000});
   ok(await page.evaluate(()=>{const i=document.querySelector('#dlg[open] img.ph');return i.complete&&i.naturalWidth>0}),'Vorschaubild lädt');
   ok(x.size>0)
  }finally{await page.evaluate(()=>{IDBObjectStore.prototype.put=window.__p1;IDBObjectStore.prototype.add=window.__a1})}
  await closeDlg();ok(env.errors.every(e=>!/pageerror/.test(e)),env.errors.join('\n'))});

 it('Leeres Foto: Hinweis statt Absturz, von Hand weiter',async()=>{
  const g=await env.browser.newPage();const blank=Buffer.from(await g.evaluate(()=>{const c=document.createElement('canvas');c.width=600;c.height=800;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,600,800);return c.toDataURL('image/png').split(',')[1]}),'base64');await g.close();
  await tab('bookings');await photo('leer.png',blank);
  ok((await txt('#dlg')).includes('kaum Text erkannt'),(await txt('#dlg')).slice(0,200));assert.equal(await title(),'Dokument ablegen');
  await page.selectOption('#dlg[open] [name=kind]','unterkunft');await page.waitForFunction(()=>document.querySelector('#dlg[open] h2')?.textContent==='Rechnung prüfen');
  await fill(page,{title:'Pension Handarbeit',date:addDays(START,3),endDate:addDays(START,4)});await submit(page);await settle(page);
  const b=(await dbAll(page,'bookings')).find(x=>x.title==='Pension Handarbeit');ok(b);ok((await docs()).some(d=>d.bookingId===b.id&&d.name==='leer.png'));
  ok(env.errors.every(e=>!/pageerror/.test(e)),env.errors.join('\n'))});
});
