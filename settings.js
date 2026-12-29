// Einstellungen: Darstellung, Währung, Erinnerungen, Google-Proxy, Speicher, Backup/Wiederherstellung, Beispieldaten.
import*as D from './db.js';
import*as L from './lib.js';
import{$,esc,fd,S,toast,form,saveFile,applyTheme,loadSettings,setSetting,route}from './ui.js';
import{packBackup,encryptBytes,readBackup,checkBackup}from './backup.js';
import{genItems}from './bookings.js';
import{notifyState,requestNotify}from './reminders.js';

export const APP_VERSION='6.7.0';
const DEVICE_KEYS=['proxy','googleMap','eur']; // geräteabhängige Einstellungen, die beim „Ersetzen“ erhalten bleiben, wenn das Backup sie nicht enthält

// ---------------------------------------------------------------- Backup erstellen
/** Sammelt alle Daten und liefert {blob,name,enc}. password leer = unverschlüsseltes ZIP. */
export async function makeBackup(password){
 const data={};for(const s of D.STORES)data[s]=await D.all(s);
 data.settings=data.settings.filter(r=>!String(r.id).startsWith('wx:')); // Wetter-Zwischenspeicher gehört nicht ins Backup
 let u8=await packBackup(data);
 if(password)u8=await encryptBytes(u8,password);
 const name=`reiseplaner-backup-${L.todayStr()}${password?'-verschluesselt.rpbk':'.zip'}`;
 return{blob:new Blob([u8],{type:password?'application/octet-stream':'application/zip'}),name,enc:!!password}}

async function doBackup(){
 let pw='';
 for(;;){
  const o=await form('Backup erstellen',[{k:'pw',l:'Passwort (leer lassen = unverschlüsselt)',t:'password'},{k:'pw2',l:'Passwort wiederholen',t:'password'}],{});
  if(!o)return false;
  if((o.pw||'')!==(o.pw2||'')){toast('Die Passwörter stimmen nicht überein.');continue}
  pw=o.pw||'';break}
 if(pw&&pw.length<8&&!confirm('Das Passwort ist kürzer als 8 Zeichen. Trotzdem verwenden?'))return doBackup();
 toast('Backup wird erstellt …');
 try{
  const b=await makeBackup(pw);
  if(await saveFile(b.blob,b.name)){await setSetting('lastBackup',Date.now());toast(b.enc?'Verschlüsseltes Backup erstellt.':'Backup erstellt.');return true}
 }catch(e){console.error(e);alert('Backup fehlgeschlagen: '+(e.message||e))}
 return false}

// ---------------------------------------------------------------- Wiederherstellen
const KL={items:'Plan',bookings:'Buchungen',places:'Orte',tasks:'Aufgaben',docs:'Dokumente'};
function previewDialog(sum,warnings,hasData){return new Promise(res=>{
 const d=$('#dlg2');let r=null;
 d.innerHTML=`<h2>Backup prüfen</h2><p class="mut">Erstellt: ${sum.exportedAt?new Date(sum.exportedAt).toLocaleString('de-DE'):'unbekannt'} · Datenschema ${sum.schema}${sum.legacy?' · altes Format':''}${sum.docBytes?` · Dokumente ${(sum.docBytes/1e6).toFixed(1)} MB`:''}</p>`
 +(sum.trips.map(t=>`<div class="card"><b>${esc(t.name)}</b><div class="mut">${fd(t.start)} – ${fd(t.end)}<br>${Object.entries(KL).map(([k,l])=>`${t.counts[k]||0} ${l}`).join(' · ')}</div></div>`).join('')||'<p class="mut">Keine Reisen enthalten.</p>')
 +(warnings.length?`<div class="card warn">${warnings.slice(0,5).map(esc).join('<br>')}${warnings.length>5?`<br>… und ${warnings.length-5} weitere Hinweise`:''}</div>`:'')
 +(hasData?'<button class="opt" data-a="merge">Hinzufügen – vorhandene Reisen bleiben unverändert</button><button class="opt dng" data-a="replace">Alles ersetzen – aktuelle Daten gehen verloren</button>':'<button class="opt" data-a="replace">Wiederherstellen</button>')
 +'<button class="opt">Abbrechen</button>';
 d.onclick=e=>{const b=e.target.closest('button');if(!b)return;r=b.dataset.a||null;d.close()};
 d.onclose=()=>{d.onclose=null;d.onclick=null;res(r)};d.showModal()})}

