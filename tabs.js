// Reise-Ansicht: Reiter (Übersicht, Plan, Orte & Ideen, Karte, Buchungen, Dokumente, Infos, Mehr …).
import*as D from './db.js';
import*as L from './lib.js';
import{$,esc,httpUrl,fd,fdw,rows,S,cost,toast,form,pick,card,fab,route,saveFile,applyTheme}from './ui.js';
import{planTab,addToPlan}from './plan.js';
import{bookTab,BT,bookingForm,importInvoice}from './bookings.js';
import{sheet,edit,taskForm,stationForm,infoForm,attachDoc,INFO_CATS}from './sheet.js';
import{mapTab}from './map.js';
import{searchPlace,photoUrl,backfill,coverPicker,coverCandidates,setCover}from './places.js';
import{weather,refreshRates}from './extras.js';
import{shareDialog}from './share.js';
import{remindersCard,wireAck}from './reminders.js';

export const TB=[['ov','Übersicht'],['items','Plan'],['places','Orte & Ideen'],['map','Karte'],['bookings','Buchungen'],['docs','Dokumente'],['infos','Infos'],['more','Mehr']];
export const MORE=[['stations','Stationen'],['tasks','Aufgaben'],['packing','Packliste'],['notes','Notizen'],['costs','Kosten']];
const back=t=>`<a href="#/trip/${t.id}/more">‹ Mehr</a>`;
const TABS={};

// ---------------------------------------------------------------- Reise anlegen / bearbeiten
const remindOpts=L.REMIND_OPTS.map(([v,l])=>[v,v?l.replace('vorher','vor Abreise'):'Keine Erinnerung']);
const TF=(isNew)=>[{k:'name',l:'Name der Reise',r:1},{k:'dest',l:'Hauptreiseziel (z. B. Thailand)',r:1},{k:'start',l:'Startdatum',t:'date',h:1,r:1},{k:'end',l:'Enddatum',t:'date',h:1,r:1},
 isNew?{k:'stationsText',l:'Stationen (kommagetrennt, optional)'}:null,{k:'desc',l:'Beschreibung',t:'textarea'},{k:'remind',l:'Erinnerung an die Abreise',t:'select',o:remindOpts}];
/** Prüft Datum und Überschneidungen; liefert true, wenn gespeichert werden darf. */
async function checkTrip(t){
 if(t.end<t.start){toast('Ende liegt vor dem Start.');return false}
 const o=(await D.all('trips')).filter(x=>x.id!==t.id&&x.start<=t.end&&x.end>=t.start);
 return!o.length||confirm('Überschneidung mit: '+o.map(x=>x.name).join(', ')+'\nTrotzdem speichern?')}
/** Neue Reise: einfaches Formular, danach (online) Titelbild-Vorschläge zur Auswahl, dann die leere Reise öffnen. */
export async function newTrip(){
 const o=await form('Neue Reise',TF(true),{});if(!o||!await checkTrip(o))return;
 const txt=o.stationsText;delete o.stationsText;const t=await D.put('trips',o);
 let i=0;for(const n of(txt||'').split(',').map(s=>s.trim()).filter(Boolean))await D.put('stations',{tripId:t.id,name:n,order:i++});
 if(navigator.onLine)await coverPicker(t);
 location.hash='#/trip/'+t.id+'/ov';route()}
async function editTrip(t){const o=await form('Reise bearbeiten',TF(false),t);if(o&&await checkTrip(o)){await D.put('trips',o);route()}}

