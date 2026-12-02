import*as D from './db.js';
const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const fd=d=>d?new Date(d+'T12:00').toLocaleDateString('de-DE',{day:'numeric',month:'short',year:'numeric'}):'ohne Datum';
const days=d=>Math.ceil((new Date(d+'T00:00')-new Date().setHours(0,0,0,0))/864e5);
const toast=m=>{const t=$('#toast');t.textContent=m;t.className='on';setTimeout(()=>t.className='',2200)};
const BT=['Flug','Zug','Bus','Mietwagen','Fähre','Transfer','Unterkunft','Restaurant','Aktivität','Eintrittskarte','Sonstiges'];
const S={ // Entitäten: Felder (k=Schlüssel,l=Label,t=Typ,r=Pflicht)
 items:{n:'Plan',a:'Eintrag',f:[{k:'title',l:'Titel',r:1},{k:'date',l:'Datum',t:'date'},{k:'time',l:'Beginn',t:'time'},{k:'end',l:'Ende',t:'time'},{k:'type',l:'Art',t:'select',o:['Aktivität','Transfer','Idee','Unterkunft','Flug','Zug','Restaurant']},{k:'dur',l:'Dauer in Min. (Transfer)',t:'number'},{k:'place',l:'Ort'},{k:'note',l:'Notiz',t:'textarea'}]},
 bookings:{n:'Buchungen',a:'Buchung',f:[{k:'type',l:'Kategorie',t:'select',o:BT},{k:'title',l:'Bezeichnung',r:1},{k:'provider',l:'Anbieter'},{k:'ref',l:'Buchungsnummer'},{k:'date',l:'Datum',t:'date'},{k:'time',l:'Uhrzeit',t:'time'},{k:'status',l:'Status',t:'select',o:['bestätigt','offen','storniert']},{k:'price',l:'Preis',t:'number'},{k:'cur',l:'Währung'},{k:'paid',l:'bezahlt',t:'checkbox'},{k:'segs',l:'Segmente (je Zeile: Von > Nach, Datum Zeit)',t:'textarea'},{k:'note',l:'Notiz',t:'textarea'}]},
 places:{n:'Orte',a:'Ort',f:[{k:'title',l:'Name',r:1},{k:'cat',l:'Kategorie'},{k:'address',l:'Adresse'},{k:'lat',l:'Breite',t:'number'},{k:'lon',l:'Länge',t:'number'},{k:'url',l:'Website'},{k:'note',l:'Notiz',t:'textarea'}]},
 tasks:{n:'Aufgaben',a:'Aufgabe',f:[{k:'title',l:'Titel',r:1},{k:'due',l:'Fällig am',t:'date'},{k:'done',l:'erledigt',t:'checkbox'},{k:'note',l:'Notiz',t:'textarea'}]},
 packing:{n:'Packliste',a:'Packstück',f:[{k:'title',l:'Gegenstand',r:1},{k:'cat',l:'Kategorie'},{k:'done',l:'eingepackt',t:'checkbox'}]},
 infos:{n:'Infos',a:'Information',f:[{k:'title',l:'Titel',r:1},{k:'text',l:'Inhalt',t:'textarea'},{k:'fav',l:'Favorit',t:'checkbox'}]}};
function form(title,fields,v={}){return new Promise(res=>{const d=$('#dlg');
 d.innerHTML=`<form method="dialog"><h2>${esc(title)}</h2>`+fields.map(f=>{const x=v[f.k]??'',n=`name="${f.k}"${f.r?' required':''}`;
 const inp=f.t==='select'?`<select ${n}>${f.o.map(o=>`<option${o===x?' selected':''}>${esc(o)}</option>`)}</select>`:f.t==='textarea'?`<textarea ${n} rows="3">${esc(x)}</textarea>`:f.t==='checkbox'?`<input type="checkbox" ${n}${x?' checked':''}>`:`<input ${n} type="${f.t||'text'}"${f.t==='number'?' step="any"':''} value="${esc(x)}">`;
 return f.t==='checkbox'?`<label class="chk">${inp} ${esc(f.l)}</label>`:`<label>${esc(f.l)}${inp}</label>`}).join('')+
 `<div class="row"><button value="no" formnovalidate>Abbrechen</button><button class="pri" value="ok">Speichern</button></div></form>`;
 d.onclose=()=>{if(d.returnValue!=='ok')return res(null);const o={...v};const m=new FormData(d.querySelector('form'));
  fields.forEach(f=>{o[f.k]=f.t==='checkbox'?m.has(f.k):f.t==='number'?(m.get(f.k)===''?null:+m.get(f.k)):m.get(f.k)});res(o)};d.returnValue='';d.showModal();const s0=d.querySelector('[name=start]'),e0=d.querySelector('[name=end]');if(s0&&e0)s0.onchange=()=>{e0.min=s0.value;if(!e0.value||e0.value<s0.value)e0.value=s0.value}})}
