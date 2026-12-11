// Weitere Abnahmekriterien im Browser, aufbauend auf den Beispieldaten (Thailand-Rundreise mit 3 Stationen).
import{describe,it,before,after,beforeEach}from'node:test';
import assert from'node:assert/strict';
import{launch,fill,submit,goto,dbAll,settle,setOffline,tripAct,packAct}from'./support.mjs';

let env,page,base,TRIP,Y;
const ok=(c,m)=>assert.ok(c,m);
const txt=async(sel='#app')=>(await page.locator(sel).first().innerText()).replace(/\s+/g,' ');
const tab=async t=>{await goto(page,base,`/trip/${TRIP}/${t}`);await settle(page)};
const closeDlg=async()=>{for(const s of['#dlg','#dlg2'])if(await page.locator(`${s}[open]`).count())await page.keyboard.press('Escape')};

describe('Funktionen auf Beispieldaten',()=>{
 before(async()=>{env=await launch();page=env.page;base=env.base;
  await page.goto(base);await goto(page,base,'/settings');await page.click('#ds');await page.waitForTimeout(500);
  const t=(await dbAll(page,'trips'))[0];TRIP=t.id;Y=t.start.slice(0,4)});
 after(async()=>{await env.close()});
 beforeEach(async()=>{if(page)await closeDlg()});

 it('Reise bearbeiten',async()=>{
  await tab('ov');await tripAct(page,'et');await page.waitForSelector('#dlg[open] [name=name]');
  await fill(page,{name:'Thailand Nord und Süd',dest:'Königreich Thailand'});await submit(page);await settle(page);
  ok((await txt('#tt')).includes('Thailand Nord und Süd'));ok((await txt('#ts2')).includes('Königreich Thailand'));
  assert.equal((await dbAll(page,'trips'))[0].name,'Thailand Nord und Süd')});

 it('Einträge ohne Uhrzeit bleiben sichtbar, Ideen lassen sich in den Tagesplan übernehmen',async()=>{
  await tab('items');
  ok((await txt()).includes('Ideen (ohne Datum)')&&(await txt()).includes('Nachtzug nach Chiang Mai prüfen'),'Idee ohne Datum sichtbar');
  await page.click('.pdr[data-k=item]:has-text("Nachtzug")');await page.waitForSelector('#dlg[open] [data-a=edit]');
  await page.click('#dlg [data-a=edit]');await page.waitForSelector('#dlg[open] [name=title]');
  await fill(page,{type:'Zug',date:`${Y}-02-08`});await submit(page);await settle(page);
  ok(!(await txt()).includes('Ideen (ohne Datum)'),'Idee ist jetzt im Tagesplan');
  // Eintrag mit Datum, aber ohne Uhrzeit
  await page.click('[data-fab]');await page.waitForSelector('#dlg[open] [name=title]');
  await fill(page,{title:'Massage am Nachmittag',date:`${Y}-02-09`});await submit(page);await settle(page);
  ok((await txt()).includes('Massage am Nachmittag'),'Eintrag ohne Uhrzeit im Kompaktplan');
  await page.click('[data-pv=t]');await settle(page);
  ok((await txt()).includes('Massage am Nachmittag'),'Eintrag ohne Uhrzeit in der Timeline');await page.click('[data-pv=c]')});

 it('Mehrtägige Unterkunft erscheint an jedem Tag des Aufenthalts',async()=>{
  await tab('items');const t=await txt();
  for(const d of['4','5','6','7','8'])ok(t.includes(`${d}. Februar`),'Tag '+d+' vorhanden');
  ok((await page.locator('.pds[data-k=item]:has-text("Riverside Hotel")').count())>=5,'Hotel an jedem Tag als schlanke Zeile');
  assert.equal(await page.locator('.pdr[data-k=item]:has-text("Riverside Hotel")').count(),0,'Hotel ist keine große Zeile mehr');
  const sl=await page.locator('.pds[data-k=item]:has-text("Riverside Hotel")').allInnerTexts();
  ok(/Check-in 14:00/.test(sl[0])&&/4 Nächte/.test(sl[0]),sl[0]);ok(sl.some(x=>/Nacht 2 von 4/.test(x)),'Zwischentag: Nacht 2 von 4');ok(/Check-out 11:00/.test(sl.at(-1)),sl.at(-1));
  await page.click('.pds[data-k=item]:has-text("Check-in")');await page.waitForSelector('#dlg[open] .acts');ok((await txt('#dlg')).includes('Riverside Hotel'),'schlanke Zeile öffnet das Detailblatt');await page.keyboard.press('Escape')});

 it('Planung: Tagesblock mit Zeit links, Kurzchips oben, Zeitspalte entfällt an Tagen ohne Uhrzeit',async()=>{
  await tab('items');
  ok(await page.locator('.pdchips .pdc').count()>=2,'Kurzchips');ok((await txt('.pdchips')).includes('Tage geplant'));
  ok(await page.locator('.pdl .pdr .pdt').count()>0,'Zeilen mit Zeitspalte');
  const t0=await page.locator('.pdr:has-text("Wat Arun") .pdt').first().innerText();ok(/\d\d:\d\d/.test(t0),'Uhrzeit links: '+t0);
  const hidden=await page.locator('.pdl.nt').count();ok(hidden>=1,'Tage nur mit Aufgaben/ohne Zeit blenden die Zeitspalte aus');
  assert.equal(await page.locator('.pdl.nt .pdt').first().isVisible(),false);
  await page.click('[data-pv=t]');await settle(page);ok(await page.locator('.tl .tb').count()>0&&await page.locator('.pds').count()>=5,'Timeline behält Blöcke und schlanke Unterkunftszeilen');
  await page.click('[data-pv=c]');await settle(page)});

 it('Plan lässt sich nach Stationen gruppieren, die chronologische Ansicht bleibt Standard',async()=>{
  await tab('items');assert.equal(await page.locator('.stn').count(),0);
  await page.check('#pg');await settle(page);
  const heads=await page.locator('.stn').allInnerTexts();ok(heads.some(h=>h.includes('Bangkok'))&&heads.some(h=>h.includes('Chiang Mai')),heads.join('|'));
  await page.uncheck('#pg');await settle(page)});

 it('Ort manuell anlegen, bearbeiten und mit Link und Quelle als Idee speichern; Favoritenfilter',async()=>{
  await tab('places');await page.click('[data-fab]');await page.click('#sm');
  await page.waitForSelector('#dlg2[open] [name=title]');
  await fill(page,{title:'Street-Food-Stand Chinatown',address:'Yaowarat Road, Bangkok',cat:'Imbiss'},'#dlg2');await submit(page,'#dlg2');
  await page.waitForSelector('#dlg[open] [data-a=edit]');
  const p=(await dbAll(page,'places')).find(x=>x.title.startsWith('Street-Food'));ok(p&&p.src==='manual'&&typeof p.lat==='number','manuell angelegt, Position nachgeholt');
  await page.click('#dlg [data-a=edit]');await page.waitForSelector('#dlg[open] [name=link]');
  await fill(page,{link:'https://example.org/blog/chinatown',source:'Empfehlung von Lena',kind:'Restaurant',fav:true});await submit(page);await settle(page);
  await page.click('.card[data-k=place]:has-text("Street-Food")');await page.waitForSelector('#dlg[open] [data-a=plan]');
  const s=await txt('#dlg');ok(s.includes('Quelle: Empfehlung von Lena')&&s.includes('Link'),s);
  ok(await page.locator('#dlg a[href="https://example.org/blog/chinatown"]').count()===1);
  await page.click('#dlg [data-a=x]');await settle(page);
  await page.click('[data-pf=fav]');await settle(page);
  const favs=await page.locator('.card[data-k=place]').count();ok(favs>=2,'Favoriten: Wat Arun und Street-Food');
  await page.click('[data-pf="Restaurant"]');await settle(page);
  assert.equal(await page.locator('.card[data-k=place]').count(),1,'Filter nach Art');
  await page.click('[data-pf=all]')});

 it('Ort wiederverwenden: als Aktivität einplanen und als Unterkunft buchen',async()=>{
  await tab('places');await page.click('.card[data-k=place]:has-text("Wat Arun")');await page.waitForSelector('#dlg[open] [data-a=plan]');
  await page.click('#dlg [data-a=plan]');await page.waitForSelector('#dlg[open] [name=title]');
  assert.equal(await page.inputValue('#dlg [name=title]'),'Wat Arun');await fill(page,{date:`${Y}-02-12`,time:'08:00'});await submit(page);await settle(page);
  await page.click('.card[data-k=place]:has-text("Wat Arun")');await page.waitForSelector('#dlg[open] [data-a=hotel]');
  await page.click('#dlg [data-a=hotel]');await page.waitForSelector('#dlg[open] [name=title]');
  assert.equal(await page.inputValue('#dlg [name=title]'),'Wat Arun');await submit(page);await settle(page);
  const pl=(await dbAll(page,'places')).find(x=>x.title==='Wat Arun');
  ok((await dbAll(page,'items')).filter(i=>i.placeId===pl.id).length>=3,'Plan-Einträge: Beispiel, neu angelegt und die der Unterkunftsbuchung');
  ok((await dbAll(page,'bookings')).some(b=>b.placeId===pl.id&&b.type==='Unterkunft'),'mit Buchung verknüpft');
  await page.click('.card[data-k=place]:has-text("Wat Arun")');await page.waitForSelector('#dlg[open]');ok((await txt('#dlg')).includes('Verwendet in 3 Plan-Einträgen, 1 Buchungen'),await txt('#dlg'))});

 it('Kalender zeigt Reisezeitraum und Einträge; ein Ereignis öffnet den Datensatz',async()=>{
  await goto(page,base,`/cal/${Y}-02`);await settle(page);
  const c=await txt();ok(c.includes('Start:')&&c.includes('Ende:')&&c.includes('Wat Arun')&&c.includes('Check-out'),c.slice(0,300));
  ok(await page.locator('.cal .tr').count()>=15,'Reisetage hervorgehoben');
  ok(await page.locator('.cal .se').count()===2,'Start und Ende kräftig');
  ok(await page.locator('.cal .dc[data-dot]').count()>=3,'Tage mit Terminen haben einen Punkt');
  ok(await page.locator(`.cal .dc[data-d="${Y}-02-04"][data-dot]`).count()===0,'Unterkunft allein gibt keinen Punkt');
  await page.click(`.cal .dc[data-d="${Y}-02-04"]`);
  ok((await txt('#cl')).includes('Check-in')&&!(await txt('#cl')).includes('Wat Arun'),'Tag antippen zeigt nur dessen Termine');
  await page.click('#cx');ok((await txt('#cl')).includes('Wat Arun'),'Auswahl aufheben zeigt wieder den Monat');
  await page.click('a.ce:has-text("Wat Arun")');
  await page.waitForSelector('#dlg[open]');ok((await txt('#dlg')).includes('Wat Arun'));
  ok(page.url().includes(`#/trip/${TRIP}/ov`)&&!page.url().includes('open='),'Link-Parameter wird entfernt: '+page.url());
  await page.keyboard.press('Escape');
  await goto(page,base,`/cal/${Y}-02`);
  const f=await Promise.all([page.waitForEvent('download'),page.click('#ics')]).then(([d])=>d);
  ok(f.suggestedFilename().endsWith('.ics'))});

 it('EUR-Anzeige: Original bleibt, Umrechnung „ca.“ ist abschaltbar',async()=>{
  await tab('bookings');const on=await txt();ok(on.includes('36.000,00 THB (ca. 936 €)'),on.slice(0,300));
  await goto(page,base,'/settings');await page.uncheck('#eur');await settle(page);
  await tab('bookings');const off=await txt();ok(off.includes('36.000,00 THB')&&!off.includes('(ca.'),off.slice(0,300));
  await tab('costs');ok((await txt()).includes('Anzeige ausgeschaltet'));
  await goto(page,base,'/settings');await page.check('#eur');await settle(page);
  await tab('costs');const c=await txt();ok(/ca\. [\d.]+ €/.test(c),c.slice(0,300));ok(c.includes('Kurse:'),'Kursdatum wird angezeigt')});

 it('Dark Mode bleibt nach dem Neuladen erhalten',async()=>{
  await goto(page,base,'/settings');await page.selectOption('#th','dark');
  assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme),'dark');
  await page.reload();await page.waitForSelector('h1');assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme),'dark');
  await goto(page,base,'/settings');await page.selectOption('#th','auto');
  assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme),undefined)});

 it('Packlisten-Vorlage: Anwenden erzeugt unabhängige Kopien, die Vorlage bleibt unverändert',async()=>{
  await tab('packing');
  page.once('dialog',d=>d.accept('Basis'));await packAct(page,'ts');await page.waitForTimeout(300);
  const tpl=async()=>JSON.stringify((await dbAll(page,'settings')).find(s=>s.id==='tpl').v);
  const before=await tpl();ok(before.includes('Sonnencreme'),before);
  const ids0=(await dbAll(page,'packing')).map(x=>x.id);
  await packAct(page,'tl');await page.click('#dlg2[open] .opt >> nth=0');await settle(page);
  const all=await dbAll(page,'packing');assert.equal(all.length,ids0.length*2,'Kopien angelegt');
  const copy=all.find(x=>!ids0.includes(x.id));
  await page.locator(`[data-c="packing:${copy.id}"]`).check();await settle(page);
  assert.equal(await tpl(),before,'Vorlage unverändert');
  ok(!before.includes('"done"')&&!before.includes('"id"'),'Vorlage enthält nur Titel und Kategorie');
  assert.equal((await dbAll(page,'packing')).filter(x=>x.done).length,1,'nur die abgehakte Kopie')});

 it('Aufgabe anlegen, abhaken; wichtige Informationen bleiben als Favorit in der Übersicht',async()=>{
  await tab('tasks');await page.click('[data-fab]');
  await fill(page,{title:'Visum prüfen',desc:'Online-Antrag',due:`${Y}-02-03`,stationId:(await dbAll(page,'stations'))[0].id});await submit(page);await settle(page);
  await page.locator('.card[data-k=task]:has-text("Visum") input[type=checkbox]').check();await settle(page);
  ok((await dbAll(page,'tasks')).find(t=>t.title==='Visum prüfen').done===true);
  await tab('ov');ok((await txt()).includes('Notruf Thailand'),'Favorit in der Übersicht')});

 it('Löschen mit Aufräumen: Ort löschen entfernt die Verknüpfung, nicht den Plan-Eintrag',async()=>{
  await tab('places');await page.click('.card[data-k=place]:has-text("Wat Arun")');await page.waitForSelector('#dlg[open] [data-a=del]');
  page.once('dialog',d=>d.accept());await page.click('#dlg [data-a=del]');await settle(page);
  ok(!(await dbAll(page,'places')).some(p=>p.title==='Wat Arun'));
  const it=(await dbAll(page,'items')).filter(i=>i.title==='Wat Arun');ok(it.length>=1&&it.every(i=>!i.placeId),'Einträge bleiben, Verknüpfung entfernt')});

 it('Speicher-/Schreibfehler werden sichtbar gemeldet und nichts geht still verloren',async()=>{
  await tab('tasks');const n0=(await dbAll(page,'tasks')).length;
  await page.evaluate(()=>{window.__put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(){throw new DOMException('voll','QuotaExceededError')}});
  await page.click('[data-fab]');await fill(page,{title:'Wird nicht gespeichert'});await submit(page);
  await page.waitForSelector('#err');ok((await txt('#err')).includes('Speicher voll'),await txt('#err'));
  await page.evaluate(()=>{IDBObjectStore.prototype.put=window.__put});
  assert.equal((await dbAll(page,'tasks')).length,n0,'nichts halb gespeichert');
  await page.click('#err button');assert.equal(await page.locator('#err').count(),0)});

 it('Offline lassen sich Daten weiterhin bearbeiten',async()=>{
  await tab('notes');await setOffline(env.ctx,true);
  await page.click('[data-fab]');await fill(page,{text:'Offline notiert'});await submit(page);await settle(page);
  ok((await txt()).includes('Offline notiert'));
  await tab('tasks');await page.click('[data-fab]');await fill(page,{title:'Offline-Aufgabe'});await submit(page);await settle(page);
  ok((await txt()).includes('Offline-Aufgabe'));await setOffline(env.ctx,false)});

 it('Importierte Daten mit javascript:-Adressen oder Attribut-Einschleusung werden nicht als Link/Markup ausgegeben',async()=>{
  await page.evaluate(id=>new Promise((res,rej)=>{const r=indexedDB.open('reiseplaner');r.onsuccess=()=>{const db=r.result,t=db.transaction(['trips','places'],'readwrite'),ts=t.objectStore('trips'),g=ts.get(id);
   g.onsuccess=()=>{const v=g.result;v.imgSrc='javascript:window.__x=1';v.img='data:image/png;base64,AAAA" onerror="window.__x=2';ts.put(v);
    t.objectStore('places').put({id:'xss-place',tripId:id,title:'Testort',kind:'Sonstiges',url:'javascript:window.__x=3',link:'JavaScript:window.__x=4',imgSrc:'javascript:window.__x=5',img:'data:image/png;base64,AAAA'})};
   t.oncomplete=()=>{db.close();res()};t.onerror=()=>rej(t.error)}}),TRIP);
  await tab('ov');
  assert.equal(await page.locator('a[href^="javascript:" i]').count(),0,'Übersicht ohne javascript:-Link');
  await tab('places');await page.click('.card[data-k=place]:has-text("Testort")');await page.waitForSelector('#dlg[open]');
  assert.equal(await page.locator('#dlg a[href^="javascript:" i]').count(),0,'Ortsdetail ohne javascript:-Link');
  assert.equal(await page.evaluate(()=>window.__x),undefined,'kein Skript ausgeführt');
  await closeDlg()});

 it('Hängende Netzabfrage: nach dem Zeitlimit erscheint eine Meldung, die App bleibt bedienbar',async()=>{
  await page.route(/api\.open-meteo\.com|geocoding-api\.open-meteo\.com/,()=>{}); // Anfrage wird nie beantwortet
  try{await tab('ov');await page.waitForSelector('#wxr');await page.click('#wxr');
   await page.waitForSelector('#toast.on',{timeout:20000});
   ok(/Wetter konnte nicht geladen werden/.test(await txt('#toast')),'Meldung nach Zeitlimit');
   await page.click('.tabs >> text=Orte').catch(()=>{});await settle(page);
   ok((await txt()).length>50,'App reagiert weiter')}
  finally{await page.unroute(/api\.open-meteo\.com|geocoding-api\.open-meteo\.com/)}});

 it('Reise löschen',async()=>{
  await tab('ov');page.once('dialog',d=>d.accept());await tripAct(page,'dt');await page.waitForSelector('.card.trip',{state:'detached'}).catch(()=>{});await settle(page);
  assert.equal((await dbAll(page,'trips')).length,0);ok((await txt()).includes('Noch keine kommende Reise'))});

 it('keine unerwarteten Konsolenfehler',async()=>{
  const real=env.errors.filter(e=>!/ERR_INTERNET_DISCONNECTED|Failed to load resource|QuotaExceededError|pageerror: voll/.test(e));assert.deepEqual(real,[])});

});
