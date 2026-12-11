// IndexedDB-Zugriffsschicht. Schema-Version in VERSION, Migrationen in MIGRATIONS.
// Reine Datenumwandlungen (upgradeData) sind getrennt von IndexedDB, damit Backups
// älterer Versionen beim Import dieselbe Umwandlung durchlaufen wie die lokale Datenbank.
export const VERSION=3;
export const STORES=['trips','stations','items','bookings','places','tasks','packing','infos','docs','notes','settings'];
export const SEG=['Flug','Zug','Bus','Fähre','Transfer'];
// Stores, deren Datensätze über das Feld tripId zu einer Reise gehören
export const TRIP_STORES=STORES.filter(s=>s!=='trips'&&s!=='settings');
export const uid=()=>crypto.randomUUID();

// ---- Schema 1 -> 2: ein Datum -> Start/Ende mit Datum+Uhrzeit, Segmente ----
export const up1to2={
 items:v=>{if(v.startDate!==undefined)return v;v.startDate=v.date||'';v.startTime=v.time||'';v.endDate=v.date||'';v.endTime=v.end||'';v.kind=v.type==='Transfer'?'Transfer':'Aktivität';return v},
 bookings:v=>{if(v.startDate!==undefined)return v;v.startDate=v.date||'';v.startTime=v.time||'';v.endDate=v.date||'';v.endTime='';
  v.segs=SEG.includes(v.type)&&v.date?[{from:v.title,to:'',dd:v.date,dt:v.time||'',ad:v.date,at:'',no:''}]:[];return v}};

// ---- Schema 2 -> 3: Stationen als eigene Datensätze, Segmente mit stabiler ID ----
// Eingabe: Objekt mit den Arrays trips, bookings, stations (weitere Schlüssel bleiben unberührt).
export function up2to3(d){
 const stations=[...(d.stations||[])];
 const trips=(d.trips||[]).map(t=>{
  if(!Array.isArray(t.stations))return t;
  t.stations.forEach((name,i)=>{if(typeof name==='string'&&name.trim())stations.push({id:uid(),tripId:t.id,name:name.trim(),order:i})});
  const{stations:_old,...rest}=t;return rest});
 const bookings=(d.bookings||[]).map(b=>Array.isArray(b.segs)?{...b,segs:b.segs.map(s=>s.id?s:{...s,id:uid()})}:b);
 return{...d,trips,stations,bookings}}

// Wandelt einen kompletten Datenbestand (z. B. aus einem Backup) von Schema `from` auf VERSION um.
export function upgradeData(data,from){
 let d={...data};for(const s of STORES)d[s]=Array.isArray(d[s])?d[s]:[];
 if(from<2){d.items=d.items.map(up1to2.items);d.bookings=d.bookings.map(up1to2.bookings)}
 if(from<3){ // Altdaten: ein Textfeld „note“ an Eintrag/Buchung/Ort wird zu einer eigenen Notiz (wie im Importer der Vorversion)
  d.notes=[...d.notes];d.items=d.items.map(r=>({...r}));d.bookings=d.bookings.map(r=>({...r}));d.places=d.places.map(r=>({...r}));
  for(const[s,k]of[['items','item'],['bookings','booking'],['places','place']])for(const r of d[s])if(typeof r.note==='string'&&r.note.trim()){
   d.notes.push({id:uid(),tripId:r.tripId,text:r.note,refType:k,refId:r.id,created:Date.now()});delete r.note}
  d=up2to3(d)}
 return d}