const TF=[{k:'name',l:'Name der Reise',r:1},{k:'dest',l:'Hauptreiseziel',r:1},{k:'start',l:'Startdatum',t:'date',r:1},{k:'end',l:'Enddatum',t:'date',r:1},{k:'desc',l:'Beschreibung',t:'textarea'},{k:'stations',l:'Stationen (kommagetrennt)'}];
async function saveTrip(t){if(t.end<t.start)return toast('Ende liegt vor dem Start.');
 const o=(await D.all('trips')).filter(x=>x.id!==t.id&&x.start<=t.end&&x.end>=t.start);
 if(o.length&&!confirm('Überschneidung mit: '+o.map(x=>x.name).join(', ')+'\nTrotzdem speichern?'))return;await D.put('trips',t);route()}
const cost=(b,rates)=>b.price==null?'':`${b.price.toLocaleString('de-DE')} ${esc(b.cur||'EUR')}`+((b.cur&&b.cur!=='EUR'&&rates?.[b.cur])?` (ca. ${(b.price*rates[b.cur]).toFixed(0)} EUR)`:'');
const hm=t=>t?+t.slice(0,2)*60+ +t.slice(3,5):null;
function overlaps(items){const r=new Set,l=items.filter(i=>i.date&&i.time&&i.type!=='Idee').map(i=>({...i,s:hm(i.time),e:hm(i.end)??hm(i.time)+(i.dur||0)}));
 l.forEach(a=>l.forEach(b=>{if(a.id<b.id&&a.date===b.date&&a.s<b.e&&b.s<a.e)r.add(a.id).add(b.id)}));return r}
function ics(trip,items){const z=s=>s.replace(/[-:]/g,'');const L=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Reiseplaner//DE'];
 items.filter(i=>i.date).forEach(i=>{L.push('BEGIN:VEVENT','UID:'+i.id+'@reiseplaner','DTSTAMP:'+z(new Date().toISOString().slice(0,19))+'Z');
  if(i.time){L.push('DTSTART:'+z(i.date+'T'+i.time+':00'));L.push('DTEND:'+z(i.date+'T'+(i.end||i.time)+':00'))}else L.push('DTSTART;VALUE=DATE:'+z(i.date));
  L.push('SUMMARY:'+i.title.replace(/[,;]/g,' '),'LOCATION:'+(i.place||'').replace(/[,;]/g,' '),'END:VEVENT')});L.push('END:VCALENDAR');
 dl(new Blob([L.join('\r\n')],{type:'text/calendar'}),trip.name+'.ics')}
const dl=(b,n)=>{const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=n;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5e3)};
const rd=b=>new Promise(r=>{const f=new FileReader;f.onload=()=>r(f.result);f.readAsDataURL(b)});
async function home(){const ts=(await D.all('trips')).sort((a,b)=>a.start.localeCompare(b.start)),now=new Date().toISOString().slice(0,10);
 const card=t=>{const c=days(t.start),cd=c>0?`in ${c} Tagen`:t.end>=now?'läuft':'vorbei';
  return `<a class="card trip" href="#/trip/${t.id}/ov"><div class="hero"${t.img?` style="background-image:url(${t.img})"`:''}><b>${esc(t.name)}</b><span class="cd">${cd}</span></div><div class="body">${esc(t.dest)}${t.demo?' · Beispiel':''}<div class="mut">${fd(t.start)} – ${fd(t.end)}</div></div></a>`};
 const up=ts.filter(t=>t.end>=now&&!t.arch),past=ts.filter(t=>t.end<now||t.arch);
 $('#app').innerHTML=`<h1>Meine Reisen</h1>${up.map(card).join('')||'<p class="mut">Noch keine kommende Reise. Lege eine neue an oder lade Beispieldaten in den Einstellungen.</p>'}${past.length?'<h2>Vergangene Reisen</h2>'+past.map(card).join(''):''}<button class="pri fab" id="new">+</button>`;
 $('#new').onclick=async()=>{const t=await form('Neue Reise',TF,{});if(t){t.stations=(t.stations||'').split(',').map(s=>s.trim()).filter(Boolean);await saveTrip(t)}}}