// ---------------------------------------------------------------- Rahmen
export async function trip(id,tab){
 const t=await D.get('trips',id);if(!t){location.hash='#/';return}
 S.trip=t;try{localStorage.setItem('lastTrip',id)}catch{}
 const app=$('#app'),cur=MORE.some(m=>m[0]===tab)?'more':tab;
 if(app.dataset.trip!==id){app.dataset.trip=id;app.dataset.tab='';
  app.innerHTML=`<a href="#/">‹ Reisen</a><h1 id="tt"></h1><div class="mut" id="ts2"></div><div class="tabs" id="tabs">${TB.map(([k,l])=>`<a href="#/trip/${id}/${k}" data-t="${k}">${l}</a>`).join('')}</div><div id="tc"></div>`;$('#tc').onclick=tcClick}
 $('#tt').textContent=t.name;$('#ts2').textContent=`${t.dest} · ${fd(t.start)} – ${fd(t.end)}`;
 const tabs=$('#tabs');tabs.querySelectorAll('a').forEach(a=>a.classList.toggle('on',a.dataset.t===cur));
 const on=tabs.querySelector('.on');if(on)tabs.scrollTo({left:on.offsetLeft-(tabs.clientWidth-on.offsetWidth)/2,behavior:'smooth'});
 const same=app.dataset.tab===tab;app.dataset.tab=tab;const y=scrollY;
 await(TABS[tab]||ovTab)($('#tc'),t);
 scrollTo(0,same?y:0)}

async function tcClick(e){
 const c=e.target.closest('[data-c]');
 if(c){const[s,i]=c.dataset.c.split(':'),r=await D.get(s,i);r.done=c.checked;await D.put(s,r);return route()}
 if(e.target.closest('[data-fab]'))return add();
 if(e.target.closest('[data-inv]'))return importInvoice(S.trip);
 const nd=e.target.closest('[data-nd]');if(nd){if(confirm('Notiz löschen?')){await D.del('notes',nd.dataset.nd);route()}return}
 const k=e.target.closest('[data-k]');if(!k||e.target.closest('a'))return;
 if(k.dataset.k==='note')return edit('note',await D.get('notes',k.dataset.id),S.trip);
 sheet(k.dataset.k,k.dataset.id)}

/** Plus-Knopf: je nach Reiter. Dateiauswahl (Dokumente) muss ohne vorheriges await starten. */
async function add(){
 const t=S.trip,tab=$('#app').dataset.tab;
 if(tab==='docs')return attachDoc(t);
 if(tab==='items')await addToPlan(t);
 else if(tab==='places'){const p=await searchPlace(t);if(p){route();return sheet('place',p.id)}}
 else if(tab==='bookings'){const i=await pick('Art der Buchung',BT);if(i!=null)await bookingForm(t,BT[i])}
 else if(tab==='tasks')await taskForm(t);
 else if(tab==='stations')await stationForm(t);
 else if(tab==='infos')await infoForm(t);
 else if(tab==='packing'){const o=await form('Packstück',[{k:'title',l:'Gegenstand',r:1},{k:'cat',l:'Kategorie (z. B. Kleidung)'}],{tripId:t.id});if(o)await D.put('packing',o)}
 else if(tab==='notes'){
  const[it,bk,pl]=await Promise.all(['items','bookings','places'].map(s=>rows(s,t.id)));
  const o=await form('Neue Notiz',[{k:'text',l:'Text',t:'textarea',r:1},{k:'ref',l:'Gehört zu (optional)',t:'select',o:[['','— Allgemein —'],...it.filter(i=>!i.auto).map(i=>['item:'+i.id,'Plan: '+i.title]),...bk.map(i=>['booking:'+i.id,'Buchung: '+i.title]),...pl.map(i=>['place:'+i.id,'Ort: '+i.title])]}],{tripId:t.id});
  if(o){const[rt,ri]=(o.ref||':').split(':');await D.put('notes',{tripId:t.id,text:o.text,refType:rt||null,refId:ri||null,created:Date.now()})}}
 route()}

