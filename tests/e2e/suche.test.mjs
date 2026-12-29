// Ortssuche: Karte, Trefferliste, Vorschau, Bereich, ähnliche Treffer. Alle Orte und Dienste sind erfunden/nachgespielt („Beispielsee“).
import{describe,it,before,after,beforeEach}from'node:test';
import assert from'node:assert/strict';
import{launch,goto,dbAll,settle,outbound}from'./support.mjs';

let env,page,base,TRIP;
const ok=(c,m)=>assert.ok(c,m);
const tab=async t=>{await goto(page,base,`/trip/${TRIP}/${t}`);await settle(page)};
const closeDlg=async()=>{for(const s of['#dlg','#dlg2'])if(await page.locator(`${s}[open]`).count())await page.keyboard.press('Escape')};
const search=async q=>{await page.click('[data-fab]');await page.waitForSelector('#sq');await page.fill('#sq',q);await page.click('#sg');await page.waitForSelector('#sr .psc,#sr #sw')};
const names=()=>page.locator('#sr .psc b').allInnerTexts();

describe('Ortssuche',()=>{
 before(async()=>{env=await launch();page=env.page;base=env.base;
  await page.goto(base);await goto(page,base,'/settings');await page.click('#ds');await page.waitForTimeout(500);
  TRIP=(await dbAll(page,'trips'))[0].id});
 after(async()=>{await env.close()});
 beforeEach(async()=>{if(page)await closeDlg()});

 it('„Freibad Beispielsee“ zeigt das Bad mit ganz anderem Namen: Karte, Gruppen, Entfernung',async()=>{
  await tab('places');outbound.length=0;await search('Freibad Beispielsee');
  assert.deepEqual(await names(),['Wellenreich','Seeblick Strandbad']);
  assert.deepEqual(await page.locator('#sr h3').allInnerTexts(),['Passt genau','Ähnlich / in der Nähe']);
  const c=await page.locator('#sr .psc').first().innerText();ok(/Schwimmbad/.test(c)&&/von Beispielsee/.test(c)&&/Seestraße 4/.test(c),c);
  ok(await page.locator('#psm').isVisible(),'Karte sichtbar');assert.equal(await page.locator('#psm .stw').count(),2,'zwei nummerierte Pins');
  ok(/Gesucht rund um Beispielsee/.test(await page.locator('#si').innerText()));
  const o=outbound.filter(x=>x.url.includes('overpass')).map(x=>decodeURIComponent(x.body));ok(o.length>=1&&o.every(b=>/around:|\((\d+\.?\d*,){3}\d+\.?\d*\)|name"~|\(\d+\);out tags/.test(b)),'Overpass bekommt nur Kategorie, Umkreis, Namensmuster oder Kennung');});

 it('Vorschau: Karte, Webseite, Telefon, Zeiten, Wikipedia-Text und -Foto; Übernehmen speichert Ort samt Foto',async()=>{
  await tab('places');await search('Freibad Beispielsee');await page.click('#sr .psc:has-text("Wellenreich")');
  await page.waitForSelector('#pt');ok(await page.locator('#s1').isHidden(),'Liste ist ausgeblendet');ok(await page.locator('#pmv').isVisible(),'Vorschaukarte');
  await page.waitForSelector('#pw .ph');const v=await page.locator('#s2').innerText();
  ok(/Wellenreich/.test(v)&&/example\.org/.test(v)&&/\+49 123 4567/.test(v)&&/Mo-Su 10:00-19:00/.test(v)&&/erfundenes Freibad/.test(v)&&/Wikipedia/.test(v),v);
  assert.equal((await dbAll(page,'places')).filter(p=>p.title==='Wellenreich').length,0,'vor dem Übernehmen wird nichts gespeichert');
  await page.click('#pb');await page.waitForSelector('#sr .psc');ok(await page.locator('#s1').isVisible(),'zurück zur Liste');
  await page.click('#sr .psc:has-text("Wellenreich")');await page.waitForSelector('#pt');await page.waitForSelector('#pw .ph');await page.click('#pt');
  await page.waitForSelector('#dlg[open] [data-a=plan]');
  const p=(await dbAll(page,'places')).find(x=>x.title==='Wellenreich');
  ok(p,'gespeichert');assert.equal(p.url,'https://example.org/wellenreich');assert.equal(p.phone,'+49 123 4567');assert.equal(p.hours,'Mo-Su 10:00-19:00');assert.equal(p.kind,'Aktivität');assert.equal(p.src,'osm');ok(p.lat>47.8&&p.lat<47.81);
  for(let i=0;i<40&&!(await dbAll(page,'places')).find(x=>x.title==='Wellenreich'&&x.img);i++)await page.waitForTimeout(200);
  const p2=(await dbAll(page,'places')).find(x=>x.title==='Wellenreich');ok(p2.img&&p2.imgSrc==='https://de.wikipedia.org/wiki/Wellenreich','Foto erst nach dem Übernehmen gespeichert, Quelle vermerkt')});

 it('Name ohne Kategorie: „Wellen Reich Beispielsee“ findet „Wellenreich“ (getrennt geschrieben)',async()=>{
  await tab('places');await search('Wellen Reich Beispielsee');
  ok((await names()).includes('Wellenreich'),(await names()).join('|'));
  ok(/Name passt/.test(await page.locator('#sr .psc:has-text("Wellenreich")').innerText()));
  assert.equal((await page.locator('#sr .psc').first().locator('b').innerText()),'Wellenreich','bester Treffer zuerst')});

 it('Bereich: Reiseziel ist nur ein Hinweis, „Überall“ schließt nichts aus; Wechsel sucht neu',async()=>{
  await tab('places');await search('Wat Pho');
  ok(/nur als Hinweis/.test(await page.locator('#si').innerText()),await page.locator('#si').innerText());ok((await names()).includes('Wat Pho'));
  await page.selectOption('#sar','all');await page.waitForFunction(()=>/Überall gesucht/.test(document.querySelector('#si').textContent));ok((await names()).includes('Wat Pho'))});

 it('Ohne Treffer: Hinweis, „Überall suchen“ und manuelles Anlegen bleiben möglich',async()=>{
  await tab('places');await page.click('[data-fab]');await page.waitForSelector('#sq');await page.selectOption('#sar','s0');await page.fill('#sq','Qwxzyv');await page.click('#sg');
  await page.waitForSelector('#sr #sw');ok(/Keine Treffer/.test(await page.locator('#sr').innerText()));ok(await page.locator('#sm').isVisible());
  await page.click('#sw');await page.waitForFunction(()=>/Überall gesucht|Keine Treffer/.test(document.querySelector('#sr').textContent+document.querySelector('#si').textContent));await page.click('#sx')});

 it('Thailand: Name englisch statt Thai, Name vor Ort als Zusatz, Kacheln vom deutschen Server (6.7.0)',async()=>{
  await tab('places');outbound.length=0;await search('Wat Arun');
  assert.deepEqual(await names(),['Wat Arun'],'Photon liefert nur den Namen vor Ort, Overpass den englischen');
  ok(!/[\u0E00-\u0E7F]/.test(await page.locator('#sr').innerText()),'in der Liste keine Thai-Schrift');
  await page.waitForTimeout(300);
  const ov=outbound.filter(o=>o.url.includes('overpass')).map(o=>decodeURIComponent(o.body).replace(/^data=/,''));
  ok(ov.includes('[out:json][timeout:15];(way(id:778););out tags center;'),'nur die OSM-Kennung geht für die Namen an Overpass: '+ov.join('|').slice(0,300));
  const th=new Set(outbound.filter(o=>/tile\./.test(o.url)).map(o=>new URL(o.url).hostname));
  assert.deepEqual([...th],['tile.openstreetmap.de'],'Kacheln nur vom Server mit lateinischer Beschriftung');
  await page.click('#sr .psc');await page.waitForSelector('#pt');
  await page.waitForFunction(()=>/Arun Amarin/.test(document.querySelector('#pd')?.textContent||''));
  const v=await page.locator('#s2').innerText();
  ok(/Wat Arun/.test(v)&&/Vor Ort: วัดอรุณ/.test(v)&&/Arun Amarin Road/.test(v)&&!/ถนน/.test(v),'Vorschau: Name englisch, Name vor Ort als Zusatz, Straße englisch: '+v);
  await page.click('#pt');await page.waitForSelector('#dlg[open] [data-a=plan]');
  const p=(await dbAll(page,'places')).find(x=>x.title==='Wat Arun');
  ok(p&&p.local==='วัดอรุณ','Ort heißt englisch, der Name vor Ort bleibt gespeichert');
  ok(/Name vor Ort: วัดอรุณ/.test(await page.locator('#dlg').innerText()),'Ortsblatt nennt den Namen vor Ort')});

 it('Datenschutz: nur Suchbegriff, Umkreis/Kategorie, Kennung und Koordinate gehen an die Dienste',async()=>{
  const bad=outbound.filter(o=>/Wellenreich|Thailand-Rundreise|Sonnencreme/.test(decodeURIComponent(o.body))&&o.url.includes('overpass'));
  ok(bad.length===0,'Overpass-Anfragen enthalten nur Kategorie, Muster, Umkreis oder Kennung: '+bad.map(b=>b.body).join('|').slice(0,200));
  const hosts=new Set(outbound.map(o=>new URL(o.url).hostname));
  for(const h of hosts)ok(/^(photon\.komoot\.io|overpass-api\.de|de\.wikipedia\.org|upload\.wikimedia\.org|tile\.openstreetmap\.de)$/.test(h),'unerwarteter Host: '+h)});
});