async function trip(id,tab){const t=await D.get('trips',id);if(!t)return location.hash='#/';
 const TB=[['ov','Übersicht'],['items','Plan'],['bookings','Buchungen'],['places','Orte'],['map','Karte'],['docs','Dokumente'],['tasks','Aufgaben'],['packing','Packliste'],['infos','Infos'],['costs','Kosten']];
 const rates=(await D.get('settings','rates'))?.v,proxy=(await D.get('settings','proxy'))?.v;
 let h=`<a href="#/">‹ Reisen</a><h1>${esc(t.name)}</h1><div class="mut">${esc(t.dest)} · ${fd(t.start)} – ${fd(t.end)}</div><div class="tabs">${TB.map(([k,l])=>`<a href="#/trip/${id}/${k}" class="${k===tab?'on':''}">${l}</a>`).join('')}</div>`;
 const rows=async s=>(await D.byTrip(s,id));
 if(tab==='ov'){const [it,tk,bk]=await Promise.all([rows('items'),rows('tasks'),rows('bookings')]),ov=overlaps(it),now=new Date().toISOString().slice(0,10);
  const nx=it.filter(i=>i.date>=now).sort((a,b)=>(a.date+(a.time||'')).localeCompare(b.date+(b.time||''))).slice(0,5);
  h+=`<div class="card"><b>Nächste Termine</b>${nx.map(i=>`<div>${fd(i.date)} ${i.time||''} – ${esc(i.title)}</div>`).join('')||'<div class="mut">Keine anstehenden Termine.</div>'}</div>
  <div class="card">Offene Aufgaben: <b>${tk.filter(x=>!x.done).length}</b> · Buchungen: <b>${bk.length}</b> (offen: ${bk.filter(b=>b.status==='offen').length})</div>
  ${ov.size?`<div class="card warn">⚠ ${ov.size} Plan-Einträge überschneiden sich zeitlich.</div>`:''}
  ${t.stations?.length?`<div class="card">Stationen: ${t.stations.map(esc).join(' → ')}</div>`:''}
  <div id="wx" class="card"></div><div class="row w"><button id="cv">Titelbild</button><button id="pr">PDF</button><button id="et">Reise bearbeiten</button><button id="ics">ICS exportieren</button><button id="ar">${t.arch?'Reaktivieren':'Archivieren'}</button><button class="dng" id="dt">Löschen</button></div>`;
  $('#app').innerHTML=h;
  $('#et').onclick=async()=>{const n=await form('Reise bearbeiten',TF,{...t,stations:(t.stations||[]).join(', ')});if(n){n.stations=(n.stations||'').split(',').map(s=>s.trim()).filter(Boolean);await saveTrip(n)}};
  $('#ics').onclick=()=>ics(t,it);wire(t,it);$('#ar').onclick=async()=>{t.arch=!t.arch;await D.put('trips',t);route()};
  $('#dt').onclick=async()=>{if(!confirm('Reise samt aller Inhalte löschen?'))return;for(const s of Object.keys(S).concat('docs'))for(const r of await rows(s))await D.del(s,r.id);await D.del('trips',id);location.hash='#/'};return}
 if(tab==='costs'){const bk=(await rows('bookings')).filter(b=>b.price!=null&&b.status!=='storniert');const by={};bk.forEach(b=>{const c=b.cur||'EUR';by[c]=(by[c]||0)+b.price});
  const eur=Object.entries(by).reduce((s,[c,v])=>s+(c==='EUR'?v:rates?.[c]?v*rates[c]:NaN),0);
  h+=`<h2>Kosten</h2>${Object.entries(by).map(([c,v])=>`<div class="card row"><span>${c}</span><b>${v.toLocaleString('de-DE')} ${c}</b></div>`).join('')||'<p class="mut">Noch keine Preise bei Buchungen.</p>'}
  <div class="card">Gesamt in EUR: <b>${isNaN(eur)?'Kurs fehlt – bitte aktualisieren':'ca. '+eur.toFixed(0)+' EUR'}</b><div class="mut">Bezahlt: ${bk.filter(b=>b.paid).length} von ${bk.length} Buchungen · Kurse: ${rates?new Date(rates.at).toLocaleString('de-DE'):'nie geladen'}</div></div><button id="rt">Wechselkurse online aktualisieren</button>`;
  $('#app').innerHTML=h;$('#rt').onclick=async()=>{try{const r={at:Date.now()};for(const c of Object.keys(by).filter(c=>c!=='EUR')){const j=await(await fetch(`https://api.frankfurter.app/latest?from=${c}&to=EUR`)).json();r[c]=j.rates.EUR}
   await D.put('settings',{id:'rates',v:{...rates,...r}});route()}catch{toast('Offline: letzter Kurs bleibt erhalten.')}};return}
 if(tab==='docs'){const dc=await rows('docs');h+=`<h2>Dokumente</h2>${dc.map(d=>`<div class="card row"><div>${esc(d.name)}</div><button data-o="${d.id}">Öffnen</button><button class="dng" data-x="${d.id}">✕</button></div>`).join('')||'<p class="mut">Noch keine Dokumente (PDF, JPEG, PNG).</p>'}<input type="file" id="fi" accept="application/pdf,image/*" hidden><button class="pri fab" id="add">+</button>`;
  $('#app').innerHTML=h;$('#add').onclick=()=>$('#fi').click();$('#fi').onchange=async e=>{const f=e.target.files[0];if(f){await D.put('docs',{tripId:id,name:f.name,type:f.type,blob:f});route()}};
  document.querySelectorAll('[data-o]').forEach(b=>b.onclick=async()=>{const d=await D.get('docs',b.dataset.o);window.open(URL.createObjectURL(d.blob))});
  document.querySelectorAll('[data-x]').forEach(b=>b.onclick=async()=>{if(confirm('Dokument löschen?')){await D.del('docs',b.dataset.x);route()}});return}
 if(tab==='map'){const pl=(await rows('places')).filter(p=>p.lat!=null&&p.lon!=null);h+='<h2>Karte</h2>';
  if(!pl.length)h+='<p class="mut">Orte mit Koordinaten erscheinen hier. Die Übersicht funktioniert offline; Kartenkacheln sind eine spätere Erweiterung.</p>';
  else{const la=pl.map(p=>p.lat),lo=pl.map(p=>p.lon),c=Math.cos(la[0]*Math.PI/180),x0=Math.min(...lo),y1=Math.max(...la),dx=(Math.max(...lo)-x0)*c||1,dy=(y1-Math.min(...la))||1,k=Math.min(280/dx,200/dy);
   h+=`<svg class="map" viewBox="0 0 340 250">${pl.map(p=>{const x=30+(p.lon-x0)*c*k,y=25+(y1-p.lat)*k;return `<circle cx="${x}" cy="${y}" r="5" fill="#0f7b8a"/><text x="${x+7}" y="${y+3}">${esc(p.title)}</text>`}).join('')}</svg>`+pl.map(p=>`<div class="card"><b>${esc(p.title)}</b> <a href="https://maps.apple.com/?ll=${p.lat},${p.lon}&q=${encodeURIComponent(p.title)}" target="_blank">In Karten öffnen</a></div>`).join('')}
  $('#app').innerHTML=h;return}
 const s=S[tab];let list=await rows(tab);const ov=tab==='items'?overlaps(list):new Set;
 const key={items:i=>(i.date||'9999')+(i.time||''),tasks:i=>i.due||'9999',packing:i=>(i.cat||'')+i.title}[tab]||(i=>i.title);list.sort((a,b)=>key(a).localeCompare(key(b)));
 let last,ld,pe;const line=i=>{let hd2='',gap='';
  if(tab==='items'){const dk=i.date||'';if(dk!==ld){hd2=`<h2>${i.date?fd(i.date):'Ohne Datum / Ideen'}</h2>`;pe=null}
   const st=i.time&&i.type!=='Idee'?hm(i.time):null;if(st!=null){if(pe!=null&&st-pe>=30)gap=`<div class="mut" style="text-align:center">Frei: ${Math.floor((st-pe)/60)} h ${(st-pe)%60} min</div>`;pe=Math.max(pe??0,hm(i.end)??st+(i.dur||0))}ld=dk}
  let sub='';if(tab==='items'){sub=`${fd(i.date)} ${i.time||''}${i.end?'–'+i.end:''} · ${i.type||''}${i.dur?' · '+i.dur+' Min.':''}${i.place?' · '+esc(i.place):''}`}
  if(tab==='bookings')sub=`${i.type} · ${i.status} · ${fd(i.date)} ${esc(i.ref?'· '+i.ref:'')} ${cost(i,rates)}${i.paid?' ✓ bezahlt':''}`;
  if(tab==='places')sub=(i.img?`<img src="${i.img}" alt="" style="width:100%;max-height:140px;object-fit:cover;border-radius:10px">${i.imgSrc?`<div class="mut"><a href="${esc(i.imgSrc)}" target="_blank">Foto: Wikipedia/Wikimedia Commons</a></div>`:''}`:'')+(i.hours?`<div>${esc(i.hours)}</div>`:'')+`<div><button data-ph="${i.id}">Foto wählen</button></div>`+(i.photo&&proxy&&navigator.onLine?`<img src="${proxy}/photo?ref=${encodeURIComponent(i.photo)}" alt="" style="width:100%;max-height:140px;object-fit:cover;border-radius:10px">`:'')+esc(i.address||i.cat||'')+(i.lat!=null&&i.lon!=null?` · <a href="https://maps.apple.com/?ll=${i.lat},${i.lon}&q=${encodeURIComponent(i.title)}" target="_blank">Karte</a>`:'');
  if(tab==='tasks')sub=i.due?'fällig '+fd(i.due):'';if(tab==='infos')sub=esc(i.text||'').replace(/\n/g,'<br>');
  const chk=(tab==='tasks'||tab==='packing')?`<input type="checkbox" data-c="${i.id}"${i.done?' checked':''}>`:'';
  const hd=tab==='packing'&&i.cat!==last?`<h2>${esc(i.cat||'Sonstiges')}</h2>`:'';last=i.cat;
  return hd+hd2+gap+`<div class="card row" data-e="${i.id}">${chk}<div class="${i.done?'done':''}"><b>${i.fav?'★ ':''}${esc(i.title)}</b>${ov.has(i.id)?' <span class="warn">⚠ Überschneidung</span>':''}<div class="mut">${sub}</div>${i.segs?`<div class="mut">${esc(i.segs).replace(/\n/g,'<br>')}</div>`:''}</div></div>`};
 h+=`${tab==='packing'?'<div class="row w"><button id="ts">Als Vorlage speichern</button><button id="tl">Vorlage übernehmen</button></div>':''}${tab==='places'?'<button id="os">Ort online suchen</button><div class="mut">Ortsdaten © OpenStreetMap-Mitwirkende</div>':''}<h2>${s.n}</h2>${list.map(line).join('')||'<p class="mut">Noch leer. Tippe auf + zum Hinzufügen.</p>'}<button class="pri fab" id="add">+</button>`;
 $('#app').innerHTML=h;
 const dflt=()=>{const b=tab==='bookings'?{cur:'EUR',status:'bestätigt'}:{};s.f.filter(f=>f.t==='date').forEach(f=>b[f.k]=t.start);return b};
 const edit=async v=>{const o=await form(v?s.a+' bearbeiten':s.a+' hinzufügen',s.f,v||dflt());if(o){o.tripId=id;await D.put(tab,o);route()}};
 $('#add').onclick=()=>edit();
 document.querySelectorAll('[data-ph]').forEach(b=>b.onclick=()=>pickPhoto(list.find(x=>x.id===b.dataset.ph)));
 if(tab==='packing'){const tp=async()=>(await D.get('settings','tpl'))?.v||{};
  $('#ts').onclick=async()=>{const n=prompt('Name der Vorlage');if(!n)return;const T=await tp();T[n]=list.map(({title,cat})=>({title,cat:cat||''}));await D.put('settings',{id:'tpl',v:T});toast('Vorlage gespeichert.')};
  $('#tl').onclick=async()=>{const T=await tp(),ns=Object.keys(T);if(!ns.length)return toast('Keine Vorlagen vorhanden.');const i=await pick('Vorlage übernehmen',ns);if(i==null)return;for(const x of T[ns[i]])await D.put('packing',{tripId:id,title:x.title,cat:x.cat,done:false});route()}}
 if(tab==='places')$('#os').onclick=async()=>{const q=prompt('Suchbegriff, z. B. „Restaurant in Bangkok“');if(!q)return;
  try{const r=proxy?await(await fetch(`${proxy}/search?q=${encodeURIComponent(q)}`)).json():await freeSearch(q);if(!r.length)return toast('Keine Treffer.');
   const i=await pick('Treffer wählen',r.map(x=>`${x.name} – ${x.address||''}${x.rating?' ★'+x.rating:''}`));if(i==null)return;const x=r[i];
   if(list.some(p=>p.placeId===x.placeId))return toast('Ort ist bereits vorhanden.');
   const np=await D.put('places',{tripId:id,title:x.name,address:x.address,lat:x.lat,lon:x.lon,url:x.website,cat:x.category,placeId:x.placeId,photo:x.photo,hours:x.hours,note:x.phone?'Tel. '+x.phone:''});toast('Gespeichert. Suche Foto …');await wikiPhoto(np);route()}catch{toast('Suche nur online möglich.')}};
 document.querySelectorAll('[data-e]').forEach(e=>e.onclick=ev=>{if(ev.target.tagName==='A'||ev.target.dataset.c||ev.target.dataset.ph)return;const v=list.find(x=>x.id===e.dataset.e);
  if(confirm('Bearbeiten? (Abbrechen = Löschen anbieten)'))edit(v);else if(confirm('Eintrag löschen?'))D.del(tab,v.id).then(route)});
 document.querySelectorAll('[data-c]').forEach(c=>c.onchange=async()=>{const v=list.find(x=>x.id===c.dataset.c);v.done=c.checked;await D.put(tab,v);route()})}