const MIGRATIONS={
 1:db=>{STORES.filter(s=>s!=='stations').forEach(s=>{const o=db.createObjectStore(s,{keyPath:'id'});if(s!=='trips'&&s!=='settings')o.createIndex('tripId','tripId')})},
 2:(db,tx)=>{if(!db.objectStoreNames.contains('notes')){const o=db.createObjectStore('notes',{keyPath:'id'});o.createIndex('tripId','tripId')}
  for(const s of['items','bookings'])tx.objectStore(s).openCursor().onsuccess=e=>{const c=e.target.result;if(c){c.update(up1to2[s](c.value));c.continue()}}},
 3:(db,tx)=>{
  if(!db.objectStoreNames.contains('stations')){const o=db.createObjectStore('stations',{keyPath:'id'});o.createIndex('tripId','tripId')}
  const tr=tx.objectStore('trips'),bk=tx.objectStore('bookings'),st=tx.objectStore('stations');
  tr.getAll().onsuccess=e1=>bk.getAll().onsuccess=e2=>{
   const d=up2to3({trips:e1.target.result,bookings:e2.target.result,stations:[]});
   d.stations.forEach(s=>st.put(s));d.trips.forEach(t=>tr.put(t));d.bookings.forEach(b=>bk.put(b))}}};

let _db,onErr=null;
// Fehler beim Schreiben (z. B. Speicher voll) werden an diesen Handler gemeldet.
export const setErrorHandler=f=>{onErr=f};
const report=e=>{try{onErr?.(e)}catch{}};
export function open(){return _db||(_db=new Promise((res,rej)=>{const r=indexedDB.open('reiseplaner',VERSION);
 r.onupgradeneeded=e=>{for(let v=e.oldVersion+1;v<=e.newVersion;v++)MIGRATIONS[v]?.(r.result,r.transaction)};
 r.onsuccess=()=>{r.result.onversionchange=()=>{r.result.close();_db=null};res(r.result)};
 r.onerror=()=>{_db=null;rej(r.error)};r.onblocked=()=>report(new Error('Datenbank blockiert: bitte andere Tabs der App schließen.'))}))}
export function close(){return _db?_db.then(d=>d.close()).catch(()=>{}).then(()=>{_db=null}):Promise.resolve()}

// Echte Fehlerursache: Bei einem Fehler einer Anfrage (z. B. Blob nicht lesbar, Speicher voll) ist t.error noch leer, der Fehler steckt im Ereignis (ev.target.error).
export const errOf=(ev,t)=>ev?.target?.error||t?.error||new Error('Datenbankfehler');

// Führt f(objectStore, transaction) in einer Transaktion aus und liefert das Ergebnis des zurückgegebenen Requests.
const tx=async(s,m,f)=>{const db=await open();return new Promise((res,rej)=>{let done=false;
 const fail=t=>ev=>{if(done)return;done=true;const e=errOf(ev,t);if(m==='readwrite')report(e);rej(e)};
 try{const t=db.transaction(s,m),o=t.objectStore(Array.isArray(s)?s[0]:s),q=f(o,t);
  t.oncomplete=()=>{done=true;res(q?.result)};t.onerror=fail(t);t.onabort=fail(t)}
 catch(e){if(m==='readwrite')report(e);rej(e)}})};
// Dokumente: Safari/iOS kann Blobs nicht zuverlässig in IndexedDB ablegen („Error preparing Blob/File data to be stored in object store“, WebKit-Fehler 188438/268037).
// Darum liegen die Bytes als ArrayBuffer in `buf` (plus `size`, `type`); im Arbeitsspeicher bleibt das Feld `blob` (Blob). Ältere Datensätze mit echtem Blob werden weiter gelesen und beim nächsten Speichern umgewandelt.
export const enBlob=async r=>{if(!r||!r.blob||typeof r.blob.arrayBuffer!=='function')return r;const{blob,...o}=r;o.buf=await blob.arrayBuffer();o.size=blob.size;o.type=r.type||blob.type||'application/octet-stream';return o};
export const deBlob=r=>{if(r&&r.buf&&!r.blob){r.blob=new Blob([r.buf],{type:r.type||'application/octet-stream'});delete r.buf}return r};
const wr=async f=>{try{return await f()}catch(e){report(e);throw e}};
const rd=(s,r)=>s!=='docs'?r:Array.isArray(r)?r.map(deBlob):deBlob(r);
const enAll=list=>wr(()=>Promise.all(list.map(async([s,r])=>[s,s==='docs'?await enBlob(r):r])));
export const all=s=>tx(s,'readonly',o=>o.getAll()).then(r=>rd(s,r));
export const keys=s=>tx(s,'readonly',o=>o.getAllKeys());
export const get=(s,id)=>tx(s,'readonly',o=>o.get(id)).then(r=>rd(s,r));
export const put=async(s,v)=>{v.id||(v.id=uid());const w=s==='docs'?await wr(()=>enBlob(v)):v;await tx(s,'readwrite',o=>o.put(w));return v};
export const del=(s,id)=>tx(s,'readwrite',o=>o.delete(id));
export const byTrip=(s,t)=>tx(s,'readonly',o=>o.index('tripId').getAll(t)).then(r=>rd(s,r));
export const clear=s=>tx(s,'readwrite',o=>o.clear());