// ---------------------------------------------------------------- Übersicht
async function ovTab(c,t){
 const[it,tk,bk,inf,st,pl]=await Promise.all(['items','tasks','bookings','infos','stations','places'].map(s=>rows(s,t.id)));
 const ov=L.overlaps(it),today=L.todayStr(),R=L.expand(it,L.taskRows(tk)),dd=L.daysUntil(t.start,today),running=t.start<=today&&today<=t.end;
 const status=dd>0?`Abreise in ${dd} ${dd===1?'Tag':'Tagen'}`:running?`Reise läuft: Tag ${L.daysUntil(today,t.start)+1} von ${L.daysUntil(t.end,t.start)+1}`:'Reise beendet';
 const nx=R.filter(r=>r.d&&r.d>=today&&r.k!=='c').slice(0,5);
 const pd=R.find(r=>r.d&&r.d>=today&&!r.i._task)?.d,dr=R.filter(r=>r.d===pd&&!r.i._task),gaps=L.dayGaps(dr);
 const open=tk.filter(x=>!x.done).sort((a,b)=>(a.due||'9').localeCompare(b.due||'9')),act=bk.filter(b=>b.status!=='storniert');
 const cnt=s=>bk.filter(b=>b.status===s).length,unpaid=act.filter(b=>b.price!=null&&!b.paid).length;
 const favs=inf.filter(i=>i.fav),stl=L.sortStations(st);
 const rem=await remindersCard(t.id);
 const noCover=!t.img&&!t.imgTried&&navigator.onLine;
 c.innerHTML=(t.img?`<img class="ph" src="${esc(t.img)}" alt="">${httpUrl(t.imgSrc)?`<div class="mut"><a href="${esc(t.imgSrc)}" target="_blank" rel="noopener">Foto: Wikimedia Commons</a></div>`:''}`:'')
 +(noCover?'<div class="card" id="cvs"><b>Titelbild wählen</b><div id="cvg" class="mut">Suche Bilder …</div></div>':'')
 +`<div class="card"><b>${status}</b>${t.desc?`<div class="mut">${esc(t.desc)}</div>`:''}</div>`
 +rem
 +`<div class="card"><b>Nächste Termine</b>${nx.map(r=>`<div class="lnk" data-k="${r.i._task?'task':'item'}" data-id="${r.i.id}">${fd(r.d)} ${esc(L.rlabel(r))} – ${esc(r.i.title)}</div>`).join('')||'<div class="mut">Keine anstehenden Termine.</div>'}</div>`
 +(pd?`<div class="card"><b>Tagesplan ${fdw(pd)}</b>${dr.map(r=>(gaps.has(r)?`<div class="mut gap">Frei: ${Math.floor(gaps.get(r)/60)} h ${gaps.get(r)%60} min</div>`:'')+`<div class="lnk" data-k="item" data-id="${r.i.id}">${esc(L.rlabel(r))} ${esc(r.i.title)}</div>`).join('')}<a href="#/trip/${t.id}/items">Zum Reiseplan ›</a></div>`:'')
 +(ov.size?`<div class="card warn">⚠ ${ov.size} Plan-Einträge überschneiden sich zeitlich.</div>`:'')
 +`<div class="card"><b>Buchungen</b> <a href="#/trip/${t.id}/bookings">alle ›</a><div class="mut">${bk.length} gesamt · bestätigt ${cnt('bestätigt')} · offen ${cnt('offen')}${cnt('storniert')?` · storniert ${cnt('storniert')}`:''}${unpaid?` · unbezahlt ${unpaid}`:''}</div>${bk.filter(b=>b.status==='offen').slice(0,3).map(b=>`<div class="lnk" data-k="booking" data-id="${b.id}">⏳ ${esc(b.title)}</div>`).join('')}</div>`
 +`<div class="card"><b>Offene Aufgaben (${open.length})</b> <a href="#/trip/${t.id}/tasks">alle ›</a>${open.slice(0,4).map(x=>`<label class="chk"><input type="checkbox" data-c="tasks:${x.id}"> ${esc(x.title)}${x.due?` <span class="mut">${fd(x.due)}</span>`:''}</label>`).join('')||'<div class="mut">Alles erledigt.</div>'}</div>`
 +`<div class="card"><b>Wichtige Informationen</b> <a href="#/trip/${t.id}/infos">alle ›</a>${favs.slice(0,4).map(i=>`<div class="lnk" data-k="info" data-id="${i.id}">★ ${esc(i.title)}</div>`).join('')||'<div class="mut">Noch keine Favoriten. In „Infos“ mit ★ markieren.</div>'}</div>`
 +`<div class="card"><b>Stationen</b> <a href="#/trip/${t.id}/stations">verwalten ›</a>${stl.map(s=>`<div class="lnk" data-k="station" data-id="${s.id}">📍 ${esc(s.name)} <span class="mut">${s.start?fd(s.start)+(s.end&&s.end!==s.start?' – '+fd(s.end):''):''}</span></div>`).join('')||'<div class="mut">Keine Stationen. Unter „Mehr“ anlegen.</div>'}</div>`
 +'<div id="wx" class="card"></div>'
 +`<div class="row w"><button id="cv">Titelbild</button><button id="sh">Teilen / PDF</button><button id="ics">Kalender (ICS)</button><button id="et">Bearbeiten</button><button id="ar">${t.arch?'Reaktivieren':'Archivieren'}</button><button class="dng" id="dt">Löschen</button></div>`;
 wireAck(c);weather(t,it,false);
 // Der Nutzer wählt das Titelbild aus den Vorschlägen
 if(noCover)coverCandidates(t.dest).then(cs=>{const g=$('#cvg');if(!g)return;if(!cs.length){$('#cvs')?.remove();return}
  g.innerHTML=cs.slice(0,6).map((x,i)=>`<img src="${x.thumb}" data-i="${i}" class="ci" alt="Vorschlag ${i+1}">`).join('');
  g.onclick=async e=>{const i=e.target.dataset.i;if(i==null)return;if(await setCover(t,cs[+i]))route()}}).catch(()=>$('#cvs')?.remove());
 $('#cv').onclick=async()=>{await coverPicker(t);route()};$('#sh').onclick=()=>shareDialog(t);
 $('#ics').onclick=()=>saveFile(new Blob([L.buildIcs({trips:[t],items:it.map(i=>({...i,place:pl.find(p=>p.id===i.placeId)?.title||i.place})),tasks:tk,name:t.name})],{type:'text/calendar'}),t.name.replace(/[^\p{L}\p{N} _-]/gu,'')+'.ics');
 $('#et').onclick=()=>editTrip(t);
 $('#ar').onclick=async()=>{t.arch=!t.arch;await D.put('trips',t);route()};
 $('#dt').onclick=async()=>{if(!confirm('Reise samt aller Inhalte löschen?'))return;await D.deleteTrip(t.id);location.hash='#/'}}
