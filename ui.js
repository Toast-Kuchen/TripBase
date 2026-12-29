// Gemeinsame Oberflächen-Helfer: Zustand, Formatierung, Dialoge, Formulare.
import*as D from './db.js';
import*as L from './lib.js';
import{searchPlace}from './places.js';
import{ic}from './icons.js';
export{ic}from './icons.js';

export const $=s=>document.querySelector(s);
export const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

// Nur http(s)-Adressen werden als Link ausgegeben (schützt vor javascript:-Adressen in importierten Daten).
export const httpUrl=u=>typeof u==='string'&&/^https?:\/\//i.test(u);
// fetch mit Zeitlimit (Standard 12 s), damit eine hängende Mobilverbindung die Oberfläche nicht dauerhaft blockiert.
export const tfetch=(u,o={},ms=12000)=>{const c=new AbortController(),t=setTimeout(()=>c.abort(),ms);return fetch(u,{...o,signal:c.signal}).finally(()=>clearTimeout(t))};
/** Kartenhintergrund für alle Karten: OpenStreetMap Deutschland. Beschriftung deutsch bzw. in lateinischer Umschrift neben der Landesschrift
 *  (tile.openstreetmap.org zeigt nur die Schrift vor Ort, in Thailand also nur Thai). Nur hier ändern; neue Hosts in tests/e2e/support.mjs und README nachziehen. */
export const tiles=(Lf,m)=>Lf.tileLayer('https://tile.openstreetmap.de/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap-Mitwirkende'}).addTo(m);
export const fd=d=>d?new Date(d+'T12:00').toLocaleDateString('de-DE',{day:'numeric',month:'short',year:'numeric'}):'ohne Datum';
export const fdw=d=>d?new Date(d+'T12:00').toLocaleDateString('de-DE',{weekday:'short',day:'numeric',month:'long'}):'💡 Ideen (ohne Datum)';
export const rows=(s,id)=>D.byTrip(s,id);
/** Gemeinsamer Laufzeitzustand: aktuelle Reise und gecachte Einstellungen. */
export const S={trip:null,eur:true,proxy:'',googleMap:false,rates:null};
export async function loadSettings(){
 const g=async k=>(await D.get('settings',k))?.v;
 S.eur=(await g('eur'))!==false;S.proxy=(await g('proxy'))||'';S.googleMap=!!(await g('googleMap'));S.rates=(await g('rates'))||null}
export const setSetting=async(k,v)=>{await D.put('settings',{id:k,v})};
/** Neu zeichnen (Router hört auf hashchange). */
export const route=()=>window.dispatchEvent(new Event('hashchange'));
export const cost=b=>L.money(b.price,b.cur,S.rates,S.eur);

export const toast=m=>{const t=$('#toast');t.textContent=m;t.className='on';setTimeout(()=>t.className='',2600)};
/** Dauerhafte, sichtbare Fehlermeldung (z. B. Speicher voll). */
export function showErr(msg){let e=$('#err');if(!e){e=document.createElement('div');e.id='err';e.setAttribute('role','alert');document.body.append(e)}
 e.innerHTML=`<span>${esc(msg)}</span><button aria-label="Schließen">✕</button>`;e.onclick=ev=>{if(ev.target.tagName==='BUTTON')e.remove()}}
