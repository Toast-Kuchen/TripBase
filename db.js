// IndexedDB-Zugriffsschicht. Schema-Version in VERSION; Migrationen in MIGRATIONS.
export const VERSION=1;
export const STORES=['trips','items','bookings','places','tasks','packing','infos','docs','settings'];
const MIGRATIONS={1:db=>{STORES.forEach(s=>{const o=db.createObjectStore(s,{keyPath:'id'});if(s!=='trips'&&s!=='settings')o.createIndex('tripId','tripId')})}};
let _db;
export function open(){return _db||(_db=new Promise((res,rej)=>{const r=indexedDB.open('reiseplaner',VERSION);
 r.onupgradeneeded=e=>{for(let v=e.oldVersion+1;v<=e.newVersion;v++)MIGRATIONS[v]?.(r.result)};
 r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)}))}
const tx=async(s,m,f)=>{const db=await open();return new Promise((res,rej)=>{const t=db.transaction(s,m),o=t.objectStore(s),q=f(o);t.oncomplete=()=>res(q?.result);t.onerror=()=>rej(t.error)})};
export const uid=()=>crypto.randomUUID();
export const all=s=>tx(s,'readonly',o=>o.getAll());
export const get=(s,id)=>tx(s,'readonly',o=>o.get(id));
export const put=(s,v)=>(v.id||(v.id=uid()),tx(s,'readwrite',o=>o.put(v)).then(()=>v));
export const del=(s,id)=>tx(s,'readwrite',o=>o.delete(id));
export const byTrip=(s,t)=>tx(s,'readonly',o=>o.index('tripId').getAll(t));
export const clear=s=>tx(s,'readwrite',o=>o.clear());
