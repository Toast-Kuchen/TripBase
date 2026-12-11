// Produktions-Build: kopiert genau die ausgelieferten Dateien nach dist/ und setzt die Cache-Version im Service Worker.
// Ergebnis ist deterministisch (gleiche Quellen ergeben gleiche Dateien). dist/ kann auf jedes statische HTTPS-Hosting.
import{cpSync,mkdirSync,rmSync,existsSync,readFileSync,writeFileSync,readdirSync,statSync}from'node:fs';
import{join,dirname}from'node:path';
import{fileURLToPath}from'node:url';
import{spawnSync}from'node:child_process';
import{precacheList,stampSw}from'./sw-stamp.mjs';

const root=join(dirname(fileURLToPath(import.meta.url)),'..'),dist=join(root,'dist'),run=s=>{const r=spawnSync(process.execPath,[join(root,'scripts',s)],{stdio:'inherit'});if(r.status)process.exit(r.status)};
if(!existsSync(join(root,'vendor/leaflet/leaflet.js'))||!existsSync(join(root,'vendor/pdfjs/pdf.min.mjs'))||!existsSync(join(root,'vendor/tesseract/worker.min.js')))run('vendor.mjs');
run('check.mjs');
const swSrc=readFileSync(join(root,'sw.js'),'utf8'),A=precacheList(swSrc).filter(f=>f!=='./');
rmSync(dist,{recursive:true,force:true});mkdirSync(dist,{recursive:true});
for(const f of A){const to=join(dist,f);mkdirSync(dirname(to),{recursive:true});cpSync(join(root,f),to)}
cpSync(join(root,'vendor/leaflet/LICENSE'),join(dist,'vendor/leaflet/LICENSE'));cpSync(join(root,'vendor/pdfjs/LICENSE'),join(dist,'vendor/pdfjs/LICENSE'));
for(const f of readdirSync(join(root,'vendor/tesseract')).filter(f=>/^(LICENSE|HINWEIS)/.test(f)))cpSync(join(root,'vendor/tesseract',f),join(dist,'vendor/tesseract',f));
const sw=stampSw(root,swSrc);writeFileSync(join(dist,'sw.js'),sw);
// Gegenprobe: alles, was der Service Worker vorlädt, liegt in dist/
const miss=precacheList(sw).filter(f=>f!=='./'&&!existsSync(join(dist,f)));
if(miss.length){console.error('Build unvollständig, fehlt:',miss.join(', '));process.exit(1)}
const size=d=>readdirSync(d,{withFileTypes:true}).reduce((s,e)=>s+(e.isDirectory()?size(join(d,e.name)):statSync(join(d,e.name)).size),0);
console.log(`Build ok: dist/ (${A.length+2} Dateien, ${(size(dist)/1024).toFixed(0)} KB), Cache-Version ${/const V='([^']+)'/.exec(sw)[1]}`);