TABS.ov=ovTab;TABS.items=planTab;TABS.map=mapTab;TABS.bookings=bookTab;

// ---------------------------------------------------------------- Orte & Ideen
let pf='all';
TABS.places=async(c,t)=>{
 const all=(await rows('places',t.id)).sort((a,b)=>a.title.localeCompare(b.title));
 backfill(all,'places',p=>p.title+' '+(p.address||'')).then(ch=>{if(ch&&location.hash.includes('/places'))route()});
 const kinds=[...new Set(all.map(p=>p.kind||'Sonstiges'))].sort(),pl=all.filter(p=>pf==='all'||(pf==='fav'?p.fav:(p.kind||'Sonstiges')===pf));
 const chip=(k,l)=>`<button class="chip${pf===k?' on':''}" data-pf="${esc(k)}">${esc(l)}</button>`;
 c.innerHTML=`<h2>Orte & Ideen</h2><p class="mut">Ort einmal suchen, dann als Aktivität einplanen, als Unterkunft buchen und auf der Karte sehen.</p>`
  +(all.length?`<div class="chips">${chip('all','Alle')}${chip('fav','★ Favoriten')}${kinds.map(k=>chip(k,k)).join('')}</div>`:'')
  +(pl.map(p=>{const ph=photoUrl(p);return card('place',p.id,(p.fav?'★ ':'')+esc(p.title),(p.kind&&p.kind!=='Sonstiges'?esc(p.kind)+' · ':'')+(esc([p.cat,p.address].filter(Boolean).join(' · '))||'—')+(p.lat==null?' · <span class="warn">ohne Position</span>':''),ph?`<img class="th" src="${esc(ph)}" alt="">`:'')}).join('')||`<p class="mut">${all.length?'Keine Orte in diesem Filter.':'Noch keine Orte. Tippe auf +, um zu suchen.'}</p>`)+fab;
 c.querySelectorAll('[data-pf]').forEach(b=>b.onclick=e=>{e.stopPropagation();pf=b.dataset.pf;route()})};

