// Oberfläche (6.2.0): Icons, Zähler an den Reitern, Kacheln und Status in der Übersicht, gebündelte Menüs, Icon-Leiste im Detailblatt.
import{describe,it,before,after}from'node:test';
import assert from'node:assert/strict';
import{launch,goto,dbAll,settle,tripAct,packAct,fill,submit,addDays,newBooking,pickArt}from'./support.mjs';

let env,page,base,TRIP,START;
const ok=(c,m)=>assert.ok(c,m);
const txt=async(sel='#app')=>(await page.locator(sel).first().innerText()).replace(/\s+/g,' ');
const tab=async t=>{await goto(page,base,`/trip/${TRIP}/${t}`);await settle(page)};
const closeDlg=async()=>{for(const s of['#dlg','#dlg2'])if(await page.locator(`${s}[open]`).count())await page.keyboard.press('Escape')};

describe('Oberfläche: Icons, Zähler, Kacheln, Menüs',()=>{
 before(async()=>{env=await launch();page=env.page;base=env.base;
  await page.goto(base);await goto(page,base,'/settings');await page.click('#ds');await page.waitForTimeout(500);
  const t0=(await dbAll(page,'trips'))[0];TRIP=t0.id;START=t0.start});
 after(async()=>{await env.close()});

 it('Navigation und Reiter tragen Icons; keine Konsolenfehler',async()=>{
  await tab('ov');
  assert.equal(await page.locator('#nav a svg.ic').count(),4,'Icon je Navigationspunkt');
  assert.equal(await page.locator('#tabs a svg.ic').count(),8,'Icon je Reiter');
  assert.deepEqual(env.errors,[])});

 it('Reiter zeigen Zähler: Orte, Buchungen, Infos, offene Aufgaben unter „Mehr“',async()=>{
  await tab('ov');await page.waitForFunction(()=>document.querySelector('#tabs [data-b=bookings]')?.textContent);
  const n=async k=>(await page.locator(`#tabs [data-b=${k}]`).innerText()).trim();
  const [pl,bk,bk0]=[(await dbAll(page,'places')).length,(await dbAll(page,'bookings')).length,(await dbAll(page,'tasks')).filter(x=>!x.done).length];
  assert.equal(await n('places'),String(pl));assert.equal(await n('bookings'),String(bk));assert.equal(await n('more'),String(bk0));
  assert.equal(await page.locator('#tabs [data-b=docs]').innerText(),'','leerer Zähler bleibt unsichtbar');
  assert.ok(await page.locator('#tabs [data-b=more].wn').count(),'offene Aufgaben sind farblich hervorgehoben')});

 it('Übersicht: vier Kacheln, Antippen öffnet den Reiter',async()=>{
  await tab('ov');
  const tiles=page.locator('.tiles a.tile');assert.equal(await tiles.count(),4);
  const t=(await tiles.allInnerTexts()).join(' | ').replace(/\s+/g,' ');
  ok(/Buchungen/.test(t)&&/Kosten/.test(t)&&/Aufgaben/.test(t)&&/Dokumente/.test(t),t);
  ok(/bestätigt/.test(t)&&/offen/.test(t),'Zusammenfassung statt nur Zahl: '+t);
  await tiles.first().click();await settle(page);ok(page.url().endsWith(`#/trip/${TRIP}/bookings`),page.url());
  await tab('ov');await page.locator('.tiles a.tile >> nth=1').click();await settle(page);ok(page.url().endsWith('/costs'))});

 it('Buchungsliste: Typ-Icon, Status-Schild, Summenzeile',async()=>{
  await tab('bookings');
  const n=(await dbAll(page,'bookings')).length;
  assert.equal(await page.locator('.card[data-k=booking] .tic svg').count(),n);
  ok(await page.locator('.card[data-k=booking] .bd2.ok').count()>=1,'bestätigt/bezahlt grün');
  ok(await page.locator('.card[data-k=booking] .bd2.wn').count()>=1,'offen orange');
  ok(/\d+ Buchungen/.test(await page.locator('p.sum').first().innerText()),'Summenzeile');
  ok(await page.locator('button[data-inv] svg').count()===1,'Rechnung-Knopf mit Icon')});

 it('Reise-Menü bündelt sechs Aktionen und lässt sich schließen',async()=>{
  await tab('items');await page.click('#tmn');await page.waitForSelector('#dlg2[open] [data-m]');
  assert.deepEqual(await page.locator('#dlg2 [data-m]').evaluateAll(l=>l.map(b=>b.dataset.m)),['cv','sh','ics','et','ar','dt']);
  await page.keyboard.press('Escape');await page.waitForTimeout(100);assert.equal(await page.locator('#dlg2[open]').count(),0);
  assert.equal(await page.locator('#tc #sh, #tc #et, #tc #dt').count(),0,'keine losen Aktionsknöpfe mehr im Inhalt')});

 it('Reise-Menü: Archivieren und Reaktivieren',async()=>{
  await tab('ov');await tripAct(page,'ar');await settle(page);
  assert.equal((await dbAll(page,'trips'))[0].arch,true);
  await page.click('#tmn');ok((await page.locator('#dlg2 [data-m=ar]').innerText()).includes('Reaktivieren'));
  await page.click('#dlg2 [data-m=ar]');await settle(page);assert.ok(!(await dbAll(page,'trips'))[0].arch)});

 it('Packliste: Vorlagen-Menü statt dreier Knöpfe',async()=>{
  await tab('packing');
  assert.equal(await page.locator('#ts, #tl, #tm').count(),0);
  await page.click('#pm');await page.waitForSelector('#dlg2[open] [data-m]');
  assert.deepEqual(await page.locator('#dlg2 [data-m]').evaluateAll(l=>l.map(b=>b.dataset.m)),['ts','tl','tm']);
  await closeDlg();
  page.once('dialog',d=>d.dismiss());await packAct(page,'ts');await page.waitForTimeout(200)});

 it('Detailblatt: Icon-Leiste mit Schließen-Kreuz',async()=>{
  await tab('bookings');await page.click('.card[data-k=booking] >> nth=0');await page.waitForSelector('#dlg[open] .acts');
  for(const a of['attach','edit','del','x'])ok(await page.locator(`#dlg[open] [data-a=${a}]`).count()===1,a);
  ok(await page.locator('#dlg[open] .acts button svg').count()>=3,'Icons in der Leiste');
  await page.click('#dlg [data-a=x]');await page.waitForTimeout(100);assert.equal(await page.locator('#dlg[open]').count(),0)});

 it('Neue Buchung: Plus öffnet gleich das Formular, die Art wird dort in fünf Gruppen gewählt und Eingaben wandern mit',async()=>{
  await tab('bookings');await page.click('[data-fab]');await page.waitForSelector('#dlg[open] [name=__g]');
  assert.equal(await page.locator('#dlg2[open]').count(),0,'kein Vorab-Menü mehr');
  assert.equal(await page.locator('#dlg h2').innerText(),'Neue Buchung');
  assert.deepEqual(await page.locator('#dlg [name=__g] option').allInnerTexts(),['Unterkunft','Flug','Bahn, Bus, Fähre','Mietwagen','Restaurant, Aktivität, Sonstiges']);
  await pickArt(page,'Flug');await page.waitForSelector('#dlg[open] .seg');
  await fill(page,{title:'Mitgenommen',provider:'Testlinie'});await page.fill('#dlg [name=sd]',addDays(START,2));await page.fill('#dlg [name=sz]','07:15');
  await pickArt(page,'Unterkunft');await page.waitForSelector('#dlg[open] [name=date]');
  assert.equal(await page.inputValue('#dlg [name=title]'),'Mitgenommen','Bezeichnung bleibt');assert.equal(await page.inputValue('#dlg [name=provider]'),'Testlinie','Anbieter bleibt');
  assert.equal(await page.inputValue('#dlg [name=date]'),addDays(START,2),'Datum kommt aus dem ersten Segment');assert.equal(await page.inputValue('#dlg [name=time]'),'07:15');
  assert.equal(await page.locator('#dlg [name=type]').count(),0,'Unterkunft hat keine Unterauswahl');
  await pickArt(page,'Bahn, Bus, Fähre');await page.waitForSelector('#dlg[open] .seg');
  assert.deepEqual(await page.locator('#dlg [name=type] option').allInnerTexts(),['Zug','Bus','Fähre','Transfer (Taxi, Shuttle)']);
  assert.equal(await page.inputValue('#dlg [name=sd]'),addDays(START,2),'Datum wird erstes Segment');
  await closeDlg()});

 it('Neue Buchung: gespeicherte Art bleibt (Bus, Restaurant), die zuletzt benutzte Art ist vorbelegt, beim Bearbeiten gibt es nur die Unterauswahl',async()=>{
  await tab('bookings');await newBooking(page,'Bahn, Bus, Fähre','Bus');
  await page.fill('#dlg [name=sf]','Bangkok');await page.fill('#dlg [name=sto]','Ayutthaya');await page.fill('#dlg [name=sd]',addDays(START,2));await submit(page);await settle(page);
  await page.click('[data-fab]');await page.waitForSelector('#dlg[open] [name=__g]');
  assert.equal(await page.inputValue('#dlg [name=__g]'),'Bahn, Bus, Fähre','zuletzt benutzte Gruppe');assert.equal(await page.inputValue('#dlg [name=type]'),'Bus','zuletzt benutzte Art');await closeDlg();
  await newBooking(page,'Restaurant, Aktivität, Sonstiges','Restaurantreservierung');
  await fill(page,{title:'Testessen',date:addDays(START,2),time:'19:00'});await submit(page);await settle(page);
  const bk=await dbAll(page,'bookings'),it=await dbAll(page,'items');
  assert.equal(bk.find(b=>b.title.startsWith('Bus:')).type,'Bus');assert.equal(bk.find(b=>b.title==='Testessen').type,'Restaurantreservierung');
  ok(it.some(i=>i.title==='Testessen'&&i.type==='Restaurant'&&i.auto),'Plan-Eintrag der Restaurantreservierung ist ein Restaurant');
  await page.click('.card[data-k=booking]:has-text("Testessen")');await page.waitForSelector('#dlg[open] [data-a=edit]');await page.click('#dlg [data-a=edit]');await page.waitForSelector('#dlg[open] [name=title]');
  assert.equal(await page.locator('#dlg [name=__g]').count(),0,'beim Bearbeiten keine Gruppenwahl');assert.equal(await page.inputValue('#dlg [name=type]'),'Restaurantreservierung');
  assert.match(await page.locator('#dlg h2').innerText(),/^Buchung bearbeiten/);await closeDlg()});

 it('Hohe Formulare passen in den sichtbaren Bereich und lassen sich bis zum Speichern scrollen (iPhone-Safari schnitt oben ab)',async()=>{
  const vs=page.viewportSize();await page.setViewportSize({width:390,height:520});
  try{await tab('bookings');await newBooking(page,'Unterkunft');await page.waitForSelector('#dlg[open] [name=title]');
   const g=()=>page.evaluate(()=>{const d=document.querySelector('#dlg[open]'),r=d.getBoundingClientRect(),b=d.querySelector('button.pri[value=ok]').getBoundingClientRect();return{top:r.top,bottom:r.bottom,h:innerHeight,sh:d.scrollHeight,ch:d.clientHeight,st:d.scrollTop,bb:b.bottom}});
   let m=await g();ok(m.top>=0,'Oberkante sichtbar: '+JSON.stringify(m));ok(m.bottom<=m.h+1,'Unterkante sichtbar: '+JSON.stringify(m));ok(m.sh>m.ch,'Formular ist höher als das Blatt und scrollt: '+JSON.stringify(m));
   await page.evaluate(()=>{const d=document.querySelector('#dlg[open]');d.scrollTop=d.scrollHeight});
   m=await g();ok(m.bb<=m.h+1,'Speichern-Knopf nach dem Scrollen sichtbar: '+JSON.stringify(m));
   await page.evaluate(()=>{document.querySelector('#dlg[open]').scrollTop=0});m=await g();assert.equal(m.st,0);ok(m.top>=0)}
  finally{await closeDlg();await page.setViewportSize(vs)}});

 it('Preisfeld: zeigt 1.510,00, liest deutsche und englische Eingaben, meldet Unlesbares; die Karte zeigt den Betrag deutsch',async()=>{
  await tab('bookings');await newBooking(page,'Unterkunft');await page.waitForSelector('#dlg[open] [name=title]');
  const p=page.locator('#dlg[open] [name=price]');
  try{
   assert.equal(await p.getAttribute('inputmode'),'decimal');assert.equal(await p.getAttribute('type'),'text');
   await p.fill('1510');await p.blur();assert.equal(await p.inputValue(),'1.510,00','beim Verlassen deutsch formatiert');
   await p.fill('1,510.5');await p.blur();assert.equal(await p.inputValue(),'1.510,50','englische Schreibweise wird gelesen');
   await p.fill('abc');await p.blur();ok(!(await p.evaluate(e=>e.checkValidity())),'Unlesbares ist ungültig');assert.equal(await p.inputValue(),'abc','Eingabe bleibt stehen');
   await p.fill('2.345,6');ok(await p.evaluate(e=>e.checkValidity()),'wieder gültig');await p.blur();assert.equal(await p.inputValue(),'2.345,60');
   await fill(page,{title:'Preisfeld-Hotel',date:addDays(START,1),endDate:addDays(START,2)});await submit(page);await settle(page);
   const b=(await dbAll(page,'bookings')).find(x=>x.title==='Preisfeld-Hotel');ok(b);assert.equal(b.price,2345.6);
   await tab('bookings');ok((await txt()).includes('2.345,60 EUR'),(await txt()).slice(0,300));
   // Bearbeiten zeigt den gespeicherten Betrag wieder deutsch
   await page.goto(base+`#/trip/${TRIP}/bookings?open=booking:${b.id}`);await page.waitForSelector('#dlg[open] [data-a=edit]');await page.click('#dlg[open] [data-a=edit]');
   await page.waitForSelector('#dlg[open] [name=price]');assert.equal(await page.inputValue('#dlg[open] [name=price]'),'2.345,60');
  }finally{await closeDlg()}});

 it('Mehr: Karten mit Zusammenfassung, Kosten stimmen mit der Übersicht',async()=>{
  await tab('more');
  const t=(await page.locator('.card.mr').allInnerTexts()).join('|').replace(/\s+/g,' ');
  ok(/Aufgaben.*offen/.test(t)&&/Packliste.*gepackt/.test(t)&&/Kosten.*(€|THB|EUR)/.test(t),t)});
});
