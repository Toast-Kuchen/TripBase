// Gemeinsame Hilfen für die E2E-Tests: Dev-Server, Browser (installiertes Chrome/Chromium), gespielte externe Dienste, Formularhilfen.
import{existsSync}from'node:fs';
import{chromium}from'playwright-core';
import{start}from'../../scripts/dev.mjs';

const JPEG=Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wAARCAAQABADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDNooor1DxD/9k=','base64');
export const PNG=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAFUlEQVR4XmM8ceIEAwwwwVkMDHg4AHY0AmCbB9RDAAAAAElFTkSuQmCC','base64');
export const PDF=Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n');

/** Gesendete Anfragen an „externe“ Dienste (zur Prüfung, dass nur erlaubte Daten gesendet werden). */
export const outbound=[];
/** Schaltet das Netz ab: auch nachgespielte Antworten schlagen dann fehl (wie bei echtem Offline). */
export const net={offline:false};
export const setOffline=async(ctx,v)=>{net.offline=v;await ctx.setOffline(v)};
const json=(r,o)=>r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(o)});
const BANGKOK=[100.5018,13.7563],CM=[98.9853,18.7883];
// Erfundene Teststadt „Beispielsee“ (47,80 N / 8,10 O) mit zwei Bädern, deren Namen nichts mit „Freibad“ zu tun haben.
const BS=[8.1,47.8],bsFeat=()=>({type:'Feature',geometry:{type:'Point',coordinates:BS},properties:{name:'Beispielsee',osm_type:'R',osm_id:900,osm_key:'place',osm_value:'town',type:'city',city:'Beispielsee',country:'Deutschland',extent:[8.05,47.85,8.15,47.75]}});
export const OVP={501:{type:'way',id:501,center:{lat:47.806,lon:8.104},tags:{name:'Wellenreich',leisure:'swimming_pool',website:'https://example.org/wellenreich','contact:phone':'+49 123 4567',opening_hours:'Mo-Su 10:00-19:00',wikipedia:'de:Wellenreich','addr:street':'Seestraße','addr:housenumber':'4','addr:postcode':'12345','addr:city':'Beispielsee'}},
 502:{type:'node',id:502,lat:47.836,lon:8.1,tags:{name:'Seeblick Strandbad',leisure:'swimming_area'}},
 // Name vor Ort nur Thai, englischer und lateinischer Name als Zusatz (wie in Bangkok üblich); Straße nur Thai, mit englischer Fassung
 778:{type:'way',id:778,center:{lat:13.7437,lon:100.4889},tags:{name:'วัดอรุณ','name:en':'Wat Arun',amenity:'place_of_worship','addr:street':'ถนนอรุณอมรินทร์','addr:street:en':'Arun Amarin Road','addr:city':'Bangkok'}}};
const feat=(name,lon,lat,extra={})=>({type:'Feature',geometry:{type:'Point',coordinates:[lon,lat]},properties:{name,osm_type:'N',osm_id:Math.abs(name.length*7919+lon|0),osm_value:'attraction',city:'Bangkok',country:'Thailand',...extra}});