// ---------------------------------------------------------------- Dokumente
TABS.docs=async(c,t)=>{
 const[dc,bk]=await Promise.all([rows('docs',t.id),rows('bookings',t.id)]);
 const where=d=>{const b=bk.find(x=>x.id===d.bookingId),s=b?.segs?.find(x=>x.id===d.segId);return b?esc(b.title)+(s?` › ${esc(s.from)} → ${esc(s.to)}`:''):'Reise'};
 c.innerHTML='<h2>Dokumente</h2>'+(dc.map(d=>card('doc',d.id,esc(d.name),`${where(d)} · ${Math.round((d.blob?.size||0)/1024)} KB`)).join('')||'<p class="mut">Noch keine Dokumente (PDF, Bilder). Sie bleiben offline verfügbar. Tippe auf +, um eines hinzuzufügen.</p>')+fab};

// ---------------------------------------------------------------- Infos (mit Suche)
TABS.infos=async(c,t)=>{
 const order=[...INFO_CATS],l=(await rows('infos',t.id)).sort((a,b)=>(b.fav||0)-(a.fav||0)||order.indexOf(a.cat||'Sonstiges')-order.indexOf(b.cat||'Sonstiges')||a.title.localeCompare(b.title));
 c.innerHTML='<h2>Wichtige Informationen</h2>'+(l.length?'<input type="search" id="isq" placeholder="Suchen …" aria-label="Infos durchsuchen">':'')
  +'<div id="il">'+(l.map(x=>`<div data-s="${esc((x.title+' '+(x.text||'')+' '+(x.cat||'')).toLowerCase())}">${card('info',x.id,(x.fav?'★ ':'')+esc(x.title),`${esc(x.cat||'Sonstiges')} · ${esc((x.text||'').slice(0,80))}`)}</div>`).join('')||'<p class="mut">Noch leer (Notrufnummern, Hotel, Versicherung, Visa …). Alles bleibt offline verfügbar.</p>')+'</div>'+fab;
 const q=$('#isq');if(q)q.oninput=()=>{const v=q.value.trim().toLowerCase();c.querySelectorAll('#il>[data-s]').forEach(e=>e.style.display=!v||e.dataset.s.includes(v)?'':'none')}};

// ---------------------------------------------------------------- Mehr
TABS.more=async(c,t)=>{
 const[tk,nt,st]=await Promise.all(['tasks','notes','stations'].map(s=>rows(s,t.id))),n={tasks:` (${tk.filter(x=>!x.done).length} offen)`,notes:` (${nt.length})`,stations:` (${st.length})`};
 c.innerHTML='<h2>Mehr</h2>'+MORE.map(([k,l])=>`<a class="card" style="display:block;color:inherit;text-decoration:none" href="#/trip/${t.id}/${k}">${l}${n[k]||''}</a>`).join('')};

