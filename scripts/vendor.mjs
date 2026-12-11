// Kopiert Leaflet und pdf.js aus node_modules nach vendor/, damit die App ohne CDN und offline läuft.
import{cpSync,mkdirSync,rmSync,existsSync,readFileSync,writeFileSync}from'node:fs';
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

// Tesseract.js (Texterkennung auf dem Gerät): Bibliothek, Worker, Kern (mit und ohne SIMD, nur LSTM) und deutsche Sprachdaten.
// Alles liegt im selben Ordner, weil der Kern seine .wasm-Datei relativ zum Worker sucht. Nichts wird von einem CDN geladen.
const tsrc=join(root,'node_modules/tesseract.js'),csrc=join(root,'node_modules/tesseract.js-core'),dsrc=join(root,'node_modules/@tesseract.js-data/deu'),tdst=join(root,'vendor/tesseract');
const tfiles=[[tsrc,'dist/tesseract.esm.min.js'],[tsrc,'dist/worker.min.js'],...['tesseract-core-simd-lstm.js','tesseract-core-simd-lstm.wasm','tesseract-core-lstm.js','tesseract-core-lstm.wasm'].map(f=>[csrc,f]),[dsrc,'4.0.0_best_int/deu.traineddata.gz']];
if(tfiles.some(([d,f])=>!existsSync(join(d,f)))){console.error('Tesseract.js fehlt. Bitte zuerst „npm ci“ ausführen.');process.exit(1)}
rmSync(tdst,{recursive:true,force:true});mkdirSync(tdst,{recursive:true});
for(const[d,f]of tfiles)cpSync(join(d,f),join(tdst,f.split('/').pop()));
cpSync(join(tsrc,'LICENSE.md'),join(tdst,'LICENSE-tesseract.js.md'));cpSync(join(csrc,'LICENSE'),join(tdst,'LICENSE-tesseract.js-core'));
writeFileSync(join(tdst,'HINWEIS-deu-daten.txt'),'Deutsche Sprachdaten (deu.traineddata.gz, „tessdata_best“ der Tesseract-Projekte, Apache-2.0) aus dem npm-Paket @tesseract.js-data/deu 1.0.0 (MIT). Unverändert übernommen.\n');
console.log('Tesseract.js',JSON.parse(readFileSync(join(tsrc,'package.json'),'utf8')).version,'+ Kern',JSON.parse(readFileSync(join(csrc,'package.json'),'utf8')).version,'→ vendor/tesseract');
