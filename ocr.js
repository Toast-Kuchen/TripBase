// Texterkennung auf dem Gerät: Bild laden, drehen/zuschneiden/geradestellen (Leinwand), aufbereiten (imgprep.js) und mit Tesseract.js lesen.
// Alles läuft lokal (vendor/tesseract/, im Precache); es wird nichts an einen Dienst gesendet. Tesseract bekommt immer ausdrücklich lokale Pfade, sonst lädt es von einem CDN.
import*as P from './imgprep.js';
import{docText}from './invoice.js';

const MAXE=2600,url=f=>new URL('vendor/tesseract/'+f,import.meta.url).href;
const SIMD=Uint8Array.of(0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,10,1,8,0,65,0,253,15,253,98,11);
const simd=()=>{try{return WebAssembly.validate(SIMD)}catch{return false}};
const size=s=>[s.naturalWidth||s.width,s.naturalHeight||s.height];
const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));return c};
const done=new Error('abgebrochen');done.name='AbortError';
let T;

/** Bilddatei laden; die EXIF-Drehung (Foto im Hochformat) wendet der Browser selbst an. */
export async function loadBitmap(file){
 try{return await createImageBitmap(file,{imageOrientation:'from-image'})}catch(e){console.warn('createImageBitmap fehlgeschlagen',e)}
 const u=URL.createObjectURL(file);
 try{const i=new Image();i.src=u;await i.decode();return i}finally{setTimeout(()=>URL.revokeObjectURL(u),30000)}}

/** Quelle (Bild oder Leinwand) um k·90° im Uhrzeigersinn drehen, auf den Bruchteil-Ausschnitt `crop` zuschneiden und ggf. um `skew` Grad gegen den Uhrzeigersinn
 *  geradestellen; die längere Kante ist höchstens `max` Pixel lang. Weißer Hintergrund. */
export function render(src,{k=0,crop=null,skew=0,max=MAXE}={}){
 const[sw,sh]=size(src),q=((k%4)+4)%4,rw=q%2?sh:sw,rh=q%2?sw:sh,r=P.rectPx(crop||{x:0,y:0,w:1,h:1},rw,rh),s=Math.min(1,max/Math.max(r.w,r.h));
 const cw=r.w*s,ch=r.h*s,a=skew*Math.PI/180,ca=Math.abs(Math.cos(a)),sa=Math.abs(Math.sin(a)),c=canvas(cw*ca+ch*sa,cw*sa+ch*ca),x=c.getContext('2d');
 x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);
 x.translate(c.width/2,c.height/2);if(a)x.rotate(-a);x.translate(-cw/2,-ch/2);x.scale(s,s);x.translate(-r.x,-r.y);
 if(q===1)x.translate(rw,0);else if(q===2)x.translate(rw,rh);else if(q===3)x.translate(0,rh);
 if(q)x.rotate(q*Math.PI/2);
 x.imageSmoothingQuality='high';x.drawImage(src,0,0);return c}

const gray=c=>{const x=c.getContext('2d',{willReadFrequently:true}),d=x.getImageData(0,0,c.width,c.height);return P.toGray(d.data,c.width,c.height)};

/** Analyse einer Ansicht: Neigung der Zeilen, Zeilen-/Spaltenverhältnis (Seite liegt quer?), Schrift-Rahmen, Schärfe. Arbeitet auf höchstens 1000 px. */
export function analyze(src,k=0,crop=null){
 const c=render(src,{k,crop,max:1000}),w=c.width,h=c.height,g=gray(c);
 P.flatten(g,w,h);P.stretch(g);const sharp=P.sharpness(g,w,h),m=P.ink(g,w,h);
 return{skew:P.skewAngle(m,w,h),ratio:P.lineRatio(m,w,h),box:P.inkBox(m,w,h),sharp}}

/** Aufbereitetes Bild für die Erkennung: gedreht, zugeschnitten, geradegestellt, Beleuchtung ausgeglichen, Kontrast gestreckt, nachgeschärft; als Graustufen-Leinwand. */
export function prepare(src,{k=0,crop=null,skew=0,max=MAXE}={}){
 const c=render(src,{k,crop,skew,max}),w=c.width,h=c.height;
 let g=gray(c);P.flatten(g,w,h);P.stretch(g);g=P.sharpen(g,w,h,.5);
 const x=c.getContext('2d'),d=x.createImageData(w,h);
 for(let i=0,j=0;i<g.length;i++,j+=4){d.data[j]=d.data[j+1]=d.data[j+2]=g[i];d.data[j+3]=255}
 x.putImageData(d,0,0);return c}

