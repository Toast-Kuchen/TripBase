// Backup-Format: ZIP mit manifest.json (Version), data.json (strukturierte Datensätze) und files/ (Dokumente, Bilder).
// Optional wird das gesamte ZIP mit einem Passwort verschlüsselt (AES-GCM, Schlüssel per PBKDF2-SHA-256).
import{zip,unzip}from'./zip.js';
import{STORES,TRIP_STORES,VERSION,upgradeData}from'./db.js';

export const FORMAT='reiseplaner-backup',FORMAT_VERSION=1;
const enc=new TextEncoder(),dec=new TextDecoder();
const MAGIC=[0x52,0x50,0x42,0x4B]; // "RPBK"
const DATE=/^\d{4}-\d{2}-\d{2}$/;

const safe=s=>String(s||'datei').replace(/[^\p{L}\p{N}._ -]/gu,'_').slice(0,80);
const b64=u8=>{let s='';for(let i=0;i<u8.length;i+=0x8000)s+=String.fromCharCode.apply(null,u8.subarray(i,i+0x8000));return btoa(s)};
const unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const EXT={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif'};
function parseDataUrl(u){const m=/^data:([^;,]+)(;base64)?,(.*)$/s.exec(u||'');if(!m)return null;return{mime:m[1],bytes:m[2]?unb64(m[3]):enc.encode(decodeURIComponent(m[3]))}}
const toDataUrl=(mime,bytes)=>`data:${mime};base64,${b64(bytes)}`;
const IMG_STORES=['trips','places','stations'];

/** data = {store: Datensätze[]} (docs mit Blob in .blob). Rückgabe: Uint8Array (ZIP). */
export async function packBackup(data,{app='reiseplaner',now=new Date()}={}){
 const files=[],out={},counts={};
 for(const s of STORES){
  out[s]=[];
  for(const r0 of data[s]||[]){
   const r={...r0};
   if(s==='docs'&&r.blob){const bytes=new Uint8Array(await r.blob.arrayBuffer()),path=`files/docs/${r.id}-${safe(r.name)}`;files.push({name:path,data:bytes});r.file=path;r.size=bytes.length;r.type=r.type||r.blob.type;delete r.blob}
   if(IMG_STORES.includes(s)&&typeof r.img==='string'&&r.img.startsWith('data:')){const p=parseDataUrl(r.img);if(p){const path=`files/img/${s}-${r.id}.${EXT[p.mime]||'bin'}`;files.push({name:path,data:p.bytes});r.imgFile=path;r.imgMime=p.mime;delete r.img}}
   out[s].push(r)}
  counts[s]=out[s].length}
 const manifest={format:FORMAT,formatVersion:FORMAT_VERSION,schema:VERSION,app,exportedAt:now.toISOString(),counts,files:files.length};
 const readme=`Reiseplaner-Backup\nErstellt: ${now.toISOString()}\n\nmanifest.json  Version und Inhaltsübersicht\ndata.json      alle Datensätze (Reisen, Stationen, Plan, Buchungen, Orte, Aufgaben, Packlisten, Infos, Notizen, Einstellungen)\nfiles/docs     angehängte Dokumente (PDF, Bilder)\nfiles/img      lokal gespeicherte Bilder (Titelbilder, Ortsfotos)\n\nWiederherstellen: in der App unter Einstellungen > Backup > Wiederherstellen.\n`;
 return zip([{name:'manifest.json',data:enc.encode(JSON.stringify(manifest,null,1))},{name:'data.json',data:enc.encode(JSON.stringify(out))},{name:'LIESMICH.txt',data:enc.encode(readme)},...files],{date:now})}

/** ZIP -> {manifest, data}. Dokumente werden wieder zu Blobs, Bilder zu Data-URLs. */
export async function unpackBackup(u8){
 const M=await unzip(u8),mf=M.get('manifest.json'),dj=M.get('data.json');
 if(!mf||!dj)throw new Error('Das ist kein Reiseplaner-Backup (manifest.json oder data.json fehlt).');
 const manifest=JSON.parse(dec.decode(mf)),data=JSON.parse(dec.decode(dj));
 for(const r of data.docs||[])if(r.file){const b=M.get(r.file);if(!b)throw new Error('Anhang fehlt im Backup: '+(r.name||r.file));r.blob=new Blob([b],{type:r.type||'application/octet-stream'});delete r.file}
 for(const s of IMG_STORES)for(const r of data[s]||[])if(r.imgFile){const b=M.get(r.imgFile);if(b)r.img=toDataUrl(r.imgMime||'image/jpeg',b);delete r.imgFile;delete r.imgMime}
 return{manifest,data}}

// ---- Verschlüsselung ----
const kdf=async(pw,salt,iter)=>{const k=await crypto.subtle.importKey('raw',enc.encode(pw),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:iter,hash:'SHA-256'},k,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])};
/** Format: "RPBK" | Version(1) | Iterationen(4, BE) | Salt(16) | IV(12) | Chiffretext+Tag */
export async function encryptBytes(u8,password,{iterations=250000}={}){
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),key=await kdf(password,salt,iterations);
 const ct=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,u8)),h=new Uint8Array(37);
 h.set(MAGIC,0);h[4]=1;new DataView(h.buffer).setUint32(5,iterations);h.set(salt,9);h.set(iv,25);
 const out=new Uint8Array(37+ct.length);out.set(h);out.set(ct,37);return out}
