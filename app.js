import*as D from './db.js';
const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const fd=d=>d?new Date(d+'T12:00').toLocaleDateString('de-DE',{day:'numeric',month:'short',year:'numeric'}):'ohne Datum';
const fdw=d=>d?new Date(d+'T12:00').toLocaleDateString('de-DE',{weekday:'short',day:'numeric',month:'long'}):'💡 Ideen (ohne Datum)';
const days=d=>Math.ceil((new Date(d+'T00:00')-new Date().setHours(0,0,0,0))/864e5);
const p2=n=>String(n).padStart(2,'0');
const addDays=(d,n)=>{const x=new Date(d+'T12:00');x.setDate(x.getDate()+n);return x.getFullYear()+'-'+p2(x.getMonth()+1)+'-'+p2(x.getDate())};
const ab=(d,t)=>d?Math.floor(new Date(d+'T'+(t||'00:00')).getTime()/6e4):null;
const toast=m=>{const t=$('#toast');t.textContent=m;t.className='on';setTimeout(()=>t.className='',2400)};
const rd=b=>new Promise(r=>{const f=new FileReader;f.onload=()=>r(f.result);f.readAsDataURL(b)});
const dl=(b,n)=>{const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=n;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5e3)};
const applyTheme=t=>{if(t==='light'||t==='dark')document.documentElement.dataset.theme=t;else delete document.documentElement.dataset.theme;try{localStorage.setItem('theme',t)}catch{}};
applyTheme((()=>{try{return localStorage.getItem('theme')}catch{}})()||'auto');
const BT=['Flug','Zug','Bus','Mietwagen','Fähre','Transfer','Unterkunft','Restaurantreservierung','Aktivität','Eintrittskarte','Sonstige Buchung'];
const IT=['Aktivität','Restaurant','Transfer','Flug','Zug','Bus','Mietwagen','Fähre','Unterkunft','Idee','Sonstiges'];
const SEG=['Flug','Zug','Bus','Fähre','Transfer'];
const rows=(s,id)=>D.byTrip(s,id);
let T=null;const fab='<button class="pri fab" data-fab>+</button>';
const card=(k,id,title,sub,pre='')=>`<div class="card row" data-k="${k}" data-id="${id}">${pre}<div><b>${title}</b><div class="mut">${sub}</div></div></div>`;
const placeOpts=pl=>[['','— kein Ort —'],...pl.map(p=>[p.id,p.title]),['__s','＋ Ort suchen / anlegen …']];
const cost=(b,rates)=>{const k=(b.cur||'EUR').toUpperCase();return b.price==null?'':`${b.price.toLocaleString('de-DE')} ${esc(k)}`+((k!=='EUR'&&rates?.[k])?` (ca. ${(b.price*rates[k]).toFixed(0)} EUR)`:'')};
const tlabel=i=>`${fd(i.date)} ${i.time||''}`+(i.endDate&&i.endDate!==i.date?` → ${fd(i.endDate)} ${i.end||''}`:i.end?'–'+i.end:'')+(i.dur?` · ${i.dur} Min.`:'');
const bdate=b=>b.date||b.segs?.[0]?.date||'';
const guessType=p=>{const c=(p.cat||'').toLowerCase();return/restaurant|café|cafe|bar|essen/.test(c)?'Restaurant':/hotel|unterkunft/.test(c)?'Unterkunft':'Aktivität'};
const closeThen=(d,fn)=>{d.onclose=()=>{d.onclose=null;fn()};d.close()};
// ---------- Formular ----------
let SR=null;const rg=()=>SR?` min="${SR.start}" max="${SR.end}"`:'';
const segHtml=s=>`<div class="seg card"><div class="fg"><label>Von<input name="sf" value="${esc(s.from||'')}"></label><label>Nach<input name="sto" value="${esc(s.to||'')}"></label></div><div class="fg"><label>Abflug/Abfahrt am<input type="date" name="sd"${rg()} value="${s.date||''}"></label><label>Uhrzeit<input type="time" name="sz" value="${s.time||''}"></label></div><div class="fg"><label>Ankunft am<input type="date" name="se"${rg()} value="${s.endDate||''}"></label><label>Uhrzeit<input type="time" name="sy" value="${s.end||''}"></label></div><label>Nummer (z. B. Flugnummer)<input name="sn" value="${esc(s.nr||'')}"></label><button type="button" data-rm>Segment entfernen</button></div>`;
function form(title,fields,v={},el='#dlg'){return new Promise(res=>{const d=$(el),fl=fields.filter(Boolean);SR=v.__t||null;
 const fh=f=>{const x=v[f.k]??'',n=`name="${f.k}"${f.r?' required':''}`;
  if(f.t==='segs'){const sg=v.segs?.length?v.segs:[{date:v.__d}];return`<div id="segs">${sg.map(segHtml).join('')}</div><button type="button" id="sa">+ Segment hinzufügen</button>`}
  const inp=f.t==='select'?`<select ${n}>${f.o.map(o=>{const[a,b]=Array.isArray(o)?o:[o,o];return`<option value="${esc(a)}"${a===x?' selected':''}>${esc(b)}</option>`}).join('')}</select>`
   :f.t==='textarea'?`<textarea ${n} rows="3">${esc(x)}</textarea>`:f.t==='checkbox'?`<input type="checkbox" ${n}${x?' checked':''}>`
   :(()=>{const i=`<input ${n} type="${f.t||'text'}"${f.t==='number'?' step="any"':''}${f.t==='date'&&v.__t?` min="${v.__t.start}" max="${v.__t.end}"`:''} value="${esc(x)}">`;return(f.t==='date'||f.t==='time')&&!f.r?`<span class="dw">${i}<button type="button" data-clr="${f.k}" aria-label="Leeren">✕</button></span>`:i})();
  return f.t==='checkbox'?`<label class="chk">${inp} ${esc(f.l)}</label>`:`<label>${esc(f.l)}${inp}</label>`};
 let out='',op=false;for(const f of fl){if(f.h&&!op){out+='<div class="fg">';op=true}if(!f.h&&op){out+='</div>';op=false}out+=fh(f)}if(op)out+='</div>';
 d.innerHTML=`<form method="dialog"><button value="ok" hidden></button><h2>${esc(title)}</h2>${out}<div class="row"><button value="no" formnovalidate>Abbrechen</button><button class="pri" value="ok">Speichern</button></div></form>`;
 d.onclick=null;
 d.onclose=()=>{d.onclose=null;if(d.returnValue!=='ok')return res(null);const m=new FormData(d.querySelector('form')),o={...v};delete o.__d;delete o.__t;
  fl.forEach(f=>{if(f.t==='segs'){const g=k=>m.getAll(k);o.segs=g('sf').map((_,i)=>({from:g('sf')[i],to:g('sto')[i],date:g('sd')[i],time:g('sz')[i],endDate:g('se')[i],end:g('sy')[i],nr:g('sn')[i]})).filter(s=>s.from||s.to||s.date);return}
   o[f.k]=f.t==='checkbox'?m.has(f.k):f.t==='number'?(m.get(f.k)===''?null:+m.get(f.k)):m.get(f.k)});res(o)};
 d.returnValue='';d.showModal();
 const q=n=>d.querySelector(`[name=${n}]`),a=q('date'),b=q('endDate'),s0=q('start'),e0=q('end'),fill=t=>{const ti=q('title');if(ti&&!ti.value)ti.value=t};
 if(s0&&e0)s0.onchange=()=>{e0.min=s0.value;if(!e0.value||e0.value<s0.value)e0.value=s0.value};
 if(a&&b){const lo=()=>a.value||v.__t?.start||'';b.min=lo();a.onchange=()=>{b.min=lo();if(b.value&&a.value&&b.value<a.value)b.value=a.value}}
 const ps=q('placeId');if(ps)ps.onchange=async()=>{if(ps.value==='__s'){const p=await searchPlace(v.__t);if(p){ps.insertBefore(new Option(p.title,p.id),ps.lastElementChild);ps.value=p.id;fill(p.title)}else ps.value=v.placeId||''}else if(ps.value)fill(ps.selectedOptions[0].text)};
 const fm=d.querySelector('form');fm.onclick=e=>{const k=e.target.dataset?.clr;if(k){const i=q(k);i.value='';i.dispatchEvent(new Event('change'))}};
 fm.addEventListener('submit',e=>{const T0=v.__t;if(!T0||e.submitter?.value==='no')return;const bad=[...d.querySelectorAll('input[type=date]')].find(i=>i.value&&(i.value<T0.start||i.value>T0.end));if(bad){e.preventDefault();alert('Das Datum liegt außerhalb der Reise ('+fd(T0.start)+' – '+fd(T0.end)+').')}});
 const ty=q('type');if(ty&&v.__t&&ty.tagName==='SELECT')ty.onchange=()=>{if(ty.value==='Idee')['date','time','endDate','end'].forEach(n=>{const e=q(n);if(e)e.value=''})};
 const sa=d.querySelector('#sa');if(sa){const box=d.querySelector('#segs');sa.onclick=()=>{const L=[...box.querySelectorAll('.seg')].pop();box.insertAdjacentHTML('beforeend',segHtml({date:L?(L.querySelector('[name=se]').value||L.querySelector('[name=sd]').value):v.__d,from:L?.querySelector('[name=sto]').value}))};box.onclick=e=>{if(e.target.dataset.rm!=null)e.target.closest('.seg').remove()}}
})}
const pick=(title,opts)=>new Promise(res=>{const d=$('#dlg2');let r=null;d.innerHTML=`<h2>${esc(title)}</h2>`+opts.map((o,i)=>`<button data-i="${i}" class="opt">${esc(o)}</button>`).join('')+'<button class="opt">Abbrechen</button>';
 d.onclick=e=>{const b=e.target.closest('button');if(!b)return;r=b.dataset.i!=null?+b.dataset.i:null;d.close()};d.onclose=()=>{d.onclose=null;d.onclick=null;res(r)};d.showModal()});