export const dbErrMsg=e=>e?.name==='QuotaExceededError'?'Speicher voll: Die Änderung wurde NICHT gespeichert. Bitte ein Backup erstellen und Platz schaffen.':'Speichern fehlgeschlagen: '+(e?.name&&e.name!=='Error'?e.name+' – ':'')+(e?.message||e)+'. Die Änderung wurde eventuell nicht gespeichert.';
/** Datei in den Arbeitsspeicher kopieren. Safari verliert manchmal den Bezug zu Dateien aus der Auswahl (Foto, iCloud); eine Datei aus dem Speicher lässt sich sicher in IndexedDB ablegen. */
export const memFile=async f=>new File([await f.arrayBuffer()],f.name||'Dokument',{type:f.type||'',lastModified:f.lastModified||Date.now()});
export const rd=b=>new Promise(r=>{const f=new FileReader;f.onload=()=>r(f.result);f.readAsDataURL(b)});
/** Datei speichern: Teilen-Dialog (iOS) wenn möglich, sonst Download. */
export async function saveFile(blob,name){
 const f=new File([blob],name,{type:blob.type});
 if(navigator.canShare?.({files:[f]})){try{await navigator.share({files:[f],title:name});return true}catch(e){if(e.name==='AbortError')return false}}
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5e3);return true}
export const applyTheme=t=>{if(t==='light'||t==='dark')document.documentElement.dataset.theme=t;else delete document.documentElement.dataset.theme;try{localStorage.setItem('theme',t)}catch{}};
export const shrink=async(file,w)=>{const b=await createImageBitmap(file),k=Math.min(1,w/b.width),c=document.createElement('canvas');c.width=b.width*k;c.height=b.height*k;c.getContext('2d').drawImage(b,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.8)};
export const closeThen=(d,fn)=>{d.onclose=()=>{d.onclose=null;fn()};d.close()};
export const fab=`<button class="pri fab" data-fab aria-label="Hinzufügen">${ic('plus',26)}</button>`;
/** Listenkarte: pre = Bild/Typ-Symbol links, post = Status-Badge rechts. */
export const card=(k,id,title,sub,pre='',post='')=>`<div class="card row" data-k="${k}" data-id="${id}">${pre}<div class="cb"><b>${title}</b><div class="mut">${sub}</div></div>${post}</div>`;
/** Kleines Status-Schild (k: ok | wn | no). */
export const bdg=(t,k='')=>`<span class="bd2 ${k}">${esc(t)}</span>`;
/** Zusammenfassungszeile unter einer Überschrift: nur gefüllte Teile, mit · getrennt (HTML bereits maskiert). */
export const sum=(...a)=>{const l=a.filter(Boolean);return l.length?`<p class="sum">${l.join(' · ')}</p>`:''};
export const placeOpts=pl=>[['','— kein Ort —'],...pl.map(p=>[p.id,p.title]),['__s','＋ Ort suchen / anlegen …']];
export const optList=(list,none)=>[['',none],...list.map(x=>[x.id,x.name||x.title])];

// ---------------------------------------------------------------- Formular
const segHtml=(s,rg)=>`<div class="seg card"><input type="hidden" name="si" value="${esc(s.id||'')}"><div class="fg"><label>Von<input name="sf" value="${esc(s.from||'')}"></label><label>Nach<input name="sto" value="${esc(s.to||'')}"></label></div><div class="fg"><label>Abflug/Abfahrt am<input type="date" name="sd"${rg} value="${s.date||''}"></label><label>Uhrzeit<input type="time" name="sz" value="${s.time||''}"></label></div><div class="fg"><label>Ankunft am<input type="date" name="se"${rg} value="${s.endDate||''}"></label><label>Uhrzeit<input type="time" name="sy" value="${s.end||''}"></label></div><label>Nummer (z. B. Flugnummer)<input name="sn" value="${esc(s.nr||'')}"></label><button type="button" data-rm>Segment entfernen</button></div>`;

/** Allgemeines Formular im Dialog. Gibt das geänderte Objekt zurück oder null bei Abbruch.
 *  Felder: {k,l,t:'text|date|time|number|money|select|textarea|checkbox|segs|password|info',r:pflicht,h:halbe Breite,o:Optionen,sw:Auswahl schließt den Dialog sofort mit den Eingaben}; money = Betrag als Text (zeigt 1.510,00, liest deutsch und englisch); info zeigt nur den Text l.
 *  Sonderwerte im Objekt: __t = Reise (Datumsgrenzen), __d = Standarddatum. */