async function settings(){const bk=(await D.get('settings','lastBackup'))?.v,px=(await D.get('settings','proxy'))?.v;
 $('#app').innerHTML=`<h1>Einstellungen</h1><div class="card"><b>Backup</b><div class="mut">Letztes Backup: ${bk?new Date(bk).toLocaleString('de-DE'):'noch nie'}</div>
 <p class="mut">iOS kann lokale Web-App-Daten unter Umständen löschen (z. B. bei Speichermangel oder langer Nichtnutzung). Sichere regelmäßig in „Dateien“ oder iCloud Drive.</p>
 <div class="row"><button class="pri" id="bx">Backup exportieren</button><button id="bi">Wiederherstellen</button></div><input type="file" id="fi" accept=".json" hidden></div>
 <div class="card"><b>Beispieldaten</b><p class="mut">Thailand-Rundreise zum Ausprobieren. Wird als „Beispiel“ markiert.</p><div class="row"><button id="ds">Laden</button><button class="dng" id="dr">Entfernen</button></div></div>
 <div class="card"><b>Google Places (optional)</b><div class="mut">Nicht nötig: Ohne Eintrag nutzt die App kostenlose OpenStreetMap-Daten. Nur für Google: Proxy-Adresse (siehe README).</div><input id="px" placeholder="https://…workers.dev" value="${esc(px||'')}"><button id="pxs">Speichern</button></div><div class="card mut">Speicher: <span id="st">…</span><br>Online-Funktionen (Wechselkurse) senden nur Währungscodes. Ortssuche/Wetter: siehe README.</div>`;
 navigator.storage?.estimate?.().then(e=>$('#st').textContent=`${(e.usage/1e6).toFixed(1)} MB belegt`);
 $('#pxs').onclick=async()=>{await D.put('settings',{id:'proxy',v:$('#px').value.trim().replace(/\/$/,'')});toast('Gespeichert.')};
 $('#bx').onclick=async()=>{const data={};for(const s of D.STORES){data[s]=await D.all(s);if(s==='docs')for(const d of data.docs)d.blob=await rd(d.blob)}
  dl(new Blob([JSON.stringify({app:'reiseplaner',schema:D.VERSION,exported:new Date().toISOString(),data})],{type:'application/json'}),`reiseplaner-backup-${new Date().toISOString().slice(0,10)}.json`);await D.put('settings',{id:'lastBackup',v:Date.now()});settings()};
 $('#bi').onclick=()=>$('#fi').click();
 $('#fi').onchange=async e=>{try{const j=JSON.parse(await e.target.files[0].text());if(j.app!=='reiseplaner'||!j.data||j.schema>D.VERSION)throw 0;
  const n=j.data.trips?.length||0;if(!confirm(`Backup enthält ${n} Reise(n). Alle vorhandenen Daten werden ersetzt. Fortfahren?`))return;
  for(const s of D.STORES){await D.clear(s);for(const r of j.data[s]||[]){if(s==='docs'&&typeof r.blob==='string')r.blob=await(await fetch(r.blob)).blob();await D.put(s,r)}}toast('Wiederhergestellt.');settings()}catch{toast('Ungültige oder beschädigte Backup-Datei. Es wurde nichts verändert.')}};
 $('#ds').onclick=async()=>{await removeDemo();await demo();toast('Beispieldaten geladen.')};$('#dr').onclick=async()=>{await removeDemo();toast('Entfernt.')}}