const blob=c=>new Promise((res,rej)=>c.toBlob(b=>b?res(b):rej(new Error('Bild konnte nicht umgewandelt werden')),'image/png'));

/** Tesseract-Worker (deutsch, nur LSTM) mit ausschließlich lokalen Pfaden starten. `log` bekommt Fortschritt 0–1 der Erkennung. */
async function start(log){
 T??=(await import('./vendor/tesseract/tesseract.esm.min.js')).default;
 return T.createWorker('deu',1,{workerPath:url('worker.min.js'),corePath:url(simd()?'tesseract-core-simd-lstm.js':'tesseract-core-lstm.js'),langPath:url('').replace(/\/$/,''),
  workerBlobURL:false,cacheMethod:'none',logger:m=>{if(m.status==='recognizing text')log?.(m.progress)}})}

/** Ein Tesseract-Lauf: gibt Text, mittlere Sicherheit und die Zahl sicher erkannter Wörter zurück. */
async function run(w,c){
 const r=(await w.recognize(await blob(c),{},{text:true,blocks:true})).data,words=(r.blocks||[]).flatMap(b=>b.paragraphs.flatMap(p=>p.lines.flatMap(l=>l.words)));
 // Wortkästen als Textteile (y nach oben wie im PDF): daraus entstehen Zeilen mit Spalten und die Spaltenblöcke
 const parts=words.filter(x=>x.confidence>=0&&x.bbox&&String(x.text).trim()).map(x=>({str:x.text,x:x.bbox.x0,y:-(x.bbox.y0+x.bbox.y1)/2,w:x.bbox.x1-x.bbox.x0,h:x.bbox.y1-x.bbox.y0,c:Math.round(x.confidence)}));
 return{text:r.text||'',parts,conf:r.confidence||0,good:words.filter(x=>x.confidence>=75&&/\p{L}{2,}|\d{2,}/u.test(x.text)).length}}

/** Bild lesen: Ausrichtung prüfen (quer/auf dem Kopf), aufbereiten, Text erkennen.
 *  src: Bild/Leinwand; opt: {k: Drehung in 90°-Schritten, crop: Ausschnitt in Bruchteilen, onProgress(Text, 0–1), signal: AbortSignal}.
 *  Liefert {text, conf, k, skew, sharp, retried}. Der Worker wird immer wieder beendet (spart Speicher auf dem iPhone). */
export async function readImage(src,{k=0,crop=null,onProgress,signal}={}){
 const chk=()=>{if(signal?.aborted)throw done};
 let w;
 try{
  onProgress?.('Bild wird aufbereitet …',0);
  const a=analyze(src,k,crop);chk();
  let kk=k;
  w=await start(f=>onProgress?.('Text wird erkannt …',f));chk();
  // quer liegende Seite: beide Drehrichtungen kurz anlesen (kleine Fassung) und die bessere nehmen
  if(a.ratio<.8){
   onProgress?.('Ausrichtung wird geprüft …',0);
   const t=[];for(const d of[1,3]){t.push([d,await run(w,prepare(src,{k:k+d,crop,max:1100}))]);chk()}
   t.sort((x,y)=>y[1].good-x[1].good);if(t[0][1].good>=3)kk=k+t[0][0];
  }
  const a2=kk===k?a:analyze(src,kk,crop),sk=Math.abs(a2.skew)>=.4?a2.skew:0;chk();
  onProgress?.('Text wird erkannt …',0);
  let r=await run(w,prepare(src,{k:kk,crop,skew:sk}));chk();
  let retried=false;
  // kaum Text: vielleicht steht die Seite auf dem Kopf
  if(r.good<8){
   const r2=await run(w,prepare(src,{k:kk+2,crop,skew:0,max:1600}));chk();
   if(r2.good>r.good+3){kk+=2;retried=true;r=await run(w,prepare(src,{k:kk,crop,skew:sk}));chk()}}
  return{text:r.parts.length>=3?docText([r.parts]):r.text,parts:r.parts,conf:r.conf,good:r.good,k:((kk%4)+4)%4,skew:sk,sharp:a.sharp,retried}
 }finally{try{await w?.terminate()}catch{}}}

export{done as ABORT};
