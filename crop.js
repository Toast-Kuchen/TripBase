// Blatt zum Drehen und Zuschneiden eines Fotos oder Scans vor dem Lesen. Der Rahmen wird mit dem Finger gezogen (Zeigerereignisse); Rechenlogik in imgprep.js.
import{$,esc,ic}from './ui.js';
import*as P from './imgprep.js';
import{render,analyze}from './ocr.js';

const FULL={x:0,y:0,w:1,h:1},HANDLES=['nw','n','ne','e','se','s','sw','w'];

/** Zeigt das Bild mit Rahmen. Liefert {k, crop} (k = Drehung in 90°-Schritten im Uhrzeigersinn, crop = Ausschnitt in Bruchteilen des gedrehten Bildes oder null für das ganze Bild) oder null bei Abbruch. */
export function cropSheet(src,title='Dokument zuschneiden'){return new Promise(res=>{
 const d=$('#dlg2');let k=0,r={...FULL},out=null,drag=null;
 d.innerHTML=`<h2>${esc(title)}</h2><div class="crw" id="crw"><div class="crb" id="crb" data-h="move">${HANDLES.map(h=>`<i data-h="${h}"></i>`).join('')}</div></div>
  <p class="mut crh">Ziehe den Rahmen auf das Dokument. Was außerhalb liegt, wird nicht gelesen.</p>
  <div class="acts"><button data-c="rl">${ic('rotl',22)}Links drehen</button><button data-c="rr">${ic('rotr',22)}Rechts drehen</button><button data-c="au">${ic('wand',22)}Automatisch</button><button data-c="all">${ic('full',22)}Ganzes Bild</button></div>
  <div class="row crf"><button data-c="no">Abbrechen</button><button class="pri" data-c="ok">${ic('scan',18)} Lesen</button></div>`;
 const w=$('#crw'),b=$('#crb');
 const paint=()=>{const c=render(src,{k,max:1100});c.id='crc';c.setAttribute('aria-label','Vorschau des Dokuments');w.querySelector('canvas')?.remove();w.prepend(c);box()};
 const box=()=>{const s=b.style;s.left=r.x*100+'%';s.top=r.y*100+'%';s.width=r.w*100+'%';s.height=r.h*100+'%'};
 const rot=n=>{k=(k+n+4)%4;r=P.turnRect(r,n<0?3:1);paint()};
 w.onpointerdown=e=>{const h=e.target.closest('[data-h]');if(!h)return;e.preventDefault();w.setPointerCapture(e.pointerId);drag={m:h.dataset.h,x:e.clientX,y:e.clientY,r:{...r}}};
 w.onpointermove=e=>{if(!drag)return;const q=w.getBoundingClientRect();r=P.dragRect(drag.r,drag.m,(e.clientX-drag.x)/q.width,(e.clientY-drag.y)/q.height);box()};
 w.onpointerup=w.onpointercancel=()=>{drag=null};
 d.onclick=e=>{const c=e.target.closest('[data-c]')?.dataset.c;if(!c)return;
  if(c==='rl')rot(-1);else if(c==='rr')rot(1);else if(c==='all'){r={...FULL};box()}
  else if(c==='au'){const a=analyze(src,k);r=a.box||{...FULL};box()}
  else if(c==='ok'){out={k,crop:r.w>.97&&r.h>.97?null:r};d.close()}
  else d.close()};
 d.onclose=()=>{d.onclose=null;d.onclick=null;w.onpointerdown=w.onpointermove=w.onpointerup=w.onpointercancel=null;d.innerHTML='';res(out)};
 d.showModal();paint()})}
