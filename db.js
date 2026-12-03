// IndexedDB-Zugriffsschicht. Schema-Version in VERSION, Migrationen in MIGRATIONS.
export const VERSION=2;
export const STORES=['trips','items','bookings','places','tasks','packing','infos','docs','notes','settings'];
const SEG=['Flug','Zug','Bus','Fähre','Transfer'];
// Umwandlung von Schema 1 (ein Datum) nach Schema 2 (Start/Ende mit Datum+Uhrzeit, Segmente). Auch für alte Backups.
export const up1to2={
 items:v=>{if(v.startDate!==undefined)return v;v.startDate=v.date||'';v.startTime=v.time||'';v.endDate=v.date||'';v.endTime=v.end||'';v.kind=v.type==='Transfer'?'Transfer':'Aktivität';return v},
 bookings:v=>{if(v.startDate!==undefined)return v;v.startDate=v.date||'';v.startTime=v.time||'';v.endDate=v.date||'';v.endTime='';
  v.segs=SEG.includes(v.type)&&v.date?[{from:v.title,to:'',dd:v.date,dt:v.time||'',ad:v.date,at:'',no:''}]:[];return v}};
const MIGRATIONS={
 1:db=>{STORES.forEach(s=>{const o=db.createObjectStore(s,{keyPath:'id'});if(s!=='trips'&&s!=='settings')o.createIndex('tripId','tripId')})},
 2:(db,tx)=>{if(!db.objectStoreNames.contains('notes')){const o=db.createObjectStore('notes',{keyPath:'id'});o.createIndex('tripId','tripId')}
  for(const s of['items','bookings'])tx.objectStore(s).openCursor().onsuccess=e=>{const c=e.target.result;if(c){c.update(up1to2[s](c.value));c.continue()}}}};
let _db;
export function open(){return _db||(_db=new Promise((res,rej)=>{const r=indexedDB.open('reiseplaner',VERSION);
 r.onupgradeneeded=e=>{for(let v=e.oldVersion+1;v<=e.newVersion;v++)MIGRATIONS[v]?.(r.result,r.transaction)};
 r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)}))}
const tx=async(s,m,f)=>{const db=await open();return new Promise((res,rej)=>{const t=db.transaction(s,m),o=t.objectStore(s),q=f(o);t.oncomplete=()=>res(q?.result);t.onerror=()=>rej(t.error)})};
export const uid=()=>crypto.randomUUID();
export const all=s=>tx(s,'readonly',o=>o.getAll());
export const get=(s,id)=>tx(s,'readonly',o=>o.get(id));
export const put=(s,v)=>(v.id||(v.id=uid()),tx(s,'readwrite',o=>o.put(v)).then(()=>v));
export const del=(s,id)=>tx(s,'readwrite',o=>o.delete(id));
export const byTrip=(s,t)=>tx(s,'readonly',o=>o.index('tripId').getAll(t));
export const clear=s=>tx(s,'readwrite',o=>o.clear());