// ---------- Ortssuche (kostenlos: Photon/Overpass/Nominatim-Daten, OpenStreetMap) ----------
const CATS={restaurant:['amenity','restaurant'],café:['amenity','cafe'],cafe:['amenity','cafe'],bar:['amenity','bar'],hotel:['tourism','hotel'],museum:['tourism','museum'],sehenswürdigkeit:['tourism','attraction'],sehenswürdigkeiten:['tourism','attraction'],supermarkt:['shop','supermarket'],strand:['natural','beach'],tempel:['amenity','place_of_worship'],park:['leisure','park'],markt:['amenity','marketplace']};
const GC={};
async function geocode(q){try{const f=(await(await fetch('https://photon.komoot.io/api/?limit=1&lang=de&q='+encodeURIComponent(q))).json()).features?.[0];return f?{lat:f.geometry.coordinates[1],lon:f.geometry.coordinates[0]}:null}catch{return null}}
const geoc=async a=>GC[a]??=await geocode(a);
async function freeSearch(q,area){let m=q.match(/^(.+?)\s+(?:in|bei|near)\s+(.+)$/i);if(!m&&CATS[q.toLowerCase().trim()]&&area)m=[0,q.trim(),area];const c=m&&CATS[m[1].toLowerCase().trim()],bias=area?await geoc(area):null;
 if(c){const g=await geoc(m[2]);if(!g)return[];
  const o=await(await fetch('https://overpass-api.de/api/interpreter',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'data='+encodeURIComponent(`[out:json][timeout:20];nwr["${c[0]}"="${c[1]}"]["name"](around:6000,${g.lat},${g.lon});out center 15;`)})).json();
  return o.elements.map(e=>{const t=e.tags;return{placeId:`osm:${e.type}/${e.id}`,name:t.name,address:[t['addr:street']&&t['addr:street']+' '+(t['addr:housenumber']||''),t['addr:city']].filter(Boolean).join(', '),lat:e.lat??e.center?.lat,lon:e.lon??e.center?.lon,website:t.website||t['contact:website'],phone:t.phone||t['contact:phone'],category:m[1],hours:t.opening_hours}})}
 const km=(a,b)=>{const r=x=>x*Math.PI/180,h=Math.sin(r(b.lat-a.lat)/2)**2+Math.cos(r(a.lat))*Math.cos(r(b.lat))*Math.sin(r(b.lon-a.lon)/2)**2;return 12742*Math.asin(Math.sqrt(h))};
 const mp=f=>{const p=f.properties;return{placeId:`osm:${p.osm_type}${p.osm_id}`,name:p.name||p.street||q,address:[p.street&&p.street+' '+(p.housenumber||''),p.postcode,p.city||p.state,p.country].filter(Boolean).join(', '),lat:f.geometry.coordinates[1],lon:f.geometry.coordinates[0],category:p.osm_value}};
 const ph=async t=>((await(await fetch('https://photon.komoot.io/api/?limit=15&lang=de&q='+encodeURIComponent(t)+(bias?`&lat=${bias.lat}&lon=${bias.lon}`:''))).json()).features||[]).map(mp);
 let r=await ph(area?q+' '+area:q);if(bias)r=r.filter(x=>km(bias,x)<60);
 if(bias&&r.length<3){try{const re=q.replace(/[^\p{L}\p{N} ]/gu,' ').trim().split(/\s+/).join('.*');if(re){const o=await(await fetch('https://overpass-api.de/api/interpreter',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'data='+encodeURIComponent(`[out:json][timeout:20];nwr["name"~"${re}",i](around:25000,${bias.lat},${bias.lon});out center 15;`)})).json();
  for(const e of o.elements){const t=e.tags,x={placeId:`osm:${e.type[0].toUpperCase()}${e.id}`,name:t.name,address:[t['addr:street']&&t['addr:street']+' '+(t['addr:housenumber']||''),t['addr:city']].filter(Boolean).join(', '),lat:e.lat??e.center?.lat,lon:e.lon??e.center?.lon,website:t.website,phone:t.phone,hours:t.opening_hours,category:t.tourism||t.amenity||t.shop};if(x.lat!=null&&!r.some(y=>y.placeId===x.placeId))r.push(x)}}}catch{}}
 return r}
async function wikiPhoto(p){if(!navigator.onLine||p.lat==null||p.img)return;try{const j=await(await fetch(`https://de.wikipedia.org/w/api.php?action=query&generator=geosearch&ggscoord=${p.lat}%7C${p.lon}&ggsradius=600&ggslimit=10&prop=pageimages%7Cinfo&inprop=url&piprop=thumbnail&pithumbsize=600&format=json&origin=*`)).json();
 const w=p.title.toLowerCase().split(/\W+/).filter(x=>x.length>3),pg=Object.values(j.query?.pages||{}).find(x=>x.thumbnail&&w.some(k=>x.title.toLowerCase().includes(k)));
 if(!pg)return;const cur=await D.get('places',p.id);if(!cur||cur.img)return;cur.img=await rd(await(await fetch(pg.thumbnail.source)).blob());cur.imgSrc=pg.fullurl;await D.put('places',cur)}catch{}}
async function backfill(pl){if(!navigator.onLine)return;let n=0;for(const p of pl.filter(p=>p.lat==null&&!p.geoTried)){p.geoTried=true;const g=await geocode(p.title+' '+(p.address||''));if(g){p.lat=g.lat;p.lon=g.lon;n++}await D.put('places',p)}if(n)route()}
async function savePlace(tid,x){const ex=await rows('places',tid),f=ex.find(p=>(x.placeId&&p.placeId===x.placeId)||(p.title===x.name&&(p.address||'')===(x.address||'')));if(f){toast('Ort ist schon vorhanden.');return f}
 const p=await D.put('places',{tripId:tid,title:x.name,address:x.address,lat:x.lat,lon:x.lon,url:x.website,cat:x.category,placeId:x.placeId,hours:x.hours,phone:x.phone});wikiPhoto(p);return p}
function searchDlg(t){return new Promise(res=>{const d=$('#dlg2'),ar=[...(t.stations||[]),t.dest].filter((x,i,a)=>x&&a.indexOf(x)===i);let out=null,rs=[];
 d.innerHTML=`<h2>Ort suchen</h2><label>Gebiet<select id="sar">${ar.map(a=>`<option>${esc(a)}</option>`).join('')}</select></label><label>Suchbegriff<input id="sq" placeholder="z. B. Restaurant, Café, Wat Arun" enterkeyhint="search"></label><button class="pri" id="sg" style="width:100%">Suchen</button><div id="sr" class="mut"></div><div class="row w" style="margin-top:8px"><button id="sm">Manuell anlegen</button><button id="sx">Abbrechen</button></div><div class="mut">Ortsdaten © OpenStreetMap-Mitwirkende</div>`;
 const go=async()=>{const q=$('#sq').value.trim();if(!q)return;$('#sr').textContent='Suche …';try{rs=await freeSearch(q,$('#sar').value);$('#sr').innerHTML=rs.length?rs.map((r,i)=>`<button class="opt" data-i="${i}"><b>${esc(r.name)}</b><br><span class="mut">${esc(r.address||r.category||'')}${r.hours?' · '+esc(r.hours):''}</span></button>`).join(''):'Keine Treffer. Anderen Begriff versuchen oder manuell anlegen.'}catch{$('#sr').textContent='Suche nur online möglich. Du kannst den Ort manuell anlegen.'}};
 d.onclick=async e=>{const b=e.target.closest('button');if(!b)return;if(b.id==='sg')go();else if(b.id==='sx')d.close();else if(b.id==='sm'){out='manual';d.close()}else if(b.dataset.i!=null){out=await savePlace(t.id,rs[+b.dataset.i]);d.close()}};
 d.onclose=()=>{d.onclose=null;d.onclick=null;res(out)};d.showModal()})}
async function searchPlace(t){const r=await searchDlg(t);if(r!=='manual')return r;
 const m=await form('Ort manuell anlegen',[{k:'title',l:'Name',r:1},{k:'address',l:'Adresse oder Stadt (für die Position)'},{k:'cat',l:'Kategorie'}],{},'#dlg2');if(!m)return null;
 const g=await geocode(`${m.title} ${m.address||''}`);if(!g)toast('Position nicht ermittelt – wird später online nachgeholt.');
 return savePlace(t.id,{name:m.title,address:m.address,category:m.cat,lat:g?.lat,lon:g?.lon})}
const shrink=async(file,w)=>{const b=await createImageBitmap(file),k=Math.min(1,w/b.width),c=document.createElement('canvas');c.width=b.width*k;c.height=b.height*k;c.getContext('2d').drawImage(b,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.8)};
function pickPhoto(p){const f=document.createElement('input');f.type='file';f.accept='image/*';f.onchange=async()=>{p.img=await shrink(f.files[0],800);delete p.imgSrc;await D.put('places',p);route()};f.click()}
// ---------- Titelbild automatisch (Wikimedia Commons) ----------
async function coverCandidates(kw){const j=await(await fetch(`https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrlimit=30&gsrsearch=${encodeURIComponent(kw+' filetype:bitmap')}&prop=imageinfo&iiprop=url%7Csize%7Cmime&iiurlwidth=900&format=json&origin=*`)).json();
 return Object.values(j.query?.pages||{}).map(p=>({t:p.title,i:p.imageinfo?.[0]})).filter(x=>x.i&&x.i.mime==='image/jpeg'&&x.i.width>=1400&&x.i.width>x.i.height*1.3&&!/flag|map|karte|logo|wappen|coat|locator|stamp|diagram|plan|poster|cover/i.test(x.t)).map(x=>({thumb:x.i.thumburl,page:x.i.descriptionurl}))}
