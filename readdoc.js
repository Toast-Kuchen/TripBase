// Dokument lesen (PDF, Foto oder Scan) → Text. PDFs mit Text werden direkt gelesen (pdf.js), Fotos, Scans und PDFs ohne Text laufen durch die Texterkennung (ocr.js).
// Alles auf dem Gerät; nichts wird an einen Dienst gesendet.
import{$,esc}from './ui.js';
import{layoutText}from './invoice.js';
import{loadBitmap,readImage,ABORT}from './ocr.js';
import{cropSheet}from './crop.js';

let pdfjs;
/** PDF mit pdf.js öffnen (Bibliothek erst beim ersten Einlesen laden, liegt lokal in vendor/pdfjs), `fn(doc)` ausführen und aufräumen. */
async function withPdf(file,fn){
 pdfjs??=await import('./vendor/pdfjs/pdf.min.mjs');
 pdfjs.GlobalWorkerOptions.workerSrc=new URL('vendor/pdfjs/pdf.worker.min.mjs',import.meta.url).href;
 const task=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,useSystemFonts:false});
 try{return await fn(await task.promise)}finally{await task.destroy()}}

/** Text eines PDFs (erste Seiten) als Zeilen; leer bei reinen Bild-PDFs (Scans). */
export const pdfText=(file,maxPages=6)=>withPdf(file,async doc=>{
 const pages=[];
 for(let n=1;n<=Math.min(doc.numPages,maxPages);n++){
  const tc=await(await doc.getPage(n)).getTextContent();
  pages.push(tc.items.filter(i=>typeof i.str==='string').map(i=>({str:i.str,x:i.transform[4],y:i.transform[5],w:i.width,h:i.height||Math.hypot(i.transform[2],i.transform[3])})))}
 return layoutText(pages)});

/** Seiten eines Bild-PDFs (Scan) mit pdf.js als Leinwand zeichnen und je Seite die Texterkennung laufen lassen. */
const pdfOcr=(file,job,maxPages=4)=>withPdf(file,async doc=>{
 const n=Math.min(doc.numPages,maxPages),out=[];
 for(let p=1;p<=n;p++){
  const pg=await doc.getPage(p),v0=pg.getViewport({scale:1}),v=pg.getViewport({scale:Math.min(3,2400/Math.max(v0.width,v0.height))}),c=document.createElement('canvas');
  c.width=Math.ceil(v.width);c.height=Math.ceil(v.height);
  await pg.render({canvasContext:c.getContext('2d'),canvas:c,viewport:v}).promise;
  const r=await readImage(c,{signal:job.signal,onProgress:(t,f)=>job.set(n>1?`${t} (Seite ${p} von ${n})`:t,(p-1+f)/n)});
  out.push(r.text);c.width=c.height=0}
 return out.join('\n\n')});

/** Fortschrittsfenster (#dlg2) mit Abbrechen. Liefert {signal, set(Text, Anteil 0–1), close()}. */
export function busy(title){
 const d=$('#dlg2'),ac=new AbortController();
 d.innerHTML=`<h2>${esc(title)}</h2><p class="mut" id="bz" role="status">Bitte warten …</p><progress id="bp" max="1" value="0" aria-label="Fortschritt"></progress><div class="row crf"><button data-c="no">Abbrechen</button></div>`;
 d.onclick=e=>{if(e.target.closest('[data-c]'))ac.abort()};d.oncancel=()=>ac.abort();d.onclose=null;
 d.showModal();
 return{signal:ac.signal,set:(t,f)=>{const a=$('#bz'),b=$('#bp');if(a&&t)a.textContent=t;if(b&&f!=null)b.value=f},
  close:()=>{d.onclick=null;d.oncancel=null;if(d.open)d.close();d.innerHTML=''}}}

const isPdf=f=>/pdf/i.test(f.type||'')||/\.pdf$/i.test(f.name||'');

/** Datei lesen: {text, how: 'pdf' | 'ocr', conf, notes[]} oder null bei Abbruch. Bei Fotos zuerst das Blatt zum Zuschneiden und Drehen.
 *  Muss nach der Dateiauswahl aufgerufen werden; die Auswahl selbst muss synchron aus einem Tippen starten (Safari). */
export async function readDoc(file){
 const notes=[];
 if(isPdf(file)){
  const job=busy('Dokument wird gelesen …');
  try{
   let text='';
   try{text=await pdfText(file)}catch(e){console.warn('PDF lesen fehlgeschlagen',e);notes.push('Das PDF konnte nicht gelesen werden.')}
   if(text.trim().length>=20)return{text,how:'pdf',conf:100,notes};
   if(!notes.length)job.set('Scan erkannt – Text wird erkannt …',0);
   try{text=await pdfOcr(file,job);return{text,how:'ocr',conf:null,notes:text.trim().length<20?[...notes,'Es konnte kaum Text erkannt werden.']:notes}}
   catch(e){if(e===ABORT||e?.name==='AbortError')return null;console.warn('Texterkennung für PDF fehlgeschlagen',e);return{text:'',how:'',conf:0,notes:[...notes,'Die Texterkennung hat nicht funktioniert.']}}
  }finally{job.close()}}
 let bmp;
 try{bmp=await loadBitmap(file)}catch(e){console.warn('Bild laden fehlgeschlagen',e);return{text:'',how:'',conf:0,notes:['Das Bild konnte nicht geöffnet werden.']}}
 try{
  const s=await cropSheet(bmp);if(!s)return null;
  const job=busy('Foto wird gelesen …');
  try{
   const r=await readImage(bmp,{...s,signal:job.signal,onProgress:(t,f)=>job.set(t,f)});
   if(r.text.trim().length<20)notes.push('Es konnte kaum Text erkannt werden. Ein schärferes, gerades Foto bei gutem Licht hilft.');
   else if(r.sharp<25)notes.push('Das Foto wirkt unscharf – bitte die erkannten Angaben besonders genau prüfen.');
   else if(r.conf<60)notes.push('Die Schrift war schwer zu lesen – bitte die erkannten Angaben besonders genau prüfen.');
   return{text:r.text,how:'ocr',conf:r.conf,notes}
  }catch(e){if(e===ABORT||e?.name==='AbortError')return null;console.warn('Texterkennung fehlgeschlagen',e);return{text:'',how:'',conf:0,notes:['Die Texterkennung hat nicht funktioniert.']}}
  finally{job.close()}
 }finally{bmp.close?.()}}
