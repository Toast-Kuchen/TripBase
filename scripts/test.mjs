// Startet die Node-Tests einer Gruppe (unit | e2e) mit expliziter Dateiliste (läuft auf Node 20 und 22).
import{readdirSync}from'node:fs';
import{spawnSync}from'node:child_process';
const grp=process.argv[2]||'unit',dir=new URL(`../tests/${grp}/`,import.meta.url).pathname;
const files=readdirSync(dir).filter(f=>f.endsWith('.test.mjs')).sort().map(f=>dir+f);
if(!files.length){console.error('Keine Tests in tests/'+grp);process.exit(1)}
const r=spawnSync(process.execPath,['--test',...(grp==='e2e'?['--test-timeout=300000']:[]),...files],{stdio:'inherit'});
process.exit(r.status??1);