/** Liest eine Backup-Datei, prüft sie und fragt nach dem Vorgehen. Ändert nichts, bevor der Nutzer bestätigt hat. */
export async function restoreFlow(file){
 let u8;try{u8=new Uint8Array(await file.arrayBuffer())}catch{return toast('Datei konnte nicht gelesen werden. Es wurde nichts verändert.')}
 let res,pw='';
 for(;;){
  try{res=await readBackup(u8,pw);break}
  catch(e){
   if(e.code==='PASSWORD'||e.code==='BAD_PASSWORD'){
    if(e.code==='BAD_PASSWORD')toast('Falsches Passwort.');
    const o=await form('Backup ist verschlüsselt',[{k:'pw',l:'Passwort',t:'password',r:1}],{});if(!o)return;pw=o.pw;continue}
   return alert('Backup nicht lesbar: '+(e.message||e)+'\nEs wurde nichts verändert.')}}
 const chk=checkBackup(res);
 if(chk.errors.length)return alert('Dieses Backup kann nicht wiederhergestellt werden:\n• '+chk.errors.join('\n• ')+'\n\nEs wurde nichts verändert.');
 const have=(await D.all('trips')).length>0,act=await previewDialog(chk.summary,chk.warnings,have);
 if(!act)return;
 try{
  if(act==='merge'){
   const r=await D.mergeAll(chk.data),n=Object.entries(r.added).filter(([s,c])=>c&&s!=='settings').map(([s,c])=>`${c} ${KL[s]||s}`).join(', ');
   toast(`Hinzugefügt: ${n||'nichts Neues'}${r.skippedTrips.length?` · ${r.skippedTrips.length} Reise(n) schon vorhanden`:''}`)}
  else{
   if(have&&confirm('Vor dem Ersetzen die aktuellen Daten als Backup sichern? (empfohlen)'))await doBackup();
   if(have&&!confirm('Alle aktuellen Daten werden jetzt durch das Backup ersetzt. Fortfahren?'))return;
   const keep=[];for(const k of DEVICE_KEYS){const r=await D.get('settings',k);if(r&&!chk.data.settings.some(x=>x.id===k))keep.push(r)}
   await D.replaceAll({...chk.data,settings:[...chk.data.settings,...keep]});toast('Wiederhergestellt.')}
  await loadSettings();route()}
 catch(e){console.error(e);alert('Wiederherstellung fehlgeschlagen: '+(e.message||e)+'\nDie vorhandenen Daten wurden nicht verändert.')}}

