// Minimaler ZIP-Schreiber und -Leser ohne Abhängigkeiten (Methode 0 "stored" und 8 "deflate").
// Grenzen: kein ZIP64 (Dateien und Archiv unter 4 GB), keine Verschlüsselung im ZIP selbst (siehe backup.js).
const T=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
export function crc32(u8){let c=0xFFFFFFFF;for(let i=0;i<u8.length;i++)c=T[(c^u8[i])&0xFF]^(c>>>8);return(c^0xFFFFFFFF)>>>0}
const enc=new TextEncoder(),dec=new TextDecoder('utf-8');
const hasCS=typeof CompressionStream!=='undefined'&&typeof DecompressionStream!=='undefined';
const run=async(u8,stream)=>new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(stream)).arrayBuffer());
const dosTime=d=>(d.getHours()<<11)|(d.getMinutes()<<5)|(d.getSeconds()>>1);
const dosDate=d=>((Math.max(1980,d.getFullYear())-1980)<<9)|((d.getMonth()+1)<<5)|d.getDate();
const TEXTY=/\.(json|txt|csv|svg|md)$/i;

/** files: [{name, data: Uint8Array}] -> Uint8Array (ZIP). Textdateien werden komprimiert, Medien (JPEG/PDF) nur gespeichert. */
export async function zip(files,{date=new Date(),compress=true}={}){
 const chunks=[],central=[];let off=0;
 for(const f of files){
  const name=enc.encode(f.name),raw=f.data,crc=crc32(raw);let data=raw,method=0;
  if(compress&&hasCS&&raw.length>200&&TEXTY.test(f.name)){const d=await run(raw,new CompressionStream('deflate-raw'));if(d.length<raw.length){data=d;method=8}}
  const h=new DataView(new ArrayBuffer(30));
  h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x0800,true);h.setUint16(8,method,true);h.setUint16(10,dosTime(date),true);h.setUint16(12,dosDate(date),true);
  h.setUint32(14,crc,true);h.setUint32(18,data.length,true);h.setUint32(22,raw.length,true);h.setUint16(26,name.length,true);h.setUint16(28,0,true);
  chunks.push(new Uint8Array(h.buffer),name,data);
  const c=new DataView(new ArrayBuffer(46));
  c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x0800,true);c.setUint16(10,method,true);c.setUint16(12,dosTime(date),true);c.setUint16(14,dosDate(date),true);
  c.setUint32(16,crc,true);c.setUint32(20,data.length,true);c.setUint32(24,raw.length,true);c.setUint16(28,name.length,true);c.setUint32(42,off,true);
  central.push(new Uint8Array(c.buffer),name);
  off+=30+name.length+data.length}
 const cdSize=central.reduce((s,x)=>s+x.length,0),e=new DataView(new ArrayBuffer(22));
 e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,cdSize,true);e.setUint32(16,off,true);
 const all=[...chunks,...central,new Uint8Array(e.buffer)],out=new Uint8Array(all.reduce((s,x)=>s+x.length,0));let p=0;for(const x of all){out.set(x,p);p+=x.length}
 return out}

/** u8 -> Map<Dateiname, Uint8Array>. Prüft CRC32; wirft bei beschädigten oder nicht unterstützten Archiven. */
export async function unzip(u8,{maxBytes=1.5e9}={}){
 const v=new DataView(u8.buffer,u8.byteOffset,u8.byteLength);let eo=-1;
 for(let i=u8.length-22;i>=Math.max(0,u8.length-22-65535);i--)if(v.getUint32(i,true)===0x06054b50){eo=i;break}
 if(eo<0)throw new Error('Keine gültige ZIP-Datei.');
 const n=v.getUint16(eo+10,true),cdOff=v.getUint32(eo+16,true),out=new Map();let p=cdOff,total=0;
 for(let k=0;k<n;k++){
  if(p+46>u8.length||v.getUint32(p,true)!==0x02014b50)throw new Error('ZIP-Verzeichnis beschädigt.');
  const flags=v.getUint16(p+8,true),method=v.getUint16(p+10,true),crc=v.getUint32(p+16,true),cs=v.getUint32(p+20,true),us=v.getUint32(p+24,true),nl=v.getUint16(p+28,true),xl=v.getUint16(p+30,true),cl=v.getUint16(p+32,true),lo=v.getUint32(p+42,true);
  if(flags&1)throw new Error('Verschlüsselte ZIP-Einträge werden nicht unterstützt.');
  if(cs===0xFFFFFFFF||us===0xFFFFFFFF||lo===0xFFFFFFFF)throw new Error('ZIP64 wird nicht unterstützt.');
  const name=dec.decode(u8.subarray(p+46,p+46+nl));p+=46+nl+xl+cl;
  total+=us;if(total>maxBytes)throw new Error('Archiv zu groß.');
  if(v.getUint32(lo,true)!==0x04034b50)throw new Error('ZIP-Eintrag beschädigt: '+name);
  const ds=lo+30+v.getUint16(lo+26,true)+v.getUint16(lo+28,true);
  if(ds+cs>u8.length)throw new Error('ZIP-Eintrag abgeschnitten: '+name);
  let data=u8.subarray(ds,ds+cs);
  if(method===8){if(!hasCS)throw new Error('Dieser Browser kann komprimierte ZIP-Einträge nicht lesen.');data=await run(data,new DecompressionStream('deflate-raw'))}
  else if(method!==0)throw new Error('Nicht unterstützte ZIP-Methode '+method+'.');
  if(data.length!==us||crc32(data)!==crc)throw new Error('Prüfsumme falsch (Datei beschädigt): '+name);
  if(!name.endsWith('/'))out.set(name,data)}
 return out}
