// Reiseplan: chronologische Tagesansicht (kompakt), Timeline, Gruppierung nach Stationen, Plan-Einträge.
import*as D from './db.js';
import*as L from './lib.js';
import{esc,fd,fdw,rows,toast,form,pick,card,fab,placeOpts,optList,route,ic,sum}from './ui.js';
import{badgeIc}from './icons.js';
import{searchPlace}from './places.js';

export const IT=['Aktivität','Restaurant','Reservierung','Ticket','Transfer','Flug','Zug','Bus','Mietwagen','Fähre','Unterkunft','Idee','Hinweis','Sonstiges'];
export const guessType=p=>{const c=(p.cat||'').toLowerCase();return/restaurant|café|cafe|bar|essen/.test(c)?'Restaurant':/hotel|unterkunft/.test(c)?'Unterkunft':'Aktivität'};
const PX=.9; // Pixel je Minute in der Timeline
const ls=(k,d)=>{try{return localStorage.getItem(k)??d}catch{return d}};
const lsSet=(k,v)=>{try{localStorage.setItem(k,v)}catch{}};
const hhmm=m=>`${L.p2(Math.floor(m/60)%24)}:${L.p2(m%60)}`;
const dur=m=>`${Math.floor(m/60)} h ${m%60} min`;

export async function planTab(c,t){
 const[it,pls,st,tk]=await Promise.all(['items','places','stations','tasks'].map(s=>rows(s,t.id)));
 const stations=L.sortStations(st),pn=id=>pls.find(p=>p.id===id)?.title,ov=L.overlaps(it),R=L.expand(it,L.taskRows(tk));
 const view=ls('planView','c'),grp=ls('planGrp','0')==='1'&&stations.length>0;
 const sub=r=>{const i=r.i,pt=i._task?'':(pn(i.placeId)||i.place);
  return[L.rlabel(r),i.type,pt&&pt!==i.title?esc(pt):''].filter(Boolean).map((x,j)=>j===1?esc(x):x).join(' · ')+(r.k==='s'&&ov.has(i.id)?' <span class="warn">⚠ Überschneidung</span>':'')+(i.bookingId?(i.auto?' · '+ic('link',14):' · '+ic('link',14)+' Buchung'):'')+(i.remind?' · '+ic('bell',14):'')};
 const cardOf=r=>card(r.i._task?'task':'item',r.i.id,esc(r.i.title),sub(r),r.i._task?`<span class="tic">${ic('checks',20)}</span>`:badgeIc(r.i.type));
 const compact=dr=>{const g=L.dayGaps(dr);return dr.map(r=>(g.has(r)?`<div class="mut gap">Frei: ${dur(g.get(r))}</div>`:'')+cardOf(r)).join('')};
 const timeline=dr=>{
  const T=L.timelineLayout(dr),un=T.untimed.map(cardOf).join('');if(!T.blocks.length)return un;
  const free=L.freeIntervals(T.blocks),hours=[];for(let h=T.lo;h<=T.hi;h+=60)hours.push(`<div class="hr" style="top:${(h-T.lo)*PX}px"><span>${hhmm(h)}</span></div>`);
  return un+`<div class="tl" style="height:${(T.hi-T.lo)*PX}px">${hours.join('')}<div class="tlc">${free.map(f=>`<div class="tf" style="top:${(f.from-T.lo)*PX}px;height:${(f.to-f.from)*PX}px"><span>frei ${dur(f.to-f.from)}</span></div>`).join('')}${T.blocks.map(b=>{const i=b.r.i;
   return`<div class="tb${ov.has(i.id)&&b.r.k==='s'?' ovl':''}" data-k="item" data-id="${i.id}" style="top:${(b.start-T.lo)*PX}px;height:${Math.max(18,(b.end-b.start)*PX-2)}px;left:calc(${b.col} * 100% / ${b.cols});width:calc(100% / ${b.cols} - 3px)"><b>${esc(i.title)}</b><span>${esc(L.rlabel(b.r))}</span></div>`}).join('')}</div></div>`};
 const days=rs=>{const M=new Map();for(const r of rs){if(!M.has(r.d))M.set(r.d,[]);M.get(r.d).push(r)}
  return[...M].map(([d,dr])=>`<h2>${fdw(d)}</h2>`+(view==='t'?timeline(dr):compact(dr))).join('')};
 let body;
 if(grp)body=L.groupByStation(R,stations).map(g=>`<h2 class="stn">${ic('pin',18)} ${esc(g.title)}${g.station?.start?` <span class="mut">${fd(g.station.start)}${g.station.end&&g.station.end!==g.station.start?' – '+fd(g.station.end):''}</span>`:''}</h2>${days(g.rows)}`).join('');
 else body=days(R);
 c.innerHTML=`<div class="row w plc"><div class="seg2"><button data-pv="c" class="${view==='c'?'on':''}">${ic('list',18)} Kompakt</button><button data-pv="t" class="${view==='t'?'on':''}">${ic('clock',18)} Timeline</button></div>${stations.length?`<label class="chk"><input type="checkbox" id="pg"${grp?' checked':''}> Nach Stationen</label>`:''}</div>`
  +sum(it.filter(i=>i.date).length?`${new Set(it.filter(i=>i.date).map(i=>i.date)).size} Tage geplant`:'',it.filter(i=>i.date&&!i.auto).length?`${it.filter(i=>i.date&&!i.auto).length} eigene Einträge`:'',ov.size?`<span class="warn">${ov.size} Überschneidungen</span>`:'',it.some(i=>!i.date)?`${it.filter(i=>!i.date).length} Ideen`:'')
  +(body||'<p class="mut">Noch nichts geplant. Tippe auf +: Ort suchen, einplanen, fertig.</p>')+fab;
 c.querySelectorAll('[data-pv]').forEach(b=>b.onclick=()=>{lsSet('planView',b.dataset.pv);route()});
 const pg=c.querySelector('#pg');if(pg)pg.onchange=()=>{lsSet('planGrp',pg.checked?'1':'0');route()}}