export function form(title,fields,v={},el='#dlg'){return new Promise(res=>{
 const d=$(el),fl=fields.filter(Boolean),trip=v.__t||null,rg=trip?` min="${trip.start}" max="${trip.end}"`:'';
 const field=f=>{
  const x=v[f.k]??'',n=`name="${f.k}"${f.r?' required':''}`;
  if(f.t==='info')return`<p class="mut" style="white-space:pre-wrap">${esc(f.l)}</p>`;
  if(f.t==='segs'){const sg=v.segs?.length?v.segs:[{date:v.__d}];return`<div id="segs">${sg.map(s=>segHtml(s,rg)).join('')}</div><button type="button" id="sa">+ Segment hinzufügen</button>`}
  let inp;
  if(f.t==='select')inp=`<select ${n}${f.sw?' data-sw':''}>${f.o.map(o=>{const[a,b]=Array.isArray(o)?o:[o,o];return`<option value="${esc(a)}"${String(a)===String(x)?' selected':''}>${esc(b)}</option>`}).join('')}</select>`;
  else if(f.t==='textarea')inp=`<textarea ${n} rows="3">${esc(x)}</textarea>`;
  else if(f.t==='checkbox')inp=`<input type="checkbox" ${n}${x?' checked':''}>`;
  else{const mn=f.t==='money',i=`<input ${n} type="${mn?'text':f.t||'text'}"${f.t==='number'?' step="any"':''}${mn?' inputmode="decimal" autocomplete="off" data-money':''}${f.t==='date'?rg:''}${f.t==='password'?' autocomplete="new-password"':''} value="${esc(mn?(x===''||x==null?'':L.fmtNum(x)):x)}">`;
   inp=(f.t==='date'||f.t==='time')&&!f.r?`<span class="dw">${i}<button type="button" data-clr="${f.k}" aria-label="Leeren">✕</button></span>`:i}
  return f.t==='checkbox'?`<label class="chk">${inp} ${esc(f.l)}</label>`:`<label>${esc(f.l)}${inp}</label>`};
 let out='',open=false;
 for(const f of fl){if(f.h&&!open){out+='<div class="fg">';open=true}if(!f.h&&open){out+='</div>';open=false}out+=field(f)}
 if(open)out+='</div>';
 d.innerHTML=`<form method="dialog"><button value="ok" hidden></button><h2>${esc(title)}</h2>${out}<div class="row"><button value="no" formnovalidate>Abbrechen</button><button class="pri" value="ok">Speichern</button></div></form>`;
 d.onclick=null;
 d.onclose=()=>{d.onclose=null;if(d.returnValue!=='ok')return res(null);
  const m=new FormData(d.querySelector('form')),o={...v};delete o.__d;delete o.__t;
  for(const f of fl){
   if(f.t==='info')continue;
   if(f.t==='segs'){const g=k=>m.getAll(k);
    o.segs=g('sf').map((_,i)=>({id:g('si')[i]||D.uid(),from:g('sf')[i],to:g('sto')[i],date:g('sd')[i],time:g('sz')[i],endDate:g('se')[i],end:g('sy')[i],nr:g('sn')[i]})).filter(s=>s.from||s.to||s.date);continue}
   o[f.k]=f.t==='checkbox'?m.has(f.k):f.t==='number'?(m.get(f.k)===''?null:+m.get(f.k)):f.t==='money'?(n=>Number.isNaN(n)?null:n)(L.parseMoney(m.get(f.k))):m.get(f.k)}
  res(o)};
 d.returnValue='';d.showModal();
 const q=n=>d.querySelector(`[name=${n}]`),a=q('date'),b=q('endDate'),s0=q('start'),e0=q('end');
 const fill=t=>{const ti=q('title');if(ti&&!ti.value)ti.value=t};
 if(s0&&e0&&s0.type==='date')s0.onchange=()=>{e0.min=s0.value;if(!e0.value||e0.value<s0.value)e0.value=s0.value};
 if(a&&b){const lo=()=>a.value||trip?.start||'';b.min=lo();a.onchange=()=>{b.min=lo();if(b.value&&a.value&&b.value<a.value)b.value=a.value}}
 const ps=q('placeId');
 if(ps)ps.onchange=async()=>{
  if(ps.value==='__s'){const p=await searchPlace(trip);if(p&&p!=='manual'){ps.insertBefore(new Option(p.title,p.id),ps.lastElementChild);ps.value=p.id;fill(p.title)}else ps.value=v.placeId||''}
  else if(ps.value)fill(ps.selectedOptions[0].text)};
 for(const i of d.querySelectorAll('[data-money]')){ // Beträge: deutsch lesen, beim Verlassen als 1.510,00 anzeigen, Unlesbares melden
  const chk=()=>i.setCustomValidity(i.value.trim()&&Number.isNaN(L.parseMoney(i.value))?'Bitte einen Betrag wie 1.510,00 eingeben.':'');
  i.oninput=chk;i.onblur=()=>{const n=L.parseMoney(i.value);if(n!=null&&!Number.isNaN(n))i.value=L.fmtNum(n);chk()}}
 const sw=d.querySelector('[data-sw]');if(sw)sw.onchange=()=>{d.returnValue='ok';d.close()};
 const fm=d.querySelector('form');
 fm.onclick=e=>{const k=e.target.dataset?.clr;if(k){const i=q(k);i.value='';i.dispatchEvent(new Event('change'))}};
 fm.addEventListener('submit',e=>{if(!trip||e.submitter?.value==='no')return;
  const bad=[...d.querySelectorAll('input[type=date]')].find(i=>i.value&&(i.value<trip.start||i.value>trip.end));
  if(bad){e.preventDefault();alert('Das Datum liegt außerhalb der Reise ('+fd(trip.start)+' – '+fd(trip.end)+').')}});
 const ty=q('type');
 if(ty&&trip&&ty.tagName==='SELECT')ty.onchange=()=>{if(ty.value==='Idee')['date','time','endDate','end'].forEach(nm=>{const e=q(nm);if(e)e.value=''})};
 const sa=d.querySelector('#sa');
 if(sa){const box=d.querySelector('#segs');
  sa.onclick=()=>{const last=[...box.querySelectorAll('.seg')].pop();
   box.insertAdjacentHTML('beforeend',segHtml({date:last?(last.querySelector('[name=se]').value||last.querySelector('[name=sd]').value):v.__d,from:last?.querySelector('[name=sto]').value},rg))};
  box.onclick=e=>{if(e.target.dataset.rm!=null)e.target.closest('.seg').remove()}}
})}