TABS.stations=async(c,t)=>{
 const st=L.sortStations(await rows('stations',t.id));backfill(st,'stations',s=>`${s.address||s.name} ${t.dest}`).then(ch=>{if(ch&&location.hash.includes('/stations'))route()});
 c.innerHTML=back(t)+'<h2>Stationen</h2><p class="mut">Stationen gruppieren die Reise (z. B. Bangkok, Chiang Mai, Phuket). Die Hauptansicht bleibt chronologisch.</p>'
  +(st.map(s=>card('station',s.id,'📍 '+esc(s.name),(s.start?fd(s.start)+(s.end&&s.end!==s.start?' – '+fd(s.end):''):'ohne Zeitraum')+(s.lat==null?' · <span class="warn">ohne Position</span>':''),s.img?`<img class="th" src="${s.img}" alt="">`:'')).join('')||'<p class="mut">Noch keine Stationen. Tippe auf +.</p>')+fab};

TABS.tasks=async(c,t)=>{
 const[tk,st]=await Promise.all([rows('tasks',t.id),rows('stations',t.id)]),sn=id=>st.find(s=>s.id===id)?.name;
 tk.sort((a,b)=>(a.done-b.done)||(a.due||'9').localeCompare(b.due||'9'));
 c.innerHTML=back(t)+'<h2>Aufgaben</h2>'+(tk.map(x=>card('task',x.id,`<span class="${x.done?'done':''}">${esc(x.title)}</span>`,[x.due?'fällig '+fd(x.due):'',sn(x.stationId)?'📍 '+esc(sn(x.stationId)):'',x.remind?'🔔':''].filter(Boolean).join(' · '),`<input type="checkbox" data-c="tasks:${x.id}"${x.done?' checked':''} aria-label="erledigt">`)).join('')||'<p class="mut">Keine Aufgaben.</p>')+fab};

TABS.packing=async(c,t)=>{
 const pk=(await rows('packing',t.id)).sort((a,b)=>((a.cat||'')+a.title).localeCompare((b.cat||'')+b.title));let last;
 c.innerHTML=back(t)+'<div class="row w"><button id="ts">Als Vorlage speichern</button><button id="tl">Vorlage übernehmen</button><button id="tm">Vorlagen löschen</button></div><h2>Packliste</h2>'
  +(pk.map(x=>{const h=x.cat!==last?`<h3>${esc(x.cat||'Sonstiges')}</h3>`:'';last=x.cat;return h+card('pack',x.id,`<span class="${x.done?'done':''}">${esc(x.title)}</span>`,'',`<input type="checkbox" data-c="packing:${x.id}"${x.done?' checked':''} aria-label="eingepackt">`)}).join('')||'<p class="mut">Noch leer.</p>')+fab;
 const tp=async()=>(await D.get('settings','tpl'))?.v||{};
 $('#ts').onclick=async()=>{const n=prompt('Name der Vorlage');if(!n)return;const V=await tp();if(V[n]&&!confirm(`Vorlage „${n}“ überschreiben?`))return;V[n]=pk.map(({title,cat})=>({title,cat:cat||''}));await D.put('settings',{id:'tpl',v:V});toast('Vorlage gespeichert.')};
 // Anwenden erzeugt unabhängige Kopien; die Vorlage bleibt unverändert
 $('#tl').onclick=async()=>{const V=await tp(),ns=Object.keys(V);if(!ns.length)return toast('Keine Vorlagen vorhanden.');const i=await pick('Vorlage übernehmen',ns);if(i==null)return;for(const x of V[ns[i]])await D.put('packing',{tripId:t.id,title:x.title,cat:x.cat,done:false});route()};
 $('#tm').onclick=async()=>{const V=await tp(),ns=Object.keys(V);if(!ns.length)return toast('Keine Vorlagen vorhanden.');const i=await pick('Welche Vorlage löschen?',ns);if(i==null||!confirm(`Vorlage „${ns[i]}“ löschen? Packlisten von Reisen bleiben unverändert.`))return;delete V[ns[i]];await D.put('settings',{id:'tpl',v:V});toast('Vorlage gelöscht.')}};