async function removeDemo(){for(const t of(await D.all('trips')).filter(t=>t.demo)){for(const s of Object.keys(S).concat('docs'))for(const r of await D.byTrip(s,t.id))await D.del(s,r.id);await D.del('trips',t.id)}}
async function demo(){const y=new Date().getFullYear()+1,id=D.uid();await D.put('trips',{id,demo:true,name:'Thailand-Rundreise',dest:'Thailand',start:y+'-02-03',end:y+'-02-20',stations:['Bangkok','Chiang Mai','Phuket'],desc:'Beispielreise'});
 const p=(s,o)=>D.put(s,{tripId:id,...o});
 await p('bookings',{type:'Flug',title:'FRA → BKK',provider:'Thai Airways',ref:'TG1234',date:y+'-02-03',time:'13:10',status:'bestätigt',price:820,cur:'EUR',paid:true,segs:'FRA > BKK, 03.02. 13:10'});
 await p('bookings',{type:'Unterkunft',title:'Riverside Hotel Bangkok',date:y+'-02-04',status:'bestätigt',price:9000,cur:'THB',paid:false});
 await p('items',{title:'Ankunft Bangkok',date:y+'-02-04',time:'06:00',end:'07:00',type:'Flug'});await p('items',{title:'Wat Pho',date:y+'-02-04',time:'10:00',end:'12:00',type:'Aktivität',place:'Bangkok'});
 await p('items',{title:'Stadtführung',date:y+'-02-04',time:'11:00',end:'13:00',type:'Aktivität'});await p('items',{title:'Nachtzug nach Chiang Mai',type:'Idee'});
 await p('places',{title:'Wat Arun',cat:'Sehenswürdigkeit',address:'Bangkok',lat:13.7437,lon:100.4889});
 await p('tasks',{title:'Reisepass prüfen',due:y+'-01-10',done:false});await p('packing',{title:'Sonnencreme',cat:'Hygiene'});await p('packing',{title:'Ladekabel',cat:'Technik'});
 await p('infos',{title:'Notruf Thailand',text:'Touristenpolizei: 1155',fav:true})}