async function autoCover(t){if(t.img||t.imgTried||!navigator.onLine)return false;try{for(const kw of[t.dest,t.name.split(/\s+/).pop()]){const cs=await coverCandidates(kw);if(cs[0]){t.img=await rd(await(await fetch(cs[0].thumb)).blob());t.imgSrc=cs[0].page;await D.put('trips',t);return true}}t.imgTried=true;await D.put('trips',t)}catch{}return false}
async function setCover(t,c){try{t.img=await rd(await(await fetch(c.thumb)).blob());t.imgSrc=c.page;await D.put('trips',t);route()}catch{toast('Bild konnte nicht geladen werden.')}}
async function coverPicker(t){const d=$('#dlg2');let sel=null;d.innerHTML='<h2>Titelbild</h2><div id="cg" class="mut">Suche Bilder …</div><div class="row w"><button id="co">Eigenes Foto</button><button id="cx">Abbrechen</button></div><div class="mut">Fotos: Wikimedia Commons (Lizenz über den Quellenlink)</div>';d.onclick=null;
 d.onclose=()=>{d.onclose=null;sel&&sel()};d.showModal();$('#cx').onclick=()=>d.close();
 $('#co').onclick=()=>{sel=()=>{const f=document.createElement('input');f.type='file';f.accept='image/*';f.onchange=async()=>{t.img=await shrink(f.files[0],1000);delete t.imgSrc;await D.put('trips',t);route()};f.click()};d.close()};
 try{const cs=await coverCandidates(t.dest);$('#cg').innerHTML=cs.slice(0,8).map((c,i)=>`<img src="${c.thumb}" data-i="${i}" class="ci" alt="">`).join('')||'Keine passenden Bilder gefunden.';$('#cg').onclick=e=>{const i=e.target.dataset.i;if(i==null)return;sel=()=>setCover(t,cs[+i]);d.close()}}catch{$('#cg').textContent='Nur online möglich.'}}
// ---------- Reisen ----------
const TF=[{k:'name',l:'Name der Reise',r:1},{k:'dest',l:'Hauptreiseziel (z. B. Thailand)',r:1},{k:'start',l:'Startdatum',t:'date',h:1,r:1},{k:'end',l:'Enddatum',t:'date',h:1,r:1},{k:'stations',l:'Stationen (kommagetrennt, optional)'},{k:'desc',l:'Beschreibung',t:'textarea'}];
async function saveTrip(t){if(t.end<t.start)return toast('Ende liegt vor dem Start.');
 const o=(await D.all('trips')).filter(x=>x.id!==t.id&&x.start<=t.end&&x.end>=t.start);
 if(o.length&&!confirm('Überschneidung mit: '+o.map(x=>x.name).join(', ')+'\nTrotzdem speichern?'))return;await D.put('trips',t);route()}
