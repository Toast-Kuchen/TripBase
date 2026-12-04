// Gemeinsame Hilfen für Dev-Server und Build: Precache-Liste aus sw.js lesen und die Cache-Version aus dem Inhalt ableiten.
import{createHash}from'node:crypto';
import{readFileSync}from'node:fs';
import{join}from'node:path';

/** Liest die Precache-Liste `const A=[...]` aus dem Quelltext von sw.js. */
export function precacheList(sw){
 const m=/const A=\[([^\]]*)\]/.exec(sw);
 if(!m)throw new Error('sw.js: Precache-Liste „const A=[…]“ nicht gefunden.');
 return[...m[1].matchAll(/'([^']+)'/g)].map(x=>x[1]);
}
/** Version = Hash über alle Precache-Dateien (und sw.js selbst, ohne die Versionszeile). Gleicher Inhalt ergibt gleiche Version. */
export function versionOf(root,sw){
 const h=createHash('sha256');
 for(const f of precacheList(sw).filter(f=>f!=='./').sort()){h.update(f+'\0');h.update(readFileSync(join(root,f)));h.update('\0')}
 h.update(sw.replace(/const V='[^']*'/,''));
 return'reiseplaner-'+h.digest('hex').slice(0,12);
}
/** sw.js mit eingesetzter Version. */
export const stampSw=(root,sw)=>sw.replace(/const V='[^']*'/,`const V='${versionOf(root,sw)}'`);