const pick=(title,opts)=>new Promise(res=>{const d=$('#dlg');d.onclose=null;d.innerHTML=`<h2>${esc(title)}</h2>`+opts.map((o,i)=>`<button data-i="${i}" style="width:100%;text-align:left;margin:4px 0;height:auto;padding:8px 12px">${esc(o)}</button>`).join('')+'<button style="width:100%">Abbrechen</button>';
 d.onclick=e=>{const b=e.target.closest('button');if(!b)return;d.onclick=null;d.close();res(b.dataset.i!=null?+b.dataset.i:null)};d.showModal()});
const WC=c=>c<=3?'sonnig/wolkig':c<=48?'Nebel':c<=67?'Regen':c<=77?'Schnee':c<=82?'Schauer':'Gewitter';
async function weather(t,it,force){const key='wx:'+t.id,el=$('#wx');let c=(await D.get('settings',key))?.v;
 if(force){try{const out=[];for(const s of t.stations?.length?t.stations:[t.dest]){const g=(await(await fetch('https://geocoding-api.open-meteo.com/v1/search?count=1&language=de&name='+encodeURIComponent(s))).json()).results?.[0];if(!g)continue;
  const w=await(await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${g.latitude}&longitude=${g.longitude}&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weathercode&timezone=auto&forecast_days=16`)).json();out.push({s,d:w.daily})}
  c={at:Date.now(),out};await D.put('settings',{id:key,v:c})}catch{toast('Offline: gespeicherte Wetterdaten bleiben erhalten.')}}
 let body='<div class="mut">Noch keine Wetterdaten. Bitte online aktualisieren.</div>',warn='';
 if(c?.out?.length){body=c.out.map(o=>{let ix=o.d.time.map((d,i)=>i).filter(i=>o.d.time[i]>=t.start&&o.d.time[i]<=t.end),note='';if(!ix.length){ix=[0,1,2];note=' <span class="mut">(Reise außerhalb des 16-Tage-Vorhersagefensters, zeige die nächsten Tage)</span>'}
  ix.slice(0,4).forEach(i=>{if(o.d.precipitation_probability_max[i]>=70)it.filter(a=>a.date===o.d.time[i]&&a.type==='Aktivität').forEach(a=>warn+=`<div class="warn">⚠ ${fd(a.date)}: Regen wahrscheinlich – ${esc(a.title)}</div>`)});
  return `<div><b>${esc(o.s)}</b>${note}${ix.slice(0,4).map(i=>`<div class="mut">${fd(o.d.time[i])}: ${Math.round(o.d.temperature_2m_min[i])}–${Math.round(o.d.temperature_2m_max[i])} °C, ${WC(o.d.weathercode[i])}, ${o.d.precipitation_probability_max[i]??'?'} % Regen</div>`).join('')}</div>`}).join('')+warn+`<div class="mut">Stand: ${new Date(c.at).toLocaleString('de-DE')}${navigator.onLine?'':' (offline, nicht aktuell)'}</div>`}
 el.innerHTML='<b>Wetter</b>'+body+'<button id="wxr">Wetter aktualisieren</button>';$('#wxr').onclick=()=>weather(t,it,true)}
function wire(t,it){weather(t,it,false);
 $('#pr').onclick=()=>printPlan(t);
 $('#cv').onclick=()=>{const f=document.createElement('input');f.type='file';f.accept='image/*';f.onchange=async()=>{const b=await createImageBitmap(f.files[0]),k=Math.min(1,1000/b.width),c=document.createElement('canvas');c.width=b.width*k;c.height=b.height*k;c.getContext('2d').drawImage(b,0,0,c.width,c.height);t.img=c.toDataURL('image/jpeg',.8);await D.put('trips',t);route()};f.click()}}
async function printPlan(t){const [it,bk,inf]=await Promise.all([D.byTrip('items',t.id),D.byTrip('bookings',t.id),D.byTrip('infos',t.id)]);const g={};it.forEach(i=>(g[i.date||'ohne Datum']??=[]).push(i));
 const wi=confirm('Wichtige Infos (z. B. Versicherung, Notizen) in das PDF aufnehmen?');
 const html=`<!doctype html><meta charset=utf-8><title>${esc(t.name)}</title><style>body{font:14px sans-serif;max-width:700px;margin:20px auto;padding:0 12px}h2{border-bottom:1px solid #999;margin-top:22px}li{margin:3px 0}</style><h1>${esc(t.name)}</h1><p>${esc(t.dest)} · ${fd(t.start)} – ${fd(t.end)}</p><h2>Tagesplan</h2>${Object.keys(g).sort().map(d=>`<h3>${d.length===10?fd(d):d}</h3><ul>${g[d].sort((a,b)=>(a.time||'').localeCompare(b.time||'')).map(i=>`<li>${i.time||''} ${esc(i.title)} ${esc(i.place||'')}</li>`).join('')}</ul>`).join('')}<h2>Buchungen</h2><ul>${bk.map(b=>`<li>${esc(b.type)}: ${esc(b.title)} ${esc(b.ref||'')} ${fd(b.date)}</li>`).join('')}</ul>${wi?'<h2>Wichtige Informationen</h2><ul>'+inf.map(i=>`<li><b>${esc(i.title)}</b> ${esc(i.text||'')}</li>`).join('')+'</ul>':''}<script>onload=()=>print()<\/script>`;
 const w=window.open('','_blank');if(!w)return toast('Pop-up blockiert. Bitte erlauben.');w.document.write(html);w.document.close()}
async function cal(ym){let[y,m]=(ym||new Date().toISOString().slice(0,7)).split('-').map(Number);const[ts,it,tk]=await Promise.all([D.all('trips'),D.all('items'),D.all('tasks')]),pd=n=>String(n).padStart(2,'0'),f=new Date(y,m-1,1),n=new Date(y,m,0).getDate(),off=(f.getDay()+6)%7,E=[];
 ts.forEach(t=>E.push({d:t.start,x:'Start: '+t.name,t:t.id},{d:t.end,x:'Ende: '+t.name,t:t.id}));it.filter(i=>i.date).forEach(i=>E.push({d:i.date,x:(i.time||'')+' '+i.title,t:i.tripId}));tk.filter(k=>k.due&&!k.done).forEach(k=>E.push({d:k.due,x:'Aufgabe: '+k.title,t:k.tripId}));
 const tn=Object.fromEntries(ts.map(t=>[t.id,t.name])),pv=new Date(y,m-2,1),nx=new Date(y,m,1),f2=d=>d.getFullYear()+'-'+pd(d.getMonth()+1);let cells='';for(let i=0;i<off;i++)cells+='<div></div>';
 for(let d=1;d<=n;d++){const day=`${y}-${pd(m)}-${pd(d)}`,c=ts.filter(t=>t.start<=day&&t.end>=day).length;cells+=`<div class="${c?'tr':''} ${c>1?'ov2':''} ${E.some(e=>e.d===day)?'ev':''}">${d}</div>`}
 const L=E.filter(e=>e.d.startsWith(y+'-'+pd(m))).sort((a,b)=>(a.d+a.x).localeCompare(b.d+b.x));
 $('#app').innerHTML=`<div class="row"><a href="#/cal/${f2(pv)}">‹</a><h1>${f.toLocaleDateString('de-DE',{month:'long',year:'numeric'})}</h1><a href="#/cal/${f2(nx)}">›</a></div><div class="cal">${['Mo','Di','Mi','Do','Fr','Sa','So'].map(x=>`<div class="h">${x}</div>`).join('')}${cells}</div><div class="mut">Farbig: Reisetage · Orange Rahmen: sich überschneidende Reisen</div><h2>Termine</h2>${L.map(e=>`<a class="card" style="display:block;color:inherit;text-decoration:none" href="#/trip/${e.t}/ov">${fd(e.d)} – ${esc(e.x)}<div class="mut">${esc(tn[e.t]||'')}</div></a>`).join('')||'<p class="mut">Keine Termine in diesem Monat.</p>'}`}
const CATS={restaurant:['amenity','restaurant'],café:['amenity','cafe'],cafe:['amenity','cafe'],bar:['amenity','bar'],hotel:['tourism','hotel'],museum:['tourism','museum'],sehenswürdigkeit:['tourism','attraction'],sehenswürdigkeiten:['tourism','attraction'],supermarkt:['shop','supermarket'],strand:['natural','beach'],tempel:['amenity','place_of_worship'],park:['leisure','park'],markt:['amenity','marketplace']};
// Kostenlose Ortssuche: Photon (Name/Adresse) und Overpass (Kategorie + Stadt, z. B. "Restaurant in Bangkok"); beides OpenStreetMap-Daten.
async function freeSearch(q){const m=q.match(/^(.+?)\s+(?:in|bei|near)\s+(.+)$/i),c=m&&CATS[m[1].toLowerCase().trim()];
 const ph=async t=>(await(await fetch('https://photon.komoot.io/api/?limit=8&lang=de&q='+encodeURIComponent(t))).json()).features||[];
 if(c){const g=(await ph(m[2]))[0];if(!g)return[];const[lo,la]=g.geometry.coordinates;
  const o=await(await fetch('https://overpass-api.de/api/interpreter',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'data='+encodeURIComponent(`[out:json][timeout:20];nwr["${c[0]}"="${c[1]}"]["name"](around:6000,${la},${lo});out center 15;`)})).json();
  return o.elements.map(e=>{const t=e.tags;return{placeId:`osm:${e.type}/${e.id}`,name:t.name,address:[t['addr:street']&&t['addr:street']+' '+(t['addr:housenumber']||''),t['addr:city']].filter(Boolean).join(', '),lat:e.lat??e.center?.lat,lon:e.lon??e.center?.lon,website:t.website||t['contact:website'],phone:t.phone||t['contact:phone'],category:m[1],hours:t.opening_hours}})}
 return(await ph(q)).map(f=>{const p=f.properties;return{placeId:`osm:${p.osm_type}${p.osm_id}`,name:p.name||p.street||q,address:[p.street&&p.street+' '+(p.housenumber||''),p.postcode,p.city||p.state,p.country].filter(Boolean).join(', '),lat:f.geometry.coordinates[1],lon:f.geometry.coordinates[0],category:p.osm_value}})}
// Foto aus Wikipedia (frei lizenziert, Quelle wird angezeigt), nur wenn ein Artikel in der Nähe zum Namen passt. Wird lokal gespeichert.
async function wikiPhoto(p){if(!navigator.onLine||p.lat==null||p.img)return;try{const j=await(await fetch(`https://de.wikipedia.org/w/api.php?action=query&generator=geosearch&ggscoord=${p.lat}%7C${p.lon}&ggsradius=600&ggslimit=10&prop=pageimages%7Cinfo&inprop=url&piprop=thumbnail&pithumbsize=600&format=json&origin=*`)).json();
 const w=p.title.toLowerCase().split(/\W+/).filter(x=>x.length>3),pg=Object.values(j.query?.pages||{}).find(x=>x.thumbnail&&w.some(k=>x.title.toLowerCase().includes(k)));
 if(!pg)return;p.img=await rd(await(await fetch(pg.thumbnail.source)).blob());p.imgSrc=pg.fullurl;await D.put('places',p)}catch{}}
function pickPhoto(p){const f=document.createElement('input');f.type='file';f.accept='image/*';f.onchange=async()=>{const b=await createImageBitmap(f.files[0]),k=Math.min(1,800/b.width),c=document.createElement('canvas');c.width=b.width*k;c.height=b.height*k;c.getContext('2d').drawImage(b,0,0,c.width,c.height);p.img=c.toDataURL('image/jpeg',.8);delete p.imgSrc;await D.put('places',p);route()};f.click()}
function route(){const [,a,b,c]=location.hash.split('/');document.querySelectorAll('#nav a').forEach(x=>x.classList.toggle('on',x.dataset.n===(a==='settings'||a==='cal'?a:'home')));
 (a==='trip'?trip(b,c||'ov'):a==='settings'?settings():a==='cal'?cal(b):home()).catch(e=>{console.error(e);$('#app').innerHTML='<div class="card warn">Fehler beim Laden der Daten. Bitte Seite neu laden.</div>'})}
addEventListener('hashchange',route);navigator.storage?.persist?.();
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js');route();