// ---------------------------------------------------------------- Beispieldaten
export async function removeDemo(){for(const t of(await D.all('trips')).filter(t=>t.demo))await D.deleteTrip(t.id)}
export async function demo(){
 const y=new Date().getFullYear()+1,id=D.uid(),p=(s,o)=>D.put(s,{tripId:id,...o});
 await D.put('trips',{id,demo:true,name:'Thailand-Rundreise',dest:'Thailand',start:y+'-02-03',end:y+'-02-20',desc:'Beispielreise zum Ausprobieren',remind:'1440'});
 const bk=await p('stations',{name:'Bangkok',order:0,start:y+'-02-04',end:y+'-02-08',lat:13.7563,lon:100.5018}),
  cm=await p('stations',{name:'Chiang Mai',order:1,start:y+'-02-08',end:y+'-02-14',lat:18.7883,lon:98.9853}),
  pk=await p('stations',{name:'Phuket',order:2,start:y+'-02-14',end:y+'-02-19',lat:7.8804,lon:98.3923});
 const wa=await p('places',{title:'Wat Arun',cat:'Sehenswürdigkeit',kind:'Sehenswürdigkeit',address:'Bangkok',lat:13.7437,lon:100.4889,fav:true}),
  ho=await p('places',{title:'Riverside Hotel Bangkok',cat:'Hotel',kind:'Unterkunft',address:'Bangkok',lat:13.7236,lon:100.5105}),
  ni=await p('places',{title:'Nachtmarkt Chiang Mai',cat:'Markt',kind:'Einkaufen',address:'Chiang Mai',lat:18.7810,lon:98.9990});
 await genItems(await p('bookings',{type:'Flug',title:'Flug: FRA → BKK',provider:'Thai Airways',ref:'TG1234',status:'bestätigt',price:820,cur:'EUR',paid:true,remind:'180',
  segs:[{id:D.uid(),from:'FRA',to:'BKK',date:y+'-02-03',time:'13:10',endDate:y+'-02-04',end:'06:10',nr:'TG921'}]}));
 const hb=await p('bookings',{type:'Unterkunft',title:'Riverside Hotel Bangkok',placeId:ho.id,stationId:bk.id,date:y+'-02-04',time:'14:00',endDate:y+'-02-08',end:'11:00',status:'bestätigt',price:36000,cur:'THB',paid:false});
 await genItems(hb);
 await genItems(await p('bookings',{type:'Flug',title:'Inlandsflug BKK → CNX',provider:'Thai AirAsia',status:'offen',price:1900,cur:'THB',paid:false,
  segs:[{id:D.uid(),from:'BKK',to:'CNX',date:y+'-02-08',time:'09:30',endDate:y+'-02-08',end:'10:55',nr:'FD3101'}]}));
 await p('notes',{text:'Late Check-in vorab per Mail ankündigen.',refType:'booking',refId:hb.id,created:Date.now()});
 await p('items',{title:'Wat Arun',type:'Aktivität',placeId:wa.id,stationId:bk.id,date:y+'-02-05',time:'09:00',end:'11:00'});
 await p('items',{title:'Bootstour Chao Phraya',type:'Aktivität',stationId:bk.id,date:y+'-02-05',time:'10:30',end:'12:30'});
 await p('items',{title:'Abendessen am Fluss',type:'Restaurant',stationId:bk.id,date:y+'-02-05',time:'19:30',dur:90});
 await p('items',{title:'Nachtmarkt',type:'Aktivität',placeId:ni.id,stationId:cm.id,date:y+'-02-09',time:'18:00',dur:120});
 await p('items',{title:'Nachtzug nach Chiang Mai prüfen',type:'Idee',stationId:cm.id});
 await p('tasks',{title:'Reisepass prüfen',due:y+'-01-10',done:false,remind:'1440'});
 await p('tasks',{title:'Reiseversicherung abschließen',due:y+'-01-20',done:false,stationId:''});
 await p('packing',{title:'Sonnencreme',cat:'Hygiene'});await p('packing',{title:'Ladekabel',cat:'Technik'});
 await p('infos',{title:'Notruf Thailand',text:'Touristenpolizei: 1155',cat:'Notfall',fav:true});
 await p('infos',{title:'Hotel Phuket',text:'Adresse und Check-in-Zeit hier eintragen.',cat:'Unterkunft'})}

