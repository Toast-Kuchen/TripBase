// Einfacher statischer Entwicklungsserver (ohne Abhängigkeiten). Start: npm start  [-- --port 8080 --host 127.0.0.1]
import{createServer}from'node:http';
import{readFile,stat}from'node:fs/promises';
import{join,dirname,extname,normalize,sep}from'node:path';
import{fileURLToPath}from'node:url';
import{stampSw}from'./sw-stamp.mjs';

const root=join(dirname(fileURLToPath(import.meta.url)),'..');
const arg=(n,d)=>{const i=process.argv.indexOf('--'+n);return i>0?process.argv[i+1]:d};
const port=+(arg('port',process.env.PORT||8080)),host=arg('host',process.env.HOST||'127.0.0.1');
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml','.ico':'image/x-icon','.wasm':'application/wasm'};
// Nur diese Wurzel-Dateien und Ordner werden ausgeliefert (keine package.json, node_modules, tests …)
const OK=/^\/(?:$|index\.html$|manifest\.webmanifest$|sw\.js$|style\.css$|[\w-]+\.js$|icon-\d+\.png$|vendor\/.+)/;

export function start(p=port,h=host){
 const srv=createServer(async(req,res)=>{
  try{
   let path=decodeURIComponent(new URL(req.url,'http://x').pathname);if(path.endsWith('/'))path+='index.html';
   const full=normalize(join(root,path));
   if(!full.startsWith(root+sep)||!OK.test(path)||/(^|\/)\.\./.test(path)){res.writeHead(404);return res.end('Nicht gefunden')}
   await stat(full);let body=await readFile(full);
   if(path==='/sw.js')body=stampSw(root,body.toString('utf8')); // Cache-Version folgt dem Dateiinhalt, damit Änderungen sofort greifen
   res.writeHead(200,{'Content-Type':MIME[extname(full)]||'application/octet-stream','Cache-Control':'no-store'});res.end(body);
  }catch{res.writeHead(404);res.end('Nicht gefunden')}});
 return new Promise(r=>srv.listen(p,h,()=>r(srv)));
}
if(import.meta.url===`file://${process.argv[1]}`)start().then(s=>{const a=s.address();console.log(`Reiseplaner läuft auf http://${a.address}:${a.port}/  (Strg+C beendet)`)});