// Mehrere Stores in EINER Transaktion: entweder alles oder nichts.
const multi=(m,f)=>open().then(db=>new Promise((res,rej)=>{let done=false;
 const t=db.transaction(STORES,m),fail=ev=>{if(done)return;done=true;const e=errOf(ev,t);report(e);rej(e)};
 try{f(s=>t.objectStore(s))}catch(e){try{t.abort()}catch{}done=true;report(e);return rej(e)}
 t.oncomplete=()=>{done=true;res()};t.onerror=fail;t.onabort=fail}));

// Schreibt Datensätze mehrerer Stores in EINER Transaktion (ganz oder gar nicht). list = [[store,datensatz],…]; fehlende IDs werden vergeben.
export const putAll=async list=>{for(const[,r]of list)r.id||(r.id=uid());const w=await enAll(list);return multi('readwrite',S=>{for(const[s,r]of w)S(s).put(r)})};

// Löscht eine Reise samt aller zugehörigen Datensätze atomar.
export const deleteTrip=id=>multi('readwrite',S=>{
 for(const s of TRIP_STORES){const o=S(s);o.index('tripId').openKeyCursor(IDBKeyRange.only(id)).onsuccess=e=>{const c=e.target.result;if(c){o.delete(c.primaryKey);c.continue()}}}
 S('trips').delete(id);S('settings').delete('wx:'+id)});

// Ersetzt den gesamten Bestand durch data (Arrays je Store). Atomar: bei einem Fehler bleibt der alte Bestand erhalten.
export const replaceAll=async data=>{const docs=(await enAll((data.docs||[]).map(r=>['docs',r]))).map(x=>x[1]);return multi('readwrite',S=>{for(const s of STORES){const o=S(s);o.clear();for(const r of s==='docs'?docs:data[s]||[])o.put(r)}})};

// Fügt nur hinzu, was noch nicht existiert. Reisen mit gleicher ID bleiben unverändert (samt ihrer Inhalte).
// Rückgabe: {added:{store:n}, skippedTrips:[Namen]}
export async function mergeAll(data){
 const have={};for(const s of STORES)have[s]=new Set(await keys(s));
 const skipT=new Set((data.trips||[]).filter(t=>have.trips.has(t.id)).map(t=>t.id)),added={},skippedTrips=(data.trips||[]).filter(t=>skipT.has(t.id)).map(t=>t.name);
 const tpl=(data.settings||[]).find(r=>r.id==='tpl'),curTpl=have.settings.has('tpl')?(await get('settings','tpl'))?.v||{}:null;
 const docs=(await enAll((data.docs||[]).map(r=>['docs',r]))).map(x=>x[1]);
 await multi('readwrite',S=>{for(const s of STORES){const o=S(s);let n=0;
  for(const r of s==='docs'?docs:data[s]||[]){
   if(s==='settings'){if(r.id==='tpl')continue;if(String(r.id).startsWith('wx:'))continue;if(have.settings.has(r.id))continue}
   else if(have[s].has(r.id))continue;
   else if(r.tripId&&skipT.has(r.tripId))continue;
   o.put(r);n++}
  added[s]=n}
  if(tpl){const m={...(tpl.v||{}),...(curTpl||{})};S('settings').put({id:'tpl',v:m})}});
 return{added,skippedTrips}}
