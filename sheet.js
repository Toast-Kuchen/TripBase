// Detailblätter (Ort, Plan-Eintrag, Buchung, Aufgabe, Station, Dokument, Info), Bearbeiten und Löschen.
import*as D from './db.js';
import*as L from './lib.js';
import{$,esc,httpUrl,fd,rows,S,cost,toast,form,card,closeThen,route,optList,ic,memFile}from './ui.js';
import{typeIc}from './icons.js';
import{geocode,photoUrl,ownPhotoInput}from './places.js';
import{itemForm}from './plan.js';
import{bookingForm}from './bookings.js';
import{DOC_KINDS}from './docparse.js';

/** Aktionsknopf der Icon-Leiste im Detailblatt. */
const ab=(a,i,l,c='')=>`<button${c?` class="${c}"`:''} data-a="${a}">${ic(i,20)}<span>${l}</span></button>`;
export const STO={place:'places',item:'items',booking:'bookings',task:'tasks',pack:'packing',info:'infos',doc:'docs',station:'stations',note:'notes'};
export const INFO_CATS=['Unterkunft','Notfall','Versicherung','Visum / Einreise','Tickets','Kontakt','Sonstiges'];
const remLabel=v=>L.REMIND_OPTS.find(o=>o[0]===String(v??''))?.[1]||'';
const tlabel=i=>`${fd(i.date)} ${i.time||''}`+(i.endDate&&i.endDate!==i.date?` → ${fd(i.endDate)} ${i.end||''}`:i.end?'–'+i.end:'')+(i.dur?` · ${i.dur} Min.`:'');

// ---------------------------------------------------------------- Formulare
export async function taskForm(t,r={}){
 const[bks,st]=await Promise.all(['bookings','stations'].map(s=>rows(s,t.id)));
 const o=await form(r.id?'Aufgabe bearbeiten':'Neue Aufgabe',[{k:'title',l:'Titel',r:1},{k:'desc',l:'Beschreibung (optional)',t:'textarea'},{k:'due',l:'Fällig am (auch vor Reisebeginn möglich)',t:'date'},
  {k:'stationId',l:'Station (optional)',t:'select',o:optList(L.sortStations(st),'— keine —')},{k:'bookingId',l:'Verknüpfte Buchung (optional)',t:'select',o:optList(bks,'— keine —')},
  {k:'remind',l:'Erinnerung (braucht ein Fälligkeitsdatum)',t:'select',o:L.REMIND_OPTS},{k:'done',l:'erledigt',t:'checkbox'}],{tripId:t.id,due:L.todayStr()>t.end?t.start:L.todayStr(),...r}); // ohne Datumsgrenze: Aufgaben wie Reisepass oder Visum liegen vor der Reise
 if(o)await D.put('tasks',o)}
export async function stationForm(t,r={}){
 const pls=await rows('places',t.id);
 const o=await form(r.id?'Station bearbeiten':'Neue Station',[{k:'name',l:'Name (z. B. Chiang Mai)',r:1},{k:'start',l:'Von',t:'date',h:1},{k:'end',l:'Bis',t:'date',h:1},
  {k:'address',l:'Ort bzw. Adresse (optional)'},{k:'placeId',l:'Gespeicherter Ort (optional)',t:'select',o:[['','— keiner —'],...pls.map(p=>[p.id,p.title])]},{k:'desc',l:'Beschreibung',t:'textarea'}],{tripId:t.id,...r,__t:t});
 if(!o)return;
 if(o.end&&o.start&&o.end<o.start)o.end=o.start;
 const pl=pls.find(p=>p.id===o.placeId);
 if(pl&&pl.lat!=null){o.lat=pl.lat;o.lon=pl.lon;o.geoTried=true}
 else if(!r.id||o.name!==r.name||o.address!==r.address||o.lat==null){const g=await geocode(`${o.address||o.name} ${t.dest}`);if(g){o.lat=g.lat;o.lon=g.lon}else{delete o.lat;delete o.lon}o.geoTried=true}
 if(o.order==null)o.order=(await rows('stations',t.id)).length;
 await D.put('stations',o)}
export async function infoForm(t,r={}){
 const dcs=await rows('docs',t.id);
 const o=await form(r.id?'Information bearbeiten':'Neue Information',[{k:'title',l:'Titel',r:1},{k:'cat',l:'Kategorie',t:'select',o:INFO_CATS},{k:'text',l:'Inhalt',t:'textarea'},
  {k:'docId',l:'Dokument verknüpfen (optional)',t:'select',o:optList(dcs.map(x=>({id:x.id,name:x.name})),'— keines —')},{k:'fav',l:'Favorit (erscheint in der Übersicht)',t:'checkbox'}],{tripId:t.id,cat:'Sonstiges',...r});
 if(o)await D.put('infos',o)}