/** Spielt alle externen Dienste nach. Unbekannte externe Adressen schlagen fehl (und werden gemeldet). */
export async function mockExternal(ctx){
 await ctx.route(u=>!/^(127\.0\.0\.1|localhost)$/.test(u.hostname),async r=>{
  if(net.offline)return r.abort('internetdisconnected');
  const u=new URL(r.request().url()),h=u.hostname;outbound.push({method:r.request().method(),url:r.request().url(),body:r.request().postData()||''});
  if(h==='photon.komoot.io'){
   const q=(u.searchParams.get('q')||'').toLowerCase(),lim=+u.searchParams.get('limit');
   if(/qwxzyv/.test(q))return json(r,{features:[]});
   if(/beispielsee/.test(q))return json(r,{features:[bsFeat()]});
   if(q.includes('chiang'))return json(r,{features:[feat('Chiang Mai',...CM,{osm_value:'city',city:'Chiang Mai'})]});
   if(lim===1||/^(bangkok|thailand)$/.test(q))return json(r,{features:[feat('Bangkok',...BANGKOK,{osm_value:'city'})]});
   if(q.includes('wat arun'))return json(r,{features:[feat('วัดอรุณ',100.4889,13.7437,{osm_type:'W',osm_id:778,osm_value:'place_of_worship'})]});
   if(q.includes('wat pho'))return json(r,{features:[feat('Wat Pho',100.4930,13.7465,{street:'Maha Rat Road',housenumber:'2'})]});
   return json(r,{features:[feat('Bangkok',...BANGKOK,{osm_value:'city'})]})}
  if(h==='overpass-api.de'){const b=decodeURIComponent((r.request().postData()||'').replace(/^data=/,'')),nm=/"name"~"([^"]*)",i/.exec(b),id=/(?:way|node)\((\d+)\);out tags/.exec(b);
   if(/swimming_pool/.test(b))return json(r,{elements:[OVP[501],OVP[502]]});
   const ids=[...b.matchAll(/(?:node|way|rel)\(id:([\d,]+)\)/g)].flatMap(m=>m[1].split(','));
   if(ids.length)return json(r,{elements:ids.map(i=>OVP[i]).filter(Boolean)});
   if(nm){const re=new RegExp(nm[1],'i');return json(r,{elements:Object.values(OVP).filter(e=>[e.tags.name,e.tags['name:en'],e.tags['name:de']].some(x=>x&&re.test(x)))})}
   if(id&&OVP[id[1]])return json(r,{elements:[OVP[id[1]]]});
   return json(r,{elements:[]})}
  if(h.endsWith('wikipedia.org')){const sq=decodeURIComponent(u.search);
   if(/Wellenreich|ggscoord=47\.80/.test(sq))return json(r,{query:{pages:{7:{pageid:7,title:'Wellenreich',fullurl:'https://de.wikipedia.org/wiki/Wellenreich',extract:'Das Wellenreich ist ein erfundenes Freibad am Beispielsee. Es dient nur zum Testen.',thumbnail:{source:'https://upload.wikimedia.org/mock/wellenreich.jpg'}}}}});
   return json(r,{query:{pages:{}}})}
  if(h==='commons.wikimedia.org')return json(r,{query:{pages:{1:{title:'File:Bangkok skyline.jpg',imageinfo:[{thumburl:'https://upload.wikimedia.org/mock/cover.jpg',descriptionurl:'https://commons.wikimedia.org/wiki/File:Bangkok_skyline.jpg',mime:'image/jpeg',width:3000,height:1600}]}}}});
  if(h==='upload.wikimedia.org')return r.fulfill({status:200,contentType:'image/jpeg',headers:{'access-control-allow-origin':'*'},body:JPEG});
  if(h==='geocoding-api.open-meteo.com')return json(r,{results:[{latitude:13.75,longitude:100.5}]});
  if(h==='api.open-meteo.com'){const d=[...Array(16)].map((_,i)=>new Date(Date.now()+i*864e5).toISOString().slice(0,10));
   return json(r,{daily:{time:d,temperature_2m_max:d.map(()=>33),temperature_2m_min:d.map(()=>25),precipitation_probability_max:d.map(()=>20),weathercode:d.map(()=>2)}})}
  if(/frankfurter|er-api/.test(h))return json(r,{base:'THB',rates:{EUR:0.026}});
  if(h==='tile.openstreetmap.de')return r.fulfill({status:200,contentType:'image/png',body:PNG});
  return r.abort('failed')})}

