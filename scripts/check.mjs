// Statische Prüfung: Syntax aller JS-Dateien, auflösbare Imports, Precache-Vollständigkeit, Versionsabgleich, einfacher Secret-Scan.
import{readFileSync,readdirSync,existsSync,statSync}from'node:fs';
import{join,dirname,relative}from'node:path';
import{fileURLToPath}from'node:url';
import{spawnSync}from'node:child_process';
import{precacheList}from'./sw-stamp.mjs';

const root=join(dirname(fileURLToPath(import.meta.url)),'..'),errs=[],rd=f=>readFileSync(join(root,f),'utf8');
const walk=(d,out=[])=>{for(const e of readdirSync(join(root,d),{withFileTypes:true})){if(['node_modules','dist','vendor','.git'].includes(e.name))continue;const p=d?d+'/'+e.name:e.name;e.isDirectory()?walk(p,out):out.push(p)}return out};
const files=walk('');
const js=files.filter(f=>/\.(m?js)$/.test(f));

// 1. Syntax
for(const f of js){const r=spawnSync(process.execPath,['--check',join(root,f)],{encoding:'utf8'});if(r.status)errs.push(`Syntaxfehler in ${f}:\n${r.stderr}`)}

// 2. Imports der App auflösen und mit der Precache-Liste vergleichen
const seen=new Set();
(function visit(f){if(seen.has(f))return;seen.add(f);
 if(!existsSync(join(root,f))){errs.push(`Import nicht auflösbar: ${f}`);return}
 for(const m of rd(f).matchAll(/(?:import|export)\s*(?:[^'"]*?from\s*)?['"](\.\/[^'"]+)['"]/g))visit(join(dirname(f),m[1]).replace(/\\/g,'/'))})('app.js');
const A=precacheList(rd('sw.js'));
for(const f of seen)if(!A.includes(f))errs.push(`Modul ${f} fehlt in der Precache-Liste von sw.js (App würde offline nicht starten).`);
for(const f of A)if(f!=='./'&&!existsSync(join(root,f)))errs.push(`Precache-Datei fehlt: ${f}${f.startsWith('vendor/')?' (npm run vendor ausführen)':''}`);
// index.html muss alle lokal eingebundenen Dateien kennen
for(const m of rd('index.html').matchAll(/(?:src|href)="([^"#]+)"/g))if(!/^(https?:|data:)/.test(m[1])&&!A.includes(m[1])&&!A.includes(m[1].replace(/^\.\//,'')))errs.push(`index.html verweist auf ${m[1]}, das nicht im Precache steht.`);

// 3. Manifest-Icons und Versionen
const mf=JSON.parse(rd('manifest.webmanifest'));for(const i of mf.icons)if(!existsSync(join(root,i.src)))errs.push(`Manifest-Icon fehlt: ${i.src}`);
const pv=JSON.parse(rd('package.json')).version,av=/APP_VERSION='([^']+)'/.exec(rd('settings.js'))?.[1];
if(pv!==av)errs.push(`Version in package.json (${pv}) und settings.js (${av}) stimmen nicht überein.`);

// 4. Secret-Scan über alle Textdateien (ohne node_modules/vendor/dist)
const SECRET=[[/AIza[0-9A-Za-z_-]{30,}/,'Google-API-Schlüssel'],[/sk-[A-Za-z0-9]{24,}/,'API-Schlüssel (sk-…)'],[/-----BEGIN [A-Z ]*PRIVATE KEY-----/,'privater Schlüssel']];
for(const f of files.filter(f=>!/\.(png|jpg|zip|lock)$/.test(f)&&!f.endsWith('package-lock.json')&&statSync(join(root,f)).size<2e6)){const t=rd(f);for(const[re,n]of SECRET)if(re.test(t))errs.push(`${n} in ${f} gefunden.`)}
if(existsSync(join(root,'.env')))errs.push('.env liegt im Projekt (darf nicht ausgeliefert werden).');

if(errs.length){console.error('Prüfung fehlgeschlagen:\n- '+errs.join('\n- '));process.exit(1)}
console.log(`Prüfung ok: ${js.length} JS-Dateien, ${seen.size} App-Module, ${A.length} Precache-Einträge.`);