async function edit(kind,r,t){
 if(kind==='place'){
  const o=await form('Ort bearbeiten',[{k:'title',l:'Name',r:1},{k:'kind',l:'Art',t:'select',o:L.KINDS},{k:'cat',l:'Kategorie (frei)'},{k:'address',l:'Adresse'},{k:'url',l:'Website'},{k:'link',l:'Weiterer Link (z. B. Blog, Video)'},{k:'source',l:'Quelle der Idee (z. B. Empfehlung von …)'},{k:'phone',l:'Telefon',t:'tel'},{k:'hours',l:'Öffnungszeiten'},{k:'fav',l:'Favorit',t:'checkbox'}],{kind:'Sonstiges',...r});
  if(o){if(o.address!==r.address||o.lat==null){const g=await geocode(o.title+' '+(o.address||''));if(g){o.lat=g.lat;o.lon=g.lon}}await D.put('places',o)}}
 else if(kind==='item'){if(r.auto&&r.bookingId){const b=await D.get('bookings',r.bookingId);if(b)await bookingForm(t,b.type,b)}else await itemForm(t,r)}
 else if(kind==='booking')await bookingForm(t,r.type,r);
 else if(kind==='task')await taskForm(t,r);
 else if(kind==='station')await stationForm(t,r);
 else if(kind==='pack'){const o=await form('Packstück',[{k:'title',l:'Gegenstand',r:1},{k:'cat',l:'Kategorie'},{k:'done',l:'eingepackt',t:'checkbox'}],r);if(o)await D.put('packing',o)}
 else if(kind==='info')await infoForm(t,r);
 else if(kind==='doc'){
  const bks=await rows('bookings',t.id),bk=bks.find(b=>b.id===r.bookingId),o=await form('Dokument',[{k:'name',l:'Name',r:1},{k:'kind',l:'Art',t:'select',o:[['','— keine Angabe —'],...DOC_KINDS]},{k:'date',l:'Datum des Dokuments',t:'date'},{k:'bookingId',l:'Zu Buchung (optional)',t:'select',o:[['','— nur zur Reise —'],...bks.map(b=>[b.id,b.title])]},
   {k:'segId',l:'Zu Segment (optional)',t:'select',o:[['','— ganze Buchung —'],...(bk?.segs||[]).map(s=>[s.id,`${s.from||'?'} → ${s.to||'?'} ${fd(s.date)}`])]}],r);
  if(o){if(!o.bookingId)o.segId='';await D.put('docs',o)}}
 else if(kind==='note'){const o=await form('Notiz',[{k:'text',l:'Text',t:'textarea',r:1}],r);if(o)await D.put('notes',o)}
 route()}

/** Dokument zu Reise/Buchung/Segment hinzufügen. Muss synchron aus einem Tippen heraus aufgerufen werden (Dateiauswahl). */
export function attachDoc(t,bookingId='',segId='',after=route){
 const f=document.createElement('input');f.type='file';f.accept='application/pdf,image/*';
 f.onchange=async()=>{if(!f.files[0])return;
  let x;try{x=await memFile(f.files[0])}catch(e){toast('Die Datei lässt sich nicht lesen: '+(e?.message||e));return}
  const bks=await rows('bookings',t.id),bk=bks.find(b=>b.id===bookingId);
  const o=await form('Dokument hinzufügen',[{k:'name',l:'Name',r:1},{k:'bookingId',l:'Zu Buchung (optional)',t:'select',o:[['','— nur zur Reise —'],...bks.map(b=>[b.id,b.title])]},
   ...(bk?.segs?.length?[{k:'segId',l:'Zu Segment (optional)',t:'select',o:[['','— ganze Buchung —'],...bk.segs.map(s=>[s.id,`${s.from||'?'} → ${s.to||'?'} ${fd(s.date)}`])]}]:[])],
   {name:x.name,tripId:t.id,type:x.type,blob:x,bookingId,segId});
  if(o){if(!o.bookingId)o.segId='';await D.put('docs',o);toast('Dokument gespeichert.');after()}};
 f.click()}

