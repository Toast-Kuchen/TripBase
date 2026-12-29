// 6.6.0: mehrtägige Aktivitäten, Flug mit Zwischenstopp über Nacht, einklappbare und teilbare Packliste, Aufgaben vor Reisebeginn.
// Alle Namen und Daten sind erfunden; Daten hängen am Beginn der Beispielreise (Thailand-Rundreise).
import{describe,it,before,after,beforeEach}from'node:test';
import assert from'node:assert/strict';
import{launch,fill,submit,goto,dbAll,settle,newBooking,addDays}from'./support.mjs';

let env,page,base,TRIP,S0;
const ok=(c,m)=>assert.ok(c,m);
const txt=async(sel='#app')=>(await page.locator(sel).first().innerText()).replace(/\s+/g,' ');
const tab=async t=>{await goto(page,base,`/trip/${TRIP}/${t}`);await settle(page)};
const closeDlg=async()=>{for(const s of['#dlg','#dlg2'])if(await page.locator(`${s}[open]`).count())await page.keyboard.press('Escape')};
const shared=()=>page.evaluate(()=>window.__shared);

describe('Mehrtägiges, Verbindungen, Packliste, Aufgaben vor der Reise',()=>{
 before(async()=>{env=await launch();page=env.page;base=env.base;
  // Teilen-Menü des Geräts nachspielen: merkt sich Text und Dateien
  await page.addInitScript(()=>{window.__shared=[];navigator.canShare=()=>true;navigator.share=async d=>{const o={title:d.title,text:d.text,files:[]};for(const f of d.files||[])o.files.push({name:f.name,type:f.type,text:await f.text()});window.__shared.push(o)}});
  await page.goto(base);await goto(page,base,'/settings');await page.click('#ds');await page.waitForTimeout(500);
  const t=(await dbAll(page,'trips'))[0];TRIP=t.id;S0=t.start});
 after(async()=>{await env.close()});
 beforeEach(async()=>{if(page)await closeDlg()});

 it('Gebuchte Aktivität kann mehrtägig sein (Ausflug mit Übernachtung)',async()=>{
  const d1=addDays(S0,9),d3=addDays(S0,11),d2=addDays(S0,10);
  await tab('items');const warn0=await page.locator('.pdw').count(); // Beispieldaten enthalten schon eine Überschneidung
  await tab('bookings');await newBooking(page,'Restaurant, Aktivität, Sonstiges','Aktivität');
  await page.waitForSelector('#dlg[open] [name=endDate]');
  await fill(page,{title:'Dschungeltour mit Übernachtung',date:d1,time:'08:00',endDate:d3,end:'15:00'});await submit(page);await settle(page);
  const it=(await dbAll(page,'items')).find(i=>i.title==='Dschungeltour mit Übernachtung');
  ok(it&&it.date===d1&&it.endDate===d3&&it.end==='15:00','Plan-Eintrag trägt das Enddatum');
  ok((await txt()).includes('Dschungeltour mit Übernachtung'),'in der Buchungsliste');
  // Restaurant bleibt eintägig, auch wenn vorher ein Enddatum eingetragen war
  await newBooking(page,'Restaurant, Aktivität, Sonstiges','Restaurantreservierung');
  await fill(page,{title:'Abendessen am Fluss',date:d2,time:'19:00',endDate:d3});await submit(page);await settle(page);
  ok(!(await dbAll(page,'items')).find(i=>i.title==='Abendessen am Fluss').endDate,'Restaurant ohne Enddatum');
  // Plan: Start, Zwischentag, Ende; das Abendessen darin ist kein Widerspruch
  await tab('items');const t=await txt();
  ok(t.includes('2 Nächte'),'Nächte am Starttag');ok(await page.locator('.pds:has-text("läuft"):has-text("Dschungeltour")').count()===1,'schlanke Zeile am Zwischentag');
  ok(await page.locator('.pdr:has-text("Dschungeltour"):has-text("bis")').count()===1,'Startzeile');ok(await page.locator('.pdr:has-text("Dschungeltour"):has-text("Ende")').count()===1,'Endzeile');
  assert.equal(await page.locator('.pdw').count(),warn0,'keine neue Überschneidungswarnung für das Abendessen im Ausflug');
  // Kalender: jeder Tag des Ausflugs
  await goto(page,base,`/cal/${d1.slice(0,7)}`);await settle(page);
  await page.locator(`.dc[data-d="${d2}"]`).click();
  ok((await txt('#cl')).includes('läuft: Dschungeltour mit Übernachtung'),'Zwischentag im Kalender');
  assert.equal(await page.locator(`.dc[data-d="${d2}"]`).getAttribute('data-dot'),'1','Punkt am Zwischentag');
  await page.locator(`.dc[data-d="${d3}"]`).click();ok((await txt('#cl')).includes('Ende: Dschungeltour'),'Ende im Kalender')});

 it('Flug mit Zwischenstopp über Nacht erscheint als zusammenhängende Verbindung',async()=>{
  const a=addDays(S0,12),b=addDays(a,1),c=addDays(a,2);
  await tab('bookings');await newBooking(page,'Flug');await page.waitForSelector('#dlg[open] [name=sf]');
  const inp=(n,i,v)=>page.locator(`#dlg[open] [name=${n}]`).nth(i).fill(v);
  await inp('sf',0,'Beispielstadt (BSP)');await inp('sto',0,'Drehkreuz (DRK)');await inp('sd',0,a);await inp('sz',0,'22:00');await inp('se',0,b);await inp('sy',0,'05:30');await inp('sn',0,'XY 70');
  await page.click('#dlg[open] #sa');
  await inp('sf',1,'Drehkreuz (DRK)');await inp('sto',1,'Zielhafen (ZLH)');await inp('sd',1,c);await inp('sz',1,'08:00');await inp('se',1,c);await inp('sy',1,'17:10');await inp('sn',1,'XY 830');
  await submit(page);await settle(page);
  const bk=(await dbAll(page,'bookings')).find(x=>(x.title||'').includes('Zielhafen'));
  ok(bk,'Buchung gespeichert');assert.equal(bk.title,'Flug: Beispielstadt (BSP) → Drehkreuz (DRK) → Zielhafen (ZLH)','Titel zeigt die ganze Verbindung');
  // Buchungsliste: Zeitraum und Zwischenstopp
  const li=await txt('.card[data-k=booking]:has-text("Zielhafen")');
  ok(li.includes('Zwischenstopp in Drehkreuz (DRK) über Nacht'),'Buchungsliste nennt den Zwischenstopp: '+li);ok(/→/.test(li.replace(bk.title,'')),'Buchungsliste zeigt den Zeitraum bis zum letzten Tag');
  // Plan: Teil 1 von 2 mit Hinweis bei der Ankunft, Teil 2 mit Anschluss
  await tab('items');
  const arr=await txt(`.pdr:has-text("XY 70"):has-text("Ankunft")`);ok(arr.includes('Teil 1 von 2')&&arr.includes('Zwischenstopp in Drehkreuz (DRK) · über Nacht')&&arr.includes('weiter'),'Ankunftszeile: '+arr);
  const dep=await txt(`.pdr:has-text("XY 830")`);ok(dep.includes('Teil 2 von 2')&&dep.includes('Anschluss ab Drehkreuz (DRK)'),'Anschlusszeile: '+dep);
  // Detailblatt der Buchung
  await tab('bookings');await page.click('.card[data-k=booking]:has-text("Zielhafen")');await page.waitForSelector('#dlg2[open],#dlg[open]');
  const dt=await txt('dialog[open]');ok(dt.includes('Verbindung: Beispielstadt (BSP) → Drehkreuz (DRK) → Zielhafen (ZLH)')&&dt.includes('Zwischenstopp in Drehkreuz (DRK) · über Nacht'),'Detail: '+dt.slice(0,300));
  // Hin- und Rückflug bleiben getrennt (keine Verbindung)
  await closeDlg();await tab('bookings');await newBooking(page,'Flug');await page.waitForSelector('#dlg[open] [name=sf]');
  await inp('sf',0,'Nordhafen (NRD)');await inp('sto',0,'Südhafen (SDH)');await inp('sd',0,addDays(S0,3));await inp('sz',0,'09:00');
  await page.click('#dlg[open] #sa');await inp('sf',1,'Südhafen (SDH)');await inp('sto',1,'Nordhafen (NRD)');await inp('sd',1,addDays(S0,9));await inp('sz',1,'09:00');
  await submit(page);await settle(page);
  ok((await dbAll(page,'bookings')).some(x=>x.title==='Flug: Nordhafen (NRD) ⇄ Südhafen (SDH)'),'Hin- und Rückflug: ⇄ statt Verbindung');
  ok(!(await txt('.card[data-k=booking]:has-text("Nordhafen")')).includes('Zwischenstopp'),'kein Zwischenstopp bei Hin- und Rückflug')});

 it('Packliste: Kategorien ein- und ausklappbar, Zustand bleibt beim Abhaken',async()=>{
  await tab('packing');
  await page.click('[data-fab]');await page.waitForSelector('#dlg[open] [name=title]');await fill(page,{title:'Regenjacke',cat:'Kleidung'});await submit(page);await settle(page);
  await page.click('[data-fab]');await page.waitForSelector('#dlg[open] [name=title]');await fill(page,{title:'Sandalen',cat:'Kleidung'});await submit(page);await settle(page);
  await page.click('[data-fab]');await page.waitForSelector('#dlg[open] [name=title]');await fill(page,{title:'Kopfhörer'});await submit(page);await settle(page);
  const groups=await page.locator('.pkg .pkn').allInnerTexts();ok(groups.includes('Kleidung')&&groups.includes('Sonstiges'),'Kategorien: '+groups);
  assert.equal(groups.at(-1),'Sonstiges','Sonstiges steht zuletzt');
  const kl=page.locator('.pkg[data-g=kleidung]');ok(await kl.evaluate(e=>e.open),'zunächst alles offen');
  await kl.locator('summary').click();ok(!(await kl.evaluate(e=>e.open)),'Kategorie eingeklappt');
  assert.equal(await kl.locator('.card').first().isVisible(),false,'Karten verborgen');
  // Abhaken in einer anderen Kategorie zeichnet neu – Kleidung bleibt eingeklappt
  await page.locator('.pkg[data-g=""] input[type=checkbox]').first().check();await settle(page);
  ok(!(await page.locator('.pkg[data-g=kleidung]').evaluate(e=>e.open)),'eingeklappt bleibt eingeklappt');
  ok((await txt('.pkg[data-g=kleidung] .pkc'))==='0/2','Zähler je Kategorie');
  // nach Neuladen weiterhin eingeklappt
  await page.reload();await settle(page);ok(!(await page.locator('.pkg[data-g=kleidung]').evaluate(e=>e.open)),'Zustand wird gemerkt');
  // Alle ein-/ausklappen
  assert.equal(await txt('#pa'),'Alle einklappen','Beschriftung folgt dem Zustand');
  await page.click('#pa');await page.waitForFunction(()=>document.querySelector('#pa').textContent==='Alle ausklappen');ok(await page.locator('.pkg[open]').count()===0,'alle eingeklappt');
  await page.click('#pa');await page.waitForFunction(()=>document.querySelector('#pa').textContent==='Alle einklappen');assert.equal(await page.locator('.pkg:not([open])').count(),0,'alle ausgeklappt')});

 it('Packliste lässt sich als Ganzes teilen (Text, nur Offenes, PDF) und liegt im Reise-PDF',async()=>{
  await tab('packing');
  await page.click('#ps');await page.click('#dlg2[open] [data-m=all]');await page.waitForFunction(()=>window.__shared.length>=1);
  let s=(await shared()).at(-1);ok(s.text.startsWith('Packliste: Thailand')&&s.text.includes('Kleidung (0/2)')&&s.text.includes('☐ Regenjacke')&&s.text.includes('☑ Kopfhörer')&&s.text.includes('Sonstiges (1/1)'),'Text: '+s.text);
  await page.click('#ps');await page.click('#dlg2[open] [data-m=open]');await page.waitForFunction(()=>window.__shared.length>=2);
  s=(await shared()).at(-1);ok(s.text.includes('☐ Sandalen')&&!s.text.includes('Kopfhörer')&&s.text.includes('noch einzupacken'),'nur Offenes: '+s.text);
  await page.click('#ps');await page.click('#dlg2[open] [data-m=pdf]');await page.waitForFunction(()=>window.__shared.length>=3);
  const un=x=>x.replace(/\\([()\\])/g,'$1'); // PDF maskiert Klammern
  s=(await shared()).at(-1);const f=s.files[0];ok(f.name.endsWith('Packliste.pdf')&&f.type==='application/pdf'&&f.text.startsWith('%PDF')&&un(f.text).includes('Kleidung (0/2)')&&f.text.includes('[ ] Regenjacke')&&f.text.includes('[x] Kopfh'),'PDF: '+f.name);
  // Reise teilen: Packliste ist wählbar, standardmäßig aus
  await tripMenuShare();assert.equal(await page.locator('#dlg2[open] #o_packing').isChecked(),false,'standardmäßig nicht ausgewählt');
  await page.check('#dlg2[open] #o_packing');await page.click('#dlg2[open] #sp');await page.waitForFunction(()=>window.__shared.length>=4);
  const pk=await dbAll(page,'packing'),p=(await shared()).at(-1).files[0];
  ok(un(p.text).includes(`Packliste (${pk.filter(x=>x.done).length} von ${pk.length} gepackt)`)&&p.text.includes('[ ] Sandalen'),'Reise-PDF enthält die Packliste')});

 it('Aufgaben lassen sich vor Reisebeginn planen und erledigen (Reisepass, Visum)',async()=>{
  const v1=addDays(S0,-40),v2=addDays(S0,-10);
  await tab('tasks');await page.click('[data-fab]');await page.waitForSelector('#dlg[open] [name=due]');
  ok(!(await page.locator('#dlg[open] [name=due]').getAttribute('min')),'Fälligkeitsdatum hat keine Untergrenze');
  await fill(page,{title:'Reisepass beantragen',due:v1});await submit(page);await settle(page);
  await page.click('[data-fab]');await page.waitForSelector('#dlg[open] [name=due]');await fill(page,{title:'Visum ausstellen lassen',due:v2});await submit(page);await settle(page);
  const tk=await dbAll(page,'tasks');ok(tk.some(x=>x.title==='Reisepass beantragen'&&x.due===v1)&&tk.some(x=>x.title==='Visum ausstellen lassen'&&x.due===v2),'gespeichert');
  const t=await txt();ok(t.includes('40 Tage vor Abreise')&&t.includes('10 Tage vor Abreise'),'Aufgabenliste: '+t.slice(0,300));
  // Plan: eigene Tage vor dem ersten Reisetag
  await tab('items');const h=await page.locator('section.pd h2').allInnerTexts();
  const fd=d=>new Date(d+'T12:00').toLocaleDateString('de-DE',{weekday:'short',day:'numeric',month:'long'});
  ok(h.some(x=>x===fd(v1))&&h.some(x=>x===fd(v2)),'Tage vor der Reise im Plan: '+h.slice(0,4));
  ok(h.findIndex(x=>x===fd(v1))<h.findIndex(x=>x===fd(addDays(S0,0))),'vor dem ersten Reisetag');
  // Kalender im Monat davor
  await goto(page,base,`/cal/${v1.slice(0,7)}`);await settle(page);await page.locator(`.dc[data-d="${v1}"]`).click();ok((await txt('#cl')).includes('Aufgabe: Reisepass beantragen'),'Kalender zeigt Aufgabe');
  // aus dem Plan öffnen und erledigen
  await tab('items');await page.click('.pdr[data-k=task]:has-text("Reisepass beantragen")');await page.waitForSelector('#dlg2[open] [data-a=toggle],#dlg[open] [data-a=toggle]');
  await page.click('[data-a=toggle]');await settle(page);
  ok((await dbAll(page,'tasks')).find(x=>x.title==='Reisepass beantragen').done,'erledigt');
  ok(!(await txt()).includes('Reisepass beantragen'),'erledigte Aufgabe verschwindet aus dem Plan');
  await tab('tasks');const g=await page.locator('#app h3').allInnerTexts();ok(g.some(x=>x.startsWith('Vor der Reise'))&&g.some(x=>x.startsWith('Erledigt')),'Gruppen in der Aufgabenliste: '+g);
  // bearbeiten: Datum vor Reisebeginn bleibt änderbar
  await page.click('.card[data-k=task]:has-text("Visum")');await page.click('[data-a=edit]');await page.waitForSelector('#dlg[open] [name=due]');
  await fill(page,{due:addDays(S0,-20)});await submit(page);await settle(page);
  assert.equal((await dbAll(page,'tasks')).find(x=>x.title==='Visum ausstellen lassen').due,addDays(S0,-20))});
});

async function tripMenuShare(){await page.click('#tmn');await page.click('#dlg2[open] [data-m=sh]');await page.waitForSelector('#dlg2[open] #o_packing')}