// ---------------------------------------------------------------- Seite
export async function settings(){
 const app=$('#app'),g=async k=>(await D.get('settings',k))?.v,[last,hasData]=[await g('lastBackup'),(await D.all('trips')).length>0];
 const ns=notifyState(),nsTxt={granted:'erlaubt',denied:'blockiert (in den Geräteeinstellungen änderbar)',default:'noch nicht angefragt',unsupported:'von diesem Browser nicht unterstützt'}[ns];
 app.innerHTML=`<h1>Einstellungen</h1>
 <div class="card"><b>Darstellung</b><select id="th" aria-label="Darstellung"><option value="auto">Automatisch (System)</option><option value="light">Hell</option><option value="dark">Dunkel</option></select></div>
 <div class="card"><b>Währung</b><label class="chk"><input type="checkbox" id="eur"${S.eur?' checked':''}> Beträge zusätzlich in EUR umrechnen (ca.)</label><div class="mut">Originalbeträge bleiben immer erhalten. Kurse werden online von frankfurter.app geholt (nur Währungscodes werden gesendet) und für die Offline-Nutzung gespeichert.</div></div>
 <div class="card"><b>Erinnerungen</b><div class="mut">Mitteilungen: ${nsTxt}</div>${ns==='default'?'<button id="nt">Mitteilungen erlauben</button>':''}
  <p class="mut">Hinweis: Diese App hat keinen Server und kann deshalb nicht im Hintergrund erinnern. Fällige Erinnerungen erscheinen in der App (Übersicht, Reisen). Mitteilungen kommen nur, solange die App geöffnet ist. Verlässlich sind Alarme im Kalender: Reise → Übersicht → „Kalender (ICS)“ exportieren und in die Kalender-App importieren.</p></div>
 <div class="card"><b>Backup</b><div class="mut">Letztes Backup: ${last?new Date(last).toLocaleString('de-DE'):'noch nie'}${L.backupDue(last,hasData)?' · <span class="warn">Backup fällig</span>':''}</div>
  <p class="mut">Die Daten liegen nur auf diesem Gerät. iOS kann lokale Web-App-Daten unter Umständen löschen (z. B. bei Speichermangel oder langer Nichtnutzung). Sichere regelmäßig in „Dateien“ oder iCloud Drive. Ein Passwort ist optional und verschlüsselt das Backup. Wer es vergisst, kann das Backup nicht mehr öffnen – es gibt keine Passwort-Wiederherstellung.</p>
  <div class="row w"><button class="pri" id="bx">Backup erstellen</button><label class="btn">Wiederherstellen<input type="file" id="fi" hidden></label></div></div>
 <div class="card"><b>Speicher</b><div class="mut" id="st">…</div><button id="ps" hidden>Dauerhaften Speicher anfordern</button></div>
 <div class="card"><b>Google Places (optional)</b><div class="mut">Nicht nötig: Ohne Eintrag nutzt die App kostenlose OpenStreetMap-Daten. Für Google: Adresse deines eigenen Proxys (siehe README). Der API-Schlüssel liegt nur im Proxy, nie in der App.</div><input id="px" placeholder="https://…workers.dev" value="${esc(S.proxy)}" aria-label="Proxy-Adresse"><label class="chk"><input type="checkbox" id="gm"${S.googleMap?' checked':''}> Google-Orte auf der OpenStreetMap-Karte anzeigen</label><div class="mut">Die Nutzungsbedingungen von Google beschränken die Anzeige von Google-Daten auf Google-Karten. Standardmäßig bleiben Google-Orte deshalb auf der Karte ausgeblendet. Google-Fotos werden nie gespeichert.</div><button id="pxs">Speichern</button></div>
 <div class="card"><b>Beispieldaten</b><p class="mut">Thailand-Rundreise mit Stationen, Buchungen und Plan zum Ausprobieren. Wird als „Beispiel“ markiert.</p><div class="row"><button id="ds">Laden</button><button class="dng" id="dr">Entfernen</button></div></div>
 <div class="card mut">Reiseplaner ${APP_VERSION} · Datenschema ${D.VERSION}<br>Online-Funktionen: Ortssuche (OpenStreetMap/Photon, Overpass), Fotos und Kurzbeschreibung (Wikipedia/Wikimedia Commons), Wetter (Open-Meteo), Kurse (frankfurter.app), Kartenkacheln (OpenStreetMap Deutschland, Beschriftung auch in lateinischer Schrift). Es werden nur Suchbegriffe, Orte, Kategorie und Umkreis, die OSM-Kennungen der Treffer mit Namen in fremder Schrift bzw. eines angetippten Treffers oder Währungscodes gesendet, nie Buchungen, Dokumente oder Notizen.</div>`;
 $('#th').value=localStorage.getItem('theme')||'auto';$('#th').onchange=e=>applyTheme(e.target.value);
 $('#eur').onchange=async e=>{S.eur=e.target.checked;await setSetting('eur',S.eur)};
 $('#gm').onchange=async e=>{S.googleMap=e.target.checked;await setSetting('googleMap',S.googleMap)};
 const nt=$('#nt');if(nt)nt.onclick=async()=>{await requestNotify();settings()};
 $('#pxs').onclick=async()=>{const v=$('#px').value.trim().replace(/\/$/,'');if(v&&!/^https:\/\/[^\s/]+/.test(v))return toast('Die Adresse muss mit https:// beginnen.');S.proxy=v;await setSetting('proxy',v);toast('Gespeichert.')};
 $('#bx').onclick=async()=>{if(await doBackup())settings()};
 $('#fi').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(f)await restoreFlow(f);settings()};
 $('#ds').onclick=async()=>{await removeDemo();await demo();toast('Beispieldaten geladen.');route()};
 $('#dr').onclick=async()=>{await removeDemo();toast('Entfernt.');route()};
 // Speicherstatus
 (async()=>{try{
  const e=await navigator.storage?.estimate?.(),per=await navigator.storage?.persisted?.(),el=$('#st');if(!el)return;
  el.textContent=`${e?((e.usage||0)/1e6).toFixed(1)+' MB belegt':'Belegung unbekannt'} · dauerhafter Speicher: ${per==null?'nicht unterstützt':per?'ja':'nein (iOS kann Daten bei Platzmangel entfernen)'}`;
  if(per===false&&navigator.storage.persist){const b=$('#ps');b.hidden=false;b.onclick=async()=>{toast(await navigator.storage.persist()?'Dauerhafter Speicher aktiv.':'Vom Browser abgelehnt.');settings()}}
 }catch{}})()}