/** Auswahlliste im Dialog; liefert den Index oder null. */
export const pick=(title,opts,icons)=>new Promise(res=>{const d=$('#dlg2');let r=null;
 d.innerHTML=`<h2>${esc(title)}</h2>`+opts.map((o,i)=>`<button data-i="${i}" class="opt">${icons?.[i]?ic(icons[i],18)+' ':''}${esc(o)}</button>`).join('')+'<button class="opt">Abbrechen</button>';
 d.onclick=e=>{const b=e.target.closest('button');if(!b)return;r=b.dataset.i!=null?+b.dataset.i:null;d.close()};
 d.onclose=()=>{d.onclose=null;d.onclick=null;res(r)};d.showModal()});

/** Menü als Blatt (#dlg2): Einträge {k,i:Icon,l:Text,d:gefährlich,s:Untertitel}; liefert den Schlüssel k oder null. */
export const menu=(title,items)=>new Promise(res=>{const d=$('#dlg2');let r=null;
 d.innerHTML=`<h2>${esc(title)}</h2>`+items.filter(Boolean).map(m=>`<button class="opt mi${m.d?' dng':''}" data-m="${m.k}">${ic(m.i,20)}<span><b>${esc(m.l)}</b>${m.s?`<span class="mut">${esc(m.s)}</span>`:''}</span></button>`).join('')+'<button class="opt">Abbrechen</button>';
 d.onclick=e=>{const b=e.target.closest('button');if(!b)return;r=b.dataset.m??null;d.close()};
 d.onclose=()=>{d.onclose=null;d.onclick=null;res(r)};d.showModal()});