export const isEncrypted=u8=>MAGIC.every((b,i)=>u8[i]===b);
export async function decryptBytes(u8,password){
 if(!isEncrypted(u8)||u8[4]!==1||u8.length<53)throw new Error('Keine gültige verschlüsselte Backup-Datei.');
 const iter=new DataView(u8.buffer,u8.byteOffset).getUint32(5);if(iter<1||iter>5e6)throw new Error('Ungültige Verschlüsselungsparameter.');
 const key=await kdf(password,u8.slice(9,25),iter);
 try{return new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:u8.slice(25,37)},key,u8.subarray(37)))}
 catch{const e=new Error('Falsches Passwort oder beschädigte Datei.');e.code='BAD_PASSWORD';throw e}}

/** Liest eine Backup-Datei (ZIP, verschlüsselt oder altes JSON). Bei Passwortschutz ohne Passwort: Fehler mit code 'PASSWORD'. */
export async function readBackup(u8,password){
 if(isEncrypted(u8)){if(!password){const e=new Error('Passwort erforderlich.');e.code='PASSWORD';throw e}u8=await decryptBytes(u8,password)}
 let manifest,data;
 if(u8[0]===0x50&&u8[1]===0x4B)({manifest,data}=await unpackBackup(u8));
 else{ // Altformat: eine JSON-Datei mit Base64-Dokumenten
  let j;try{j=JSON.parse(dec.decode(u8))}catch{throw new Error('Datei nicht lesbar: weder ZIP noch JSON-Backup.')}
  if(j.app!=='reiseplaner'||!j.data)throw new Error('Das ist kein Reiseplaner-Backup.');
  data=j.data;manifest={format:FORMAT,formatVersion:0,schema:j.schema||2,exportedAt:j.exported,legacy:true};
  for(const r of data.docs||[])if(typeof r.blob==='string'){const p=parseDataUrl(r.blob);r.blob=p?new Blob([p.bytes],{type:p.mime}):null}}
 return{manifest,data}}

/** Prüft ein gelesenes Backup. Liefert {errors, warnings, summary, data} – data ist bereinigt und auf das aktuelle Schema gebracht. */
export function checkBackup({manifest,data}){
 const errors=[],warnings=[];
 if(manifest.format!==FORMAT)errors.push('Unbekanntes Format.');
 if(manifest.formatVersion>FORMAT_VERSION)errors.push('Das Backup stammt von einer neueren App-Version.');
 if(!(manifest.schema>=1))errors.push('Schema-Version fehlt.');
 if(manifest.schema>VERSION)errors.push(`Das Backup nutzt Datenschema ${manifest.schema}, diese App kennt bis ${VERSION}. Bitte die App aktualisieren.`);
 if(!data||typeof data!=='object')errors.push('Keine Daten im Backup.');
 if(errors.length)return{errors,warnings,summary:null,data:null};
 for(const s of STORES)if(data[s]!==undefined&&!Array.isArray(data[s]))errors.push(`Bereich „${s}“ ist beschädigt.`);
 if(errors.length)return{errors,warnings,summary:null,data:null};
 let d=upgradeData(data,manifest.schema);
 const bad=r=>!r||typeof r!=='object'||typeof r.id!=='string'||!r.id;
 for(const s of STORES){const n=d[s].filter(bad).length;if(n){errors.push(`${n} Datensatz/Datensätze in „${s}“ ohne gültige ID.`)}}
 for(const t of d.trips){if(typeof t.name!=='string'||!DATE.test(t.start||'')||!DATE.test(t.end||''))errors.push(`Reise „${t.name||t.id}“ hat kein gültiges Datum.`);else if(t.end<t.start)warnings.push(`Reise „${t.name}“: Ende liegt vor dem Start.`)}
 if(errors.length)return{errors,warnings,summary:null,data:null};
 const ids=new Set(d.trips.map(t=>t.id));let orphans=0;
 for(const s of TRIP_STORES){const keep=d[s].filter(r=>ids.has(r.tripId));orphans+=d[s].length-keep.length;d[s]=keep}
 if(orphans)warnings.push(`${orphans} Datensätze ohne zugehörige Reise werden nicht übernommen.`);
 for(const s of['items','bookings','tasks'])for(const r of d[s]){for(const k of['date','endDate','due']){if(r[k]&&!DATE.test(r[k])){warnings.push(`Ungültiges Datum in „${r.title||r.id}“ wurde entfernt.`);r[k]=''}}}
 const docBytes=d.docs.reduce((s,x)=>s+(x.blob?.size||0),0);
 const summary={schema:manifest.schema,exportedAt:manifest.exportedAt||null,legacy:!!manifest.legacy,docBytes,
  trips:d.trips.map(t=>({id:t.id,name:t.name,start:t.start,end:t.end,counts:Object.fromEntries(TRIP_STORES.map(s=>[s,d[s].filter(r=>r.tripId===t.id).length]))}))};
 return{errors,warnings,summary,data:d}}