/** Startet Server + Browser. Rückgabe: {base, browser, ctx, page, errors, close}. */
export async function launch({offlineCapable=true}={}){
 const exe=[process.env.CHROME_PATH,'/usr/bin/google-chrome','/usr/bin/google-chrome-stable','/usr/bin/chromium','/usr/bin/chromium-browser','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p=>p&&existsSync(p));
 if(!exe)throw new Error('Kein Chrome/Chromium gefunden. Pfad mit CHROME_PATH=… angeben.');
 const srv=await start(0,'127.0.0.1'),base=`http://127.0.0.1:${srv.address().port}/`;
 const browser=await chromium.launch({executablePath:exe,args:['--no-sandbox','--disable-background-networking','--disable-sync','--no-first-run','--disable-component-update']});
 const ctx=await browser.newContext({viewport:{width:390,height:844},locale:'de-DE',timezoneId:'Europe/Berlin',acceptDownloads:true,serviceWorkers:offlineCapable?'allow':'block'});
 await mockExternal(ctx);
 const page=await ctx.newPage(),errors=[];
 page.on('console',m=>{if(m.type()==='error')errors.push('console: '+m.text())});
 page.on('pageerror',e=>errors.push('pageerror: '+e.message));
 return{base,browser,ctx,page,errors,close:async()=>{await browser.close();await new Promise(r=>srv.close(r))}}}

// ---------- Hilfen ----------
export const addDays=(d,n)=>{const[y,m,dd]=d.split('-').map(Number),x=new Date(Date.UTC(y,m-1,dd+n));return x.toISOString().slice(0,10)};
export const today=page=>page.evaluate(()=>{const d=new Date(),p=n=>String(n).padStart(2,'0');return`${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`});
/** Reise-Menü (⋯ oben rechts) öffnen und einen Eintrag wählen: cv, sh, ics, et, ar, dt. */
export const tripAct=async(page,k)=>{await page.click('#tmn');await page.click(`#dlg2[open] [data-m="${k}"]`)};
/** Packlisten-Menü „Vorlagen“: ts (speichern), tl (übernehmen), tm (löschen). */
export const packAct=async(page,k)=>{await page.click('#pm');await page.click(`#dlg2[open] [data-m="${k}"]`)};
/** Formularfelder per name füllen (Dialog #dlg bzw. angegebener Selektor). */
export async function fill(page,vals,dlg='#dlg'){
 for(const[k,v]of Object.entries(vals)){
  const el=page.locator(`${dlg}[open] [name="${k}"]`).first();
  const tag=await el.evaluate(e=>e.tagName+':'+(e.type||''));
  if(tag.startsWith('SELECT'))await el.selectOption(v);
  else if(tag.endsWith('checkbox'))await el.setChecked(!!v);
  else await el.fill(String(v))}}
/** Art im offenen Buchungsformular wählen (Gruppe, bei Bedarf „genauer“); wartet, bis das Formular zur Art passt. */
export async function pickArt(page,group,sub){
 await page.waitForSelector('#dlg[open] [name=__g]');
 if(await page.inputValue('#dlg[open] [name=__g]')!==group){await page.selectOption('#dlg[open] [name=__g]',group);await page.waitForFunction(g=>document.querySelector('#dlg[open] [name=__g]')?.value===g,group)}
 if(sub)await page.selectOption('#dlg[open] [name=type]',sub)}
/** Neue Buchung über das Plus, danach Art wählen. */
export async function newBooking(page,group,sub){await page.click('[data-fab]');await pickArt(page,group,sub)}
export const submit=(page,dlg='#dlg')=>page.locator(`${dlg}[open] button.pri[value=ok]`).click();
export const hash=page=>page.evaluate(()=>location.hash);
/** Seite per Hash öffnen und warten, bis die App diese Route fertig gezeichnet hat. */
export const goto=async(page,base,h)=>{await page.goto(base+'#'+h);await page.waitForFunction(h=>{const a=document.querySelector('#app');return a&&a.dataset.route==='#'+h&&!a.dataset.busy},h,{timeout:15000})};
/** Wartet, bis kein Zeichnen mehr läuft (z. B. nach einer Aktion, die neu zeichnet). */
export const settle=async page=>{await page.waitForTimeout(80);await page.waitForFunction(()=>!document.querySelector('#app').dataset.busy,null,{timeout:15000})};
/** Lokale Datenbank lesen (ohne die App). */
export const dbAll=(page,store)=>page.evaluate(s=>new Promise((res,rej)=>{const r=indexedDB.open('reiseplaner');r.onsuccess=()=>{const db=r.result;if(!db.objectStoreNames.contains(s)){db.close();return res(null)}const q=db.transaction(s).objectStore(s).getAll();q.onsuccess=()=>{db.close();res(q.result.map(x=>x.blob?{...x,blob:{size:x.blob.size,type:x.blob.type}}:x))};q.onerror=()=>rej(q.error)};r.onerror=()=>rej(r.error)}),store);
