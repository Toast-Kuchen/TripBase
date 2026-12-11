// Rechnung einer Unterkunft einlesen: echte PDFs (mit Chromium aus HTML erzeugt, alle Daten erfunden), Prüfdialog, Speichern von Ort, Buchung, Plan-Eintrag und Dokument.
import{describe,it,before,after,beforeEach}from'node:test';
import assert from'node:assert/strict';
import{launch,fill,submit,goto,dbAll,settle,setOffline,addDays,outbound,PNG,PDF}from'./support.mjs';

let env,page,base,TRIP,START,END,A,B,C;
const ok=(c,m)=>assert.ok(c,m);
const txt=async(sel='#app')=>(await page.locator(sel).first().innerText()).replace(/\s+/g,' ');
const tab=async t=>{await goto(page,base,`/trip/${TRIP}/${t}`);await settle(page)};
const de=d=>d.split('-').reverse().join('.');
const val=n=>page.inputValue(`#dlg[open] [name="${n}"]`);
const closeDlg=async()=>{for(const s of['#dlg','#dlg2'])if(await page.locator(`${s}[open]`).count())await page.keyboard.press('Escape')};
const pdf=async html=>{const g=await env.browser.newPage();await g.setContent(`<meta charset="utf-8"><style>body{font:11pt Arial;margin:20mm}table{width:100%;border-collapse:collapse}td,th{padding:3px 6px;text-align:left}.n{text-align:right}</style>${html}`);const b=await g.pdf({format:'A4'});await g.close();return b};
/** Rechnung wählen und warten, bis der Prüfdialog offen ist. */
const pick=async(name,buf)=>{
 const[fc]=await Promise.all([page.waitForEvent('filechooser'),page.click('[data-inv]')]);
 await fc.setFiles({name,mimeType:'application/pdf',buffer:buf});await page.waitForSelector('#dlg[open] [name=docName]')};
const docInfo=()=>page.evaluate(()=>new Promise(res=>{const r=indexedDB.open('reiseplaner');r.onsuccess=()=>{const q=r.result.transaction('docs').objectStore('docs').getAll();q.onsuccess=()=>res(q.result.map(d=>({name:d.name,bookingId:d.bookingId,size:d.size??d.blob?.size,type:d.type??d.blob?.type})))}}));