export async function itemForm(t,r={},place){
 const[pls,st,bks]=await Promise.all(['places','stations','bookings'].map(s=>rows(s,t.id))),nw=!r.id;
 const base=nw?{tripId:t.id,date:t.start,type:place?guessType(place):'Aktivität',placeId:place?.id,title:place?.title,...r}:{...r,type:r.type==='Sehenswürdigkeit'?'Aktivität':r.type};
 const o=await form(nw?'Neuer Plan-Eintrag':'Eintrag bearbeiten',[
  {k:'placeId',l:'Ort (optional)',t:'select',o:placeOpts(pls)},{k:'title',l:'Titel',r:1},{k:'type',l:'Art',t:'select',o:IT},
  {k:'date',l:'Datum',t:'date',h:1},{k:'time',l:'Beginn',t:'time',h:1},{k:'endDate',l:'Ende am',t:'date',h:1},{k:'end',l:'Ende um',t:'time',h:1},
  {k:'dur',l:'Dauer in Min. (z. B. für Transfers)',t:'number'},
  {k:'stationId',l:'Station (optional)',t:'select',o:optList(L.sortStations(st),'— automatisch nach Datum —')},
  {k:'bookingId',l:'Verknüpfte Buchung (optional)',t:'select',o:optList(bks,'— keine —')},
  {k:'remind',l:'Erinnerung',t:'select',o:L.REMIND_OPTS}],{...base,__t:t});
 if(o)await D.put('items',o)}

/** Menü hinter dem Plus im Plan. */
export async function addToPlan(t){
 const i=await pick('Zum Plan hinzufügen',['Ort suchen und einplanen','Aus gespeicherten Orten','Eintrag ohne Ort','Idee ohne Datum notieren'],['search','pin','flag','bulb']);
 if(i===0){const p=await searchPlace(t);if(p)await itemForm(t,{},p)}
 else if(i===1){const pl=await rows('places',t.id);if(!pl.length)return toast('Noch keine Orte gespeichert.');const j=await pick('Ort wählen',pl.map(p=>p.title));if(j!=null)await itemForm(t,{},pl[j])}
 else if(i===2)await itemForm(t);
 else if(i===3)await itemForm(t,{type:'Idee',date:''})}
