// Reiseplan: chronologische Tagesansicht (kompakt), Timeline, Gruppierung nach Stationen, Plan-Einträge.
import*as D from './db.js';
import*as L from './lib.js';
import{esc,fd,fdw,rows,form,fab,placeOpts,optList,route,ic}from './ui.js';
import{typeIc}from './icons.js';

export const IT=['Aktivität','Restaurant','Reservierung','Ticket','Transfer','Flug','Zug','Bus','Mietwagen','Fähre','Unterkunft','Idee','Hinweis','Sonstiges'];
const TRANSPORT=L.TRANSPORT;
export const guessType=p=>{const c=(p.cat||'').toLowerCase();return/restaurant|café|cafe|bar|essen/.test(c)?'Restaurant':/hotel|unterkunft/.test(c)?'Unterkunft':'Aktivität'};
const PX=.9; // Pixel je Minute in der Timeline
const ls=(k,d)=>{try{return localStorage.getItem(k)??d}catch{return d}};
const lsSet=(k,v)=>{try{localStorage.setItem(k,v)}catch{}};
const hhmm=m=>`${L.p2(Math.floor(m/60)%24)}:${L.p2(m%60)}`;
const sd=d=>new Date(d+'T12:00').toLocaleDateString('de-DE',{day:'numeric',month:'short'}); // 4. Feb.
const dur=m=>`${Math.floor(m/60)} h ${m%60} min`;

export async function planTab(c,t){
 const[it,pls,st,tk,bk]=await Promise.all(['items','places','stations','tasks','bookings'].map(s=>rows(s,t.id)));
 const stations=L.sortStations(st),pn=id=>pls.find(p=>p.id===id)?.title,ov=L.overlaps(it),R=L.expand(it,L.taskRows(tk)),cn=L.connMap(bk,it);
 const view=ls('planView','c'),grp=ls('planGrp','0')==='1'&&stations.length>0;
 // Zeile im Tagesblock: Zeit links (Ende klein darunter), Typ-Symbol, Titel, darunter Art · Ort; rechts Marker (Überschneidung, Buchung, Erinnerung)
 const rowOf=r=>{const i=r.i,ta=!!i._task,pt=ta?'':(pn(i.placeId)||i.place),w=r.k==='s'&&ov.has(i.id),mt=i.endDate&&i.endDate>i.date,
  tm=r.k==='e'?(i.end||''):r.t,to=r.k==='s'&&!mt&&i.end?i.end:'',
  nn=L.isFrame(i)?L.nightsOf(i):0,cv=cn.get(i.id),
  sub=[r.k==='e'?(TRANSPORT.includes(i.type)?'Ankunft':'Ende'):r.k==='s'&&mt?'bis '+esc(sd(i.endDate))+(nn?` · ${nn} ${nn===1?'Nacht':'Nächte'}`:''):'',esc(ta?'Aufgabe':i.type)+(cv?` · Teil ${cv.pos} von ${cv.n}`:''),pt&&pt!==i.title?esc(pt):''].filter(Boolean).join(' · ');
  // Verbindung (z. B. Flug mit Zwischenstopp): Hinweiszeile bei Ankunft bzw. beim Anschluss
  const cl=cv?[cv.next&&(mt?r.k==='e':r.k==='s')?`${L.stopLabel(cv.next)} · weiter ${sd(cv.nd)}${cv.nt?' '+cv.nt:''}`:'',cv.prev&&r.k==='s'?'Anschluss ab '+cv.prev.at:''].filter(Boolean):[];
  return`<div class="pdr${w?' pdw':''}${ta&&i.done?' done':''}" data-k="${ta?'task':'item'}" data-id="${i.id}"><div class="pdt">${esc(tm)}${to?`<span>${esc(to)}</span>`:''}</div><span class="pdi">${ta?ic('checks',20):typeIc(i.type,20)}</span><div class="cb"><b>${esc(i.title)}</b><div class="mut">${sub}</div>${cl.map(x=>`<div class="cnl">${ic('link',13)} ${esc(x)}</div>`).join('')}</div><span class="pdf">${w?`<span class="warn" role="img" aria-label="Überschneidung">${ic('alert',18)}</span>`:''}${i.bookingId?ic('link',14):''}${i.remind?ic('bell',14):''}</span></div>`};
 // Schlanke Zeile für Unterkunft/Mietwagen und Zwischentage
 const slimOf=r=>{const sl=L.slimRow(r),i=r.i;return`<div class="pds" data-k="item" data-id="${i.id}"><span class="pdi">${typeIc(i.type,18)}</span><span class="pdx"><b>${esc(sl.lead)}</b> · ${esc(i.title)}</span>${sl.tail?`<span class="mut">${esc(sl.tail)}</span>`:''}</div>`};
 const compact=dr=>{const g=L.dayGaps(dr);return[dr.map(r=>(g.has(r)?`<div class="pdg">Frei: ${dur(g.get(r))}</div>`:'')+rowOf(r)).join(''),'']};
 const timeline=dr=>{
  const T=L.timelineLayout(dr),un=T.untimed.map(rowOf).join('');if(!T.blocks.length)return[un,''];
  const free=L.freeIntervals(T.blocks),hours=[];for(let h=T.lo;h<=T.hi;h+=60)hours.push(`<div class="hr" style="top:${(h-T.lo)*PX}px"><span>${hhmm(h)}</span></div>`);
  return[un,`<div class="tl" style="height:${(T.hi-T.lo)*PX}px">${hours.join('')}<div class="tlc">${free.map(f=>`<div class="tf" style="top:${(f.from-T.lo)*PX}px;height:${(f.to-f.from)*PX}px"><span>frei ${dur(f.to-f.from)}</span></div>`).join('')}${T.blocks.map(b=>{const i=b.r.i;
   return`<div class="tb${ov.has(i.id)&&b.r.k==='s'?' ovl':''}" data-k="item" data-id="${i.id}" style="top:${(b.start-T.lo)*PX}px;height:${Math.max(18,(b.end-b.start)*PX-2)}px;left:calc(${b.col} * 100% / ${b.cols});width:calc(100% / ${b.cols} - 3px)"><b>${esc(i.title)}</b><span>${esc(L.rlabel(b.r))}</span></div>`}).join('')}</div></div>`]};
 // Tagesblock: schlanke Zeilen oben, darunter eine Karte mit den eigentlichen Einträgen
 const days=rs=>{const M=new Map();for(const r of rs){if(!M.has(r.d))M.set(r.d,[]);M.get(r.d).push(r)}
  return[...M].map(([d,dr])=>{const sl=dr.filter(L.slimRow),rest=dr.filter(r=>!L.slimRow(r)),[card1,tl]=rest.length?(view==='t'?timeline(rest):compact(rest)):['',''];
   const nt=rest.some(r=>r.k==='e'?r.i.end:r.t)?'':' nt'; // Tage ganz ohne Uhrzeit sparen die Zeitspalte
   return`<section class="pd"><h2>${d?fdw(d):ic('bulb',18)+' Ideen (ohne Datum)'}</h2>${sl.map(slimOf).join('')}${card1?`<div class="pdl${nt}">${card1}</div>`:''}${tl}</section>`}).join('')};
 const nd=new Set(it.filter(i=>i.date).map(i=>i.date)).size,ni=it.filter(i=>!i.date).length;
 const chips=nd||ov.size||ni?`<div class="pdchips">${nd?`<span class="pdc">${ic('cal',14)} ${nd} ${nd===1?'Tag':'Tage'} geplant</span>`:''}${ov.size?`<span class="pdc wn">${ic('alert',14)} ${ov.size} Einträge überschneiden sich</span>`:''}${ni?`<span class="pdc">${ic('bulb',14)} ${ni} ${ni===1?'Idee':'Ideen'}</span>`:''}</div>`:'';
 let body;
 if(grp)body=L.groupByStation(R,stations).map(g=>`<h2 class="stn">${ic('pin',18)} ${esc(g.title)}${g.station?.start?` <span class="mut">${fd(g.station.start)}${g.station.end&&g.station.end!==g.station.start?' – '+fd(g.station.end):''}</span>`:''}</h2>${days(g.rows)}`).join('');
 else body=days(R);
 c.innerHTML=`<div class="row w plc"><div class="seg2"><button data-pv="c" class="${view==='c'?'on':''}">${ic('list',18)} Kompakt</button><button data-pv="t" class="${view==='t'?'on':''}">${ic('clock',18)} Timeline</button></div>${stations.length?`<label class="chk"><input type="checkbox" id="pg"${grp?' checked':''}> Nach Stationen</label>`:''}</div>`
  +chips
  +(body||'<p class="mut">Noch nichts geplant. Tippe auf +: Ort suchen, einplanen, fertig.</p>')+fab;
 c.querySelectorAll('[data-pv]').forEach(b=>b.onclick=()=>{lsSet('planView',b.dataset.pv);route()});
 const pg=c.querySelector('#pg');if(pg)pg.onchange=()=>{lsSet('planGrp',pg.checked?'1':'0');route()}}

