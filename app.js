// Einstiegspunkt: Router, Startseite, Kalender, Start der App.
import*as D from './db.js';
import*as L from './lib.js';
import{$,esc,fd,S,toast,showErr,dbErrMsg,loadSettings,route,saveFile,ic}from './ui.js';
import{trip,newTrip}from './tabs.js';
import{settings}from './settings.js';
import{sheet}from './sheet.js';
import{refreshRates}from './extras.js';
import{remindersCard,wireAck,scheduleReminders}from './reminders.js';

const cssUrl=u=>`url('${String(u).replace(/'/g,'%27').replace(/"/g,'%22')}')`;
const hero=t=>t.img?`linear-gradient(180deg,#0000 35%,#000a),${cssUrl(t.img)}`:'';
const lsGet=(k,d)=>{try{return localStorage.getItem(k)??d}catch{return d}};
const lsSet=(k,v)=>{try{localStorage.setItem(k,v)}catch{}};

// ---------------------------------------------------------------- Startseite
async function home(){
 const today=L.todayStr(),sort=lsGet('tripSort','date'),ts=await D.all('trips');
 ts.sort(sort==='name'?(a,b)=>a.name.localeCompare(b.name,'de'):(a,b)=>a.start.localeCompare(b.start));
 const cd=t=>{const c=L.daysUntil(t.start,today),x=c>0?`in ${c} ${c===1?'Tag':'Tagen'}`:t.end>=today?'läuft':'vorbei';
  return`<a class="card trip" href="#/trip/${t.id}/ov"><div class="hero" style="background-image:${esc(hero(t))||'none'}"><b>${esc(t.name)}</b><span class="cd">${x}</span></div><div class="body">${esc(t.dest)}${t.demo?' · Beispiel':''}${t.arch?' · archiviert':''}<div class="mut">${fd(t.start)} – ${fd(t.end)}</div></div></a>`};
 const up=ts.filter(t=>t.end>=today&&!t.arch),past=ts.filter(t=>t.end<today||t.arch),last=(await D.get('settings','lastBackup'))?.v;
 const warn=L.backupDue(last,ts.length>0)?`<div class="card warn">${last?'Letztes Backup: '+new Date(last).toLocaleDateString('de-DE'):'Noch kein Backup erstellt.'} Deine Daten liegen nur auf diesem Gerät. <a href="#/settings">Jetzt sichern ›</a></div>`:'';
 const rem=await remindersCard();
 $('#app').innerHTML=`<h1>Meine Reisen</h1>${warn}${rem}${ts.length>1?`<div class="chips"><button class="chip${sort==='date'?' on':''}" data-s="date">Nach Datum</button><button class="chip${sort==='name'?' on':''}" data-s="name">Nach Name</button></div>`:''}`
  +(up.map(cd).join('')||'<p class="mut">Noch keine kommende Reise. Lege eine an oder lade Beispieldaten in den Einstellungen.</p>')
  +(past.length?'<h2>Vergangene und archivierte Reisen</h2>'+past.map(cd).join(''):'')+'<button class="pri fab" id="new" aria-label="Neue Reise">'+ic('plus',26)+'</button>';
 $('#new').onclick=newTrip;wireAck($('#app'));
 $('#app').querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>{lsSet('tripSort',b.dataset.s);route()})}