describe('Rechnung einlesen',()=>{
 before(async()=>{env=await launch();page=env.page;base=env.base;
  await page.goto(base);await goto(page,base,'/settings');await page.click('#ds');await page.waitForTimeout(500);
  const t=(await dbAll(page,'trips'))[0];TRIP=t.id;START=t.start;END=t.end;
  const i=addDays(START,1),o=addDays(START,5);
  A=await pdf(`<div style="font-size:18pt;font-weight:bold">Hotel Seeblick GmbH</div><div>Seestraße 12<br>83700 Rottach-Egern<br>Tel. +49 8022 12345 · www.seeblick.example</div>
   <p style="margin-top:25mm">Herr Max Mustermann<br>Beispielweg 5<br>10115 Berlin</p><h1>Rechnung</h1>
   <table><tr><td>Rechnungsnummer</td><td>2026-00123</td><td>Rechnungsdatum</td><td>${de(o)}</td></tr><tr><td>Anreise</td><td>${de(i)}</td><td>Abreise</td><td>${de(o)}</td></tr></table>
   <table style="margin-top:8mm"><tr><th>Leistung</th><th class="n">Anzahl</th><th class="n">Preis</th><th class="n">Betrag</th></tr>
   <tr><td>Doppelzimmer, Übernachtung</td><td class="n">4</td><td class="n">120,00 €</td><td class="n">480,00 €</td></tr>
   <tr><td>Frühstück</td><td class="n">4</td><td class="n">15,00 €</td><td class="n">60,00 €</td></tr>
   <tr><td colspan="3">Summe netto</td><td class="n">504,67 €</td></tr><tr><td colspan="3">MwSt 7 %</td><td class="n">35,33 €</td></tr>
   <tr><td colspan="3"><b>Gesamtbetrag</b></td><td class="n"><b>540,00 €</b></td></tr></table><p>Bitte überweisen Sie den Betrag innerhalb von 14 Tagen.</p>`);
  B=await pdf(`<h2>Booking confirmation</h2><p>Booking.com</p><p>Confirmation number: <b>1234567890</b></p><h3>Sukhumvit Boutique Hotel</h3>
   <p>123 Sukhumvit Road, Khlong Toei, Bangkok 10110, Thailand</p>
   <table><tr><td><b>Check-in</b></td><td><b>Check-out</b></td></tr><tr><td>${new Date(addDays(START,2)+'T12:00Z').toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})}</td><td>${new Date(addDays(START,6)+'T12:00Z').toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})}</td></tr>
   <tr><td>from 15:00</td><td>until 11:00</td></tr></table><p>Total price THB 12,800</p><p>You will pay at the property.</p>`);
  C=await pdf(`<img src="data:image/png;base64,${PNG.toString('base64')}" width="300" height="300">`)});
 after(async()=>{await env.close()});
 beforeEach(async()=>{if(page)await closeDlg()});

 it('Läuft offline: pdf.js kommt aus dem Cache der App, Felder werden vorbefüllt und gespeichert',async()=>{
  await goto(page,base,'/');await page.evaluate(()=>navigator.serviceWorker.ready);
  await page.reload();await page.waitForSelector('.card.trip');
  await setOffline(env.ctx,true);await page.reload();await page.waitForSelector('.card.trip');
  await tab('bookings');outbound.length=0;
  const n0=(await dbAll(page,'bookings')).length,p0=(await dbAll(page,'places')).length;
  await pick('Rechnung Seeblick.pdf',A);
  assert.equal(await val('title'),'Hotel Seeblick GmbH');
  assert.equal(await val('address'),'Seestraße 12, 83700 Rottach-Egern');
  assert.equal(await val('date'),addDays(START,1));assert.equal(await val('endDate'),addDays(START,5));
  assert.equal(await val('price'),'540,00');assert.equal(await val('cur'),'EUR');assert.equal(await val('ref'),'2026-00123');
  assert.equal(await val('phone'),'+49 8022 12345');assert.equal(await val('url'),'https://www.seeblick.example');
  assert.equal(await val('docName'),'Rechnung Seeblick.pdf');
  ok((await txt('#dlg')).includes('Bitte alle Angaben prüfen'),'Hinweis im Dialog: '+(await txt('#dlg')).slice(0,200));
  await submit(page);await settle(page);
  ok((await txt()).includes('Hotel Seeblick GmbH'),'Buchung in der Liste');
  const bk=(await dbAll(page,'bookings')),pl=(await dbAll(page,'places')),it=(await dbAll(page,'items')),dc=await docInfo();
  assert.equal(bk.length,n0+1);assert.equal(pl.length,p0+1);
  const b=bk.find(x=>x.title==='Hotel Seeblick GmbH'),p=pl.find(x=>x.title==='Hotel Seeblick GmbH');
  assert.equal(b.type,'Unterkunft');assert.equal(b.placeId,p.id);assert.equal(b.price,540);assert.equal(b.paid,false);assert.equal(b.endDate,addDays(START,5));
  assert.equal(p.kind,'Unterkunft');assert.equal(p.address,'Seestraße 12, 83700 Rottach-Egern');assert.equal(p.url,'https://www.seeblick.example');
  ok(it.some(x=>x.bookingId===b.id&&x.auto&&x.date===addDays(START,1)),'Plan-Eintrag für den Check-in');
  const d=dc.find(x=>x.bookingId===b.id);ok(d,'Dokument hängt an der Buchung');assert.equal(d.size,A.length);assert.equal(d.type,'application/pdf');
  await setOffline(env.ctx,false)});

 it('Es gehen nur Name und Adresse an einen Suchdienst, nie Preis, Nummer, Dateiname oder PDF',async()=>{
  await page.waitForTimeout(300);
  const out=outbound.map(o=>o.url+' '+o.body).join('\n');
  ok(!/2026-00123|540|Rechnung|\.pdf|Mustermann|12800|1234567890/i.test(out),'gesendet wurde: '+out.slice(0,300))});

 it('Dieselbe Rechnung noch einmal: Rückfrage, bei „Nein“ passiert nichts, bei „Ja“ wird der Ort wiederverwendet',async()=>{
  await tab('bookings');
  const n0=(await dbAll(page,'bookings')).length,p0=(await dbAll(page,'places')).length;
  page.once('dialog',d=>{ok(/schon gebucht/.test(d.message()),d.message());d.dismiss()});
  await pick('Rechnung Seeblick.pdf',A);await submit(page);await settle(page);
  assert.equal((await dbAll(page,'bookings')).length,n0);
  page.once('dialog',d=>d.accept());
  await pick('Rechnung Seeblick.pdf',A);await submit(page);await settle(page);
  assert.equal((await dbAll(page,'bookings')).length,n0+1);assert.equal((await dbAll(page,'places')).length,p0,'kein zweiter Ort')});

 it('Englische Bestätigung: Plattform, Währung, Uhrzeiten, „Zahlung vor Ort“ bleibt unbezahlt',async()=>{
  await tab('bookings');await pick('confirmation.pdf',B);
  assert.equal(await val('title'),'Sukhumvit Boutique Hotel');
  ok((await val('address')).startsWith('123 Sukhumvit Road'),await val('address'));
  assert.equal(await val('provider'),'Booking.com');assert.equal(await val('ref'),'1234567890');
  assert.equal(await val('date'),addDays(START,2));assert.equal(await val('time'),'15:00');
  assert.equal(await val('endDate'),addDays(START,6));assert.equal(await val('end'),'11:00');
  assert.equal(await val('price'),'12.800,00');assert.equal(await val('cur'),'THB');
  assert.equal(await page.isChecked('#dlg[open] [name=paid]'),false);
  await submit(page);await settle(page);
  const b=(await dbAll(page,'bookings')).find(x=>x.title==='Sukhumvit Boutique Hotel');ok(b);assert.equal(b.cur,'THB')});

 it('Scan ohne Text: Hinweis, Art wählen, Eingabe von Hand, PDF wird trotzdem gespeichert',async()=>{
  await tab('bookings');await pick('Scan.pdf',C);
  ok((await txt('#dlg')).includes('kaum Text erkannt'),(await txt('#dlg')).slice(0,200));
  await page.selectOption('#dlg[open] [name=kind]','unterkunft');await page.waitForSelector('#dlg[open] [name=title]');
  assert.equal(await val('title'),'');
  await fill(page,{title:'Pension Handarbeit',date:addDays(START,3),endDate:addDays(START,4)});await submit(page);await settle(page);
  const b=(await dbAll(page,'bookings')).find(x=>x.title==='Pension Handarbeit');ok(b);
  ok((await docInfo()).some(d=>d.bookingId===b.id&&d.name==='Scan.pdf'))});

 it('Defektes PDF: verständlicher Hinweis, nichts bricht ab',async()=>{
  await tab('bookings');await pick('kaputt.pdf',PDF);
  ok((await txt('#dlg')).includes('konnte nicht gelesen werden'),(await txt('#dlg')).slice(0,200));
  await page.keyboard.press('Escape');
  ok(env.errors.every(e=>!/pageerror/.test(e)),env.errors.join('\n'))});

 it('Datum außerhalb der Reise wird im Dialog angemerkt',async()=>{
  const out=await pdf(`<h3>Hotel Fernweh</h3><p>Anreise: ${de(addDays(END,10))} Abreise: ${de(addDays(END,12))}</p><p>Gesamtbetrag 100,00 €</p>`);
  await tab('bookings');await pick('spaeter.pdf',out);
  ok((await txt('#dlg')).includes('außerhalb der Reise'),(await txt('#dlg')).slice(0,300))});
});