// ---------------------------------------------------------------- Löschen mit Aufräumen
async function del(kind,r){
 const id=r.id,S2=STO[kind];
 for(const n of await rows('notes',r.tripId))if(n.refId===id)await D.del('notes',n.id);
 const clear=async(store,field,extra)=>{for(const x of await rows(store,r.tripId))if(x[field]===id){x[field]='';if(extra)extra(x);await D.put(store,x)}};
 if(kind==='place'){await clear('items','placeId');await clear('bookings','placeId');await clear('stations','placeId')}
 if(kind==='booking'){for(const x of await rows('items',r.tripId))if(x.bookingId===id&&x.auto)await D.del('items',x.id);
  await clear('items','bookingId');await clear('tasks','bookingId');await clear('docs','bookingId',x=>{x.segId=''})}
 if(kind==='station'){await clear('items','stationId');await clear('tasks','stationId')}
 if(kind==='doc')await clear('infos','docId');
 await D.del(S2,id)}

// ---------------------------------------------------------------- Detailblatt
let docUrl=null;
export async function sheet(kind,id){
 const d=$('#dlg'),r=await D.get(STO[kind],id);if(!r)return;
 const[nt,pls,bks,its,dcs,sts]=await Promise.all(['notes','places','bookings','items','docs','stations'].map(s=>rows(s,r.tripId))),pn=x=>pls.find(p=>p.id===x),sn=x=>sts.find(s=>s.id===x);
 const notes=nt.filter(n=>n.refType===kind&&n.refId===id).sort((a,b)=>b.created-a.created),link=(k,i,l)=>`<a href="#" data-a="go:${k}:${i}">${esc(l)}</a>`;
 let b='',btn=ab('edit','pencil','Bearbeiten')+ab('del','trash','Löschen','dng');
 if(docUrl){URL.revokeObjectURL(docUrl);docUrl=null}
 if(kind==='place'){
  const photo=photoUrl(r),Lns=[r.kind&&r.kind!=='Sonstiges'?esc(r.kind)+(r.fav?' · ★ Favorit':''):(r.fav?'★ Favorit':''),esc(r.cat||''),r.local&&'Name vor Ort: '+esc(r.local),esc(r.address||''),r.hours&&'Öffnungszeiten: '+esc(r.hours),r.rating&&'Bewertung: ★ '+esc(r.rating)].filter(Boolean);
  if(r.phone)Lns.push(`<a href="tel:${esc(r.phone)}">${esc(r.phone)}</a>`);
  if(httpUrl(r.url))Lns.push(`<a href="${esc(r.url)}" target="_blank" rel="noopener">Website</a>`);
  if(httpUrl(r.link))Lns.push(`<a href="${esc(r.link)}" target="_blank" rel="noopener">Link</a>`);
  if(r.source)Lns.push('Quelle: '+esc(r.source));
  if(r.lat!=null)Lns.push(`<a href="https://maps.apple.com/?ll=${r.lat},${r.lon}&q=${encodeURIComponent(r.title)}" target="_blank" rel="noopener">In Karten öffnen</a>`);
  b=(photo?`<img class="ph" src="${esc(photo)}" alt="">${r.photoRef&&!r.img?'<div class="mut">Foto: Google Maps (nur online)</div>':httpUrl(r.imgSrc)?`<div class="mut"><a href="${esc(r.imgSrc)}" target="_blank" rel="noopener">Foto: Wikipedia/Wikimedia Commons</a></div>`:''}`:'')
   +Lns.map(x=>`<div>${x}</div>`).join('')+`<div class="mut">${r.src==='google'?'Daten: Google Places':r.src==='osm'?'Daten: © OpenStreetMap-Mitwirkende':'manuell angelegt'}${r.updated?', Stand '+new Date(r.updated).toLocaleDateString('de-DE'):''}</div>`
   +`<div class="mut">Verwendet in ${its.filter(i=>i.placeId===id).length} Plan-Einträgen, ${bks.filter(x=>x.placeId===id).length} Buchungen</div>`;
  btn=ab('plan','plus','In Plan übernehmen','pri')+ab('fav','star',r.fav?'Kein Favorit':'Favorit')+ab('hotel','bed','Unterkunft')+ab('photo','img','Foto')+btn}
 if(kind==='item'){
  const p=pn(r.placeId),st=L.itemStation(r,r.date,sts),bk=bks.find(x=>x.id===r.bookingId);
  b=`<div>${esc(tlabel(r))} · ${esc(r.type||'')}</div>`+(st?`<div>Station: ${link('station',st.id,st.name)}</div>`:'')+(p?`<div>Ort: ${link('place',p.id,p.title)}</div>`:r.place?`<div>${esc(r.place)}</div>`:'')+(bk?`<div>${link('booking',bk.id,'Buchung: '+bk.title)}</div>`:'')+(r.remind?`<div>🔔 ${esc(remLabel(r.remind))}</div>`:'')
   +(cv=>cv?`<div class="mut">Verbindung: Teil ${cv.pos} von ${cv.n}${cv.next?' · '+esc(L.stopLabel(cv.next)):''}${cv.prev?' · Anschluss ab '+esc(cv.prev.at):''}</div>`:'')(bk?L.connMap([bk],its).get(r.id):null);
  if(r.auto&&r.bookingId)btn=ab('tobook','ticket','Buchung bearbeiten')}
 if(kind==='booking'){
  const p=pn(r.placeId),dOf=x=>dcs.filter(y=>y.bookingId===id&&(x==null?!y.segId||!(r.segs||[]).some(s=>s.id===y.segId):y.segId===x));
  const docLine=x=>`<div class="seg-doc"><a href="#" data-a="od:${x.id}">📎 ${esc(x.name)}</a></div>`,so=L.stopovers(r.segs),
   stp=i=>{const x=so.find(y=>y.i===i);return x?`<div class="cnl">${ic('link',13)} ${esc(L.stopLabel(x))}</div>`:''},
   via=L.chains(r.segs||[]).filter(c=>c.length>1).map(c=>`<div><b>Verbindung:</b> ${[r.segs[c[0]].from,...c.map(i=>r.segs[i].to)].map(x=>esc(x||'?')).join(' → ')}</div>`).join('');
  b=`<div>${esc(r.type)} · ${esc(r.status)}${r.provider?' · '+esc(r.provider):''}${r.ref?' · Nr. '+esc(r.ref):''}</div>`+(r.date?`<div>${esc(tlabel(r))}</div>`:'')+(r.price!=null?`<div>${esc(cost(r))}${r.paid?' · bezahlt':' · offen'}</div>`:'')+(p?`<div>Ort: ${link('place',p.id,p.title)}</div>`:'')+(r.remind?`<div>🔔 ${esc(remLabel(r.remind))}</div>`:'')+via
   +(Array.isArray(r.segs)?r.segs.map((s,i)=>`<div class="mut">${esc(s.from)} → ${esc(s.to)} · ${fd(s.date)} ${s.time||''}${s.endDate?' – '+fd(s.endDate)+' '+(s.end||''):''}${s.nr?' · '+esc(s.nr):''}</div>`+dOf(s.id).map(docLine).join('')+stp(i)).join(''):'')
   +dOf(null).map(docLine).join('')
   +its.filter(i=>i.bookingId===id&&!i.auto).map(i=>`<div>🔗 ${link('item',i.id,i.title)} <span class="mut">${fd(i.date)}</span></div>`).join('');
  btn=ab('attach','clip','Dokument')+btn}
 if(kind==='task'){const bk=bks.find(x=>x.id===r.bookingId),st=sn(r.stationId);
  b=`<div>${r.due?'Fällig: '+fd(r.due):'Ohne Datum'} · ${r.done?'erledigt':'offen'}</div>`+(r.desc?`<div style="white-space:pre-wrap">${esc(r.desc)}</div>`:'')+(st?`<div>Station: ${link('station',st.id,st.name)}</div>`:'')+(bk?`<div>Buchung: ${link('booking',bk.id,bk.title)}</div>`:'')+(r.remind?`<div>🔔 ${esc(remLabel(r.remind))}</div>`:'');
  btn=ab('toggle',r.done?'undo':'check',r.done?'Wieder öffnen':'Erledigt','pri')+btn}
 if(kind==='station'){const pl=pn(r.placeId),n=its.filter(i=>L.itemStation(i,i.date,[r])?.id===id).length;
  b=(r.img?`<img class="ph" src="${r.img}" alt="">`:'')+`<div>${r.start?fd(r.start)+(r.end&&r.end!==r.start?' – '+fd(r.end):''):'ohne Zeitraum'}</div>`+(r.address?`<div>${esc(r.address)}</div>`:'')+(pl?`<div>Ort: ${link('place',pl.id,pl.title)}</div>`:'')+(r.desc?`<div style="white-space:pre-wrap">${esc(r.desc)}</div>`:'')+`<div class="mut">${n} Plan-Einträge in dieser Station${r.lat==null?' · ohne Position':''}</div>`;
  btn=ab('photo','img','Bild')+btn}
 if(kind==='info'){const dc=dcs.find(x=>x.id===r.docId);b=`<div class="mut">${esc(r.cat||'Sonstiges')}${r.fav?' · ★ Favorit':''}</div><div style="white-space:pre-wrap">${esc(r.text)}</div>`+(dc?`<div>${link('doc',dc.id,'📎 '+dc.name)}</div>`:'')}
 if(kind==='pack')b=`<div>${esc(r.cat||'Sonstiges')}</div>`;
 if(kind==='doc'){
  const bk=bks.find(x=>x.id===r.bookingId),sg=bk?.segs?.find(s=>s.id===r.segId);
  b=(bk?`<div>Buchung: ${link('booking',bk.id,bk.title)}</div>`:'')+(sg?`<div class="mut">Segment: ${esc(sg.from)} → ${esc(sg.to)}</div>`:'');
  if(r.kind||r.date)b+=`<div class="mut">${esc([r.kind,r.date?fd(r.date):''].filter(Boolean).join(' · '))}</div>`;
  if(r.blob){docUrl=URL.createObjectURL(r.blob);
   b+=(/^image\//.test(r.type||r.blob.type)?`<img class="ph" src="${docUrl}" alt="">`:'')+`<div class="row w" style="margin-top:8px"><a class="btn pri" href="${docUrl}" target="_blank" rel="noopener">Öffnen</a><a class="btn" href="${docUrl}" download="${esc(r.name)}">Speichern</a></div><div class="mut">${Math.round((r.blob.size||0)/1024)} KB · offline verfügbar</div>`}
  if(r.text)b+=`<details class="dtx"><summary>Erkannter Text (durchsuchbar)</summary><pre>${esc(r.text)}</pre></details>`;
  btn=ab('edit','pencil','Umbenennen')+ab('del','trash','Löschen','dng')}
 const nb=['place','item','booking','station'].includes(kind)?`<h2>Notizen</h2>${notes.map(n=>`<div class="card"><div style="white-space:pre-wrap">${esc(n.text)}</div><div class="row mut"><span>${new Date(n.created).toLocaleDateString('de-DE')}</span><button data-a="nd:${n.id}" aria-label="Notiz löschen">✕</button></div></div>`).join('')}<textarea id="nt" rows="2" placeholder="Notiz hierzu …"></textarea><button class="pri" data-a="na" style="margin-top:6px">Notiz speichern</button>`:'';
 const hi=kind==='booking'||kind==='item'?typeIc(r.type,22):kind==='place'?typeIc(r.kind||'Sonstiges',22):'';
 d.innerHTML=`<div class="dh"><h2>${hi}<span>${esc(r.title||r.name)}</span></h2><button class="ib" data-a="x" aria-label="Schließen">${ic('x',22)}</button></div>${b}${nb}<div class="acts">${btn}</div>`;d.returnValue='';
 d.onclose=()=>{d.onclose=null;if(docUrl){URL.revokeObjectURL(docUrl);docUrl=null}route()};if(!d.open)d.showModal();
 d.onclick=async e=>{
  const el=e.target.closest('[data-a]');if(!el)return;const a=el.dataset.a;
  if(el.tagName==='A'&&el.getAttribute('href')==='#')e.preventDefault();
  // Dateiauswahl muss synchron aus dem Tippen heraus starten:
  if(a==='attach')return attachDoc({id:r.tripId},id,'',()=>sheet(kind,id));
  if(a==='photo'&&(kind==='place'||kind==='station'))return ownPhotoInput(STO[kind],r,kind==='station'?1000:800,()=>sheet(kind,id));
  if(a==='na'){const v=$('#nt').value.trim();if(v){await D.put('notes',{tripId:r.tripId,text:v,refType:kind,refId:id,created:Date.now()});sheet(kind,id)}}
  else if(a.startsWith('nd:')){await D.del('notes',a.slice(3));sheet(kind,id)}
  else if(a.startsWith('go:')){const[,k,i]=a.split(':');sheet(k,i)}
  else if(a.startsWith('od:'))sheet('doc',a.slice(3))
  else if(a==='fav'){r.fav=!r.fav;await D.put('places',r);sheet(kind,id)}
  else closeThen(d,()=>act(a,kind,r))}}

async function act(a,kind,r){
 const t=await D.get('trips',r.tripId);S.trip=t;
 if(a==='edit')await edit(kind,r,t);
 else if(a==='del'){if(!confirm('Wirklich löschen?'))return route();await del(kind,r)}
 else if(a==='plan')await itemForm(t,{},r);
 else if(a==='hotel')await bookingForm(t,'Unterkunft',{placeId:r.id,title:r.title});
 else if(a==='tobook'){const b=await D.get('bookings',r.bookingId);if(b)await bookingForm(t,b.type,b)}
 else if(a==='toggle'){r.done=!r.done;await D.put('tasks',r)}
 route()}

export{edit,del};