// ---------------------------------------------------------------- Kalender
async function cal(ym){
 if(!/^\d{4}-\d{2}$/.test(ym||''))ym=L.todayStr().slice(0,7);
 const[y,m]=ym.split('-').map(Number),[ts,it,tk,pl]=await Promise.all(['trips','items','tasks','places'].map(D.all)),pd=L.p2,f=new Date(y,m-1,1),n=new Date(y,m,0).getDate(),off=(f.getDay()+6)%7,E=[],today=L.todayStr();
 const tn=Object.fromEntries(ts.map(t=>[t.id,t.name]));
 // Termine: d Datum, z Uhrzeit, x Text, t Reise, o Öffnen, k Art (s Start, e Ende, i Eintrag, a Aufgabe), u Unterkunft (ergibt keinen Punkt im Kalender)
 ts.forEach(t=>E.push({d:t.start,z:'',x:'Start: '+t.name,t:t.id,k:'s'},{d:t.end,z:'',x:'Ende: '+t.name,t:t.id,k:'e'}));
 it.filter(i=>i.date).forEach(i=>{const u=i.type==='Unterkunft',mt=i.endDate&&i.endDate>i.date;
  E.push({d:i.date,z:i.time||'',x:(u&&mt?'Check-in: ':'')+i.title,t:i.tripId,o:'item:'+i.id,k:'i',u});
  if(mt&&['Unterkunft','Mietwagen'].includes(i.type))E.push({d:i.endDate,z:i.end||'',x:(u?'Check-out: ':'Rückgabe: ')+i.title,t:i.tripId,o:'item:'+i.id,k:'i',u});
  else if(L.isFrame(i)){ // Ausflug mit Übernachtung u. ä.: jeder Tag bis zum Ende (Nachtflüge bleiben beim Starttag)
   for(let d=L.addDays(i.date,1),n=0;d<i.endDate&&n<400;d=L.addDays(d,1),n++)E.push({d,z:'',x:'läuft: '+i.title,t:i.tripId,o:'item:'+i.id,k:'i',u});
   E.push({d:i.endDate,z:i.end||'',x:'Ende: '+i.title,t:i.tripId,o:'item:'+i.id,k:'i',u})}});
 tk.filter(k=>k.due&&!k.done).forEach(k=>E.push({d:k.due,z:'',x:'Aufgabe: '+k.title,t:k.tripId,o:'task:'+k.id,k:'a'}));
 const f2=d=>d.getFullYear()+'-'+pd(d.getMonth()+1),pv=new Date(y,m-2,1),nx=new Date(y,m,1),mn=f.toLocaleDateString('de-DE',{month:'long',year:'numeric'});
 const dots=new Set(E.filter(e=>!e.u&&(e.k==='i'||e.k==='a')).map(e=>e.d)),se=new Set(ts.flatMap(t=>[t.start,t.end]));
 let cells='';for(let i=0;i<off;i++)cells+='<i></i>';
 for(let d=1;d<=n;d++){const day=`${y}-${pd(m)}-${pd(d)}`,c=ts.filter(t=>t.start<=day&&t.end>=day).length;
  cells+=`<button class="dc${c?' tr':''}${se.has(day)?' se':''}${c>1?' ov2':''}${day===today?' td':''}" data-d="${day}"${dots.has(day)?' data-dot="1"':''} aria-pressed="false" aria-label="${d}. ${f.toLocaleDateString('de-DE',{month:'long'})}${dots.has(day)?', Termine':''}">${d}</button>`}
 const key=e=>e.d+(e.k==='s'?'0':e.k==='e'?'9':'5')+(e.z||'00:00')+e.x,list=E.filter(e=>e.d.startsWith(ym)).sort((a,b)=>key(a)<key(b)?-1:key(a)>key(b)?1:0),multi=new Set(list.map(e=>e.t)).size>1;
 const row=e=>`<a class="ce${e.k==='s'||e.k==='e'?' se':''}" href="#/trip/${e.t}/ov${e.o?'?open='+encodeURIComponent(e.o):''}"><span class="cz">${esc(e.z)}</span><span class="cx">${esc(e.x)}${multi&&e.k!=='s'&&e.k!=='e'?`<span class="mut"> · ${esc(tn[e.t]||'')}</span>`:''}</span></a>`;
 const wd=d=>new Date(d+'T12:00').toLocaleDateString('de-DE',{weekday:'short'}).replace('.','');
 const grouped=()=>{const M=new Map();for(const e of list){if(!M.has(e.d))M.set(e.d,[]);M.get(e.d).push(e)}
  return[...M].map(([d,r])=>`<div class="cdg"><div class="cdd"><b>${+d.slice(8)}</b><span>${wd(d)}</span></div><div class="cde">${r.map(row).join('')}</div></div>`).join('')||'<p class="mut">Keine Termine in diesem Monat.</p>'};
 $('#app').innerHTML=`<div class="row calh"><a class="btn ib" href="#/cal/${f2(pv)}" aria-label="Vormonat">${ic('left',24)}</a><h1>${mn}</h1><a class="btn ib" href="#/cal/${f2(nx)}" aria-label="Folgemonat">${ic('right',24)}</a></div>`
  +`<div class="cal">${['Mo','Di','Mi','Do','Fr','Sa','So'].map(x=>`<span class="h">${x}</span>`).join('')}${cells}</div><div class="mut cleg">Kräftig: Start und Ende · hell: Reisetage · Punkt: Termine · Orange Rahmen: Reisen überschneiden sich. Tag antippen zeigt nur dessen Termine.</div><div id="cl"></div>`
  +(ts.length?'<button id="ics">Alle Reisen als Kalenderdatei (ICS)</button>':'');
 let sel='';
 const draw=()=>{const r=list.filter(e=>e.d===sel);
  $('#cl').innerHTML=sel?`<h2 class="th2"><span>Termine · ${esc(new Date(sel+'T12:00').toLocaleDateString('de-DE',{weekday:'long',day:'numeric',month:'long'}))}</span><button class="ib sm" id="cx" aria-label="Auswahl aufheben">${ic('x',18)}</button></h2>`+(r.map(row).join('')||'<p class="mut">An diesem Tag ist nichts eingetragen.</p>'):'<h2>Termine</h2>'+grouped();
  $('#app').querySelectorAll('.dc').forEach(b=>{const on=b.dataset.d===sel;b.classList.toggle('sel',on);b.setAttribute('aria-pressed',on)});
  const x=$('#cx');if(x)x.onclick=()=>{sel='';draw()}};
 $('#app').querySelectorAll('.dc').forEach(b=>b.onclick=()=>{sel=sel===b.dataset.d?'':b.dataset.d;draw()});
 draw();
 const b=$('#ics');if(b)b.onclick=()=>saveFile(new Blob([L.buildIcs({trips:ts,items:it.map(i=>({...i,place:pl.find(p=>p.id===i.placeId)?.title||i.place})),tasks:tk,name:'Reiseplaner'})],{type:'text/calendar'}),'reiseplaner.ics')}