export async function itemForm(t,r={},place){
 const[pls,st,bks]=await Promise.all(['places','stations','bookings'].map(s=>rows(s,t.id))),nw=!r.id;
 const base=nw?{tripId:t.id,date:t.start,type:place?guessType(place):'Aktivität',placeId:place?.id,title:place?.title,...r}:{...r,type:r.type==='Sehenswürdigkeit'?'Aktivität':r.type};
 const o=await form(nw?'Neuer Plan-Eintrag':'Eintrag bearbeiten',[
  {k:'title',l:'Titel',r:1},{k:'placeId',l:'Ort (optional)',t:'select',o:placeOpts(pls)},{k:'type',l:'Art',t:'select',o:IT},
  {k:'date',l:'Datum (leer = Idee)',t:'date',h:1},{k:'time',l:'Beginn',t:'time',h:1},{k:'endDate',l:'Ende am (mehrtägig)',t:'date',h:1},{k:'end',l:'Ende um',t:'time',h:1},
  {k:'dur',l:'Dauer in Min. (z. B. für Transfers)',t:'number'},
  {k:'stationId',l:'Station (optional)',t:'select',o:optList(L.sortStations(st),'— automatisch nach Datum —')},
  {k:'bookingId',l:'Verknüpfte Buchung (optional)',t:'select',o:optList(bks,'— keine —')},
  {k:'remind',l:'Erinnerung',t:'select',o:L.REMIND_OPTS}],{...base,__t:t});
 if(o)await D.put('items',o)}

/** Plus im Plan: gleich das Formular. Ort optional (suchen, aus gespeicherten wählen oder weglassen), Datum leer = Idee. */
export const addToPlan=t=>itemForm(t)