TABS.notes=async(c,t)=>{
 const[nt,it,bk,pl,st]=await Promise.all(['notes','items','bookings','places','stations'].map(s=>rows(s,t.id))),M={item:it,booking:bk,place:pl,station:st},K={item:'Plan',booking:'Buchung',place:'Ort',station:'Station'};
 c.innerHTML=back(t)+'<h2>Notizen</h2>'+(nt.sort((a,b)=>b.created-a.created).map(n=>{const r=n.refType&&M[n.refType]?.find(x=>x.id===n.refId);
  return`<div class="card" data-k="note" data-id="${n.id}"><div style="white-space:pre-wrap">${esc(n.text)}</div><div class="row mut"><span>${r?`<a href="#" data-open="${n.refType}:${n.refId}">${K[n.refType]}: ${esc(r.title||r.name)}</a>`:'Allgemein'}</span><button data-nd="${n.id}" aria-label="Notiz löschen">✕</button></div></div>`}).join('')||'<p class="mut">Noch keine Notizen. Notizen zu Aktivitäten, Buchungen und Orten erscheinen hier automatisch.</p>')+fab;
 c.querySelectorAll('[data-open]').forEach(a=>a.onclick=e=>{e.preventDefault();e.stopPropagation();const[k,i]=a.dataset.open.split(':');sheet(k,i)})};

// ---------------------------------------------------------------- Kosten
TABS.costs=async(c,t)=>{
 const bk=(await rows('bookings',t.id)).filter(b=>b.price!=null&&b.status!=='storniert'),tot=L.sumByCurrency(bk),eur=L.totalEur(tot,S.rates),by={};
 for(const b of bk){const k=(b.cur||'EUR').toUpperCase(),o=by[b.type]??={};o[k]=(o[k]||0)+b.price}
 const sums=o=>Object.entries(o).map(([k,v])=>L.money(v,k,S.rates,S.eur)).join(' + ');
 const paid=bk.filter(b=>b.paid),openSum=L.sumByCurrency(bk.filter(b=>!b.paid));
 c.innerHTML=back(t)+'<h2>Kosten</h2>'+(Object.entries(tot).map(([k,v])=>`<div class="card row"><span>${esc(k)}</span><b>${L.fmtNum(v)} ${esc(k)}</b></div>`).join('')||'<p class="mut">Noch keine Preise bei Buchungen.</p>')
  +(bk.length?`<div class="card">Gesamt in EUR: <b>${!S.eur?'Anzeige ausgeschaltet (Einstellungen)':eur==null?(navigator.onLine?'Kurs wird geladen …':'Kein Kurs gespeichert (offline)'):'ca. '+Math.round(eur).toLocaleString('de-DE')+' €'}</b><div class="mut">Bezahlt: ${paid.length} von ${bk.length} Buchungen · noch offen: ${sums(openSum)||'nichts'}<br>Kurse: ${S.rates?.at?new Date(S.rates.at).toLocaleString('de-DE'):'noch nicht geladen'}. Originalbeträge bleiben immer erhalten.</div><div class="warn" id="rf"></div></div>`:'')
  +'<h3>Nach Art</h3>'+Object.entries(by).map(([k,v])=>`<div class="card"><b>${esc(k)}</b><div class="mut">${sums(v)}</div></div>`).join('')+'<button id="rt">Kurse jetzt aktualisieren</button>';
 const run=async f=>{const r=await refreshRates(Object.keys(tot),f);if(r.ch)route();else if(r.fail.length)$('#rf').textContent='Kurs nicht abrufbar für: '+r.fail.join(', ')+(navigator.onLine?'':' (offline)');else if(f)toast('Kurse sind aktuell.')};
 $('#rt').onclick=()=>run(true);run(false)};