const parseSt=o=>{o.stations=(o.stations||'').split(',').map(s=>s.trim()).filter(Boolean);return o};
const hero=t=>`${t.img?`linear-gradient(180deg,#0000 35%,#000a),url(${t.img})`:''}`;
async function home(){const ts=(await D.all('trips')).sort((a,b)=>a.start.localeCompare(b.start)),now=new Date().toISOString().slice(0,10);
 const cd=t=>{const c=days(t.start),x=c>0?`in ${c} Tagen`:t.end>=now?'läuft':'vorbei';return`<a class="card trip" href="#/trip/${t.id}/ov"><div class="hero" data-hero="${t.id}" style="background-image:${hero(t)||'none'}"><b>${esc(t.name)}</b><span class="cd">${x}</span></div><div class="body">${esc(t.dest)}${t.demo?' · Beispiel':''}<div class="mut">${fd(t.start)} – ${fd(t.end)}</div></div></a>`};
 const up=ts.filter(t=>t.end>=now&&!t.arch),past=ts.filter(t=>t.end<now||t.arch);
 $('#app').innerHTML=`<h1>Meine Reisen</h1>${up.map(cd).join('')||'<p class="mut">Noch keine kommende Reise. Lege eine an oder lade Beispieldaten in den Einstellungen.</p>'}${past.length?'<h2>Vergangene Reisen</h2>'+past.map(cd).join(''):''}<button class="pri fab" id="new">+</button>`;
 $('#new').onclick=async()=>{const t=await form('Neue Reise',TF,{});if(t)await saveTrip(parseSt(t))};
 for(const t of ts.filter(x=>!x.img&&!x.imgTried)){if(await autoCover(t)){const e=document.querySelector(`[data-hero="${t.id}"]`);if(e)e.style.backgroundImage=hero(t)}}}
// ---------- Plan ----------
function overlaps(items){const L=items.filter(i=>i.date&&i.time&&!['Idee','Unterkunft','Mietwagen'].includes(i.type)).map(i=>{const s=ab(i.date,i.time);return{id:i.id,s,e:i.end?ab(i.endDate||i.date,i.end):s+(i.dur||0)}}),r=new Set;L.forEach(a=>L.forEach(b=>{if(a.id<b.id&&a.s<b.e&&b.s<a.e)r.add(a.id).add(b.id)}));return r}
function expand(items){const R=[];items.forEach(i=>{if(!i.date){R.push({i,d:'',k:'s',t:''});return}R.push({i,d:i.date,k:'s',t:i.time||''});
 if(i.endDate&&i.endDate>i.date){for(let d=addDays(i.date,1);d<i.endDate;d=addDays(d,1))R.push({i,d,k:'c',t:''});R.push({i,d:i.endDate,k:'e',t:i.end||''})}});
 return R.sort((a,b)=>(a.d||'~').localeCompare(b.d||'~')||(a.t||'00:00').localeCompare(b.t||'00:00'))}
const rlabel=r=>{const i=r.i,ac=i.type==='Unterkunft';if(r.k==='c')return ac?'Übernachtung':'läuft';if(r.k==='e')return(ac?'Check-out ':'Ankunft ')+(i.end||'');
 return i.endDate&&i.endDate>i.date?(ac?'Check-in ':'ab ')+(i.time||''):(i.time||'')+(i.end?'–'+i.end:'')};
async function planTab(c,t){const it=await rows('items',t.id),pls=await rows('places',t.id),pn=id=>pls.find(p=>p.id===id)?.title,ov=overlaps(it);let ld,pe;
 const h=expand(it).map(r=>{const i=r.i;let hd='',gap='';if(r.d!==ld){hd=`<h2>${fdw(r.d)}</h2>`;pe=null;ld=r.d}
  if(r.t&&!['Idee','Unterkunft'].includes(i.type)&&r.k!=='c'){const st=ab(r.d,r.t),en=r.k==='s'&&!(i.endDate&&i.endDate>i.date)&&i.end?ab(r.d,i.end):st+(r.k==='s'?(i.dur||0):0);if(pe!=null&&st-pe>=30)gap=`<div class="mut gap">Frei: ${Math.floor((st-pe)/60)} h ${(st-pe)%60} min</div>`;pe=Math.max(pe??0,en)}
  const pt=pn(i.placeId)||i.place;return hd+gap+card('item',i.id,esc(i.title),`${rlabel(r)} · ${esc(i.type||'')}${pt&&pt!==i.title?' · '+esc(pt):''}${r.k==='s'&&ov.has(i.id)?' <span class="warn">⚠ Überschneidung</span>':''}${i.bookingId?' · 🔗':''}`)}).join('');
 c.innerHTML=(h||'<p class="mut">Noch nichts geplant. Tippe auf +: Ort suchen, einplanen, fertig.</p>')+fab}
async function itemForm(t,r={},place){const pls=await rows('places',t.id),nw=!r.id;
 const base=nw?{tripId:t.id,date:t.start,type:place?guessType(place):'Aktivität',placeId:place?.id,title:place?.title,...r}:{...r,type:r.type==='Sehenswürdigkeit'?'Aktivität':r.type};
 const o=await form(nw?'Neuer Plan-Eintrag':'Eintrag bearbeiten',[{k:'placeId',l:'Ort (optional)',t:'select',o:placeOpts(pls)},{k:'title',l:'Titel',r:1},{k:'type',l:'Art',t:'select',o:IT},{k:'date',l:'Datum',t:'date',h:1},{k:'time',l:'Beginn',t:'time',h:1},{k:'endDate',l:'Ende am',t:'date',h:1},{k:'end',l:'Ende um',t:'time',h:1},{k:'dur',l:'Dauer in Min. (z. B. für Transfers)',t:'number'}],{...base,__t:t});
 if(o)await D.put('items',o)}
// ---------- Buchungen ----------
async function genItems(b){for(const x of await rows('items',b.tripId))if(x.bookingId===b.id)await D.del('items',x.id);if(b.status==='storniert')return;
 const base={tripId:b.tripId,bookingId:b.id,auto:1},segs=Array.isArray(b.segs)?b.segs:[];
 if(SEG.includes(b.type)){for(const[i,s]of segs.entries())if(s.date)await D.put('items',{...base,type:b.type,title:`${s.from||'?'} → ${s.to||'?'}${s.nr?' ('+s.nr+')':''}`,date:s.date,time:s.time,endDate:s.endDate||'',end:s.end,seg:i})}
 else if(b.date)await D.put('items',{...base,type:{Restaurantreservierung:'Restaurant','Sonstige Buchung':'Sonstiges',Eintrittskarte:'Aktivität'}[b.type]||b.type,title:b.title,placeId:b.placeId,date:b.date,time:b.time,endDate:b.endDate||'',end:b.end})}
async function bookingForm(t,type,b={}){const pls=await rows('places',t.id),sg=SEG.includes(type),ac=type==='Unterkunft',mc=type==='Mietwagen';
 const f=[sg?{k:'title',l:'Bezeichnung (optional)'}:{k:'title',l:ac?'Name der Unterkunft':'Bezeichnung',r:1},!sg&&!mc?{k:'placeId',l:ac?'Unterkunft aus Orten':'Ort (optional)',t:'select',o:placeOpts(pls)}:null,
  ...(sg?[{k:'segs',t:'segs'}]:[{k:'date',l:ac?'Check-in':mc?'Abholung am':'Datum',t:'date',h:1},{k:'time',l:'Uhrzeit',t:'time',h:1},...(ac||mc?[{k:'endDate',l:ac?'Check-out':'Rückgabe am',t:'date',h:1},{k:'end',l:'Uhrzeit',t:'time',h:1}]:[])]),
  {k:'provider',l:'Anbieter'},{k:'ref',l:'Buchungsnummer'},{k:'status',l:'Status',t:'select',o:['bestätigt','offen','storniert']},{k:'price',l:'Preis',t:'number',h:1},{k:'cur',l:'Währung',h:1},{k:'paid',l:'bezahlt',t:'checkbox'}];
 const base={tripId:t.id,type,status:'bestätigt',cur:'EUR',...(!sg&&{date:t.start}),...b,segs:Array.isArray(b.segs)?b.segs:[]};
 const o=await form((b.id?'Buchung bearbeiten: ':'Neue Buchung: ')+type,f,{...base,__t:t,__d:t.start});if(!o)return;o.cur=(o.cur||'EUR').trim().toUpperCase();
 if(sg&&!o.title)o.title=o.segs.length?`${type}: ${o.segs[0].from||'?'} → ${o.segs.at(-1).to||'?'}`:type;
 await genItems(await D.put('bookings',o))}
// ---------- Detailblatt ----------
const STO={place:'places',item:'items',booking:'bookings',task:'tasks',pack:'packing',info:'infos',doc:'docs'};
async function sheet(kind,id){const d=$('#dlg'),r=await D.get(STO[kind],id);if(!r)return;
 const[nt,pls,bks,its,dcs]=await Promise.all(['notes','places','bookings','items','docs'].map(s=>rows(s,r.tripId))),pn=x=>pls.find(p=>p.id===x);
 const notes=nt.filter(n=>n.refType===kind&&n.refId===id).sort((a,b)=>b.created-a.created),link=(k,i,l)=>`<a href="#" data-a="go:${k}:${i}">${esc(l)}</a>`;let b='',btn='<button data-a="edit">Bearbeiten</button><button class="dng" data-a="del">Löschen</button>';
 if(kind==='place'){const L=[r.cat,r.address,r.hours&&'Öffnungszeiten: '+r.hours].filter(Boolean).map(esc);if(r.phone)L.push(`<a href="tel:${esc(r.phone)}">${esc(r.phone)}</a>`);if(r.url)L.push(`<a href="${esc(r.url)}" target="_blank">Website</a>`);if(r.lat!=null)L.push(`<a href="https://maps.apple.com/?ll=${r.lat},${r.lon}&q=${encodeURIComponent(r.title)}" target="_blank">In Karten öffnen</a>`);
  b=(r.img?`<img class="ph" src="${r.img}" alt="">${r.imgSrc?`<div class="mut"><a href="${esc(r.imgSrc)}" target="_blank">Foto: Wikipedia/Wikimedia Commons</a></div>`:''}`:'')+L.map(x=>`<div>${x}</div>`).join('')+`<div class="mut">Verwendet in ${its.filter(i=>i.placeId===id).length} Plan-Einträgen, ${bks.filter(x=>x.placeId===id).length} Buchungen</div>`;
  btn=`<button class="pri" data-a="plan">In Plan übernehmen</button><button data-a="hotel">Als Unterkunft buchen</button><button data-a="photo">Foto wählen</button>`+btn}
 if(kind==='item'){const p=pn(r.placeId);b=`<div>${esc(tlabel(r))} · ${esc(r.type||'')}</div>`+(p?`<div>Ort: ${link('place',p.id,p.title)}</div>`:r.place?`<div>${esc(r.place)}</div>`:'')+(r.bookingId?`<div>${link('booking',r.bookingId,'Zur Buchung')}</div>`:'');if(r.bookingId)btn='<button data-a="tobook">Buchung bearbeiten</button>'}
 if(kind==='booking'){const p=pn(r.placeId),rates=(await D.get('settings','rates'))?.v;b=`<div>${esc(r.type)} · ${esc(r.status)}${r.provider?' · '+esc(r.provider):''}${r.ref?' · Nr. '+esc(r.ref):''}</div>`+(r.date?`<div>${esc(tlabel(r))}</div>`:'')+(r.price!=null?`<div>${cost(r,rates)}${r.paid?' · bezahlt':' · unbezahlt'}</div>`:'')+(p?`<div>Ort: ${link('place',p.id,p.title)}</div>`:'')+(Array.isArray(r.segs)?r.segs.map(s=>`<div class="mut">${esc(s.from)} → ${esc(s.to)} · ${fd(s.date)} ${s.time||''}${s.endDate?' – '+fd(s.endDate)+' '+(s.end||''):''}${s.nr?' · '+esc(s.nr):''}</div>`).join(''):'')+dcs.filter(x=>x.bookingId===id).map(x=>`<div><a href="#" data-a="od:${x.id}">📎 ${esc(x.name)}</a></div>`).join('')}
 if(kind==='task'){const bk=bks.find(x=>x.id===r.bookingId);b=`<div>${r.due?'Fällig: '+fd(r.due):'Ohne Datum'} · ${r.done?'erledigt':'offen'}</div>`+(bk?`<div>Buchung: ${link('booking',bk.id,bk.title)}</div>`:'');btn=`<button class="pri" data-a="toggle">${r.done?'Wieder öffnen':'Erledigt'}</button>`+btn}
 if(kind==='info')b=`<div style="white-space:pre-wrap">${esc(r.text)}</div>`;if(kind==='pack')b=`<div>${esc(r.cat||'Sonstiges')}</div>`;
 if(kind==='doc'){const bk=bks.find(x=>x.id===r.bookingId);b=bk?`<div>Buchung: ${link('booking',bk.id,bk.title)}</div>`:'';btn='<button class="pri" data-a="open">Öffnen</button>'+btn}
 const nb=['place','item','booking'].includes(kind)?`<h2>Notizen</h2>${notes.map(n=>`<div class="card"><div style="white-space:pre-wrap">${esc(n.text)}</div><div class="row mut"><span>${new Date(n.created).toLocaleDateString('de-DE')}</span><button data-a="nd:${n.id}">✕</button></div></div>`).join('')}<textarea id="nt" rows="2" placeholder="Notiz zu diesem Eintrag …"></textarea><button class="pri" data-a="na" style="margin-top:6px">Notiz speichern</button>`:'';
 d.innerHTML=`<h2>${esc(r.title||r.name)}</h2>${b}${nb}<div class="row w" style="margin-top:12px">${btn}<button data-a="x">Schließen</button></div>`;d.returnValue='';
 d.onclose=()=>{d.onclose=null;route()};if(!d.open)d.showModal();
 d.onclick=async e=>{const el=e.target.closest('[data-a]');if(!el)return;e.preventDefault();const a=el.dataset.a;
  if(a==='na'){const v=$('#nt').value.trim();if(v){await D.put('notes',{tripId:r.tripId,text:v,refType:kind,refId:id,created:Date.now()});sheet(kind,id)}}
  else if(a.startsWith('nd:')){await D.del('notes',a.slice(3));sheet(kind,id)}
  else if(a.startsWith('go:')){const[,k,i]=a.split(':');sheet(k,i)}
  else if(a.startsWith('od:')){const x=await D.get('docs',a.slice(3));window.open(URL.createObjectURL(x.blob))}
  else closeThen(d,()=>act(a,kind,r))}}
async function act(a,kind,r){const t=await D.get('trips',r.tripId);T=t;
 if(a==='edit')await edit(kind,r,t);
 else if(a==='del'){if(!confirm('Wirklich löschen?'))return route();await del(kind,r)}
 else if(a==='plan')await itemForm(t,{},r);
 else if(a==='hotel')await bookingForm(t,'Unterkunft',{placeId:r.id,title:r.title});
 else if(a==='photo')return pickPhoto(r);
 else if(a==='tobook'){const b=await D.get('bookings',r.bookingId);if(b)await bookingForm(t,b.type,b)}
 else if(a==='toggle'){r.done=!r.done;await D.put('tasks',r)}
 else if(a==='open'){window.open(URL.createObjectURL(r.blob));return}
 route()}
async function edit(kind,r,t){
 if(kind==='place'){const o=await form('Ort bearbeiten',[{k:'title',l:'Name',r:1},{k:'cat',l:'Kategorie'},{k:'address',l:'Adresse'},{k:'url',l:'Website'},{k:'phone',l:'Telefon',t:'tel'},{k:'hours',l:'Öffnungszeiten'}],r);if(o){if(o.address!==r.address||o.lat==null){const g=await geocode(o.title+' '+(o.address||''));if(g){o.lat=g.lat;o.lon=g.lon}}await D.put('places',o)}}
 else if(kind==='item'){if(r.bookingId){const b=await D.get('bookings',r.bookingId);if(b)await bookingForm(t,b.type,b)}else await itemForm(t,r)}
 else if(kind==='booking')await bookingForm(t,r.type,r);
 else if(kind==='task')await taskForm(t,r);
 else if(kind==='pack'){const o=await form('Packstück',[{k:'title',l:'Gegenstand',r:1},{k:'cat',l:'Kategorie'},{k:'done',l:'eingepackt',t:'checkbox'}],r);if(o)await D.put('packing',o)}
 else if(kind==='info'){const o=await form('Information',[{k:'title',l:'Titel',r:1},{k:'text',l:'Inhalt',t:'textarea'},{k:'fav',l:'Favorit',t:'checkbox'}],r);if(o)await D.put('infos',o)}
 else if(kind==='doc'){const bks=await rows('bookings',t.id),o=await form('Dokument',[{k:'name',l:'Name',r:1},{k:'bookingId',l:'Zu Buchung (optional)',t:'select',o:[['','— nur zur Reise —'],...bks.map(b=>[b.id,b.title])]}],r);if(o)await D.put('docs',o)}
 else if(kind==='note'){const o=await form('Notiz',[{k:'text',l:'Text',t:'textarea',r:1}],r);if(o)await D.put('notes',o)}
 route()}
async function taskForm(t,r={}){const bks=await rows('bookings',t.id),o=await form(r.id?'Aufgabe bearbeiten':'Neue Aufgabe',[{k:'title',l:'Titel',r:1},{k:'due',l:'Fällig am',t:'date'},{k:'bookingId',l:'Verknüpfte Buchung (optional)',t:'select',o:[['','— keine —'],...bks.map(b=>[b.id,b.title])]},{k:'done',l:'erledigt',t:'checkbox'}],{tripId:t.id,due:t.start,...r});if(o)await D.put('tasks',o)}
async function del(kind,r){const id=r.id,S=STO[kind];
 for(const n of await rows('notes',r.tripId))if(n.refId===id)await D.del('notes',n.id);
 if(kind==='place'){for(const s of['items','bookings'])for(const x of await rows(s,r.tripId))if(x.placeId===id){x.placeId='';await D.put(s,x)}}
 if(kind==='booking'){for(const x of await rows('items',r.tripId))if(x.bookingId===id)await D.del('items',x.id);for(const s of['docs','tasks'])for(const x of await rows(s,r.tripId))if(x.bookingId===id){x.bookingId='';await D.put(s,x)}}
 await D.del(S,id)}
// ---------- Reise-Ansicht ----------
const TB=[['ov','Übersicht'],['items','Plan'],['places','Orte'],['map','Karte'],['bookings','Buchungen'],['more','Mehr']],MORE=[['docs','Dokumente'],['tasks','Aufgaben'],['packing','Packliste'],['notes','Notizen'],['infos','Infos'],['costs','Kosten']];
async function trip(id,tab){const t=await D.get('trips',id);if(!t)return location.hash='#/';T=t;const app=$('#app'),cur=MORE.some(m=>m[0]===tab)?'more':tab;
 if(app.dataset.trip!==id){app.dataset.trip=id;app.dataset.tab='';app.innerHTML=`<a href="#/">‹ Reisen</a><h1 id="tt"></h1><div class="mut" id="ts2"></div><div class="tabs" id="tabs">${TB.map(([k,l])=>`<a href="#/trip/${id}/${k}" data-t="${k}">${l}</a>`).join('')}</div><div id="tc"></div>`;$('#tc').onclick=tcClick}
 $('#tt').textContent=t.name;$('#ts2').textContent=`${t.dest} · ${fd(t.start)} – ${fd(t.end)}`;
 const tabs=$('#tabs');tabs.querySelectorAll('a').forEach(a=>a.classList.toggle('on',a.dataset.t===cur));const on=tabs.querySelector('.on');if(on)tabs.scrollTo({left:on.offsetLeft-(tabs.clientWidth-on.offsetWidth)/2,behavior:'smooth'});
 const same=app.dataset.tab===tab;app.dataset.tab=tab;const y=scrollY;
 await({ov:ovTab,items:planTab,places:placesTab,map:mapTab,bookings:bookTab,more:moreTab,docs:docsTab,tasks:tasksTab,packing:packTab,notes:notesTab,infos:infosTab,costs:costTab}[tab]||ovTab)($('#tc'),t);
 scrollTo(0,same?y:0)}
async function tcClick(e){const c=e.target.closest('[data-c]');if(c){const[s,i]=c.dataset.c.split(':'),r=await D.get(s,i);r.done=c.checked;await D.put(s,r);return route()}
 if(e.target.closest('[data-fab]'))return add();const nd=e.target.closest('[data-nd]');if(nd){if(confirm('Notiz löschen?')){await D.del('notes',nd.dataset.nd);route()}return}
 const k=e.target.closest('[data-k]');if(!k||e.target.closest('a'))return;if(k.dataset.k==='note')return edit('note',await D.get('notes',k.dataset.id),T);sheet(k.dataset.k,k.dataset.id)}
async function add(){const t=T,tab=$('#app').dataset.tab;
 if(tab==='items'){const i=await pick('Zum Plan hinzufügen',['Ort suchen und einplanen','Aus gespeicherten Orten','Eintrag ohne Ort','Idee ohne Datum notieren']);
  if(i===0){const p=await searchPlace(t);if(p)await itemForm(t,{},p)}else if(i===1){const pl=await rows('places',t.id);if(!pl.length)return toast('Noch keine Orte gespeichert.');const j=await pick('Ort wählen',pl.map(p=>p.title));if(j!=null)await itemForm(t,{},pl[j])}else if(i===2)await itemForm(t);else if(i===3)await itemForm(t,{type:'Idee',date:''})}
 else if(tab==='places'){const p=await searchPlace(t);if(p){route();return sheet('place',p.id)}}
 else if(tab==='bookings'){const i=await pick('Art der Buchung',BT);if(i!=null)await bookingForm(t,BT[i])}
 else if(tab==='tasks')await taskForm(t);
 else if(tab==='packing'){const o=await form('Packstück',[{k:'title',l:'Gegenstand',r:1},{k:'cat',l:'Kategorie (z. B. Kleidung)'}],{tripId:t.id});if(o)await D.put('packing',o)}
 else if(tab==='infos'){const o=await form('Information',[{k:'title',l:'Titel',r:1},{k:'text',l:'Inhalt',t:'textarea'},{k:'fav',l:'Favorit',t:'checkbox'}],{tripId:t.id});if(o)await D.put('infos',o)}
 else if(tab==='notes'){const[it,bk,pl]=await Promise.all(['items','bookings','places'].map(s=>rows(s,t.id)));
  const o=await form('Neue Notiz',[{k:'text',l:'Text',t:'textarea',r:1},{k:'ref',l:'Gehört zu (optional)',t:'select',o:[['','— Allgemein —'],...it.filter(i=>!i.auto).map(i=>['item:'+i.id,'Plan: '+i.title]),...bk.map(i=>['booking:'+i.id,'Buchung: '+i.title]),...pl.map(i=>['place:'+i.id,'Ort: '+i.title])]}],{tripId:t.id});
  if(o){const[rt,ri]=(o.ref||':').split(':');await D.put('notes',{tripId:t.id,text:o.text,refType:rt||null,refId:ri||null,created:Date.now()})}}
 else if(tab==='docs'){const f=document.createElement('input');f.type='file';f.accept='application/pdf,image/*';f.onchange=async()=>{const x=f.files[0];if(!x)return;const bks=await rows('bookings',t.id),o=await form('Dokument',[{k:'name',l:'Name',r:1},{k:'bookingId',l:'Zu Buchung (optional)',t:'select',o:[['','— nur zur Reise —'],...bks.map(b=>[b.id,b.title])]}],{name:x.name,tripId:t.id,type:x.type,blob:x});if(o){await D.put('docs',o);route()}};return f.click()}
 route()}
const back=t=>`<a href="#/trip/${t.id}/more">‹ Mehr</a>`;
async function ovTab(c,t){const[it,tk,bk]=await Promise.all(['items','tasks','bookings'].map(s=>rows(s,t.id))),ov=overlaps(it),now=new Date().toISOString().slice(0,10);
 const nx=expand(it.filter(i=>i.date&&(i.endDate||i.date)>=now)).filter(r=>r.d>=now&&r.k!=='c').slice(0,5);
 c.innerHTML=(t.img?`<img class="ph" src="${t.img}" alt="">${t.imgSrc?`<div class="mut"><a href="${esc(t.imgSrc)}" target="_blank">Foto: Wikimedia Commons</a></div>`:''}`:'')+
 `<div class="card"><b>Nächste Termine</b>${nx.map(r=>`<div>${fd(r.d)} ${esc(rlabel(r))} – ${esc(r.i.title)}</div>`).join('')||'<div class="mut">Keine anstehenden Termine.</div>'}</div>
 <div class="card">Offene Aufgaben: <b>${tk.filter(x=>!x.done).length}</b> · Buchungen: <b>${bk.length}</b> (offen: ${bk.filter(b=>b.status==='offen').length})</div>${ov.size?`<div class="card warn">⚠ ${ov.size} Plan-Einträge überschneiden sich zeitlich.</div>`:''}
 ${t.stations?.length?`<div class="card">Stationen: ${t.stations.map(esc).join(' → ')}</div>`:''}<div id="wx" class="card"></div>
 <div class="row w"><button id="cv">Titelbild</button><button id="pr">PDF</button><button id="pr2">PDF + Infos</button><button id="ics">ICS</button><button id="et">Bearbeiten</button><button id="ar">${t.arch?'Reaktivieren':'Archivieren'}</button><button class="dng" id="dt">Löschen</button></div>`;
 weather(t,it,false);$('#cv').onclick=()=>coverPicker(t);$('#pr').onclick=()=>pdfPlan(t,false);$('#pr2').onclick=()=>pdfPlan(t,true);$('#ics').onclick=()=>ics(t,it);
 $('#et').onclick=async()=>{const o=await form('Reise bearbeiten',TF,{...t,stations:(t.stations||[]).join(', ')});if(o)await saveTrip(parseSt(o))};
 $('#ar').onclick=async()=>{t.arch=!t.arch;await D.put('trips',t);route()};
 $('#dt').onclick=async()=>{if(!confirm('Reise samt aller Inhalte löschen?'))return;for(const s of D.STORES.filter(s=>!['trips','settings'].includes(s)))for(const r of await rows(s,t.id))await D.del(s,r.id);await D.del('trips',t.id);location.hash='#/'}}
async function placesTab(c,t){const pl=(await rows('places',t.id)).sort((a,b)=>a.title.localeCompare(b.title));backfill(pl);
 c.innerHTML=`<h2>Orte & Ideen</h2><p class="mut">Ort einmal suchen – dann als Aktivität einplanen, als Unterkunft buchen und auf der Karte sehen.</p>`+(pl.map(p=>card('place',p.id,esc(p.title),esc([p.cat,p.address].filter(Boolean).join(' · ')||'—')+(p.lat==null?' · <span class="warn">ohne Position</span>':''),p.img?`<img class="th" src="${p.img}" alt="">`:'')).join('')||'<p class="mut">Noch keine Orte. Tippe auf +, um zu suchen.</p>')+fab}
async function mapTab(c,t){const all=await rows('places',t.id),pl=all.filter(p=>p.lat!=null&&p.lon!=null);backfill(all);const h='<h2>Karte</h2>';
 if(!pl.length){c.innerHTML=h+'<p class="mut">Orte erscheinen hier, sobald sie eine Position haben.</p>';return}
 const W=Math.min(c.clientWidth||340,720),H=340,mx=(lo,z)=>(lo+180)/360*2**z*256,my=(la,z)=>{const s=Math.sin(la*Math.PI/180);return(.5-Math.log((1+s)/(1-s))/(4*Math.PI))*2**z*256},la=pl.map(p=>p.lat),lo=pl.map(p=>p.lon);let z=16;
 while(z>2){const w=mx(Math.max(...lo),z)-mx(Math.min(...lo),z),hh=my(Math.min(...la),z)-my(Math.max(...la),z);if(w<=W-70&&hh<=H-70)break;z--}
 if(pl.length===1)z=Math.min(z,14);const n=2**z,ox=(mx(Math.max(...lo),z)+mx(Math.min(...lo),z))/2-W/2,oy=(my(Math.min(...la),z)+my(Math.max(...la),z))/2-H/2;let tl='';
 for(let ty=Math.floor(oy/256);ty<=Math.floor((oy+H)/256);ty++)for(let tx=Math.floor(ox/256);tx<=Math.floor((ox+W)/256);tx++)if(ty>=0&&ty<n)tl+=`<img class="tile" alt="" onerror="this.style.display='none'" src="https://tile.openstreetmap.org/${z}/${((tx%n)+n)%n}/${ty}.png" style="left:${tx*256-ox}px;top:${ty*256-oy}px">`;
 c.innerHTML=h+`<div class="mapbox" style="height:${H}px">${tl}${pl.map(p=>`<div class="pin" data-k="place" data-id="${p.id}" style="left:${mx(p.lon,z)-ox}px;top:${my(p.lat,z)-oy}px"></div>`).join('')}<div class="attr">© OpenStreetMap-Mitwirkende</div></div><p class="mut">Pin antippen für Details. Ohne Internet bleiben die Pins sichtbar, die Kartenkacheln fehlen.</p>`+pl.map(p=>card('place',p.id,esc(p.title),esc([p.cat,p.address].filter(Boolean).join(' · ')))).join('')+(all.length>pl.length?`<p class="mut">${all.length-pl.length} Orte ohne Position.</p>`:'')}
async function bookTab(c,t){const rates=(await D.get('settings','rates'))?.v,bk=(await rows('bookings',t.id)).sort((a,b)=>bdate(a).localeCompare(bdate(b)));
 c.innerHTML='<h2>Buchungen</h2>'+(bk.map(b=>card('booking',b.id,esc(b.title),`${esc(b.type)} · ${esc(b.status)} · ${fd(bdate(b))}${b.endDate&&b.endDate!==b.date?' → '+fd(b.endDate):''} ${cost(b,rates)}${b.paid?' ✓':''}`)).join('')||'<p class="mut">Noch keine Buchungen. Tippe auf +.</p>')+fab}
async function moreTab(c,t){const[tk,nt]=await Promise.all(['tasks','notes'].map(s=>rows(s,t.id)));const n={tasks:` (${tk.filter(x=>!x.done).length} offen)`,notes:` (${nt.length})`};
 c.innerHTML='<h2>Mehr</h2>'+MORE.map(([k,l])=>`<a class="card" style="display:block;color:inherit;text-decoration:none" href="#/trip/${t.id}/${k}">${l}${n[k]||''}</a>`).join('')}
async function docsTab(c,t){const[dc,bk]=await Promise.all([rows('docs',t.id),rows('bookings',t.id)]);c.innerHTML=back(t)+'<h2>Dokumente</h2>'+(dc.map(d=>card('doc',d.id,esc(d.name),esc(bk.find(b=>b.id===d.bookingId)?.title||'Reise'))).join('')||'<p class="mut">Noch keine Dokumente (PDF, Bilder). Offline verfügbar.</p>')+fab}
async function tasksTab(c,t){const tk=(await rows('tasks',t.id)).sort((a,b)=>(a.done-b.done)||(a.due||'9').localeCompare(b.due||'9'));
 c.innerHTML=back(t)+'<h2>Aufgaben</h2>'+(tk.map(x=>card('task',x.id,`<span class="${x.done?'done':''}">${esc(x.title)}</span>`,x.due?'fällig '+fd(x.due):'',`<input type="checkbox" data-c="tasks:${x.id}"${x.done?' checked':''}>`)).join('')||'<p class="mut">Keine Aufgaben.</p>')+fab}
async function packTab(c,t){const pk=(await rows('packing',t.id)).sort((a,b)=>((a.cat||'')+a.title).localeCompare((b.cat||'')+b.title));let last;
 c.innerHTML=back(t)+'<div class="row w"><button id="ts">Als Vorlage speichern</button><button id="tl">Vorlage übernehmen</button></div><h2>Packliste</h2>'+(pk.map(x=>{const h=x.cat!==last?`<h3>${esc(x.cat||'Sonstiges')}</h3>`:'';last=x.cat;return h+card('pack',x.id,`<span class="${x.done?'done':''}">${esc(x.title)}</span>`,'',`<input type="checkbox" data-c="packing:${x.id}"${x.done?' checked':''}>`)}).join('')||'<p class="mut">Noch leer.</p>')+fab;
 const tp=async()=>(await D.get('settings','tpl'))?.v||{};
 $('#ts').onclick=async()=>{const n=prompt('Name der Vorlage');if(!n)return;const V=await tp();V[n]=pk.map(({title,cat})=>({title,cat:cat||''}));await D.put('settings',{id:'tpl',v:V});toast('Vorlage gespeichert.')};
 $('#tl').onclick=async()=>{const V=await tp(),ns=Object.keys(V);if(!ns.length)return toast('Keine Vorlagen vorhanden.');const i=await pick('Vorlage übernehmen',ns);if(i==null)return;for(const x of V[ns[i]])await D.put('packing',{tripId:t.id,title:x.title,cat:x.cat,done:false});route()}}
async function infosTab(c,t){const l=(await rows('infos',t.id)).sort((a,b)=>(b.fav||0)-(a.fav||0));c.innerHTML=back(t)+'<h2>Wichtige Informationen</h2>'+(l.map(x=>card('info',x.id,(x.fav?'★ ':'')+esc(x.title),esc((x.text||'').slice(0,90)))).join('')||'<p class="mut">Noch leer (Notrufnummern, Versicherung, Zugangscodes …).</p>')+fab}
async function notesTab(c,t){const[nt,it,bk,pl]=await Promise.all(['notes','items','bookings','places'].map(s=>rows(s,t.id))),M={item:it,booking:bk,place:pl},K={item:'Plan',booking:'Buchung',place:'Ort'};
 c.innerHTML=back(t)+'<h2>Notizen</h2>'+(nt.sort((a,b)=>b.created-a.created).map(n=>{const r=n.refType&&M[n.refType]?.find(x=>x.id===n.refId);return`<div class="card" data-k="note" data-id="${n.id}"><div style="white-space:pre-wrap">${esc(n.text)}</div><div class="row mut"><span>${r?`<a href="#" onclick="event.preventDefault();event.stopPropagation();window.__open('${n.refType}','${n.refId}')">${K[n.refType]}: ${esc(r.title)}</a>`:'Allgemein'}</span><button data-nd="${n.id}">✕</button></div></div>`}).join('')||'<p class="mut">Noch keine Notizen. Notizen zu Aktivitäten, Buchungen und Orten erscheinen hier automatisch.</p>')+fab}
window.__open=(k,i)=>sheet(k,i);
async function fetchRate(c){for(const u of[`https://api.frankfurter.dev/v1/latest?base=${c}&symbols=EUR`,`https://api.frankfurter.app/latest?from=${c}&to=EUR`,`https://open.er-api.com/v6/latest/${c}`]){try{const j=await(await fetch(u)).json(),r=j.rates?.EUR;if(typeof r==='number')return r}catch{}}return null}
async function refreshRates(cs,force){const cur=(await D.get('settings','rates'))?.v||{},out={ch:false,fail:[]};if(!navigator.onLine)return out;const old=!cur.at||Date.now()-cur.at>6*36e5;
 for(const c of cs.filter(c=>c&&c!=='EUR'&&(force||old||!cur[c]))){const r=await fetchRate(c);if(r){cur[c]=r;out.ch=true}else out.fail.push(c)}
 if(out.ch){cur.at=Date.now();await D.put('settings',{id:'rates',v:cur})}return out}
async function costTab(c,t){const rates=(await D.get('settings','rates'))?.v,bk=(await rows('bookings',t.id)).filter(b=>b.price!=null&&b.status!=='storniert'),by={},ty={};bk.forEach(b=>{const k=(b.cur||'EUR').toUpperCase();by[k]=(by[k]||0)+b.price;ty[b.type]=(ty[b.type]||[]).concat(cost(b,rates))});
 const eur=Object.entries(by).reduce((s,[k,v])=>s+(k==='EUR'?v:rates?.[k]?v*rates[k]:NaN),0);
 c.innerHTML=back(t)+'<h2>Kosten</h2>'+(Object.entries(by).map(([k,v])=>`<div class="card row"><span>${k}</span><b>${v.toLocaleString('de-DE')} ${k}</b></div>`).join('')||'<p class="mut">Noch keine Preise bei Buchungen.</p>')+`<div class="card">Gesamt in EUR: <b>${isNaN(eur)?'Kurs wird geladen …':'ca. '+eur.toFixed(0)+' EUR'}</b><div class="mut">Bezahlt: ${bk.filter(b=>b.paid).length} von ${bk.length} Buchungen · Kurse: ${rates?.at?new Date(rates.at).toLocaleString('de-DE'):'noch nicht geladen'}</div><div class="warn" id="rf"></div></div>`+Object.entries(ty).map(([k,v])=>`<div class="card"><b>${esc(k)}</b><div class="mut">${v.join(' · ')}</div></div>`).join('')+'<button id="rt">Kurse jetzt aktualisieren</button>';
 const run=async f=>{const r=await refreshRates(Object.keys(by),f);if(r.ch)route();else if(r.fail.length)$('#rf').textContent='Kurs nicht abrufbar für: '+r.fail.join(', ')+(navigator.onLine?'':' (offline)');else if(f)toast('Kurse sind aktuell.')};
 $('#rt').onclick=()=>run(true);run(false)}
const WI=c=>c===0?'☀️':c<=2?'🌤️':c===3?'☁️':c<=48?'🌫️':c<=67?'🌧️':c<=77?'🌨️':c<=82?'🌦️':'⛈️';
async function weather(t,it,force){const key='wx:'+t.id,el=$('#wx');let c=(await D.get('settings',key))?.v;const seen=new Set,st=(t.stations?.length?t.stations:[t.dest]).map(s=>s.trim()).filter(s=>s&&!seen.has(s.toLowerCase())&&seen.add(s.toLowerCase()));
 const draw=()=>{let body='<span class="mut">Lade Wetter …</span>',warn='',out='';
  if(c?.out?.length){body=c.out.map(o=>{let ix=o.d.time.map((d,i)=>i).filter(i=>o.d.time[i]>=t.start&&o.d.time[i]<=t.end);if(!ix.length){ix=[0,1,2,3,4];out='1'}
   ix.slice(0,7).forEach(i=>{if(o.d.precipitation_probability_max[i]>=70)it.filter(a=>a.date===o.d.time[i]&&/Aktivität|Sehenswürdigkeit/.test(a.type)).forEach(a=>warn+=`<div class="warn">⚠ ${fd(a.date)}: Regen wahrscheinlich – ${esc(a.title)}</div>`)});
   return`<div><b>${esc(o.s)}</b></div><div class="wd">${ix.slice(0,7).map(i=>`<div class="wt"><div class="mut">${new Date(o.d.time[i]+'T12:00').toLocaleDateString('de-DE',{weekday:'short',day:'numeric'})}</div><div class="wi">${WI(o.d.weathercode[i])}</div><div>${Math.round(o.d.temperature_2m_max[i])}°<span class="mut"> ${Math.round(o.d.temperature_2m_min[i])}°</span></div><div class="mut">💧${o.d.precipitation_probability_max[i]??'?'}%</div></div>`).join('')}</div>`}).join('')+warn+`<div class="mut" style="font-size:.8rem">${out?'Reise außerhalb der 16-Tage-Vorhersage – zeige die nächsten Tage. ':''}Stand: ${new Date(c.at).toLocaleString('de-DE')}${navigator.onLine?'':' (offline, nicht aktuell)'}</div>`}
  el.innerHTML=`<div class="row"><b>Wetter</b><button id="wxr" class="ib" aria-label="Aktualisieren">↻</button></div>`+body;$('#wxr').onclick=()=>weather(t,it,true)};
 draw();
 if(navigator.onLine&&(force||!c||Date.now()-c.at>18e5||c.out.length!==st.length||st.some((s,i)=>c.out[i]?.s!==s))){try{const out=[];for(const s of st){let g=c?.out?.find(o=>o.s===s)?.g;if(!g){const r=(await(await fetch('https://geocoding-api.open-meteo.com/v1/search?count=1&language=de&name='+encodeURIComponent(s))).json()).results?.[0];if(!r)continue;g={latitude:r.latitude,longitude:r.longitude}}
  const w=await(await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${g.latitude}&longitude=${g.longitude}&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weathercode&timezone=auto&forecast_days=16`)).json();out.push({s,g,d:w.daily})}
  c={at:Date.now(),out};await D.put('settings',{id:key,v:c});draw()}catch{if(force)toast('Wetter nur online abrufbar.')}}}
function ics(t,items){const z=s=>s.replace(/[-:]/g,''),e=s=>String(s||'').replace(/[,;\\]/g,' '),L=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Reiseplaner//DE'];
 items.filter(i=>i.date).forEach(i=>{L.push('BEGIN:VEVENT','UID:'+i.id+'@reiseplaner','DTSTAMP:'+z(new Date().toISOString().slice(0,19))+'Z');
  if(i.time)L.push('DTSTART:'+z(i.date+'T'+i.time+':00'),'DTEND:'+z((i.endDate||i.date)+'T'+(i.end||i.time)+':00'));else L.push('DTSTART;VALUE=DATE:'+z(i.date),'DTEND;VALUE=DATE:'+z(addDays(i.endDate||i.date,1)));
  L.push('SUMMARY:'+e(i.title),'END:VEVENT')});L.push('END:VCALENDAR');dl(new Blob([L.join('\r\n')],{type:'text/calendar'}),t.name+'.ics')}
function makePdf(L){const cl=s=>String(s).replace(/[–—]/g,'-').replace(/→/g,'->').replace(/[“”„]/g,'"').replace(/[’‘]/g,"'").replace(/€/g,'EUR').replace(/[^\x20-\xff]/g,''),e2=s=>s.replace(/[\\()]/g,'\\$&'),pgs=[];let y=800,pg=[];
 for(const l of L){const sz=l.s,mx=Math.floor((515-(l.ind?14:0))/(sz*.52)),lines=[];let cur='';for(const w of cl(l.x||'').split(' ')){if(cur&&(cur+' '+w).length>mx){lines.push(cur);cur=w}else cur=(cur+' '+w).trim()}lines.push(cur);if(l.gap)y-=8;
  for(const s of lines){if(y<50){pgs.push(pg);pg=[];y=800}y-=sz*1.4;pg.push(`BT /F${l.b?2:1} ${sz} Tf ${40+(l.ind?14:0)} ${y.toFixed(1)} Td (${e2(s)}) Tj ET`)}}
 pgs.push(pg);const O=[],n=pgs.length;O[1]='<< /Type /Catalog /Pages 2 0 R >>';O[2]=`<< /Type /Pages /Kids [${pgs.map((_,i)=>`${5+i*2} 0 R`).join(' ')}] /Count ${n} >>`;
 O[3]='<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';O[4]='<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
 pgs.forEach((p,i)=>{const s=p.join('\n');O[5+i*2]=`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6+i*2} 0 R >>`;O[6+i*2]=`<< /Length ${s.length} >>\nstream\n${s}\nendstream`});
 let out='%PDF-1.4\n';const off=[];for(let i=1;i<O.length;i++){off[i]=out.length;out+=`${i} 0 obj\n${O[i]}\nendobj\n`}
 const x=out.length;out+=`xref\n0 ${O.length}\n0000000000 65535 f \n`+off.slice(1).map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+`trailer\n<< /Size ${O.length} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
 return new Blob([Uint8Array.from(out,c=>c.charCodeAt(0))],{type:'application/pdf'})}
async function pdfPlan(t,wi){const[it,bk,inf]=await Promise.all(['items','bookings','infos'].map(s=>rows(s,t.id))),L=[{s:18,b:1,x:t.name},{s:11,x:`${t.dest} · ${fd(t.start)} - ${fd(t.end)}`},{s:14,b:1,x:'Tagesplan',gap:1}];let ld;
 expand(it).forEach(r=>{if(r.d!==ld){L.push({s:11,b:1,x:fdw(r.d),gap:1});ld=r.d}L.push({s:10,x:`${rlabel(r)} ${r.i.title}`.trim(),ind:1})});
 L.push({s:14,b:1,x:'Buchungen',gap:1});bk.forEach(b=>L.push({s:10,x:`${b.type}: ${b.title} ${b.ref?'('+b.ref+')':''} ${fd(bdate(b))}`}));
 if(wi){L.push({s:14,b:1,x:'Wichtige Informationen',gap:1});inf.forEach(i=>{L.push({s:10,b:1,x:i.title});(i.text||'').split('\n').forEach(x=>L.push({s:10,x,ind:1}))})}
 const blob=makePdf(L),name=t.name.replace(/[^\wäöüÄÖÜß\- ]/g,'')+'.pdf',f=new File([blob],name,{type:'application/pdf'});
 if(navigator.canShare?.({files:[f]})){try{await navigator.share({files:[f],title:t.name});return}catch(e){if(e.name==='AbortError')return}}dl(blob,name)}
async function cal(ym){let[y,m]=(ym||new Date().toISOString().slice(0,7)).split('-').map(Number);const[ts,it,tk]=await Promise.all([D.all('trips'),D.all('items'),D.all('tasks')]),pd=n=>String(n).padStart(2,'0'),f=new Date(y,m-1,1),n=new Date(y,m,0).getDate(),off=(f.getDay()+6)%7,E=[];
 ts.forEach(t=>E.push({d:t.start,x:'Start: '+t.name,t:t.id},{d:t.end,x:'Ende: '+t.name,t:t.id}));it.filter(i=>i.date).forEach(i=>E.push({d:i.date,x:(i.time||'')+' '+i.title,t:i.tripId}));tk.filter(k=>k.due&&!k.done).forEach(k=>E.push({d:k.due,x:'Aufgabe: '+k.title,t:k.tripId}));
 const tn=Object.fromEntries(ts.map(t=>[t.id,t.name])),pv=new Date(y,m-2,1),nx=new Date(y,m,1),f2=d=>d.getFullYear()+'-'+pd(d.getMonth()+1);let cells='';for(let i=0;i<off;i++)cells+='<div></div>';
 for(let d=1;d<=n;d++){const day=`${y}-${pd(m)}-${pd(d)}`,c=ts.filter(t=>t.start<=day&&t.end>=day).length;cells+=`<div class="${c?'tr':''} ${c>1?'ov2':''} ${E.some(e=>e.d===day)?'ev':''}">${d}</div>`}
 const L=E.filter(e=>e.d.startsWith(y+'-'+pd(m))).sort((a,b)=>(a.d+a.x).localeCompare(b.d+b.x));
 $('#app').innerHTML=`<div class="row"><a href="#/cal/${f2(pv)}">‹</a><h1>${f.toLocaleDateString('de-DE',{month:'long',year:'numeric'})}</h1><a href="#/cal/${f2(nx)}">›</a></div><div class="cal">${['Mo','Di','Mi','Do','Fr','Sa','So'].map(x=>`<div class="h">${x}</div>`).join('')}${cells}</div><div class="mut">Farbig: Reisetage · Orange Rahmen: sich überschneidende Reisen</div><h2>Termine</h2>${L.map(e=>`<a class="card" style="display:block;color:inherit;text-decoration:none" href="#/trip/${e.t}/ov">${fd(e.d)} – ${esc(e.x)}<div class="mut">${esc(tn[e.t]||'')}</div></a>`).join('')||'<p class="mut">Keine Termine in diesem Monat.</p>'}`}

async function settings(){const bk=(await D.get('settings','lastBackup'))?.v,px=(await D.get('settings','proxy'))?.v;
 $('#app').innerHTML=`<h1>Einstellungen</h1><div class="card"><b>Darstellung</b><select id="th"><option value="auto">Automatisch (System)</option><option value="light">Hell</option><option value="dark">Dunkel</option></select></div><div class="card"><b>Backup</b><div class="mut">Letztes Backup: ${bk?new Date(bk).toLocaleString('de-DE'):'noch nie'}</div>
 <p class="mut">iOS kann lokale Web-App-Daten unter Umständen löschen (z. B. bei Speichermangel oder langer Nichtnutzung). Sichere regelmäßig in „Dateien“ oder iCloud Drive.</p>
 <div class="row"><button class="pri" id="bx">Backup exportieren</button><button id="bi">Wiederherstellen</button></div><input type="file" id="fi" accept=".json" hidden></div>
 <div class="card"><b>Beispieldaten</b><p class="mut">Thailand-Rundreise zum Ausprobieren. Wird als „Beispiel“ markiert.</p><div class="row"><button id="ds">Laden</button><button class="dng" id="dr">Entfernen</button></div></div>
 <div class="card"><b>Google Places (optional)</b><div class="mut">Nicht nötig: Ohne Eintrag nutzt die App kostenlose OpenStreetMap-Daten. Nur für Google: Proxy-Adresse (siehe README).</div><input id="px" placeholder="https://…workers.dev" value="${esc(px||'')}"><button id="pxs">Speichern</button></div><div class="card mut">Speicher: <span id="st">…</span><br>Online-Funktionen (Wechselkurse) senden nur Währungscodes. Ortssuche/Wetter: siehe README.</div>`;
 navigator.storage?.estimate?.().then(e=>$('#st').textContent=`${(e.usage/1e6).toFixed(1)} MB belegt`);
 $('#pxs').onclick=async()=>{await D.put('settings',{id:'proxy',v:$('#px').value.trim().replace(/\/$/,'')});toast('Gespeichert.')};
 $('#th').value=localStorage.getItem('theme')||'auto';$('#th').onchange=e=>applyTheme(e.target.value);
 $('#bx').onclick=async()=>{const data={};for(const s of D.STORES){data[s]=await D.all(s);if(s==='docs')for(const d of data.docs)d.blob=await rd(d.blob)}
  dl(new Blob([JSON.stringify({app:'reiseplaner',schema:D.VERSION,exported:new Date().toISOString(),data})],{type:'application/json'}),`reiseplaner-backup-${new Date().toISOString().slice(0,10)}.json`);await D.put('settings',{id:'lastBackup',v:Date.now()});settings()};
 $('#bi').onclick=()=>$('#fi').click();
 $('#fi').onchange=async e=>{try{const j=JSON.parse(await e.target.files[0].text());if(j.app!=='reiseplaner'||!j.data||j.schema>D.VERSION)throw 0;
  j.data.notes??=[];for(const[s,k]of[['items','item'],['bookings','booking'],['places','place']])for(const r of j.data[s]||[])if(r.note){j.data.notes.push({id:crypto.randomUUID(),tripId:r.tripId,text:r.note,refType:k,refId:r.id,created:Date.now()});delete r.note}const n=j.data.trips?.length||0;if(!confirm(`Backup enthält ${n} Reise(n). Alle vorhandenen Daten werden ersetzt. Fortfahren?`))return;
  for(const s of D.STORES){await D.clear(s);for(const r of j.data[s]||[]){if(s==='docs'&&typeof r.blob==='string')r.blob=await(await fetch(r.blob)).blob();await D.put(s,r)}}toast('Wiederhergestellt.');settings()}catch{toast('Ungültige oder beschädigte Backup-Datei. Es wurde nichts verändert.')}};
 $('#ds').onclick=async()=>{await removeDemo();await demo();toast('Beispieldaten geladen.')};$('#dr').onclick=async()=>{await removeDemo();toast('Entfernt.')}}

async function removeDemo(){for(const t of(await D.all('trips')).filter(t=>t.demo)){for(const s of D.STORES.filter(s=>!['trips','settings'].includes(s)))for(const r of await rows(s,t.id))await D.del(s,r.id);await D.del('trips',t.id)}}
async function demo(){const y=new Date().getFullYear()+1,id=D.uid();await D.put('trips',{id,demo:true,name:'Thailand-Rundreise',dest:'Thailand',start:y+'-02-03',end:y+'-02-20',stations:['Bangkok','Chiang Mai','Phuket'],desc:'Beispielreise'});
 const p=(s,o)=>D.put(s,{tripId:id,...o}),wa=await p('places',{title:'Wat Arun',cat:'Sehenswürdigkeit',address:'Bangkok',lat:13.7437,lon:100.4889}),ho=await p('places',{title:'Riverside Hotel Bangkok',cat:'Hotel',address:'Bangkok',lat:13.7236,lon:100.5105});
 await genItems(await p('bookings',{type:'Flug',title:'Flug: FRA → BKK',provider:'Thai Airways',ref:'TG1234',status:'bestätigt',price:820,cur:'EUR',paid:true,segs:[{from:'FRA',to:'BKK',date:y+'-02-03',time:'13:10',endDate:y+'-02-04',end:'06:10',nr:'TG921'}]}));
 const hb=await p('bookings',{type:'Unterkunft',title:'Riverside Hotel Bangkok',placeId:ho.id,date:y+'-02-04',time:'14:00',endDate:y+'-02-08',end:'11:00',status:'bestätigt',price:36000,cur:'THB',paid:false});await genItems(hb);
 await p('notes',{text:'Late Check-in vorab per Mail ankündigen.',refType:'booking',refId:hb.id,created:Date.now()});
 await p('items',{title:'Wat Arun',type:'Aktivität',placeId:wa.id,date:y+'-02-05',time:'09:00',end:'11:00'});await p('items',{title:'Bootstour Chao Phraya',type:'Aktivität',date:y+'-02-05',time:'10:30',end:'12:30'});await p('items',{title:'Nachtzug nach Chiang Mai',type:'Idee'});
 await p('tasks',{title:'Reisepass prüfen',due:y+'-01-10',done:false});await p('packing',{title:'Sonnencreme',cat:'Hygiene'});await p('packing',{title:'Ladekabel',cat:'Technik'});await p('infos',{title:'Notruf Thailand',text:'Touristenpolizei: 1155',fav:true})}
async function migrateData(){if((await D.get('settings','mig2'))?.v)return;for(const b of await D.all('bookings')){if(!Array.isArray(b.segs))b.segs=[];await D.put('bookings',b);if(!(await rows('items',b.tripId)).some(i=>i.bookingId===b.id))await genItems(b)}await D.put('settings',{id:'mig2',v:1})}
function route(){const[,a,b,c]=location.hash.split('/'),app=$('#app');if(a!=='trip'){delete app.dataset.trip;delete app.dataset.tab}
 document.querySelectorAll('#nav a').forEach(x=>x.classList.toggle('on',x.dataset.n===(a==='settings'||a==='cal'?a:'home')));
 (a==='trip'?trip(b,c||'ov'):a==='settings'?settings():a==='cal'?cal(b):home()).catch(e=>{console.error(e);app.innerHTML='<div class="card warn">Fehler beim Laden der Daten. Bitte Seite neu laden.</div>'})}
addEventListener('hashchange',route);navigator.storage?.persist?.();
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js');
migrateData().catch(()=>{}).then(route).then(async()=>{const cs=[...new Set((await D.all('bookings')).map(b=>(b.cur||'EUR').toUpperCase()))];if((await refreshRates(cs)).ch)route()}).catch(()=>{});
