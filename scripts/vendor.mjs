// Kopiert Leaflet aus node_modules nach vendor/leaflet, damit die App ohne CDN und offline läuft.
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
