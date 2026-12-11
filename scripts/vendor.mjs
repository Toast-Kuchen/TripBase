// Kopiert Leaflet und pdf.js aus node_modules nach vendor/, damit die App ohne CDN und offline läuft.
import{cpSync,mkdirSync,rmSync,existsSync,readFileSync}from'node:fs';
import{join,dirname}from'node:path';
import{fileURLToPath}from'node:url';
const root=join(dirname(fileURLToPath(import.meta.url)),'..'),src=join(root,'node_modules/leaflet'),dst=join(root,'vendor/leaflet');
if(!existsSync(join(src,'dist/leaflet.js'))){console.error('Leaflet fehlt. Bitte zuerst „npm ci“ ausführen.');process.exit(1)}
rmSync(dst,{recursive:true,force:true});mkdirSync(dst,{recursive:true});
for(const f of['leaflet.css','leaflet.js'])cpSync(join(src,'dist',f),join(dst,f));
cpSync(join(src,'dist/images'),join(dst,'images'),{recursive:true});
cpSync(join(src,'LICENSE'),join(dst,'LICENSE'));
console.log('Leaflet',JSON.parse(readFileSync(join(src,'package.json'),'utf8')).version,'→ vendor/leaflet');

// pdf.js (Legacy-Build für ältere Safari-Versionen): nur Hauptbibliothek und Worker, wird beim Einlesen von Rechnungen nachgeladen.
const psrc=join(root,'node_modules/pdfjs-dist'),pdst=join(root,'vendor/pdfjs');
if(!existsSync(join(psrc,'legacy/build/pdf.min.mjs'))){console.error('pdf.js fehlt. Bitte zuerst „npm ci“ ausführen.');process.exit(1)}
rmSync(pdst,{recursive:true,force:true});mkdirSync(pdst,{recursive:true});
for(const f of['pdf.min.mjs','pdf.worker.min.mjs'])cpSync(join(psrc,'legacy/build',f),join(pdst,f));
cpSync(join(psrc,'LICENSE'),join(pdst,'LICENSE'));
console.log('pdf.js',JSON.parse(readFileSync(join(psrc,'package.json'),'utf8')).version,'→ vendor/pdfjs');