// ---------------------------------------------------------------- Router
/** Hash: #/ · #/trip/<id>/<reiter>[?open=art:id] · #/plan · #/cal/<JJJJ-MM> · #/settings */
async function render(){
 const raw=location.hash.replace(/^#/,''),[path,qs]=raw.split('?'),[,a,b,c]=path.split('/'),app=$('#app');
 if(a!=='trip'){delete app.dataset.trip;delete app.dataset.tab}
 document.querySelectorAll('#nav a').forEach(x=>x.classList.toggle('on',x.dataset.n===(a==='trip'?(c==='items'?'plan':'home'):a==='plan'||a==='settings'||a==='cal'?a:'home')));
 if(a==='plan'){ // „Planung“: aktuelle oder nächste Reise, sonst zuletzt geöffnete
  const ts=(await D.all('trips')).filter(t=>!t.arch),today=L.todayStr(),cur=ts.filter(t=>t.end>=today).sort((x,y)=>x.start.localeCompare(y.start))[0],lastId=lsGet('lastTrip',''),t=ts.find(x=>x.start<=today&&today<=x.end)||ts.find(x=>x.id===lastId)||cur||ts[0];
  location.replace(t?`#/trip/${t.id}/items`:'#/');return}
 if(a==='trip'){
  await trip(b,c||'ov');
  const o=new URLSearchParams(qs||'').get('open');
  if(o){history.replaceState(null,'','#'+path);const[k,i]=o.split(':');if(k&&i)await sheet(k,i)}}
 else if(a==='settings')await settings();
 else if(a==='cal')await cal(b);
 else await home()}
let busy=false,again=false;
/** Läuft nie parallel: Aufrufe während eines Renderns lösen genau einen weiteren Durchlauf aus. */
async function router(){
 if(busy){again=true;return}
 busy=true;const app=$('#app');app.dataset.busy='1'; // data-busy / data-route: Zustandsanzeige, auf die sich die automatischen Tests stützen
 try{do{again=false;try{await render()}catch(e){console.error(e);app.innerHTML='<div class="card warn">Fehler beim Laden der Daten. Bitte Seite neu laden.<div class="mut">'+esc(e?.message||e)+'</div></div>'}}while(again)}
 finally{busy=false;delete app.dataset.busy;app.dataset.route=location.hash;scheduleReminders().catch(()=>{})}}

// ---------------------------------------------------------------- Start
const NAVI={home:'case',plan:'list',cal:'cal',settings:'sliders'};
async function boot(){
 document.querySelectorAll('#nav a').forEach(a=>{a.innerHTML=ic(NAVI[a.dataset.n],22)+'<span>'+a.textContent+'</span>'});
 D.setErrorHandler(e=>showErr(dbErrMsg(e)));
 addEventListener('unhandledrejection',e=>{console.error(e.reason);if(e.reason?.name==='QuotaExceededError')showErr(dbErrMsg(e.reason))});
 try{await D.open();await loadSettings()}
 catch(e){$('#app').innerHTML='<div class="card warn"><b>Der lokale Speicher ist nicht verfügbar.</b><p>Die App speichert alle Daten in der Browser-Datenbank (IndexedDB). Das ist im privaten Modus oder bei gesperrtem Websitespeicher nicht möglich.</p><div class="mut">'+esc(e?.message||e)+'</div></div>';return}
 addEventListener('hashchange',router);
 // Beim Zurückkehren in die App neu zeichnen (Countdown, Erinnerungen), aber keine offenen Dialoge stören
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&!document.querySelector('dialog[open]'))router()});
 navigator.storage?.persist?.().catch(()=>{});
 if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(e=>console.warn('Service Worker:',e));
 await router();
 try{const cs=[...new Set((await D.all('bookings')).map(b=>(b.cur||'EUR').toUpperCase()))];if((await refreshRates(cs)).ch){await loadSettings();route()}}catch{}}
boot();
